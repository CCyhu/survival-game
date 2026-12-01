// Emberwood Survival — code-drawn pixel art. One clear job: sprites.
// Method (game-assets + codeart2d): every sprite is a palette-index matrix,
// rendered once to an offscreen canvas and stamped at runtime. No external
// images, no network. Index 0 is transparent; chars 0-9 then a-z map to
// palette indices 0-35. Silhouette first, 2px selective outline, eyes tell
// the story, light from top-left, near/far legs in clear value contrast.
import { PALETTE } from './config.js';

const charIndex = (ch) => (ch >= '0' && ch <= '9' ? ch.charCodeAt(0) - 48 : ch.charCodeAt(0) - 87);

const cache = new Map();

// Bake a matrix of palette-index strings into an offscreen canvas.
// remap: {fromChar: toChar} for palette variants (e.g. prowler = darker wolf).
export function bakeSprite(key, rows, scale = 3, remap = null) {
  const hit = cache.get(key);
  if (hit) return hit;
  const w = Math.max(...rows.map((r) => r.length));
  const h = rows.length;
  const cv = document.createElement('canvas');
  cv.width = w * scale;
  cv.height = h * scale;
  const ctx = cv.getContext('2d');
  for (let y = 0; y < h; y++) {
    const row = rows[y].padEnd(w, '0');
    for (let x = 0; x < w; x++) {
      let ch = row[x];
      // '.' and '0' are transparent: never paint them. ('.' maps to an
      // out-of-range index; painting it would reuse the previous fillStyle
      // and fill the cell with a stale colour.)
      if (ch === '.' || ch === '0') continue;
      if (remap && remap[ch]) ch = remap[ch];
      const idx = charIndex(ch);
      if (idx <= 0 || idx >= PALETTE.length) continue;
      ctx.fillStyle = PALETTE[idx];
      ctx.fillRect(x * scale, y * scale, scale, scale);
    }
  }
  cache.set(key, cv);
  return cv;
}

// White silhouette of the same matrix, for hit/hurt flashes.
export function bakeFlash(key, rows, scale = 3) {
  const hit = cache.get(key);
  if (hit) return hit;
  const w = Math.max(...rows.map((r) => r.length));
  const h = rows.length;
  const cv = document.createElement('canvas');
  cv.width = w * scale;
  cv.height = h * scale;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#ffffff';
  for (let y = 0; y < h; y++) {
    const row = rows[y].padEnd(w, '0');
    for (let x = 0; x < w; x++) {
      // Same transparency rule as bakeSprite: '.' and '0' stay unpainted.
      if (row[x] !== '0' && row[x] !== '.') ctx.fillRect(x * scale, y * scale, scale, scale);
    }
  }
  cache.set(key, cv);
  return cv;
}

export function drawSprite(ctx, img, x, y, flip = false, alpha = 1) {
  ctx.save();
  ctx.globalAlpha = alpha;
  if (flip) {
    ctx.translate(x + img.width, y);
    ctx.scale(-1, 1);
    ctx.drawImage(img, 0, 0);
  } else {
    ctx.drawImage(img, x, y);
  }
  ctx.restore();
}

// ---------------------------------------------------------------------------
// Survivor — 16x20, facing right. Head + torso shared, legs swapped per frame.
// Face: skin with one dark eye; hair dark brown; green-brown jacket; backpack
// drawn behind on the left; boots dark. Axe is a separate prop sprite.
// ---------------------------------------------------------------------------
const SURVIVOR_TOP = [
  '....111111......',
  '...1999999911...',
  '..1999999999911.',
  '..1995555559911.',
  '..1955555551911.',
  '..1955555555911.',
  '...1555555111...',
  '..111666666111..',
  '.11166666666611.',
  '.11666666666611.',
  '.11666777766611.',
  '..1666666666611..',
];
const LEGS_STAND = [
  '..11aaaaaaaa11..',
  '..1aaa1..1aaa1..',
  '..1aaa1..1aaa1..',
  '..1aaa1..1aaa1..',
  '..1aaa1..1aaa1..',
  '..1bbb1..1bbb1..',
  '.1bbbb1..1bbbb1.',
  '.111111..111111.',
];
const LEGS_WALK_A = [
  '..11aaaaaaaa11..',
  '.1aaa1....1aaa1.',
  '.1aaa1....1aaa1.',
  '..1aaa1..1aaa1..',
  '..1aaa1..1aaa1..',
  '.1bbb1....1bbb1.',
  '1bbbb1....1bbbb1',
  '111111....111111',
];
const LEGS_WALK_B = [
  '..11aaaaaaaa11..',
  '..1aaa1..1aaa1..',
  '..1aaa1..1aaa1..',
  '...1aaa11aaa1...',
  '...1aaa11aaa1...',
  '...1bbb11bbb1...',
  '..1bbbb11bbbb1..',
  '..111111111111..',
];
const BACKPACK = [
  '.1111.',
  '177771',
  '177771',
  '177771',
  '177771',
  '166661',
  '166661',
  '.1111.',
];
const AXE = [
  '.....11.',
  '....1uu1',
  '...1uu11',
  '..11c111',
  '.11c11..',
  '11c11...',
  '1c11....',
  '11......',
];
const SPEAR_PROP = [
  '.......1u',
  '......1uu',
  '.....1uu1',
  '....11c11',
  '...11c11.',
  '..11c11..',
  '.11c11...',
  '11c11....',
  '1c11.....',
  '11.......',
];

// Survivor frames: idle (breathing bob handled at draw time), walk A/B,
// swing (axe raised — axe prop drawn above the head instead of at the hand).
export function survivorFrames() {
  return {
    stand: bakeSprite('survivor-stand', [...SURVIVOR_TOP, ...LEGS_STAND]),
    walkA: bakeSprite('survivor-walk-a', [...SURVIVOR_TOP, ...LEGS_WALK_A]),
    walkB: bakeSprite('survivor-walk-b', [...SURVIVOR_TOP, ...LEGS_WALK_B]),
    survivorFlash: bakeFlash('survivor-flash', [...SURVIVOR_TOP, ...LEGS_STAND]),
    pack: bakeSprite('backpack', BACKPACK),
    axe: bakeSprite('axe', AXE),
    spear: bakeSprite('spear-prop', SPEAR_PROP),
  };
}

// ---------------------------------------------------------------------------
// Wolves — 20x10, facing right. Timber (grey), prowler (dark remap, smaller),
// alpha (24x12, darker, bigger). Red eyes, ears, four legs, tail.
// ---------------------------------------------------------------------------
const WOLF_TOP = [
  '....................',
  '................11..',
  '.11.............1q11.',
  '.1qq1..........1qqq1',
  '.1qqqq11111111qqq31.',
  '.1qqqqqqqqqqqqqqqqq1',
  '..1qqqqqqqqqqqqqqq1.',
];
const WOLF_LEGS_A = [
  '...1q1...1q1..1q1...',
  '...1q1...1q1..1q1...',
  '...111...111..111...',
];
const WOLF_LEGS_B = [
  '....1q1.1q1...1q1...',
  '....1q1.1q1...1q1...',
  '....111.111...111...',
];
const ALPHA_TOP = [
  '........................',
  '...................11...',
  '..11..............1rr11.',
  '.1rr1............1rrrr1.',
  '.1rrrr1111111111rrrr31..',
  '.1rrrrrrrrrrrrrrrrrrrr1.',
  '..1rrrrrrrrrrrrrrrrrr1..',
  '..1rrrrrrrrrrrrrrrrr1...',
];
const ALPHA_LEGS_A = [
  '...1r1....1r1...1r1....',
  '...1r1....1r1...1r1....',
  '...111....111...111....',
  '........................',
];
const ALPHA_LEGS_B = [
  '....1r1..1r1....1r1....',
  '....1r1..1r1....1r1....',
  '....111..111....111....',
  '........................',
];

export function wolfFrames() {
  const prowlerRemap = { q: 'r' };
  return {
    timberA: bakeSprite('wolf-a', [...WOLF_TOP, ...WOLF_LEGS_A]),
    timberB: bakeSprite('wolf-b', [...WOLF_TOP, ...WOLF_LEGS_B]),
    timberFlash: bakeFlash('wolf-flash', [...WOLF_TOP, ...WOLF_LEGS_A]),
    prowlerA: bakeSprite('prowler-a', [...WOLF_TOP, ...WOLF_LEGS_A], 3, prowlerRemap),
    prowlerB: bakeSprite('prowler-b', [...WOLF_TOP, ...WOLF_LEGS_B], 3, prowlerRemap),
    alphaA: bakeSprite('alpha-a', [...ALPHA_TOP, ...ALPHA_LEGS_A]),
    alphaB: bakeSprite('alpha-b', [...ALPHA_TOP, ...ALPHA_LEGS_B]),
    alphaFlash: bakeFlash('alpha-flash', [...ALPHA_TOP, ...ALPHA_LEGS_A]),
  };
}

// ---------------------------------------------------------------------------
// Bear — 24x16, facing right. Big hump, small ears, snout, four legs.
// ---------------------------------------------------------------------------
const BEAR_TOP = [
  '........................',
  '.............11...11....',
  '............1ss1.1ss1...',
  '............1sssssss1...',
  '..11.......1ssssssss31..',
  '.1ss1...111ssssssssss1..',
  '.1sssssssssssssssssss1..',
  '.1sssssssssssssssssss1..',
  '..1sssssssssssssssss1...',
  '..1ssssssssssssssss1....',
  '...1ssssssssssssss1.....',
  '...1ssssssssssssss1.....',
];
const BEAR_LEGS_A = [
  '...1s1.....1s1....1s1..',
  '...1s1.....1s1....1s1..',
  '...111.....111....111..',
  '........................',
];
const BEAR_LEGS_B = [
  '....1s1...1s1.....1s1..',
  '....1s1...1s1.....1s1..',
  '....111...111.....111..',
  '........................',
];

export function bearFrames() {
  return {
    a: bakeSprite('bear-a', [...BEAR_TOP, ...BEAR_LEGS_A]),
    b: bakeSprite('bear-b', [...BEAR_TOP, ...BEAR_LEGS_B]),
    bearFlash: bakeFlash('bear-flash', [...BEAR_TOP, ...BEAR_LEGS_A]),
  };
}

// ---------------------------------------------------------------------------
// Trees, props and tiles — pixel sprites, not flat vector blobs.
// ---------------------------------------------------------------------------
const PINE = [
  '.......11.......',
  '......1gg1......',
  '.....1gggg1.....',
  '....1gggggg1....',
  '...1gg1gggg1....',
  '..1ggggggggg1...',
  '..1ggggggggg1...',
  '.1ggggggggggg1..',
  '.1gg1ggggg1gg1..',
  '1ggggggggggggg1.',
  '1ggggggggggggg1.',
  '1gg1ggggggg1gg1.',
  '.1ggggggggggg1..',
  '..1ggggggggg1...',
  '...1ggggggg1....',
  '....1ggggg1.....',
  '.....11cc11.....',
  '.....1cccc1.....',
  '.....1cccc1.....',
  '.....1cccc1.....',
  '.....1cccc1.....',
  '.....1cccc1.....',
  '....11cccc11....',
  '....11111111....',
];
const OAK = [
  '.....111111.....',
  '...11eeeeee11...',
  '..1eeeeeeeeee1..',
  '.1eeffeeeffeee1.',
  '.1eeeeeeeeeeee1.',
  '1eefeeeeeeeefee1',
  '1eeeeeeeeeeeeee1',
  '1eeffeeeeeffeee1',
  '.1eeeeeeeeeeee1.',
  '..1eeeeeeeeee1..',
  '...11eeeeee11...',
  '.....111111.....',
  '.......11.......',
  '......1cc1......',
  '......1cc1......',
  '.....11cc11.....',
  '.....1cccc1.....',
  '.....1cccc1.....',
  '....11cccc11....',
  '....11111111....',
];
const ROCK = [
  '............',
  '....1111....',
  '..11iiii11..',
  '.1iiiiiiiii1.',
  '.1iijjjjjii1.',
  '1iiiiiiiiiij1',
  '1ijjjjjjjjjj1',
  '.11111111111.',
];
const BUSH = [
  '............',
  '...11..11...',
  '..1gg11gg1..',
  '.1gggggggg1.',
  '.1gkggggkg1.',
  '1gggggggggg1',
  '1gkggggggkg1',
  '.1gggggggg1.',
  '..1gggggg1..',
  '...111111...',
];
const MUSHROOM = [
  '........',
  '..1111..',
  '.1llll1.',
  '1lllmm11',
  '1lmmmm11',
  '..1mm1..',
  '..1mm1..',
  '.111111.',
];
const HERB = [
  '........',
  '..1..1..',
  '.1n1.1n1',
  '.1nn1nn1',
  '..1nnn1.',
  '...1n1..',
  '...1n1..',
  '..11111.',
];
const FIRE_A = [
  '............',
  '.....11.....',
  '....1pp1....',
  '...1poo1....',
  '...1pooo1...',
  '..1opooop1..',
  '..1oooooo1..',
  '.1ooooooo1..',
  '.1iiiiiiiii1.',
  '1i1cccccc1i1',
  '1ccccccccccc1',
  '.11111111111.',
];
const FIRE_B = [
  '............',
  '.....11.....',
  '....1oo1....',
  '....1pp1....',
  '...1poop1...',
  '..1opooop1..',
  '..1oooooo1..',
  '.1ooooooo1..',
  '.1iiiiiiiii1.',
  '1i1cccccc1i1',
  '1ccccccccccc1',
  '.11111111111.',
];
const WALL = [
  '................',
  '.11111111111111.',
  '.1dddddddddddd1.',
  '.1d1dddddddd1d1.',
  '.1dddddddddddd1.',
  '.1d1dddddddd1d1.',
  '.1dddddddddddd1.',
  '.1d1dddddddd1d1.',
  '.1dddddddddddd1.',
  '.1d1dddddddd1d1.',
  '.1dddddddddddd1.',
  '.11111111111111.',
];
const TRAP = [
  '............',
  '............',
  '.1..1..1..1.',
  '.11.11.11.1.',
  '11u11u11u11u',
  '111111111111',
];
const SHELTER = [
  '........................',
  '.1111111111111111111111.',
  '.1dddddddddddddddddddd1.',
  '.1d1dddddddddddddddd1d1.',
  '..1d1..............1d1..',
  '..1c1..............1c1..',
  '..1c1..............1c1..',
  '..1c1..............1c1..',
  '..1c1..............1c1..',
  '..1c1..............1c1..',
  '..1c1..............1c1..',
  '..1c1..............1c1..',
  '..1c1..............1c1..',
  '..1c1..............1c1..',
  '..11c11..........11c11..',
  '..11111..........11111..',
];
const TORCH_A = [
  '...11.',
  '..1pp1',
  '..1oo1',
  '..1oo1',
  '...11.',
  '...11.',
  '..1cc1',
  '..1cc1',
  '..1cc1',
  '..1cc1',
  '..1cc1',
  '..1111',
];
const TORCH_B = [
  '...11.',
  '..1oo1',
  '..1pp1',
  '..1oo1',
  '...11.',
  '...11.',
  '..1cc1',
  '..1cc1',
  '..1cc1',
  '..1cc1',
  '..1cc1',
  '..1111',
];
// Ground tiles, 16x16, three variants for variety (codeart2d autotile idea:
// same base, speckles and dirt patches differ, seams match on all sides).
const TILE_A = [
  'vvvvvvvvvvvvvvvv',
  'vvvvvvvvvvvvvvvv',
  'vvvwwvvvvvvvwwv',
  'vvvvvvvvvvvvvvvv',
  'vvvvvwwvvvvvvvvv',
  'vvvvvvvvvvwwvvvv',
  'vvvvvvvvvvvvvvvv',
  'vvwwvvvvvvvvvvvv',
  'vvvvvvvvvvvvvvww',
  'vvvvvvvwwvvvvvvv',
  'vvvvvvvvvvvvvvvv',
  'vvvvvvvvvvvwwvvv',
  'vvvvvvvvvvvvvvvv',
  'vvwwvvvvvvvvvvvv',
  'vvvvvvvvvvvvvvvv',
  'vvvvvvvvvvvvvvvv',
];
const TILE_B = [
  'vvvvvvvvvvvvvvvv',
  'vvvvvvvvvvvvvvvv',
  'vvvvvvxxvvvvvvvv',
  'vvvvvxxxxvvvvvvv',
  'vvvvvvxxvvvvvvvv',
  'vvvvvvvvvvvvvvvv',
  'vvwwvvvvvvvvvvww',
  'vvvvvvvvvvvvvvvv',
  'vvvvvvvvvvvvvvvv',
  'vvvvvwwvvvvvvvvv',
  'vvvvvvvvvvvvvvvv',
  'vvvvvvvvvvwwvvvv',
  'vvvvvvvvvvvvvvvv',
  'vvvwwvvvvvvvvvvv',
  'vvvvvvvvvvvvvvvv',
  'vvvvvvvvvvvvvvvv',
];
const TILE_C = [
  'vvvvvvvvvvvvvvvv',
  'vvvvvwwvvvvvvvvv',
  'vvvvvvvvvvvvvvvv',
  'vvvvvvvvvvwwvvvv',
  'vvvvvvvvvvvvvvvv',
  'vvwwvvvvvvvvvvvv',
  'vvvvvvvvvvvvvvvv',
  'vvvvvvvvvvvwwvvv',
  'vvvvvvvvvvvvvvvv',
  'vvvvvxxvvvvvvvvv',
  'vvvvxxxxvvvvvvvv',
  'vvvvvxxvvvvvvvvv',
  'vvvvvvvvvvvvvvvv',
  'vvvvvvvvvvvvvvvv',
  'vvwwvvvvvvvvvvvv',
  'vvvvvvvvvvvvvvvv',
];

export function propFrames() {
  return {
    pine: bakeSprite('pine', PINE),
    oak: bakeSprite('oak', OAK),
    rock: bakeSprite('rock', ROCK),
    bush: bakeSprite('bush', BUSH),
    mushroom: bakeSprite('mushroom', MUSHROOM),
    herb: bakeSprite('herb', HERB),
    fireA: bakeSprite('fire-a', FIRE_A),
    fireB: bakeSprite('fire-b', FIRE_B),
    wall: bakeSprite('wall', WALL),
    trap: bakeSprite('trap', TRAP),
    shelter: bakeSprite('shelter', SHELTER),
    torchA: bakeSprite('torch-a', TORCH_A),
    torchB: bakeSprite('torch-b', TORCH_B),
    tileA: bakeSprite('tile-a', TILE_A, 3),
    tileB: bakeSprite('tile-b', TILE_B, 3),
    tileC: bakeSprite('tile-c', TILE_C, 3),
  };
}

// Sprite world sizes (pixels) — renderer and physics agree on these.
export const SPRITE_SIZE = {
  survivor: { w: 48, h: 60 },
  wolf: { w: 60, h: 30 },
  alpha: { w: 72, h: 36 },
  bear: { w: 72, h: 48 },
  pine: { w: 48, h: 72 },
  oak: { w: 48, h: 60 },
  rock: { w: 36, h: 24 },
  bush: { w: 36, h: 30 },
  mushroom: { w: 24, h: 24 },
  herb: { w: 24, h: 24 },
  fire: { w: 36, h: 36 },
  wall: { w: 48, h: 36 },
  trap: { w: 36, h: 18 },
  shelter: { w: 72, h: 48 },
  torch: { w: 18, h: 36 },
};
