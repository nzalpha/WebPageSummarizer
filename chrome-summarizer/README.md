# Page Summarizer — Chrome Extension

> Summarize any webpage in seconds using **GPT-4o** and export the result as a **Word (.docx)** or **PDF** file — right from your browser toolbar.

---

## Table of Contents

- [Overview](#overview)
- [Features](#features)
- [Tech Stack](#tech-stack)
- [Project Structure](#project-structure)
- [Prerequisites](#prerequisites)
- [Installation & Setup](#installation--setup)
- [How to Use](#how-to-use)
- [API Key Security](#api-key-security)
- [How It Works](#how-it-works)
- [Permissions Explained](#permissions-explained)
- [Troubleshooting](#troubleshooting)
- [Contributing](#contributing)

---

## Overview

**Page Summarizer** is a Manifest V3 Chrome Extension that extracts the visible text content of any webpage, sends it to OpenAI's GPT-4o via the Responses API, and presents a clean bullet-point summary with a short paragraph. You can then download that summary as a formatted Word document or PDF with a single click.

---

## Features

- **One-click summarization** of the active tab or any URL you paste in
- **Smart text extraction** — strips scripts, styles, navbars, footers, and ads; keeps only meaningful body content
- **12,000 character limit** with auto-truncation and a live character count display
- **Export to Word (.docx)** — formatted document with heading and bullet points
- **Export to PDF** — clean A4 layout with proper pagination
- **Filename auto-generated** in the format `summary-{domain}-{YYYY-MM-DD}.docx / .pdf`
- **API key stored securely** in Chrome's encrypted sync storage — never hardcoded, never logged
- **Options page** to configure and update your OpenAI API key at any time
- **User-friendly error messages** for every failure scenario (missing key, network error, rate limits, etc.)
- **Loading spinner** with contextual status text while the summary is being generated

---

## Tech Stack

| Layer | Technology |
|---|---|
| Extension | Chrome Manifest V3 |
| AI Model | OpenAI GPT-4o via Responses API |
| Word Export | [`docx`](https://docx.js.org/) npm library |
| PDF Export | [`jsPDF`](https://github.com/parallax/jsPDF) npm library |
| Bundler | [Webpack 5](https://webpack.js.org/) |
| Icon Generation | [Jimp](https://github.com/jimp-dev/jimp) |

---

## Project Structure

```
chrome-summarizer/
│
├── manifest.json               # Extension manifest (Manifest V3)
├── package.json                # npm dependencies and build scripts
├── webpack.config.js           # Webpack bundler config
├── .gitignore                  # Prevents secrets and build artifacts from being committed
│
├── src/
│   ├── popup/
│   │   ├── popup.html          # Extension popup UI
│   │   ├── popup.js            # Popup logic: URL input, extraction, docx/PDF generation
│   │   └── popup.css           # Popup styles
│   │
│   ├── background/
│   │   └── service-worker.js   # Background worker: OpenAI API calls, cross-tab extraction
│   │
│   ├── content/
│   │   └── extractor.js        # Reference content script (also inlined via executeScript)
│   │
│   └── options/
│       ├── options.html        # API key settings page
│       └── options.js          # Save/load/clear API key in chrome.storage.sync
│
├── scripts/
│   └── generate-icon.js        # Auto-generates icons/icon128.png at build time
│
├── icons/
│   └── icon128.png             # Extension icon (auto-generated on first build)
│
└── dist/                       # Build output — THIS is what you load into Chrome
    ├── manifest.json
    ├── popup/
    ├── background/
    ├── content/
    ├── options/
    └── icons/
```

> **Note:** The `dist/` folder and `node_modules/` are excluded from git via `.gitignore`. Run `npm run build` to generate them locally.

---

## Prerequisites

Make sure you have the following installed before proceeding:

| Tool | Minimum Version | Check |
|---|---|---|
| [Node.js](https://nodejs.org/) | 18+ | `node -v` |
| npm | 9+ | `npm -v` |
| Google Chrome | 109+ | Chrome menu → Help → About |
| OpenAI API Key | — | [platform.openai.com/api-keys](https://platform.openai.com/api-keys) |

---

## Installation & Setup

### Step 1 — Clone the repository

```bash
git clone https://github.com/your-username/chrome-summarizer.git
cd chrome-summarizer
```

### Step 2 — Install dependencies

```bash
npm install
```

### Step 3 — Build the extension

```bash
npm run build
```

This will:
- Auto-generate `icons/icon128.png`
- Bundle all JavaScript (popup, service worker, options) using Webpack
- Copy all assets into the `dist/` folder

### Step 4 — Load into Chrome

1. Open Chrome and navigate to: `chrome://extensions`
2. Enable **Developer mode** using the toggle in the top-right corner
3. Click **Load unpacked**
4. Select the **`dist/`** folder inside `chrome-summarizer/`

You should now see the **Page Summarizer** extension appear in your extensions list.

> Pin it to your toolbar by clicking the puzzle piece icon and then the pin next to "Page Summarizer".

### Step 5 — Add your OpenAI API Key

1. Click the **Page Summarizer** icon in the Chrome toolbar
2. Click the **gear icon (⚙)** in the top-right corner of the popup
3. Paste your OpenAI API key (starts with `sk-...`) into the input field
4. Click **Save**

Your key is stored using `chrome.storage.sync` — it is encrypted by Chrome and synced across your signed-in devices. It is **never** written to disk in plain text, never sent anywhere except directly to `api.openai.com`.

---

## How to Use

1. Navigate to any webpage you want to summarize
2. Click the **Page Summarizer** icon in your toolbar
3. The current tab's URL is pre-filled — you can edit it to summarize a different page
4. Choose your export format: **Word (.docx)** or **PDF**
5. Click **Summarize**
6. Wait a few seconds while the summary is generated (a spinner shows progress)
7. Preview the summary in the text area
8. Click **Download** to save the file to your Downloads folder

**Filename format:** `summary-example.com-2025-04-13.docx`

> If the URL you enter is different from your current tab, the extension automatically opens the page in a temporary background tab, extracts its text, then closes it — no manual navigation needed.

---

## API Key Security

Your API key is **never** in the codebase. Here is how it is protected:

| Risk | Protection |
|---|---|
| Committed to git | `.gitignore` excludes `.env` and all secret files |
| Exposed in source code | Key is only stored at runtime via `chrome.storage.sync` |
| Sent to third parties | Key is only ever sent to `api.openai.com` — verified in `service-worker.js` |
| Visible in extension files | Key lives in Chrome's encrypted storage, not in any file |

**If you accidentally expose your key:**
1. Go to [platform.openai.com/api-keys](https://platform.openai.com/api-keys)
2. Revoke the compromised key immediately
3. Generate a new key and update it in the extension Options page

---

## How It Works

```
┌─────────────┐     1. Click Summarize      ┌──────────────────────┐
│   Popup UI  │ ─────────────────────────► │   popup.js           │
│  popup.html │                             │  - Validate URL      │
└─────────────┘                             │  - Check API key     │
                                            │  - Inject extractor  │
                                            └────────┬─────────────┘
                                                     │
                                      2. executeScript (same tab)
                                         OR open background tab
                                                     │
                                            ┌────────▼─────────────┐
                                            │   Target Webpage     │
                                            │  extractPageText()   │
                                            │  - Strip nav/footer  │
                                            │  - Get body text     │
                                            │  - Truncate 12k      │
                                            └────────┬─────────────┘
                                                     │
                                         3. Send text to service worker
                                                     │
                                            ┌────────▼─────────────┐
                                            │  service-worker.js   │
                                            │  - Fetch API key     │
                                            │  - POST to OpenAI    │
                                            │  - Return summary    │
                                            └────────┬─────────────┘
                                                     │
                                         4. Display summary in popup
                                                     │
                                            ┌────────▼─────────────┐
                                            │   popup.js           │
                                            │  - Show preview      │
                                            │  - Build .docx/.pdf  │
                                            │  - Trigger download  │
                                            └──────────────────────┘
```

**OpenAI API call** (in `service-worker.js`):
- **Endpoint:** `POST https://api.openai.com/v1/responses`
- **Model:** `gpt-4o`
- **Prompt:** Bullet points + short paragraph summary of the extracted page text

The API call is made from the **service worker** (not the popup) to avoid CORS restrictions.

---

## Permissions Explained

| Permission | Why it's needed |
|---|---|
| `activeTab` | Grants temporary access to the current tab when the user clicks the extension icon |
| `tabs` | Allows reading the URL of the active tab so it can be pre-filled in the input |
| `scripting` | Allows injecting the text-extraction function into webpages |
| `storage` | Stores the OpenAI API key securely in `chrome.storage.sync` |
| `downloads` | Saves the generated `.docx` or `.pdf` file to the user's Downloads folder |
| `host_permissions: <all_urls>` | Allows the extension to inject scripts into any http/https page and make fetch calls to the OpenAI API |

---

## Development

```bash
# Build once (production, minified)
npm run build

# Watch mode — auto-rebuilds on file changes
npm run watch

# Development build — unminified, easier to debug
npm run dev
```

After any rebuild, go to `chrome://extensions` and click the **reload button (↺)** next to Page Summarizer to apply changes.

**To debug the popup:**
- Right-click the popup → **Inspect**

**To debug the service worker:**
- `chrome://extensions` → Page Summarizer → **Details** → **Inspect views: service worker**

---

## Troubleshooting

| Error Message | Cause | Fix |
|---|---|---|
| "No API key found" | Key not configured | Click ⚙ in popup → enter and save your key |
| "Invalid API key / 401" | Wrong key | Check and copy the key from [platform.openai.com](https://platform.openai.com/api-keys) |
| "Rate limit reached / 429" | Too many requests | Wait 10–30 seconds and try again |
| "OpenAI quota exceeded" | Billing limit hit | Add credits at [platform.openai.com/billing](https://platform.openai.com/billing) |
| "Could not access this page" | Chrome internal page or CSP block | Navigate to an `http://` or `https://` page |
| "Could not extract any text" | Page is empty or JS-heavy | Wait for the page to fully load, then try again |
| "Could not reach background worker" | Service worker was terminated | Reload the extension at `chrome://extensions` |
| Download doesn't start | Popup closed too quickly | Keep popup open until download begins |

---

## Contributing

1. Fork the repository
2. Create a feature branch: `git checkout -b feature/my-feature`
3. Make your changes in `src/`
4. Run `npm run build` and test the `dist/` folder in Chrome
5. Commit your changes: `git commit -m "Add my feature"`
6. Push and open a Pull Request

> Never commit your `.env` file or API key. The `.gitignore` is set up to prevent this, but always double-check with `git status` before pushing.

---

## License

MIT — free to use, modify, and distribute.
