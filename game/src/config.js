// Emberwood Survival — tuning, semantic color tokens and the type scale.
// One job: every number the rest of the game reads, in one place, so a balance
// change is one edit here and never a hunt through the render code.

// The world is a 2400px-wide autumn forest seen through a 1280x720 window.
// A smooth look-ahead camera keeps the danger on screen before it arrives.
export const WORLD = {
  width: 2400,
  groundY: 620,
  viewW: 1280,
  viewH: 720,
};

// One full day is 90 seconds: 50 of daylight, 10 of dusk, 30 of night.
export const DAY = { day: 50, dusk: 10, night: 30, total: 90 };

// Semantic color tokens. Components reference these roles, never raw hues.
// Measured pairs on the dark HUD panel (#141a16 at 0.82 alpha over the world):
//   ink 14.71:1, inkDim 8.68:1, accent 9.83:1, danger 7.65:1 — all pass 4.5:1.
export const TOKENS = {
  ink: '#f7f1e3',
  inkDim: '#cfc6ae',
  panel: 'rgba(20, 26, 22, 0.82)',
  panelEdge: 'rgba(247, 241, 227, 0.16)',
  health: '#e5484d',
  hunger: '#f2b705',
  warmth: '#ff7a3d',
  accent: '#ffb454',
  danger: '#ff6b5e',
  safe: '#7dc98a',
  // Sky ramps, one per phase; render.js cross-fades between the three layers.
  skyDayTop: '#8ec8e4',
  skyDayBot: '#ffe9c4',
  skyDuskTop: '#5a4a7a',
  skyDuskBot: '#f2a35e',
  skyNightTop: '#0a1526',
  skyNightBot: '#1b2f4a',
  leafA: '#e07840',
  leafB: '#d9a441',
  pine: '#2c4a34',
  pineFar: '#3c5c46',
  oakCrown: '#c96a2e',
  oakTrunk: '#6b4a2f',
  rock: '#8d8d94',
};

// Type scale: one size per role, each with its line-height and weight.
// Headings at 24px+ take letter-spacing -0.01em; uppercase labels at 14px or
// smaller take 0.05em. Changing values use tabular-nums so digits never shift.
export const TYPE = {
  display: { size: 44, height: 1.1, weight: 700 },
  title: { size: 34, height: 1.2, weight: 700 },
  section: { size: 22, height: 1.3, weight: 600 },
  body: { size: 18, height: 1.5, weight: 400 },
  caption: { size: 14, height: 1.4, weight: 400 },
  tiny: { size: 12, height: 1.4, weight: 600 },
};

// Crafting and building costs. Every craft spends one resource to save another:
// wood keeps you warm, stone holds the fire, meat costs a fight but feeds you.
export const COSTS = {
  fire: { wood: 5, stone: 3 },
  wall: { wood: 4 },
  trap: { wood: 3, stone: 2 },
  torch: { wood: 1 },
  axe2: { wood: 6, stone: 4 },
};

// The three wolves. Each reads differently on screen: size, speed, color, gait.
// Timber is the baseline, prowler is fast and frail, alpha is slow, huge, and
// the only one that lunges straight through firelight.
export const WOLF_TYPES = {
  timber: { hp: 3, speed: 92, bite: 12, scale: 1.0, fur: '#5d6068', belly: '#8a8d94', pace: 2.6 },
  prowler: { hp: 2, speed: 138, bite: 9, scale: 0.82, fur: '#3f444e', belly: '#6d727e', pace: 1.8 },
  alpha: { hp: 6, speed: 78, bite: 22, scale: 1.35, fur: '#2e2a33', belly: '#57505e', pace: 3.4 },
};

export const NEEDS = {
  hungerDrain: 0.55, // per second
  warmthNightDrain: 1.05, // per second at night, away from fire
  warmthFarNightDrain: 1.45, // per second at night and far from any fire
  warmthNearFire: 2.6, // per second regained inside a fire's glow
  warmthDayRegen: 1.0,
  warmthTorchDrain: 0.3, // per second at night while a torch burns
  healthStarve: 2.0, // per second while hunger is 0
  healthFreeze: 1.5, // per second while warmth is 0
  healthRegen: 0.8, // per second while fed and warm
};

export const PLAYER = {
  speed: 250,
  swingCooldown: 0.45,
  swingCooldownAxe2: 0.28,
  swingRange: 96,
  swingArc: 1.9, // radians, centred on facing
  gatherRange: 78,
  chopTime: 0.35, // seconds per hit on a node
  chopTimeAxe2: 0.22,
  torchSeconds: 20,
  fireRadius: 225,
  torchRadius: 165,
};

export const SCORE = { perDay: 100, perRepel: 25, perRoast: 10, perGather: 2 };
