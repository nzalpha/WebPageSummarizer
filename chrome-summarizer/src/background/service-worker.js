// Background service worker — handles API calls and cross-tab extraction
// No DOM access available here.

const MAX_CHARS = 12000;

// ─── Message router ───────────────────────────────────────────────────────────
chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message.type === 'SUMMARIZE') {
    handleSummarize(message.text)
      .then(summary => sendResponse({ success: true, summary }))
      .catch(err  => sendResponse({ success: false, error: friendlyError(err) }));
    return true; // keep channel open for async response
  }

  if (message.type === 'EXTRACT_AND_SUMMARIZE') {
    handleExtractAndSummarize(message.url)
      .then(res  => sendResponse({ success: true, ...res }))
      .catch(err => sendResponse({ success: false, error: friendlyError(err) }));
    return true;
  }
});

// ─── Extract text from an arbitrary URL via a new tab ────────────────────────
async function handleExtractAndSummarize(url) {
  // Open the URL in a new background tab, wait for load, extract, then close
  const tab = await new Promise((resolve, reject) => {
    chrome.tabs.create({ url, active: false }, (t) => {
      if (chrome.runtime.lastError) reject(new Error(chrome.runtime.lastError.message));
      else resolve(t);
    });
  });

  try {
    // Wait for the tab to finish loading
    await waitForTabLoad(tab.id);

    const [{ result: extracted }] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: extractPageTextRemote,
    });

    if (!extracted?.text) {
      throw new Error('Could not extract text from this page.');
    }

    const summary = await handleSummarize(extracted.text);
    return {
      summary,
      charCount: extracted.charCount,
      truncated: extracted.truncated,
    };
  } finally {
    chrome.tabs.remove(tab.id).catch(() => {});
  }
}

// ─── Wait until a tab status === 'complete' ───────────────────────────────────
function waitForTabLoad(tabId) {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      chrome.tabs.onUpdated.removeListener(listener);
      reject(new Error('Timed out waiting for the page to load.'));
    }, 30000);

    function listener(id, info) {
      if (id === tabId && info.status === 'complete') {
        clearTimeout(timeout);
        chrome.tabs.onUpdated.removeListener(listener);
        // Extra tick to let JS-rendered content settle
        setTimeout(resolve, 500);
      }
    }

    chrome.tabs.onUpdated.addListener(listener);

    // Check if already loaded
    chrome.tabs.get(tabId, (tab) => {
      if (tab.status === 'complete') {
        clearTimeout(timeout);
        chrome.tabs.onUpdated.removeListener(listener);
        setTimeout(resolve, 500);
      }
    });
  });
}

// ─── Injected extractor (must be self-contained — no closures over outer scope)
function extractPageTextRemote() {
  const MAX = 12000;
  const REMOVE = ['script','style','noscript','nav','footer','header','aside','iframe','svg'];
  const clone = document.body.cloneNode(true);
  REMOVE.forEach(tag => clone.querySelectorAll(tag).forEach(el => el.remove()));
  clone.querySelectorAll(
    '[role="navigation"],[role="banner"],[role="complementary"],[aria-hidden="true"]'
  ).forEach(el => el.remove());

  let text = (clone.innerText || clone.textContent || '').replace(/\s+/g, ' ').trim();
  const totalChars = text.length;
  const truncated  = totalChars > MAX;
  if (truncated) text = text.slice(0, MAX);
  return { text, charCount: totalChars, truncated };
}

// ─── Call OpenAI Responses API ────────────────────────────────────────────────
async function handleSummarize(pageText) {
  const { apiKey } = await chrome.storage.sync.get('apiKey');
  if (!apiKey) {
    throw new Error(
      'No API key found. Please open the extension options and enter your OpenAI API key.'
    );
  }

  const prompt =
    'You are a helpful assistant. Summarize the following webpage content in ' +
    'clear, concise bullet points followed by a short paragraph summary:\n\n' +
    pageText;

  const response = await fetch('https://api.openai.com/v1/responses', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: 'gpt-4o',
      input: prompt,
    }),
  });

  if (!response.ok) {
    let errMsg = `API error ${response.status}`;
    try {
      const errBody = await response.json();
      errMsg = errBody?.error?.message || errMsg;
    } catch (_) {}
    throw new Error(errMsg);
  }

  const data = await response.json();

  // OpenAI Responses API shape:
  // { output: [{ type: 'message', content: [{ type: 'output_text', text: '...' }] }] }
  const text = data?.output?.[0]?.content?.[0]?.text;
  if (!text) {
    throw new Error('Unexpected response shape from OpenAI API.');
  }
  return text;
}

// ─── Map errors to user-friendly messages ─────────────────────────────────────
function friendlyError(err) {
  const msg = err?.message || String(err);
  if (msg.includes('Failed to fetch') || msg.includes('NetworkError')) {
    return 'Network error — check your internet connection and try again.';
  }
  if (msg.includes('401') || msg.includes('Unauthorized')) {
    return 'Invalid API key. Please check your OpenAI API key in the options page.';
  }
  if (msg.includes('429')) {
    return 'Rate limit reached. Please wait a moment and try again.';
  }
  if (msg.includes('insufficient_quota')) {
    return 'OpenAI quota exceeded. Please check your billing at platform.openai.com.';
  }
  return msg;
}
