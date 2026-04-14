/**
 * Generates a simple 128×128 icon for the extension.
 * Requires: npm install jimp (already in devDependencies)
 * Run via: npm run build  (called automatically before webpack)
 */

const path = require('path');
const fs   = require('fs');

const OUT_DIR  = path.resolve(__dirname, '../icons');
const OUT_FILE = path.join(OUT_DIR, 'icon128.png');

// Skip generation if icon already exists
if (fs.existsSync(OUT_FILE)) {
  console.log('[icon] icon128.png already exists, skipping generation.');
  process.exit(0);
}

if (!fs.existsSync(OUT_DIR)) fs.mkdirSync(OUT_DIR, { recursive: true });

// Use jimp to create a simple gradient icon
let Jimp;
try {
  Jimp = require('jimp');
} catch (_) {
  console.warn('[icon] jimp not installed — skipping icon generation. Place icons/icon128.png manually.');
  process.exit(0);
}

const SIZE = 128;
const BG_COLOR    = 0x4361eeff; // #4361ee (blue)
const TEXT_COLOR  = 0xffffffff; // white

new Jimp(SIZE, SIZE, BG_COLOR, (err, image) => {
  if (err) { console.error('[icon] Error creating image:', err); process.exit(1); }

  // Draw a simple rounded rectangle appearance by darkening corners
  for (let x = 0; x < SIZE; x++) {
    for (let y = 0; y < SIZE; y++) {
      const r  = 18; // corner radius
      const dx = Math.min(x, SIZE - 1 - x);
      const dy = Math.min(y, SIZE - 1 - y);
      if (dx < r && dy < r) {
        const dist = Math.sqrt((r - dx) ** 2 + (r - dy) ** 2);
        if (dist > r) {
          image.setPixelColor(0x00000000, x, y);
        }
      }
    }
  }

  // Draw a simple "S" letter using pixels (a very rough approach)
  // Instead, draw a white horizontal lines pattern to represent text/doc
  const lineColor = 0xffffff99;
  const lineW = Math.floor(SIZE * 0.55);
  const startX = Math.floor((SIZE - lineW) / 2);

  [[0.35, 8], [0.45, 6], [0.55, 8], [0.65, 6], [0.72, 7]].forEach(([yFrac, h]) => {
    const ly = Math.floor(SIZE * yFrac);
    for (let px = startX; px < startX + lineW; px++) {
      for (let py = ly; py < ly + h; py++) {
        if (px >= 0 && px < SIZE && py >= 0 && py < SIZE) {
          image.setPixelColor(TEXT_COLOR, px, py);
        }
      }
    }
  });

  image.write(OUT_FILE, (writeErr) => {
    if (writeErr) { console.error('[icon] Write error:', writeErr); process.exit(1); }
    console.log('[icon] Generated icons/icon128.png');
  });
});
