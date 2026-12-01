// Emberwood Survival v5.1 — shared tuning numbers and palette.
// One file, one job: every magic number in the game lives here.
export const CONFIG = {
  // World geometry (world units; the world canvas is 640x360, shown 2x).
  worldWidth: 2400,
  worldHeight: 360,
  groundY: 300,
  viewWidth: 640,
  viewHeight: 360,
  displayWidth: 1280,
  displayHeight: 720,
  zoom: 2,

  // Player.
  playerSpeed: 230,
  playerSpawnX: 1200,
  playerWidth: 60,
  playerHeight: 76,
  axeRange: 96,
  spearRange: 140,

  // Day / night rhythm (seconds per day: 50 day, 10 dusk, 30 night).
  daySeconds: 90,
  dayEnd: 50,
  duskEnd: 60,
  dawnBonus: 150,

  // Camera.
  lookAhead: 130,
  cameraSmooth: 5,

  // Gathering.
  gatherRange: 90,
  gatherTime: 0.9,
  gatherTimeAxe2: 0.54,

  // Needs (points per second).
  hungerDrain: 0.55,
  warmthNightDrain: 1.1,
  warmthRainExtra: 0.8,
  warmthFireRecover: 3.0,
  warmthShelterRecover: 1.2,
  hpStarveDrain: 1.0,
  hpFreezeDrain: 1.5,

  // Combat.
  wolfBite: 9,
  bearSwipe: 18,
  fireRadius: 225,
  fireRadiusRain: 140,
  trapDamage: 2,
  wallWolfChews: 3,
  wallBearChews: 2,

  // Wolves.
  maxWolves: 8,
  wolfSpeedTimber: 95,
  wolfSpeedProwler: 150,
  wolfSpeedAlpha: 110,
  bearSpeed: 42,

  // Limits.
  maxFires: 6,
  maxWalls: 10,
  maxTraps: 8,
  maxShelters: 4,
};

// Crafting costs and effects, keyed by craft action.
export const COSTS = {
  fire: { wood: 5, stone: 3, label: 'FIRE', cost: '5W 3S' },
  wall: { wood: 4, label: 'WALL', cost: '4W' },
  trap: { wood: 3, stone: 2, label: 'TRAP', cost: '3W 2S' },
  shelter: { wood: 8, stone: 4, label: 'SHELTER', cost: '8W 4S' },
  spear: { wood: 4, stone: 2, label: 'SPEAR', cost: '4W 2S' },
  axe2: { wood: 6, stone: 4, label: 'AXE II', cost: '6W 4S' },
  torch: { wood: 1, label: 'TORCH', cost: '1W' },
  bandage: { berries: 2, label: 'BANDAGE', cost: '2B' },
  herb: { herb: 1, label: 'HERB', cost: '+10HP' },
  roast: { meat: 1, label: 'ROAST', cost: '1 MEAT' },
  cook: { mushroom: 1, label: 'COOK', cost: '1 SHRM' },
  eatBerry: { berries: 1, label: 'EAT BERRY', cost: '1 BERRY' },
};

// Shared autumn palette for every sprite matrix (index 0 is transparent).
export const PALETTE = {
  '.': null,
  K: '#241a12', // outline, near-black brown
  S: '#f2c69a', // skin
  s: '#d9a06f', // skin shade
  H: '#5a3a22', // hair dark
  h: '#7a5230', // hair light
  J: '#5d7a3a', // jacket green
  j: '#47602c', // jacket dark
  L: '#7fae56', // jacket light
  P: '#3e3a34', // trousers
  p: '#2e2a26', // trousers dark
  B: '#2e2419', // boots
  R: '#c23b2e', // scarf red
  G: '#4a6b2f', // backpack green
  g: '#38511f', // backpack dark
  A: '#c8ccd4', // axe steel
  a: '#8a6a42', // axe wood
  W: '#9a9a92', // timber wolf grey
  w: '#6e6e66', // timber wolf dark
  V: '#4a5568', // prowler blue-grey
  v: '#2e3644', // prowler dark
  M: '#e8e4da', // alpha white mane
  m: '#b8b4ac', // alpha grey
  E: '#ffffff', // eye white
  e: '#ff3b30', // eye red
  N: '#1c1410', // nose
  D: '#7a5230', // bear brown
  d: '#5e3d22', // bear dark
  T: '#3f6b2f', // pine green
  t: '#2c4f22', // pine dark
  O: '#d07a2e', // oak orange
  o: '#a85a1e', // oak dark
  U: '#8a5a32', // trunk
  u: '#6b4423', // trunk dark
  C: '#9a9aa2', // rock grey
  c: '#6e6e76', // rock dark
  Y: '#e04058', // berry red
  Q: '#d94f3d', // mushroom cap
  q: '#f2e8d8', // mushroom stem
  Z: '#7cc04e', // herb green
  F: '#ff9a1a', // fire orange
  f: '#ffd23e', // fire yellow
  n: '#ff5a2e', // fire deep orange
};
