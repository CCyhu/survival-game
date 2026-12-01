// Emberwood Survival v6.1 — tuning constants, hue-shifted pixel palette, crafting costs, daily goals & UI tokens.
export const VERSION = 'v6.1';

export const CONFIG = {
  worldWidth: 2400,
  groundY: 294, // world-space ground Y (294 * zoom 2 = 588 screen px)
  viewW: 1280,
  viewH: 720,
  zoom: 2, // integer world→screen zoom: 1 world unit = 2x2 screen pixels, always crisp
  groundScreenY: 588,
  dayLength: 90, // seconds: 50 day, 10 dusk, 30 night
  daySeconds: 50,
  duskSeconds: 10,
  nightSeconds: 30,
  lookAhead: 65, // world units (= 130 screen px at zoom 2)
  camFollow: 5.4,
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
  fireMaxFuel: 100,
  fireBurnClear: 1.05, // ~95s full burn in clear weather
  fireBurnRain: 1.65,  // faster burn in rain unless sheltered
  stokeFuel: 45,       // G: +45 fuel for 2 Wood
  wallWoodHp: 3,
  wallStoneHp: 7,      // Tier-2 stone-reinforced wall
  torchSeconds: 20,
  wolfSpeed: 150,
  prowlerSpeed: 210,
  alphaSpeed: 120,
  bearSpeed: 80,
  wolfLungeSpeed: 420,
  parryWindow: 0.45,
  parrySlowMoDur: 0.16,
  parryComboWindow: 14,
  maxWolves: 8,
  dawnBonus: 150,
  hitStopFrames: 3,
  knockback: 260,
  maxShakePx: 14,
  traumaDecay: 2.35,
};

// Hue-shifted multi-step pixel palette (shadows cooler, highlights warmer).
// '.' is transparent; 'K' is deep warm-charcoal outline (not pure black).
export const PALETTE = {
  K: '#181116',
  // Hero hair (4-step chestnut)
  y: '#c88446', h: '#8c4f2a', H: '#552c1e', '~': '#341a18',
  // Hero skin (4-step warm peach + rosy cheek)
  z: '#ffe9ce', s: '#f2c198', S: '#c6845e', ';': '#dc8874',
  // Eyes
  e: '#191218', w: '#fffaf0',
  // Ember scarf (4-step flame red → cool burgundy)
  f: '#ff8a4c', r: '#dc452d', R: '#962724', '[': '#5e1820',
  // Ranger jacket (4-step sunlit moss → cool spruce shadow)
  l: '#98cb5a', g: '#5f943c', G: '#37612b', ']': '#213f26',
  // Belt / brass buckle
  t: '#3b2820', Y: '#f6c850', '{': '#c28826',
  // Trousers (3-step cool slate)
  '}': '#746e8e', p: '#56506e', P: '#35314a',
  // Boots (3-step leather)
  ':': '#9e653d', b: '#76472b', B: '#46261b',
  // Canvas backpack & bedroll
  '<': '#dfc084', k: '#be9558', q: '#866137',
  // Steel / iron / deep stone crevice (4-step cool steel)
  '>': '#f2f7fc', m: '#cfd8e4', M: '#7a879a', '|': '#485266',
  // Wood handle / timber bark
  d: '#b07840', D: '#704626', C: '#583724',
  // Timber wolf (4-step warm grey + cream belly + cool umber shadow)
  c: '#e8dec9', a: '#a39c90', A: '#6b6562', _: '#454147',
  // Prowler wolf (4-step charcoal-indigo)
  v: '#8ea2c2', n: '#4f5d78', N: '#2d354c', '-': '#1c2134',
  // Alpha wolf (4-step snow-silver-slate)
  j: '#ffffff', i: '#e4edf4', I: '#9cb0c4', '/': '#667a92',
  // Scar / tongue / blood
  x: '#c42b34',
  // Teeth / claws / bone
  W: '#fffaf0',
  // Bear (5-step pale snout → chestnut → cool deep umber)
  O: '#e2bc8a', o: '#b87d44', u: '#87522c', U: '#522f1e', '(': '#341d18',
  // Emissive glowing eyes & fire cores (remain luminous at night)
  Q: '#ffd845', X: '#ff3828', Z: '#ff9c1e',
  '!': '#ff8c2e', '?': '#ffd845', '*': '#fff7c8', '&': '#e03e1c',
  // Autumn oak foliage (4-step gold → orange → russet → plum shadow)
  L: '#ffc44d', F: '#e67628', E: '#b54620', ')': '#7a2922',
  // Pine foliage (4-step sunlit emerald → spruce → teal-indigo)
  V: '#5ca85e', T: '#2f6e49', J: '#1c4637', ',': '#122e2b',
  // Granite stone (3-step + '|' deep shadow)
  '3': '#d0d4de', '1': '#9aa0ae', '2': '#626878',
  // Berries
  '5': '#ff7282', '4': '#c82e48',
  // Bush / grass / herb (3-step)
  '8': '#88cc4e', '6': '#4e913a', '7': '#2d612a',
  // Mushroom
  '9': '#dc3d3d', '0': '#f7ecd4',
  // Built structures (planks, steel spikes, thatch, meat)
  '+': '#c68e50', '#': '#8c5a34', '%': '#583722',
  '=': '#d2d8e2',
  '@': '#dec790', '$': '#a89060',
  '^': '#e45042',
};

export const EMISSIVE = new Set(['Q', 'X', 'Z', '!', '?', '*', '&']);

export const RAMPS = {
  F: ['L', 'E'], T: ['V', 'J'], '1': ['3', '2'], '6': ['8', '7'], '#': ['+', '%'],
  u: ['o', 'U'], a: ['c', 'A'], n: ['v', 'N'], i: ['j', 'I'], g: ['l', 'G'],
};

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
  fuel: '#ff9e2c',
  danger: '#ff5a4e',
  accent: '#ffc94a',
  good: '#8fe05a',
  woodFace: '#3a2618',
  woodEdge: '#140c08',
  woodLight: '#7a5232',
  ember: '#ff8c2e',
};

export const COSTS = {
  fire: { wood: 5, stone: 3 },
  wall: { wood: 4 },
  wallStone: { stone: 3 },
  trap: { wood: 3, stone: 2 },
  torch: { wood: 1 },
  stoke: { wood: 2 },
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

// 12 craft/survival actions in the 6x2 dock (Pause button sits neatly by Mute/Radar).
export const RECIPES = [
  { action: 'fire', key: 'B', name: 'FIRE', cost: '5W 3S', icon: 'fire' },
  { action: 'wall', key: 'Q', name: 'WALL', cost: '4W/3S', icon: 'wall' },
  { action: 'trap', key: 'R', name: 'TRAP', cost: '3W 2S', icon: 'trap' },
  { action: 'shelter', key: 'S', name: 'SHELTER', cost: '8W 4S', icon: 'shelter' },
  { action: 'spear', key: 'V', name: 'SPEAR', cost: '4W 2S', icon: 'spear' },
  { action: 'axe2', key: 'U', name: 'AXE II', cost: '6W 4S', icon: 'axe' },
  { action: 'torch', key: 'T', name: 'TORCH', cost: '1W', icon: 'torch' },
  { action: 'stoke', key: 'G', name: 'STOKE', cost: '2W +45', icon: 'stoke' },
  { action: 'bandage', key: 'F', name: 'BANDAGE', cost: '2B', icon: 'bandage' },
  { action: 'herb', key: 'H', name: 'HERB', cost: '+10HP', icon: 'herb' },
  { action: 'roast', key: 'C', name: 'ROAST', cost: '1 MEAT', icon: 'meat' },
  { action: 'cook', key: 'K', name: 'COOK', cost: '1 SHRM', icon: 'mushroom' },
];

// Daily objectives that guide gather → craft → survive and reward tactical play.
export const DAY_GOALS = [
  { id: 'build_fire', label: 'Light a Campfire (B)', target: 1, rewardScore: 50, rewardText: '+50 SCORE' },
  { id: 'fortify', label: 'Fortify: Stone Wall (Q) or Stoke (G)', target: 1, rewardScore: 75, rewardText: '+75 SCORE' },
  { id: 'repel_night', label: 'Repel Night Threats', target: 3, rewardScore: 100, rewardText: '+100 SCORE' },
];

export const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, "DejaVu Sans", sans-serif';
