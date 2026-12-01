// Blocky pseudo-3D voxel world props, trees, rocks, campfire, walls, shelter, foliage decals, ground tiles & HUD icons.
// Consistent cubic 3-face shading (lit top face, mid front face, darker side face, 1-cell outline) matching the voxel characters.
import {
  createGrid,
  fillRect,
  setCell,
  makeSprite,
  makeSpriteFromGrid,
} from './pixelart.js';
import { mulberry32 } from './rng.js';

// Shared pseudo-3D voxel cube painter: lit top bevel, textured front face, darker right/side face, underside lip.
function drawVoxelBlock(g, x, y, w, h, ramp, rng = null, opts = {}) {
  const ix = Math.round(x);
  const iy = Math.round(y);
  const iw = Math.round(w);
  const ih = Math.round(h);
  if (iw <= 0 || ih <= 0) return;
  const [hi, base, shade, deep] = ramp;
  const topH = opts.topH ?? Math.min(4, Math.max(1, Math.floor(ih * 0.22)));
  const sideW = opts.sideW ?? Math.min(5, Math.max(1, Math.floor(iw * 0.22)));
  const botH = opts.botH ?? (ih >= 8 ? 2 : 1);

  fillRect(g, ix, iy, iw, ih, base);
  // Crisp pixel texture grain on front face
  if (rng && opts.grain !== false) {
    const count = Math.floor((iw * ih) * 0.08);
    for (let i = 0; i < count; i++) {
      const gx = ix + Math.floor(rng() * Math.max(1, iw - sideW));
      const gy = iy + topH + Math.floor(rng() * Math.max(1, ih - topH - botH));
      setCell(g, gx, gy, rng() < 0.45 ? hi : shade);
    }
  }
  // Darker side face on right (matching top-left key light!)
  fillRect(g, ix + iw - sideW, iy, sideW, ih, shade);
  if (deep) fillRect(g, ix + iw - 1, iy + topH, 1, Math.max(1, ih - topH), deep);
  // Lit top bevel face
  fillRect(g, ix, iy, iw, topH, hi);
  if (sideW >= 2) fillRect(g, ix + iw - Math.max(1, sideW - 1), iy, Math.max(1, sideW - 1), topH, base);
  // Bottom shadow overhang
  if (botH > 0 && deep) fillRect(g, ix, iy + ih - botH, iw, botH, deep);
}

// Blocky Voxel Autumn Oak: stacked cubic golden-amber leaf blocks over a 3-face square bark trunk!
export function makeOak(seed, w = 94, h = 116) {
  const rng = mulberry32(seed);
  const g = createGrid(w, h);
  const cx = Math.round(w / 2);

  // Square blocky trunk with root buttress cubes + moss tufts
  drawVoxelBlock(g, cx - 7, Math.floor(h * 0.42), 14, h - Math.floor(h * 0.42) - 3, ['d', 'D', 'C', 't'], rng, { topH: 2, sideW: 4, botH: 1 });
  drawVoxelBlock(g, cx - 12, h - 10, 7, 7, ['d', 'D', 'C', 't'], rng, { topH: 2, sideW: 2, botH: 1 });
  drawVoxelBlock(g, cx + 6, h - 9, 7, 6, ['D', 'C', 't', 't'], rng, { topH: 1, sideW: 2, botH: 1 });
  // Moss pixels on damp left base
  fillRect(g, cx - 10, h - 10, 4, 2, '6');
  fillRect(g, cx - 9, h - 11, 2, 1, '8');

  // Stacked cubic autumn foliage blocks (back-to-front, bottom-right first → top-left sunlit crown last!)
  const tones = ['L', 'F', 'E', ')'];
  const blocks = [
    [cx + 6, Math.round(h * 0.25), 32, 26],
    [cx - 38, Math.round(h * 0.26), 34, 26],
    [cx - 28, Math.round(h * 0.14), 56, 30],
    [cx - 18, Math.round(h * 0.05), 38, 22],
    [cx - 32, Math.round(h * 0.34), 26, 20],
    [cx + 8, Math.round(h * 0.36), 24, 18],
  ];
  for (const [bx, by, bw, bh] of blocks) {
    const jx = Math.round((rng() - 0.5) * 4);
    const jy = Math.round((rng() - 0.5) * 3);
    drawVoxelBlock(g, bx + jx, by + jy, bw, bh, tones, rng, { topH: 4, sideW: 6, botH: 3 });
  }
  return makeSpriteFromGrid(g);
}

// Blocky Voxel Conifer Pine: stepped tiered cubic evergreen blocks with bright sunlit tops & deep teal undersides!
export function makePine(seed, w = 70, h = 132) {
  const rng = mulberry32(seed);
  const g = createGrid(w, h);
  const cx = Math.floor(w / 2);

  // Square blocky timber trunk
  drawVoxelBlock(g, cx - 5, h - 28, 10, 25, ['d', 'D', 'C', 't'], rng, { topH: 1, sideW: 3, botH: 1 });

  // 6 stepped cubic conifer tiers from wide base up to sharp spire cube
  const tones = ['V', 'T', 'J', ','];
  const tiers = [
    [54, 20, h - 42],
    [46, 20, h - 60],
    [38, 19, h - 77],
    [30, 18, h - 93],
    [20, 16, h - 108],
    [10, 14, h - 121],
  ];
  for (const [tw, th, ty] of tiers) {
    const jw = Math.round((rng() - 0.5) * 4);
    const bw = Math.max(8, tw + jw);
    drawVoxelBlock(g, cx - Math.floor(bw / 2), ty, bw, th, tones, rng, { topH: 3, sideW: Math.max(3, Math.floor(bw * 0.24)), botH: 3 });
  }
  return makeSpriteFromGrid(g);
}

// Blocky Voxel Granite Boulder (3 stacked cubic stone block variants with sunlit tops, cracks & moss!).
export function makeRock(seed) {
  const rng = mulberry32(seed);
  const g = createGrid(40, 26);
  const ramp = ['3', '1', '2', '|'];
  const s = seed % 3;
  // Base heavy stone slab cube
  drawVoxelBlock(g, 3, 10, 34, 14, ramp, rng, { topH: 3, sideW: 7, botH: 2 });
  // Upper stepped boulder cubes (varied per seed!)
  if (s === 0) {
    drawVoxelBlock(g, 7, 4, 20, 11, ramp, rng, { topH: 3, sideW: 5, botH: 1 });
    drawVoxelBlock(g, 21, 7, 13, 9, ramp, rng, { topH: 2, sideW: 4, botH: 1 });
  } else if (s === 1) {
    drawVoxelBlock(g, 11, 3, 22, 12, ramp, rng, { topH: 3, sideW: 6, botH: 1 });
    drawVoxelBlock(g, 4, 7, 11, 9, ramp, rng, { topH: 2, sideW: 3, botH: 1 });
  } else {
    drawVoxelBlock(g, 6, 5, 16, 10, ramp, rng, { topH: 3, sideW: 4, botH: 1 });
    drawVoxelBlock(g, 18, 3, 15, 12, ramp, rng, { topH: 3, sideW: 4, botH: 1 });
  }
  // Mossy voxel pixels perched on top-left corner
  fillRect(g, 7, 4 + (s === 1 ? 3 : 0), 6, 2, '6');
  fillRect(g, 8, 4 + (s === 1 ? 3 : 0), 3, 1, '8');
  return makeSpriteFromGrid(g);
}

// Blocky Voxel Berry Bush (stacked lush leaf cubes + bright glossy berry cubes!)
function makeBush(seed = 71) {
  const rng = mulberry32(seed);
  const g = createGrid(38, 24);
  const tones = ['8', '6', '7', ','];
  drawVoxelBlock(g, 3, 9, 18, 13, tones, rng, { topH: 3, sideW: 4, botH: 2 });
  drawVoxelBlock(g, 17, 10, 18, 12, tones, rng, { topH: 3, sideW: 4, botH: 2 });
  drawVoxelBlock(g, 9, 3, 20, 14, tones, rng, { topH: 3, sideW: 5, botH: 2 });
  const berries = [[8, 11], [15, 15], [18, 7], [26, 12], [22, 16], [12, 6]];
  for (const [bx, by] of berries) {
    fillRect(g, bx, by, 3, 3, '4');
    setCell(g, bx, by, '5');
    setCell(g, bx + 2, by + 2, '[');
  }
  return makeSpriteFromGrid(g);
}

// Blocky Voxel Toadstool Mushroom Cluster
function makeMushroom() {
  const g = createGrid(24, 20);
  drawVoxelBlock(g, 8, 10, 8, 8, ['0', '0', '@', '$'], null, { topH: 1, sideW: 2, botH: 1, grain: false });
  drawVoxelBlock(g, 3, 4, 18, 7, ['5', '9', 'R', '['], null, { topH: 2, sideW: 4, botH: 1, grain: false });
  fillRect(g, 6, 5, 3, 2, '0');
  fillRect(g, 13, 6, 3, 2, '0');
  // Small companion cube mushroom
  drawVoxelBlock(g, 16, 13, 6, 5, ['0', '0', '@', '$'], null, { topH: 1, sideW: 1, botH: 1, grain: false });
  drawVoxelBlock(g, 14, 10, 9, 4, ['5', '9', 'R', '['], null, { topH: 1, sideW: 2, botH: 1, grain: false });
  setCell(g, 16, 11, '0');
  return makeSpriteFromGrid(g);
}

// Blocky Forest Herb Sprig with bright sunlit blossoms
function makeHerb() {
  const g = createGrid(24, 22);
  drawVoxelBlock(g, 10, 10, 4, 10, ['8', '6', '7', ','], null, { topH: 1, sideW: 1, botH: 1, grain: false });
  drawVoxelBlock(g, 4, 9, 7, 5, ['8', '6', '7', ','], null, { topH: 1, sideW: 2, botH: 1, grain: false });
  drawVoxelBlock(g, 13, 9, 7, 5, ['8', '6', '7', ','], null, { topH: 1, sideW: 2, botH: 1, grain: false });
  drawVoxelBlock(g, 8, 5, 8, 5, ['8', '6', '7', ','], null, { topH: 2, sideW: 2, botH: 1, grain: false });
  fillRect(g, 10, 3, 4, 3, 'Y');
  fillRect(g, 11, 3, 2, 1, '*');
  fillRect(g, 5, 7, 2, 2, 'Y');
  fillRect(g, 17, 7, 2, 2, 'Y');
  return makeSpriteFromGrid(g);
}

// Blocky Voxel Campfire Stone Ring + Crossed Timber Blocks + Glowing Coal Bed
function makeFireBase(lit = true) {
  const g = createGrid(54, 22);
  // Chunky crossed timber log blocks
  drawVoxelBlock(g, 10, 9, 34, 6, ['+', '#', '%', 't'], null, { topH: 2, sideW: 4, botH: 1, grain: false });
  drawVoxelBlock(g, 16, 6, 22, 5, ['+', '#', '%', 't'], null, { topH: 1, sideW: 3, botH: 1, grain: false });
  if (lit) {
    fillRect(g, 15, 10, 24, 5, '&');
    fillRect(g, 18, 10, 18, 4, '!');
    fillRect(g, 22, 11, 10, 2, '?');
  } else {
    fillRect(g, 15, 10, 24, 5, '2');
    fillRect(g, 19, 11, 16, 3, '|');
  }
  // Ring of 6 blocky cobblestone cubes
  const stones = [3, 11, 19, 27, 35, 43];
  for (const sx of stones) {
    drawVoxelBlock(g, sx, 13, 8, 7, ['3', '1', '2', '|'], null, { topH: 2, sideW: 2, botH: 1, grain: false });
  }
  return makeSpriteFromGrid(g);
}

// 6-frame stepped voxel blazing flames + 3-frame low dying embers
function makeFireFlame(frame, lowFuel = false) {
  const w = lowFuel ? 28 : 38;
  const h = lowFuel ? 20 : 34;
  const g = createGrid(w, h);
  const cx = Math.floor(w / 2);
  const ph = (frame / 6) * Math.PI * 2;
  const sw1 = Math.round(Math.sin(ph) * (lowFuel ? 1 : 3));
  const sw2 = Math.round(Math.cos(ph * 1.5) * (lowFuel ? 1 : 2));

  if (lowFuel) {
    fillRect(g, cx - 8, h - 10, 16, 8, '&');
    fillRect(g, cx - 6 + sw1, h - 13, 12, 9, '!');
    fillRect(g, cx - 4, h - 9, 8, 6, '?');
    fillRect(g, cx - 2, h - 7, 4, 3, '*');
  } else {
    fillRect(g, cx - 13, h - 14, 26, 12, '&');
    fillRect(g, cx - 10 + sw1, h - 22, 10, 16, '&');
    fillRect(g, cx + sw2, h - 20, 10, 15, '&');
    fillRect(g, cx - 6 + sw1, h - 28, 12, 18, '!');
    fillRect(g, cx - 10, h - 15, 20, 11, '!');
    fillRect(g, cx - 6, h - 17, 12, 12, '?');
    fillRect(g, cx - 3 + sw2, h - 22, 6, 8, '?');
    fillRect(g, cx - 4, h - 10, 8, 6, '*');
    // Floating square voxel fire sparks
    fillRect(g, cx - 2 + sw1, 3 + (frame % 3), 3, 3, '!');
    fillRect(g, cx + 6 - sw2, 6 + ((frame + 2) % 3), 2, 2, '?');
  }
  return makeSpriteFromGrid(g, { outline: false });
}

// Tier 1 Blocky Voxel Wooden Palisade Wall (48x44)
function makeWoodWall() {
  const g = createGrid(48, 44);
  for (let i = 0; i < 5; i++) {
    const x0 = 3 + i * 8;
    const hOff = (i % 2) * 2;
    drawVoxelBlock(g, x0, 4 + hOff, 8, 37 - hOff, ['+', '#', '%', 't'], null, { topH: 3, sideW: 2, botH: 2, grain: false });
    fillRect(g, x0 + 2, 2 + hOff, 4, 2, '+'); // sharpened voxel tip
  }
  // Two chunky horizontal beam blocks with steel studs
  for (const by of [16, 30]) {
    drawVoxelBlock(g, 2, by, 44, 5, ['d', 't', 't', 'K'], null, { topH: 1, sideW: 3, botH: 1, grain: false });
    for (let i = 0; i < 5; i++) fillRect(g, 6 + i * 8, by + 1, 2, 2, '>');
  }
  return makeSpriteFromGrid(g);
}

// Tier 2 Blocky Voxel Stone-Reinforced Fort Wall (50x50): heavy interlocking cubic stone blocks + battlements + steel spikes!
function makeStoneWall() {
  const g = createGrid(50, 50);
  // Steel voxel spikes on battlements
  for (const sx of [7, 18, 30, 41]) {
    drawVoxelBlock(g, sx, 2, 3, 6, ['>', 'm', 'M', '|'], null, { topH: 2, sideW: 1, botH: 0, grain: false });
  }
  // Three chunky battlement merlon cubes
  for (const bx of [3, 19, 35]) {
    drawVoxelBlock(g, bx, 8, 12, 7, ['3', '1', '2', '|'], null, { topH: 2, sideW: 3, botH: 1, grain: false });
  }
  // Interlocking ashlar stone courses (each block has its own lit top & shaded right face!)
  for (let row = 0; row < 4; row++) {
    const y0 = 15 + row * 8;
    const shift = (row % 2) * 7;
    for (let bx = 3 - shift; bx < 47; bx += 14) {
      const xStart = Math.max(3, bx);
      const xEnd = Math.min(47, bx + 14);
      if (xEnd - xStart < 4) continue;
      drawVoxelBlock(g, xStart, y0, xEnd - xStart, 8, ['3', '1', '2', '|'], null, { topH: 2, sideW: 2, botH: 1, grain: false });
    }
  }
  // Iron reinforcement strap
  drawVoxelBlock(g, 3, 28, 44, 4, ['m', 'M', '|', 'K'], null, { topH: 1, sideW: 3, botH: 1, grain: false });
  for (let rx = 7; rx < 44; rx += 8) fillRect(g, rx, 29, 2, 2, '>');
  // Mossy voxel patch at base
  fillRect(g, 5, 42, 6, 3, '7');
  fillRect(g, 6, 41, 4, 2, '6');
  return makeSpriteFromGrid(g);
}

// Blocky Voxel Spike Trap (46x16)
function makeTrap() {
  const g = createGrid(46, 16);
  drawVoxelBlock(g, 2, 10, 42, 5, ['+', '#', '%', 't'], null, { topH: 1, sideW: 3, botH: 1, grain: false });
  for (let i = 0; i < 5; i++) {
    const sx = 6 + i * 8;
    drawVoxelBlock(g, sx - 1, 3, 4, 7, ['>', 'm', 'M', '|'], null, { topH: 2, sideW: 1, botH: 0, grain: false });
    fillRect(g, sx, 2, 2, 2, '>');
  }
  return makeSpriteFromGrid(g);
}

// Blocky Voxel Timber & Thatch Shelter (96x88): chunky 3-face posts, stepped voxel thatch roof, firewood cubes & glowing lantern!
function makeShelter() {
  const g = createGrid(96, 88);
  // Heavy square support posts + stone footing blocks
  drawVoxelBlock(g, 10, 26, 8, 56, ['+', '#', '%', 't'], null, { topH: 2, sideW: 3, botH: 1, grain: false });
  drawVoxelBlock(g, 68, 20, 8, 62, ['+', '#', '%', 't'], null, { topH: 2, sideW: 3, botH: 1, grain: false });
  drawVoxelBlock(g, 8, 80, 12, 5, ['3', '1', '2', '|'], null, { topH: 2, sideW: 2, botH: 1, grain: false });
  drawVoxelBlock(g, 66, 80, 12, 5, ['3', '1', '2', '|'], null, { topH: 2, sideW: 2, botH: 1, grain: false });
  // Crossbeam purlin
  drawVoxelBlock(g, 8, 25, 70, 5, ['+', '#', '%', 't'], null, { topH: 1, sideW: 3, botH: 1, grain: false });
  // Stacked cubic firewood pile under roof
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 4 - row; col++) {
      drawVoxelBlock(g, 20 + col * 5 + row * 2, 79 - row * 4, 5, 4, ['<', '+', '#', '%'], null, { topH: 1, sideW: 1, botH: 1, grain: false });
    }
  }
  // Hanging blocky iron-and-ember lantern
  fillRect(g, 58, 28, 2, 5, '|');
  drawVoxelBlock(g, 55, 33, 8, 8, ['M', 't', 'K', 'K'], null, { topH: 1, sideW: 1, botH: 1, grain: false });
  fillRect(g, 56, 34, 5, 5, '!');
  fillRect(g, 57, 35, 3, 3, '?');
  setCell(g, 58, 36, '*');

  // Stepped voxel thatched roof slabs (crisp stair-stepped pseudo-3D blocks climbing left → right!)
  for (let step = 0; step < 9; step++) {
    const rx = 2 + step * 10;
    const ry = 20 - step * 2;
    drawVoxelBlock(g, rx, ry, 13, 12, ['<', '@', '$', 'D'], null, { topH: 3, sideW: 2, botH: 2, grain: false });
  }
  return makeSpriteFromGrid(g);
}

// Ground tiles (32x32 cells at SPRITE_SCALE=1 → crisp 64x64 screen px tiles)
export function buildGroundTile(seed, variant = 'grass') {
  const rng = mulberry32(seed);
  const g = createGrid(32, 32);
  const isSub = variant === 'sub';
  const isPath = variant === 'path';
  const isMoss = variant === 'moss';

  for (let y = 0; y < 32; y++) {
    for (let x = 0; x < 32; x++) {
      if (isSub) {
        const r = rng();
        let ch = y % 7 === 0 && r < 0.35 ? 'C' : r < 0.06 ? '2' : r < 0.11 ? '1' : r < 0.22 ? 'd' : r < 0.55 ? 'C' : 'D';
        if (r < 0.025 && y > 6) ch = '|';
        setCell(g, x, y, ch);
        continue;
      }
      const turfDepth = isPath ? 4 : 7 + Math.round(Math.sin((x + seed) * 0.45) * 1.4);
      if (y === 0) {
        setCell(g, x, y, isPath ? 'd' : (x + seed) % 3 === 0 ? '8' : '6');
      } else if (y < turfDepth) {
        if (isPath) {
          const r = rng();
          setCell(g, x, y, r < 0.18 ? '+' : r < 0.35 ? '1' : r < 0.65 ? 'd' : 'D');
        } else {
          const r = rng();
          let ch = y < 3 ? (r < 0.38 ? '8' : '6') : (r < 0.35 ? '7' : '6');
          if (isMoss && y < 5 && r < 0.32) ch = '8';
          if (y >= 1 && y <= 4 && r < 0.085) ch = r < 0.04 ? 'L' : 'F';
          setCell(g, x, y, ch);
        }
      } else if (y === turfDepth) {
        setCell(g, x, y, (x + seed) % 2 === 0 ? '7' : 'C');
      } else {
        const r = rng();
        let ch = 'D';
        if (y < turfDepth + 4 && r < 0.42) ch = 'C';
        else if (r < 0.065) ch = '2';
        else if (r < 0.1) ch = '1';
        else if (r < 0.18) ch = 'd';
        else if (r < 0.46) ch = 'C';
        setCell(g, x, y, ch);
      }
    }
  }
  return makeSpriteFromGrid(g, { outline: false });
}

function makeGrassTuft(variant, sway) {
  const g = createGrid(12, 9);
  const blades = variant === 0 ? [[3, 5], [6, 7], [9, 4]] : [[2, 4], [5, 6], [8, 7], [10, 4]];
  for (const [bx, bh] of blades) {
    for (let i = 0; i < bh; i++) {
      const lean = Math.round((i / bh) * sway);
      setCell(g, bx + lean, 8 - i, i > bh - 3 ? '8' : i === 0 ? '7' : '6');
    }
  }
  return makeSpriteFromGrid(g, { outline: false });
}

function makeWildflower(colorChar, sway = 0) {
  const g = createGrid(10, 10);
  for (let i = 0; i < 6; i++) setCell(g, 5 + Math.round((i / 6) * sway), 9 - i, i < 2 ? '7' : '6');
  setCell(g, 3, 7, '6');
  setCell(g, 7, 7, '8');
  const fx = 5 + sway;
  fillRect(g, fx - 1, 2, 3, 3, colorChar);
  setCell(g, fx, 3, '*');
  return makeSpriteFromGrid(g, { outline: false });
}

function makeStump() {
  const g = createGrid(22, 13);
  drawVoxelBlock(g, 4, 3, 14, 9, ['+', 'd', 'D', 'C'], null, { topH: 2, sideW: 4, botH: 1, grain: false });
  fillRect(g, 6, 3, 8, 2, '<');
  fillRect(g, 4, 8, 4, 3, '7');
  fillRect(g, 5, 7, 2, 2, '6');
  return makeSpriteFromGrid(g);
}

function makePebbles() {
  const g = createGrid(14, 6);
  fillRect(g, 2, 3, 4, 2, '1');
  setCell(g, 2, 3, '3');
  fillRect(g, 8, 2, 4, 3, '2');
  fillRect(g, 8, 2, 2, 1, '1');
  return makeSpriteFromGrid(g, { outline: false });
}

export function propFrames() {
  return {
    oaks: [
      makeOak(11, 94, 116),
      makeOak(23, 86, 108),
      makeOak(37, 98, 120),
      makeOak(53, 90, 112),
    ],
    pines: [
      makePine(5, 70, 132),
      makePine(9, 62, 122),
      makePine(17, 74, 138),
      makePine(31, 66, 126),
    ],
    rocks: [makeRock(71), makeRock(83), makeRock(97)],
    rock: makeRock(71),
    bush: makeBush(71),
    mushroom: makeMushroom(),
    herb: makeHerb(),
    fireBase: makeFireBase(true),
    fireBaseOut: makeFireBase(false),
    flames: [0, 1, 2, 3, 4, 5].map((f) => makeFireFlame(f, false)),
    flamesLow: [0, 2, 4].map((f) => makeFireFlame(f, true)),
    wall: makeWoodWall(),
    wallStone: makeStoneWall(),
    trap: makeTrap(),
    shelter: makeShelter(),
    groundTop: [
      buildGroundTile(101, 'grass'),
      buildGroundTile(202, 'grass'),
      buildGroundTile(303, 'moss'),
      buildGroundTile(404, 'path'),
    ],
    groundSub: [buildGroundTile(505, 'sub'), buildGroundTile(606, 'sub'), buildGroundTile(707, 'sub')],
    grassTufts: [
      [makeGrassTuft(0, 0), makeGrassTuft(0, 1), makeGrassTuft(0, -1)],
      [makeGrassTuft(1, 0), makeGrassTuft(1, 1), makeGrassTuft(1, -1)],
    ],
    flowers: [
      [makeWildflower('Y', 0), makeWildflower('Y', 1)],
      [makeWildflower('5', 0), makeWildflower('5', 1)],
      [makeWildflower('j', 0), makeWildflower('j', 1)],
    ],
    stump: makeStump(),
    pebbles: makePebbles(),
  };
}

// Crisp 12x12 pixel HUD & inventory icons (baked at scale 1, upscaled integer 3x for DOM).
const ICONS = {
  wood: [
    '............',
    '...+++++++d.',
    '..+#######dd',
    '.+#######d+d',
    '.d%%%%%%%d%d',
    '+++++++d+d..',
    '#######dd...',
    '#######d+d..',
    '%%%%%%%d%d..',
  ],
  stone: [
    '....33311...',
    '..33311112..',
    '.3311111122.',
    '.3111221122.',
    '311111112222',
    '111111122222',
    '.2222222222.',
  ],
  berries: [
    '......66....',
    '.....6.6....',
    '....6...6...',
    '..454..454..',
    '.44444.4444.',
    '.44444.4444.',
    '..444.454...',
    '....44444...',
    '....44444...',
    '.....444....',
  ],
  meat: [
    '........000.',
    '.......00000',
    '..^^^^.00000',
    '.^5^^^^.000.',
    '^5^^^^^^0...',
    '^^^^^^^^^...',
    '^^^^^^^^^...',
    '.^^^^^^^....',
    '..^^^^^.....',
  ],
  torch: [
    '...&....',
    '..&?&...',
    '.&!*!&..',
    '.&!?!&..',
    '..&!&...',
    '..ddd...',
    '...d....',
    '...d....',
    '...D....',
    '...D....',
  ],
  mushroom: [
    '...9999...',
    '..9909999.',
    '.99999909.',
    '9909999999',
    '9999999099',
    '...0000...',
    '...0000...',
    '..000000..',
  ],
  herb: [
    '.8....8...',
    '.88..88.8.',
    '..8868.88.',
    '8..886688.',
    '88.6866...',
    '.88866....',
    '...66.....',
    '...66.....',
  ],
  heart: [
    '.444..444.',
    '4554444544',
    '4554444444',
    '4444444444',
    '.44444444.',
    '..444444..',
    '...4444...',
    '....44....',
  ],
  drumstick: [
    '......000',
    '.....0000',
    '..ddd.00.',
    '.d+dddD..',
    'd+dddddD.',
    'dddddddD.',
    'dddddDD..',
    '.dDDDD...',
  ],
  flame: [
    '....&....',
    '...&!&...',
    '..&!?!&..',
    '.&!?*?!&.',
    '.&!**?!&.',
    '..&!??!&.',
    '...&!!&..',
  ],
  fire: [
    '....&.....',
    '...&!&.&..',
    '..&!?!&!&.',
    '..&!**?!&.',
    '.&!?**?!&.',
    '..&!??!&..',
    '13dD#dD31.',
    '1%%%%%%%21',
  ],
  stoke: [
    '...&...&..',
    '..&?&.&!&.',
    '..&*?!??&.',
    '...&!!?&..',
    '+++++++d..',
    '#######dd.',
    '%%%%%%%d%d',
  ],
  wall: [
    '+..+..+..+',
    '#%.#%.#%.#%',
    '#%.#%.#%.#%',
    'tttttttttt',
    '#%.#%.#%.#%',
    '#%.#%.#%.#%',
    'tttttttttt',
    '#%.#%.#%.#%',
  ],
  wallStone: [
    '33..33..33',
    '12..12..12',
    '3331|33312',
    '1112|11122',
    '|||||111||',
    '331|3331|2',
    '112|1112|2',
  ],
  trap: [
    '=..=..=..=',
    '=..=..=..=',
    'M=.M=.M=.M=',
    '+#########',
    '%%%%%%%%%%',
  ],
  shelter: [
    '......@@..',
    '....@@$@@.',
    '..@@$@@$@@',
    '@@$@@$@@$@',
    '$$$$$$$$$$',
    '.#%....#%.',
    '.#%....#%.',
    '.#%....#%.',
  ],
  axe: [
    '....>mm.',
    '...>>mMm',
    '..ddYmM.',
    '..d.YM..',
    '.d......',
    '.d......',
    'd.......',
    'D.......',
  ],
  spear: [
    '.......>>',
    '......>Mm',
    '.....dmm.',
    '....d....',
    '...d.....',
    '..d......',
    '.d.......',
    'D........',
  ],
  bandage: [
    '..$$$$$$..',
    '.$@@@@@@$.',
    '$@@@99@@@$',
    '$@@9999@@$',
    '$@@@99@@@$',
    '.$@@@@@@$.',
    '..$$$$$$..',
  ],
  sun: [
    '...?..?...',
    '.?.????.?.',
    '..??**??..',
    '?????*????',
    '.??????**.',
    '..??????..',
    '.?.????.?.',
    '...?..?...',
  ],
  moon: [
    '...iii...',
    '..iiI....',
    '.iiI.....',
    '.iiI.....',
    '.iiiI....',
    '..iiiiI..',
    '...iiii..',
  ],
  rain: [
    '...333....',
    '.3333333..',
    '333333333.',
    '.2222222..',
    '.v..v..v..',
    'v..v..v...',
  ],
  star: [
    '....?....',
    '...???...',
    '???????**',
    '.???????.',
    '..?????..',
    '.???.???.',
    '.??...??.',
  ],
  wolf: [
    '.a......a.',
    '.aa....aa.',
    '.aaaaaaaa.',
    'aaQaaaaQaa',
    'aaaaaaaaaa',
    '.aaacccaa.',
    '..accKca..',
    '...cccc...',
  ],
  paw: [
    '.u..u..u.',
    'uu.uu.uu.',
    '.........',
    '..uuuuu..',
    '.uuuuuuu.',
    '.uuuuuuu.',
    '..uuuuu..',
  ],
};

export function iconFrames() {
  const out = {};
  for (const [k, rows] of Object.entries(ICONS)) out[k] = makeSprite(rows, { scale: 1 });
  return out;
}
