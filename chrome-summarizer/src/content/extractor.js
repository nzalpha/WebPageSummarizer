// Content script — injected by chrome.scripting.executeScript
// This file is copied as-is to dist/content/extractor.js (not bundled).
// It is only used as a reference; the actual extraction function is inlined
// in popup.js and service-worker.js via executeScript({ func: ... }).

(function () {
  'use strict';

  const MAX_CHARS = 12000;
  const REMOVE_TAGS = [
    'script', 'style', 'noscript', 'nav', 'footer',
    'header', 'aside', 'iframe', 'svg', 'figure',
  ];

  function extractPageText() {
    const clone = document.body.cloneNode(true);

    REMOVE_TAGS.forEach(tag =>
      clone.querySelectorAll(tag).forEach(el => el.remove())
    );

    clone.querySelectorAll(
      '[role="navigation"],[role="banner"],[role="complementary"],' +
      '[role="search"],[aria-hidden="true"]'
    ).forEach(el => el.remove());

    let text = (clone.innerText || clone.textContent || '')
      .replace(/[ \t]+/g, ' ')
      .replace(/\n{3,}/g, '\n\n')
      .trim();

    const totalChars = text.length;
    const truncated  = totalChars > MAX_CHARS;
    if (truncated) text = text.slice(0, MAX_CHARS);

    return { text, charCount: totalChars, truncated };
  }

  // Return result when injected via executeScript
  return extractPageText();
}());
