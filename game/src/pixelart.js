// Pixel-art baking engine: palette-char matrices → outlined, shaded sprite canvases (+ flash, glow, rim masks).
// Every sprite in the game goes through here, so all art shares one pixel density
// (1 matrix cell = SPRITE_SCALE world units = SPRITE_SCALE*zoom screen pixels).
import { PALETTE, EMISSIVE, RAMPS } from './config.js';

export const SPRITE_SCALE = 2;
const RIM_COLOR = '#ffb04a';

// A grid is { w, h, c: Array<char> } with '.' meaning transparent.
export function createGrid(w, h) {
  return { w, h, c: new Array(w * h).fill('.') };
}

// Rows of palette chars → grid, padded by a 1-cell transparent margin so the
// auto outline always fits around the silhouette.
export function gridFromRows(rows) {
  const w = Math.max(...rows.map((r) => r.length)) + 2;
  const h = rows.length + 2;
  const g = createGrid(w, h);
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) g.c[(y + 1) * w + x + 1] = row[x];
  });
  return g;
}

export function cellAt(g, x, y) {
  if (x < 0 || y < 0 || x >= g.w || y >= g.h) return '.';
  return g.c[y * g.w + x];
}
export function setCell(g, x, y, ch) {
  x |= 0; y |= 0;
  if (x < 0 || y < 0 || x >= g.w || y >= g.h) return;
  g.c[y * g.w + x] = ch;
}
export function fillRect(g, x, y, w, h, ch) {
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) setCell(g, x + i, y + j, ch);
}
export function fillEllipse(g, cx, cy, rx, ry, ch, rng = null, rough = 0) {
  for (let y = Math.floor(cy - ry - 1); y <= Math.ceil(cy + ry + 1); y++) {
    for (let x = Math.floor(cx - rx - 1); x <= Math.ceil(cx + rx + 1); x++) {
      const dx = (x + 0.5 - cx) / rx;
      const dy = (y + 0.5 - cy) / ry;
      const jitter = rng ? (rng() - 0.5) * rough : 0;
      if (dx * dx + dy * dy <= 1 + jitter) setCell(g, x, y, ch);
    }
  }
}
export function cloneGrid(g) {
  return { w: g.w, h: g.h, c: g.c.slice() };
}
// Copy one grid onto another at an offset (transparent cells skipped).
export function stampGrid(dst, src, ox, oy) {
  for (let y = 0; y < src.h; y++) {
    for (let x = 0; x < src.w; x++) {
      const ch = src.c[y * src.w + x];
      if (ch !== '.') setCell(dst, ox + x, oy + y, ch);
    }
  }
}
export function remapGrid(g, map) {
  const out = cloneGrid(g);
  out.c = out.c.map((ch) => (map[ch] !== undefined ? map[ch] : ch));
  return out;
}

const opaque = (ch) => ch !== '.';

// Top-left key light for procedural props: edges facing up/left take the
// light tone, edges facing down/right the shade tone (RAMPS in config.js).
export function autoShade(g) {
  const src = g.c.slice();
  const at = (x, y) => (x < 0 || y < 0 || x >= g.w || y >= g.h ? '.' : src[y * g.w + x]);
  for (let y = 0; y < g.h; y++) {
    for (let x = 0; x < g.w; x++) {
      const ch = src[y * g.w + x];
      const ramp = RAMPS[ch];
      if (!ramp) continue;
      const up = at(x, y - 1), left = at(x - 1, y), down = at(x, y + 1), right = at(x + 1, y);
      if (!opaque(up) || !opaque(left) || !opaque(at(x - 1, y - 1))) g.c[y * g.w + x] = ramp[0];
      else if (!opaque(down) || !opaque(right) || !opaque(at(x + 1, y + 2))) g.c[y * g.w + x] = ramp[1];
    }
  }
  return g;
}

// 1-cell dark outline around every silhouette (4-neighbour, crisp corners).
export function addOutline(g, ch = 'K') {
  const src = g.c.slice();
  const at = (x, y) => (x < 0 || y < 0 || x >= g.w || y >= g.h ? '.' : src[y * g.w + x]);
  for (let y = 0; y < g.h; y++) {
    for (let x = 0; x < g.w; x++) {
      if (opaque(src[y * g.w + x])) continue;
      if (opaque(at(x - 1, y)) || opaque(at(x + 1, y)) || opaque(at(x, y - 1)) || opaque(at(x, y + 1))) {
        g.c[y * g.w + x] = ch;
      }
    }
  }
  return g;
}

function makeCanvas(w, h) {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const cx = cv.getContext('2d');
  cx.imageSmoothingEnabled = false;
  return [cv, cx];
}

// Grid → sprite: the colour image plus a white flash silhouette, an emissive
// (glow) layer for eyes and flames, and left/right rim-light masks.
export function bakeGrid(g, scale = SPRITE_SCALE) {
  const W = g.w * scale;
  const H = g.h * scale;
  const [img, ic] = makeCanvas(W, H);
  const [flash, fc] = makeCanvas(W, H);
  const [rimL, lc] = makeCanvas(W, H);
  const [rimR, rc] = makeCanvas(W, H);
  let glow = null;
  let gc = null;
  fc.fillStyle = '#ffffff';
  lc.fillStyle = RIM_COLOR;
  rc.fillStyle = RIM_COLOR;
  for (let y = 0; y < g.h; y++) {
    for (let x = 0; x < g.w; x++) {
      const ch = g.c[y * g.w + x];
      if (!opaque(ch)) continue;
      const col = PALETTE[ch];
      if (!col) continue;
      ic.fillStyle = col;
      ic.fillRect(x * scale, y * scale, scale, scale);
      fc.fillRect(x * scale, y * scale, scale, scale);
      if (EMISSIVE.has(ch)) {
        if (!glow) [glow, gc] = makeCanvas(W, H);
        gc.fillStyle = col;
        gc.fillRect(x * scale, y * scale, scale, scale);
      }
      const up = cellAt(g, x, y - 1);
      if (!opaque(cellAt(g, x + 1, y)) || (!opaque(up) && !opaque(cellAt(g, x + 1, y - 1)))) rc.fillRect(x * scale, y * scale, scale, scale);
      if (!opaque(cellAt(g, x - 1, y)) || (!opaque(up) && !opaque(cellAt(g, x - 1, y - 1)))) lc.fillRect(x * scale, y * scale, scale, scale);
    }
  }
  return { img, flash, glow, rimL, rimR, w: W, h: H };
}

// The usual pipeline for hand-drawn matrices: pad → outline → bake.
export function makeSprite(rows, opts = {}) {
  let g = gridFromRows(rows);
  if (opts.remap) g = remapGrid(g, opts.remap);
  if (opts.shade) autoShade(g);
  if (opts.outline !== false) addOutline(g);
  return bakeGrid(g, opts.scale || SPRITE_SCALE);
}

// Same pipeline for procedurally painted grids.
export function makeSpriteFromGrid(g, opts = {}) {
  const out = cloneGrid(g);
  if (opts.shade) autoShade(out);
  if (opts.outline !== false) addOutline(out);
  return bakeGrid(out, opts.scale || SPRITE_SCALE);
}

// Stamp a sprite layer at whole-pixel coordinates (never sub-pixel: stays crisp).
// layer: 'img' | 'flash' | 'glow' | 'rimL' | 'rimR'.
export function drawSprite(ctx, spr, x, y, flip = false, layer = 'img', alpha = 1) {
  const src = spr[layer];
  if (!src) return;
  const ix = Math.round(x);
  const iy = Math.round(y);
  if (alpha !== 1) ctx.globalAlpha = alpha;
  if (flip) {
    ctx.save();
    ctx.translate(ix + spr.w, iy);
    ctx.scale(-1, 1);
    ctx.drawImage(src, 0, 0);
    ctx.restore();
  } else {
    ctx.drawImage(src, ix, iy);
  }
  if (alpha !== 1) ctx.globalAlpha = 1;
}

// Sprite → data: URI (used by DOM overlays so screens share the world's art).
export function spriteDataUrl(spr, scale = 1) {
  const [cv, cx] = makeCanvas(spr.w * scale, spr.h * scale);
  cx.drawImage(spr.img, 0, 0, spr.w * scale, spr.h * scale);
  return cv.toDataURL('image/png');
}
