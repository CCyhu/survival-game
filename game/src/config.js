// Emberwood Survival — tuning, semantic color tokens, and the type scale.
// One job: keep every balance number, palette role, and typography step in one
// module so adjustments propagate uniformly across simulation and rendering.

// The world is a 2400px-wide autumn forest seen through a 1280x720 window.
// Smooth look-ahead camera framing keeps threats visible before they reach you.
export const WORLD = {
  width: 2400,
  groundY: 620,
  viewW: 1280,
  viewH: 720,
};

// One full day is 90 seconds: 50 of daylight, 10 of dusk, 30 of night.
export const DAY = { day: 50, dusk: 10, night: 30, total: 90 };

// Semantic color tokens. UI components and canvas HUD read roles, never raw hues.
// Worst-case pairs on panel (#121814 at 0.88 alpha over bright sky #ffe9c4):
//   ink 11.75:1, inkDim 7.77:1, inkMuted 5.91:1, accent 7.50:1,
//   danger 5.20:1, safe 6.67:1, rain 6.18:1 — all exceed WCAG AA 4.5:1.
export const TOKENS = {
  ink: '#f7f1e3',
  inkDim: '#cfc6ae',
  inkMuted: '#a7b0a3',
  panel: 'rgba(18, 24, 20, 0.88)',
  panelEdge: 'rgba(247, 241, 227, 0.16)',
  health: '#e5484d',
  hunger: '#f2b705',
  warmth: '#ff7a3d',
  accent: '#ffb454',
  accentInk: '#241a12',
  danger: '#ff7a6e',
  safe: '#7dc98a',
  rain: '#79b8e6',
  fog: 'rgba(136, 158, 178, 0.34)',
  // Sky ramps, one per phase; render.js cross-fades between layers.
  skyDayTop: '#8ec8e4',
  skyDayBot: '#ffe9c4',
  skyDuskTop: '#5a4a7a',
  skyDuskBot: '#f2a35e',
  skyNightTop: '#0a1526',
  skyNightBot: '#1b2f4a',
  // World palette tokens.
  leafA: '#e07840',
  leafB: '#d9a441',
  pine: '#2c4a34',
  pineFar: '#3c5c46',
  oakCrown: '#c96a2e',
  oakTrunk: '#6b4a2f',
  rock: '#8d8d94',
  mushroomCap: '#cc4a3b',
  mushroomSpot: '#f7ead6',
  herbLeaf: '#4da865',
  herbBloom: '#e8e0a4',
  shelterWood: '#7d5939',
  bearFur: '#593924',
  bearBelly: '#8a6242',
};

// Type scale: one size per role paired with unitless line-height and weight.
export const TYPE = {
  display: { size: 44, height: 1.1, weight: 700 },
  title: { size: 34, height: 1.2, weight: 700 },
  section: { size: 22, height: 1.3, weight: 600 },
  body: { size: 18, height: 1.5, weight: 400 },
  caption: { size: 14, height: 1.4, weight: 500 },
  tiny: { size: 12, height: 1.4, weight: 600 },
};

// Crafting and building costs: every recipe trades one resource to solve another danger.
export const COSTS = {
  fire: { wood: 5, stone: 3 },
  wall: { wood: 4 },
  trap: { wood: 3, stone: 2 },
  shelter: { wood: 8, stone: 4 },
  torch: { wood: 1 },
  bandage: { berries: 2 },
  spear: { wood: 4, stone: 2 },
  axe2: { wood: 6, stone: 4 },
};

// Threat profiles: three wolf variants plus the heavy bear from Day 3 onward.
// Walls start at 6 HP: wolves deal 2 per bite (3 bites) while bears deal 3 (2 hits).
export const WOLF_TYPES = {
  timber: { hp: 3, speed: 92, bite: 12, scale: 1.0, fur: '#5d6068', belly: '#8a8d94', pace: 2.6, wallDmg: 2 },
  prowler: { hp: 2, speed: 138, bite: 9, scale: 0.82, fur: '#3f444e', belly: '#6d727e', pace: 1.8, wallDmg: 2 },
  alpha: { hp: 6, speed: 78, bite: 22, scale: 1.35, fur: '#2e2a33', belly: '#57505e', pace: 3.4, wallDmg: 2 },
  bear: { hp: 10, speed: 56, bite: 28, scale: 1.55, fur: '#593924', belly: '#8a6242', pace: 3.0, wallDmg: 3 },
};

export const NEEDS = {
  hungerDrain: 0.55, // per second
  warmthNightDrain: 1.05, // per second at night, away from fire
  warmthFarNightDrain: 1.45, // per second at night and far from any fire
  warmthNearFire: 2.6, // per second regained inside a fire's glow
  warmthDayRegen: 1.0,
  warmthTorchDrain: 0.3, // per second at night while a torch burns
  rainWarmthPenalty: 0.8, // extra warmth drain per second in rain when unsheltered
  rainDayDrain: 0.55, // warmth drain during rainy days when unsheltered and away from fire
  shelterWarmthBonus: 0.85, // steady warmth comfort when dry beneath a shelter
  healthStarve: 2.0,
  healthFreeze: 1.5,
  healthRegen: 0.8,
  bandageHeal: 30,
  herbHeal: 10,
  berryHunger: 28,
  berryHealth: 4,
  rawMeatHunger: 10,
  rawMeatHealth: -5,
  roastHunger: 50,
  roastHealth: 10,
  mushroomRawHunger: 10,
  mushroomRawHealth: -5,
  mushroomCookHunger: 25,
};

export const PLAYER = {
  speed: 250,
  swingCooldown: 0.45,
  swingCooldownAxe2: 0.28,
  swingCooldownSpear: 0.34,
  swingRange: 96,
  spearRange: 158,
  swingArc: 1.9,
  gatherRange: 78,
  chopTime: 0.35,
  chopTimeAxe2: 0.22,
  torchSeconds: 20,
  fireRadius: 225,
  rainFireRadius: 120, // unsheltered fire shrinks in rain
  torchRadius: 165,
  shelterRadius: 68,
  wallHp: 6,
  trapHp: 2,
};

export const SCORE = {
  perDay: 100,
  dawnBonusBase: 50,
  dawnBonusPerDay: 25,
  perRepel: 25,
  perBear: 75,
  perRoast: 10,
  perCookShroom: 10,
  perBandage: 5,
  perGather: 2,
};
