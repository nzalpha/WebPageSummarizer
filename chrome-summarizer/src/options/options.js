const apiKeyInput = document.getElementById('api-key');
const saveBtn     = document.getElementById('save-btn');
const clearBtn    = document.getElementById('clear-btn');
const statusEl    = document.getElementById('status');

// Load saved key on open
chrome.storage.sync.get('apiKey', ({ apiKey }) => {
  if (apiKey) {
    // Show masked version so user knows a key is set
    apiKeyInput.value = apiKey;
  }
});

saveBtn.addEventListener('click', () => {
  const key = apiKeyInput.value.trim();
  if (!key) {
    setStatus('Please enter an API key.', 'err');
    return;
  }
  if (!key.startsWith('sk-')) {
    setStatus('API key should start with "sk-". Double-check your key.', 'err');
    return;
  }
  chrome.storage.sync.set({ apiKey: key }, () => {
    if (chrome.runtime.lastError) {
      setStatus('Error saving: ' + chrome.runtime.lastError.message, 'err');
    } else {
      setStatus('API key saved successfully.', 'ok');
    }
  });
});

clearBtn.addEventListener('click', () => {
  chrome.storage.sync.remove('apiKey', () => {
    apiKeyInput.value = '';
    setStatus('API key cleared.', 'ok');
  });
});

function setStatus(msg, type) {
  statusEl.textContent = msg;
  statusEl.className   = type === 'ok' ? 'status-ok' : 'status-err';
  setTimeout(() => { statusEl.textContent = ''; statusEl.className = ''; }, 4000);
}
