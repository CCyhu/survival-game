// Emberwood Survival — tuning numbers, camera zoom, pixel palette and UI tokens (numbers only, no logic).
// All art is code-drawn pixel art (see pixelart.js + sprites-*.js); every sprite colour lives in PALETTE.
export const VERSION = 'v5.0';

export const CONFIG = {
  worldWidth: 2400,
  groundY: 294, // world-space ground Y (294 * zoom 2 = 588 screen px)
  viewW: 1280, // screen (CSS) pixels
  viewH: 720,
  zoom: 2, // integer world→screen zoom: one world unit = 2x2 screen pixels, always crisp
  groundScreenY: 588, // where the ground line sits on screen
  dayLength: 90, // seconds: 50 day, 10 dusk, 30 night
  daySeconds: 50,
  duskSeconds: 10,
  nightSeconds: 30,
  lookAhead: 65, // world units (= 130 screen px at zoom 2)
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
  hitStopFrames: 3,
  knockback: 260,
};

// Pixel palette: one character per colour. '.' is transparent; 'K' is the
// auto outline. Capital/lower pairs are shade/base of the same material.
export const PALETTE = {
  K: '#1b1210', // outline
  // hero
  h: '#7a4526', H: '#4a2818', y: '#a8683a', // hair
  s: '#f2c39a', S: '#c98a62', z: '#ffe2c4', // skin
  e: '#1b1210', w: '#fff8ec', // eye pupil / eye shine
  r: '#d8442e', R: '#8e2a20', f: '#ff7a4a', // ember scarf
  g: '#5f8f3a', G: '#3c6026', l: '#8cbc54', // jacket
  t: '#3a2a1e', Y: '#f2c14e', // belt / buckle
  p: '#4c4560', P: '#2f2a3e', // trousers
  b: '#6a4026', B: '#3e2418', // boots
  k: '#b08850', q: '#7a5a32', // backpack canvas
  m: '#d6dde4', M: '#7c8794', // steel
  d: '#a8723e', D: '#6a4424', // tool handle / timber
  // timber wolf (warm grey, cream belly)
  a: '#9a948a', A: '#625c56', c: '#ddd3c0', // fur, shade, belly
  // prowler (lean charcoal-blue)
  n: '#4e5a70', N: '#2c3344', v: '#8496b4',
  // alpha (silver-white, war scar)
  i: '#e8eef2', I: '#9fb0be', j: '#ffffff',
  x: '#b02a2a', // scar / blood mark
  W: '#fffaf0', // teeth / claws
  // bear
  u: '#86542e', U: '#52321c', o: '#b07a44', O: '#d8b080', // fur, shade, light, snout
  // glowing eyes (emissive: stay bright at night)
  Q: '#ffd23e', X: '#ff3a2a', Z: '#ff9a1a',
  // nature
  F: '#e2742a', E: '#b84a1e', L: '#ffb84a', // autumn leaves: base, shade, light
  T: '#2f6a46', J: '#1e4632', V: '#4f9a5a', // pine: base, shade, light
  C: '#5a3a22', // bark dark
  '1': '#9a9aa4', '2': '#62626e', '3': '#c8c8d2', // stone
  '4': '#c03048', '5': '#ff6a7a', // berry, berry shine
  '6': '#4a8a3a', '7': '#2e5e26', '8': '#7cc04e', // bush / herb leaf
  '9': '#d84040', '0': '#f6ead2', // mushroom cap / stem
  // fire
  '!': '#ff8c2e', '?': '#ffd23e', '*': '#fff4c0', '&': '#e0401e',
  // structures
  '#': '#8a5a34', '%': '#5a3a20', '+': '#c08a50', // planks base, shade, light
  '=': '#c8ccd4', // spike steel
  '@': '#d8c08a', '$': '#a89060', // thatch / bandage cloth
  '^': '#e05040', // meat red
};
// Characters whose pixels glow through the night darkness.
export const EMISSIVE = new Set(['Q', 'X', 'Z', '!', '?', '*', '&']);
// Auto top-left lighting ramps for procedural props: base → [light, dark].
export const RAMPS = {
  F: ['L', 'E'], T: ['V', 'J'], '1': ['3', '2'], '6': ['8', '7'], '#': ['+', '%'],
  u: ['o', 'U'], a: ['c', 'A'], n: ['v', 'N'], i: ['j', 'I'], g: ['l', 'G'],
};

// Semantic UI tokens: one meaning per token, contrast >= 4.5:1 on HUD wood.
export const TOKENS = {
  ink: '#fff4dc',
  inkDim: '#d8c4a0',
  inkDark: '#2a1a10',
  health: '#e5484d',
  healthDark: '#8a1e24',
  hunger: '#f2b705',
  hungerDark: '#8a5a06',
  warmth: '#ff7a1a',
  warmthDark: '#8a3a0a',
  danger: '#ff5a4e',
  accent: '#ffc94a',
  good: '#8fe05a',
  woodFace: '#3a2618',
  woodEdge: '#140c08',
  woodLight: '#7a5232',
  ember: '#ff8c2e',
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
  { key: 'berries', name: 'BERRY', slot: 3 },
  { key: 'meat', name: 'MEAT', slot: 4 },
  { key: 'torch', name: 'TORCH', slot: 5 },
  { key: 'mushroom', name: 'SHROOM', slot: 6 },
  { key: 'herb', name: 'HERB', slot: 7 },
];

// Craft bar order: key, action, label, cost text, icon.
export const RECIPES = [
  { action: 'fire', key: 'B', name: 'FIRE', cost: '5W 3S', icon: 'fire' },
  { action: 'wall', key: 'Q', name: 'WALL', cost: '4W', icon: 'wall' },
  { action: 'trap', key: 'R', name: 'TRAP', cost: '3W 2S', icon: 'trap' },
  { action: 'shelter', key: 'S', name: 'SHELTER', cost: '8W 4S', icon: 'shelter' },
  { action: 'spear', key: 'V', name: 'SPEAR', cost: '4W 2S', icon: 'spear' },
  { action: 'axe2', key: 'U', name: 'AXE II', cost: '6W 4S', icon: 'axe' },
  { action: 'torch', key: 'T', name: 'TORCH', cost: '1W', icon: 'torch' },
  { action: 'bandage', key: 'F', name: 'BANDAGE', cost: '2B', icon: 'bandage' },
  { action: 'herb', key: 'H', name: 'HERB', cost: '+10HP', icon: 'herb' },
  { action: 'roast', key: 'C', name: 'ROAST', cost: '1 MEAT', icon: 'meat' },
  { action: 'cook', key: 'K', name: 'COOK', cost: '1 SHRM', icon: 'mushroom' },
];

// HUD type ladder (system font stack only — no web fonts).
export const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, "DejaVu Sans", sans-serif';
