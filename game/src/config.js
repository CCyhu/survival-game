// Emberwood Survival — tuning, palette and UI tokens. One clear job: numbers.
// All art is code-drawn pixel art (see sprites.js); every colour lives in PALETTE.
export const CONFIG = {
  worldWidth: 2400,
  groundY: 560,
  viewW: 1280,
  viewH: 720,
  dayLength: 90, // seconds: 50 day, 10 dusk, 30 night
  daySeconds: 50,
  duskSeconds: 10,
  nightSeconds: 30,
  lookAhead: 130,
  camFollow: 5,
  playerSpeed: 230,
  playerRadius: 20,
  axeDamage: 1,
  axe2Damage: 2,
  axeRange: 96,
  spearRange: 140,
  spearDamage: 2,
  gatherRange: 90,
  gatherTime: 0.9,
  fireRadius: 225,
  fireWarmRadius: 260,
  torchSeconds: 20,
  wolfSpeed: 150,
  prowlerSpeed: 210,
  alphaSpeed: 120,
  bearSpeed: 80,
  wolfLungeSpeed: 420,
  parryWindow: 0.45,
  maxWolves: 8,
  dawnBonus: 150,
};

// Pixel-art palette. Index 0 is always transparent. Matrices in sprites.js
// reference these indices with single characters: 0-9, then a-z for 10-35.
export const PALETTE = [
  null,       // 0 transparent
  '#241a12',  // 1 outline
  '#3a2a1a',  // 2 shadow
  '#d95763',  // 3 red (danger, wolf eyes)
  '#f2c14e',  // 4 gold
  '#eec39a',  // 5 skin
  '#5a7d3c',  // 6 jacket green
  '#3d5a28',  // 7 jacket dark
  '#f5f0e6',  // 8 white
  '#5a3a22',  // 9 hair brown
  '#4a3a2e',  // a pants
  '#2e2018',  // b boot
  '#8b5e3c',  // c wood
  '#b07d4f',  // d wood light
  '#e07830',  // e leaf orange
  '#e8a83e',  // f leaf yellow
  '#2e5a3a',  // g pine
  '#1e4028',  // h pine dark
  '#8a8a92',  // i stone
  '#5a5a62',  // j stone dark
  '#c03048',  // k berry red
  '#d04040',  // l mushroom red
  '#f2e4c8',  // m mushroom cream
  '#6fae4e',  // n herb green
  '#ff8c2e',  // o fire orange
  '#ffd23e',  // p fire yellow
  '#7a7568',  // q wolf grey
  '#4a463e',  // r wolf dark
  '#6b4a2f',  // s bear brown
  '#4a3018',  // t bear dark
  '#c8ccd4',  // u steel
  '#6a8f3c',  // v grass
  '#4a6e2a',  // w grass dark
  '#7a5a38',  // x dirt
  '#5a4028',  // y dirt dark
  '#ffd9a0',  // z fire glow
];

// Semantic UI tokens (better-colors): one meaning per token, contrast >= 4.5:1
// against the dark HUD panels they sit on.
export const TOKENS = {
  panel: 'rgba(16, 20, 16, 0.88)',
  panelEdge: 'rgba(255, 255, 255, 0.14)',
  ink: '#f5f0e6',
  inkDim: '#c9c2b2',
  health: '#e5484d',
  hunger: '#f2b705',
  warmth: '#ff7a1a',
  danger: '#ff5a4e',
  accent: '#f2c14e',
  good: '#7fce5a',
  skyDay: ['#9fd3ef', '#e8f3ee'],
  skyDusk: ['#e07830', '#5a3a5a'],
  skyNight: ['#0c1226', '#1e2a4a'],
};

// Crafting and gathering costs, in inventory units.
export const COSTS = {
  fire: { wood: 5, stone: 3 },
  wall: { wood: 4 },
  trap: { wood: 3, stone: 2 },
  torch: { wood: 1 },
  axe2: { wood: 6, stone: 4 },
  shelter: { wood: 8, stone: 4 },
  bandage: { berries: 2 },
  spear: { wood: 4, stone: 2 },
};

export const ITEMS = [
  { key: 'wood', name: 'WOOD', slot: 1 },
  { key: 'stone', name: 'STONE', slot: 2 },
  { key: 'berries', name: 'BERRIES', slot: 3 },
  { key: 'meat', name: 'MEAT', slot: 4 },
  { key: 'torch', name: 'TORCH', slot: 5 },
  { key: 'mushroom', name: 'SHROOM', slot: 6 },
  { key: 'herb', name: 'HERB', slot: 7 },
];

// Type scale (better-typography): one ladder, tabular numbers for scores.
export const TYPE = {
  title: 44, heading: 34, sub: 22, body: 18, small: 14, tiny: 12,
};
