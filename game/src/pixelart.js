// Crisp pixel-art baking engine: palette matrices & procedural masks → outlined, shaded offscreen canvases
// (+ white flash, emissive glow, left/right fire rim-light, and cast-shadow silhouette layers).
import { PALETTE, EMISSIVE, RAMPS } from './config.js';
import { mulberry32 } from './rng.js';

// 1 matrix cell = 1 world pixel = 2x2 screen pixels at cam.zoom=2 (4x finer detail than v5.0, zero blur!).
export const SPRITE_SCALE = 1;
const RIM_COLOR = '#ffb852';

export function createGrid(w, h) {
  return { w, h, c: new Array(w * h).fill('.') };
}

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
  x |= 0;
  y |= 0;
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

// Seeded symmetric procedural sprite mask generator (concept from pixel-sprite-generator, MIT).
// Mask cell kinds: -1 border/dark, 0 empty, 1 random body/empty, 2 solid body/detail.
export function generateProceduralMask(halfMask, seed, bodyChar, detailChar = null) {
  const rng = mulberry32(seed);
  const halfW = halfMask[0].length;
  const h = halfMask.length;
  const w = halfW * 2;
  const g = createGrid(w + 2, h + 2);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < halfW; x++) {
      const kind = halfMask[y][x];
      let ch = '.';
      if (kind === 2) ch = detailChar && rng() < 0.26 ? detailChar : bodyChar;
      else if (kind === 1) ch = rng() < 0.58 ? bodyChar : '.';
      else if (kind === -1) ch = 'K';
      if (ch !== '.') {
        setCell(g, x + 1, y + 1, ch);
        setCell(g, w - x, y + 1, ch);
      }
    }
  }
  return g;
}

const opaque = (ch) => ch !== '.';

// Top-left key light shading along hue-shifted RAMPS.
export function autoShade(g) {
  const src = g.c.slice();
  const at = (x, y) => (x < 0 || y < 0 || x >= g.w || y >= g.h ? '.' : src[y * g.w + x]);
  for (let y = 0; y < g.h; y++) {
    for (let x = 0; x < g.w; x++) {
      const ch = src[y * g.w + x];
      const ramp = RAMPS[ch];
      if (!ramp) continue;
      const up = at(x, y - 1);
      const left = at(x - 1, y);
      const down = at(x, y + 1);
      const right = at(x + 1, y);
      if (!opaque(up) || !opaque(left) || !opaque(at(x - 1, y - 1))) g.c[y * g.w + x] = ramp[0];
      else if (!opaque(down) || !opaque(right) || !opaque(at(x + 1, y + 2))) g.c[y * g.w + x] = ramp[1];
    }
  }
  return g;
}

// 1-cell dark outline around every silhouette (4-neighbour crisp corners).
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

// Bake grid into offscreen canvases: colour, white hit-flash, directional fire rim-light, emissive glow, and dark shadow silhouette.
export function bakeGrid(g, scale = SPRITE_SCALE) {
  const W = g.w * scale;
  const H = g.h * scale;
  const [img, ic] = makeCanvas(W, H);
  const [flash, fc] = makeCanvas(W, H);
  const [rimL, lc] = makeCanvas(W, H);
  const [rimR, rc] = makeCanvas(W, H);
  const [shadow, sc] = makeCanvas(W, H);
  let glow = null;
  let gc = null;
  fc.fillStyle = '#ffffff';
  lc.fillStyle = RIM_COLOR;
  rc.fillStyle = RIM_COLOR;
  sc.fillStyle = '#0d0914';
  for (let y = 0; y < g.h; y++) {
    for (let x = 0; x < g.w; x++) {
      const ch = g.c[y * g.w + x];
      if (!opaque(ch)) continue;
      const col = PALETTE[ch];
      if (!col) continue;
      const px = x * scale;
      const py = y * scale;
      ic.fillStyle = col;
      ic.fillRect(px, py, scale, scale);
      fc.fillRect(px, py, scale, scale);
      sc.fillRect(px, py, scale, scale);
      if (EMISSIVE.has(ch)) {
        if (!glow) [glow, gc] = makeCanvas(W, H);
        gc.fillStyle = col;
        gc.fillRect(px, py, scale, scale);
      }
      const up = cellAt(g, x, y - 1);
      if (!opaque(cellAt(g, x + 1, y)) || (!opaque(up) && !opaque(cellAt(g, x + 1, y - 1)))) {
        rc.fillRect(px, py, scale, scale);
      }
      if (!opaque(cellAt(g, x - 1, y)) || (!opaque(up) && !opaque(cellAt(g, x - 1, y - 1)))) {
        lc.fillRect(px, py, scale, scale);
      }
    }
  }
  return { img, flash, glow, rimL, rimR, shadow, w: W, h: H };
}

export function makeSprite(rows, opts = {}) {
  let g = gridFromRows(rows);
  if (opts.remap) g = remapGrid(g, opts.remap);
  if (opts.shade) autoShade(g);
  if (opts.outline !== false) addOutline(g);
  return bakeGrid(g, opts.scale || SPRITE_SCALE);
}

export function makeSpriteFromGrid(g, opts = {}) {
  const out = cloneGrid(g);
  if (opts.shade) autoShade(out);
  if (opts.outline !== false) addOutline(out);
  return bakeGrid(out, opts.scale || SPRITE_SCALE);
}

// Stamp a baked sprite layer at integer world coordinates (never sub-pixel: stays crisp).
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

export function spriteDataUrl(spr, scale = 1) {
  const [cv, cx] = makeCanvas(spr.w * scale, spr.h * scale);
  cx.drawImage(spr.img, 0, 0, spr.w * scale, spr.h * scale);
  return cv.toDataURL('image/png');
}
