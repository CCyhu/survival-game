// Pixel-art baking: turns palette-index string matrices into crisp canvases.
// Palette index 0 ('.' and '0') is transparent — nothing ever paints it, so no
// sprite ever carries an opaque dark slab behind it (the v4.1 bug).
import { PALETTE } from './config.js';

// Bake one matrix (array of equal-length strings) at `cell` world pixels.
// Returns a canvas; flipped=true mirrors it horizontally at bake time.
export function bakeSprite(rows, cell = 2, flipped = false) {
  const h = rows.length;
  const w = rows[0].length;
  const cv = document.createElement('canvas');
  cv.width = w * cell;
  cv.height = h * cell;
  const ctx = cv.getContext('2d');
  for (let y = 0; y < h; y++) {
    const row = rows[y];
    for (let x = 0; x < w; x++) {
      const ch = row[x];
      if (ch === '.' || ch === '0') continue; // transparent: never painted
      const col = PALETTE[ch];
      if (!col) continue;
      const dx = flipped ? (w - 1 - x) * cell : x * cell;
      ctx.fillStyle = col;
      ctx.fillRect(dx, y * cell, cell, cell);
    }
  }
  return cv;
}

// Bake a white-flash variant (hurt frames): every painted cell becomes white.
export function bakeFlash(rows, cell = 2) {
  const h = rows.length;
  const w = rows[0].length;
  const cv = document.createElement('canvas');
  cv.width = w * cell;
  cv.height = h * cell;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#ffffff';
  for (let y = 0; y < h; y++) {
    const row = rows[y];
    for (let x = 0; x < w; x++) {
      const ch = row[x];
      if (ch === '.' || ch === '0') continue;
      if (!PALETTE[ch]) continue;
      ctx.fillRect(x * cell, y * cell, cell, cell);
    }
  }
  return cv;
}

// Bake a solid silhouette (rim-light / shadow) in one color.
export function bakeSilhouette(rows, cell, color) {
  const h = rows.length;
  const w = rows[0].length;
  const cv = document.createElement('canvas');
  cv.width = w * cell;
  cv.height = h * cell;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = color;
  for (let y = 0; y < h; y++) {
    const row = rows[y];
    for (let x = 0; x < w; x++) {
      const ch = row[x];
      if (ch === '.' || ch === '0') continue;
      if (!PALETTE[ch]) continue;
      ctx.fillRect(x * cell, y * cell, cell, cell);
    }
  }
  return cv;
}

// Draw a baked sprite at integer world coordinates (keeps the pixel grid crisp).
export function drawSprite(ctx, canvas, x, y) {
  ctx.drawImage(canvas, Math.round(x), Math.round(y));
}

// Draw a baked sprite flipped horizontally around integer x.
export function drawSpriteFlipped(ctx, canvas, x, y) {
  ctx.save();
  ctx.translate(Math.round(x) + canvas.width, Math.round(y));
  ctx.scale(-1, 1);
  ctx.drawImage(canvas, 0, 0);
  ctx.restore();
}
