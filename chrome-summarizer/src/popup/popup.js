import { Document, Packer, Paragraph, TextRun, HeadingLevel } from 'docx';
import { jsPDF } from 'jspdf';

// ─── DOM refs ────────────────────────────────────────────────────────────────
const urlInput      = document.getElementById('url-input');
const formatSelect  = document.getElementById('format-select');
const summarizeBtn  = document.getElementById('summarize-btn');
const spinner       = document.getElementById('spinner');
const errorBox      = document.getElementById('error-box');
const resultSection = document.getElementById('result-section');
const summaryArea   = document.getElementById('summary-area');
const downloadBtn   = document.getElementById('download-btn');
const charInfo      = document.getElementById('char-info');
const optionsLink   = document.getElementById('options-link');

// ─── State ───────────────────────────────────────────────────────────────────
let currentSummary = '';
let currentDomain  = '';
let activeTabId    = null;
let activeTabUrl   = null;

// ─── Init: pre-fill URL from active tab ──────────────────────────────────────
chrome.tabs.query({ active: true, currentWindow: true }, ([tab]) => {
  if (tab) {
    activeTabId  = tab.id;
    activeTabUrl = tab.url || '';

    if (tab.url && tab.url.startsWith('http')) {
      urlInput.value = tab.url;
      try { currentDomain = new URL(tab.url).hostname; } catch (_) {}
    }
  }
});

optionsLink.addEventListener('click', (e) => {
  e.preventDefault();
  chrome.runtime.openOptionsPage();
});

// ─── Summarize button ─────────────────────────────────────────────────────────
summarizeBtn.addEventListener('click', async () => {
  const rawUrl = urlInput.value.trim();

  // Validate URL
  let parsedUrl;
  try {
    parsedUrl = new URL(rawUrl);
    if (!['http:', 'https:'].includes(parsedUrl.protocol)) throw new Error();
  } catch (_) {
    showError('Please enter a valid http or https URL.');
    return;
  }

  currentDomain = parsedUrl.hostname;
  hideError();
  hideResult();
  setLoading(true);

  try {
    // Check if API key is configured before doing anything else
    const { apiKey } = await new Promise(resolve =>
      chrome.storage.sync.get('apiKey', resolve)
    );
    if (!apiKey) {
      throw new Error(
        'No API key found. Click the gear icon (top right) to open Options and enter your OpenAI API key.'
      );
    }

    // Decide whether to inject directly or open a background tab
    const urlsMatch = normalizeUrl(rawUrl) === normalizeUrl(activeTabUrl || '');
    const tabIsWebPage = activeTabUrl && activeTabUrl.startsWith('http');

    let extracted;

    if (urlsMatch && tabIsWebPage && activeTabId) {
      // --- Direct injection into the active tab ---
      let results;
      try {
        results = await chrome.scripting.executeScript({
          target: { tabId: activeTabId },
          func: extractPageText,
        });
      } catch (injErr) {
        throw new Error(
          `Could not access this page: ${injErr.message}. ` +
          'Try navigating to the page first, then clicking Summarize.'
        );
      }

      extracted = results?.[0]?.result;
      if (!extracted?.text) {
        throw new Error('Could not extract any text from this page. It may be empty or script-protected.');
      }

      updateCharInfo(extracted.charCount, extracted.truncated);

      // Send text to service worker for API call
      const res = await sendToWorker({ type: 'SUMMARIZE', text: extracted.text });
      handleWorkerResponse(res);

    } else {
      // --- Background tab: service worker opens, extracts, summarises ---
      setSpinnerText('Opening page in background tab…');
      const res = await sendToWorker({ type: 'EXTRACT_AND_SUMMARIZE', url: rawUrl });
      handleWorkerResponse(res);
    }

  } catch (err) {
    setLoading(false);
    showError(err.message || 'An unexpected error occurred.');
    console.error('[Page Summarizer] Error:', err);
  }
});

// ─── Download button ──────────────────────────────────────────────────────────
downloadBtn.addEventListener('click', async () => {
  const format   = formatSelect.value;
  const date     = new Date().toISOString().slice(0, 10);
  const safe     = currentDomain.replace(/[^a-z0-9.-]/gi, '_');
  const filename = `summary-${safe}-${date}.${format}`;

  try {
    const blob = format === 'docx'
      ? await buildDocx(currentSummary)
      : buildPdf(currentSummary);

    const objectUrl = URL.createObjectURL(blob);
    chrome.downloads.download({ url: objectUrl, filename, saveAs: false }, (downloadId) => {
      if (chrome.runtime.lastError) {
        showError('Download failed: ' + chrome.runtime.lastError.message);
      }
      setTimeout(() => URL.revokeObjectURL(objectUrl), 15000);
    });
  } catch (err) {
    showError('Download failed: ' + (err.message || err));
  }
});

// ─── UI helpers ───────────────────────────────────────────────────────────────
function setLoading(on) {
  spinner.classList.toggle('hidden', !on);
  summarizeBtn.disabled = on;
  if (on) setSpinnerText('Generating summary…');
}

function setSpinnerText(text) {
  const span = spinner.querySelector('span');
  if (span) span.textContent = text;
}

function showError(msg) {
  errorBox.textContent = msg;
  errorBox.classList.remove('hidden');
}

function hideError() {
  errorBox.classList.add('hidden');
  errorBox.textContent = '';
}

function hideResult() {
  resultSection.classList.add('hidden');
  summaryArea.value = '';
  currentSummary = '';
}

function showResult(summary) {
  currentSummary = summary;
  summaryArea.value = summary;
  resultSection.classList.remove('hidden');
}

function updateCharInfo(count, truncated) {
  charInfo.textContent = truncated
    ? `Extracted 12,000 / ${count.toLocaleString()}+ chars (truncated to limit)`
    : `Extracted ${count.toLocaleString()} chars`;
  charInfo.className = truncated ? 'char-info warn' : 'char-info';
}

function handleWorkerResponse(response) {
  setLoading(false);
  if (!response || !response.success) {
    showError(response?.error || 'Unknown error from background worker.');
    return;
  }
  if (response.charCount !== undefined) {
    updateCharInfo(response.charCount, response.truncated);
  }
  showResult(response.summary);
}

function sendToWorker(message) {
  return new Promise((resolve, reject) => {
    try {
      chrome.runtime.sendMessage(message, (response) => {
        if (chrome.runtime.lastError) {
          reject(new Error(
            'Could not reach background worker: ' + chrome.runtime.lastError.message +
            '. Try reloading the extension at chrome://extensions.'
          ));
        } else {
          resolve(response);
        }
      });
    } catch (e) {
      reject(e);
    }
  });
}

// Normalize URLs so minor differences (trailing slash) don't cause a mismatch
function normalizeUrl(url) {
  try {
    const u = new URL(url);
    // Strip trailing slash, fragment, and query for comparison
    return u.origin + u.pathname.replace(/\/$/, '');
  } catch (_) {
    return url;
  }
}

// ─── Injected extractor (must be fully self-contained) ───────────────────────
function extractPageText() {
  const MAX_CHARS  = 12000;
  const STRIP_TAGS = ['script','style','noscript','nav','footer','header',
                      'aside','iframe','svg','figure','form'];

  const clone = document.body.cloneNode(true);

  STRIP_TAGS.forEach(tag => {
    clone.querySelectorAll(tag).forEach(el => el.remove());
  });

  clone.querySelectorAll(
    '[role="navigation"],[role="banner"],[role="complementary"],' +
    '[role="search"],[aria-hidden="true"]'
  ).forEach(el => el.remove());

  let text = (clone.innerText || clone.textContent || '')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  const totalChars = text.length;
  const truncated  = totalChars > MAX_CHARS;
  if (truncated) text = text.slice(0, MAX_CHARS);

  return { text, charCount: totalChars, truncated };
}

// ─── Docx builder ────────────────────────────────────────────────────────────
async function buildDocx(summaryText) {
  const lines = summaryText.split('\n').filter(l => l.trim());

  const children = lines.map(line => {
    const trimmed  = line.trim();
    const isBullet = trimmed.startsWith('•') || trimmed.startsWith('-') || trimmed.startsWith('*');
    return new Paragraph({
      children: [new TextRun({ text: trimmed, size: 24 })],
      spacing: { after: 120 },
      bullet: isBullet ? { level: 0 } : undefined,
    });
  });

  const doc = new Document({
    sections: [{
      properties: {},
      children: [
        new Paragraph({
          text: 'Page Summary',
          heading: HeadingLevel.HEADING_1,
          spacing: { after: 240 },
        }),
        ...children,
      ],
    }],
  });

  return Packer.toBlob(doc);
}

// ─── PDF builder ─────────────────────────────────────────────────────────────
function buildPdf(summaryText) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text('Page Summary', 15, 20);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);

  const margin     = 15;
  const maxWidth   = 180;
  const lineHeight = 6;
  const pageH      = doc.internal.pageSize.getHeight();
  const lines      = doc.splitTextToSize(summaryText, maxWidth);

  let y = 32;
  lines.forEach(line => {
    if (y + lineHeight > pageH - margin) { doc.addPage(); y = margin; }
    doc.text(line, margin, y);
    y += lineHeight;
  });

  return doc.output('blob');
}
