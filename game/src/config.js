// Emberwood Survival — tuning constants, semantic colour tokens and type scale.
// The viewport is a 1280x720 logical frame looking into a wider 2400px clearing
// via a smooth look-ahead camera, so danger approaching from the forest edges
// reads both on the horizon and on the radar.
//
// Colours are semantic tokens, not raw literals: every role (sky phase, need bar,
// danger alert, surface, ink) maps to a single token shared by the renderer and
// DOM overlays. All text on dark panels (#20180f) passes 4.5:1 contrast, and
// survival meters place labels and tabular numbers outside their coloured fills.

export const FIELD = { width: 1280, height: 720, groundY: 590 };

export const WORLD = { width: 2400, margin: 56, centerX: 1200 };

/** The simulation's fixed step, in seconds: 60 updates a second regardless of display rate. */
export const STEP = 1 / 60;

/** Canvas buffer scaling is capped at 2x to keep high-DPI rendering crisp and fast. */
export const DPR_MAX = 2;

/** One full day: 42 s of daylight, 8 s of dusk, then 22 s of night. */
export const DAY = { daySeconds: 42, duskSeconds: 8, nightSeconds: 22 };
export const DAY_LENGTH = DAY.daySeconds + DAY.duskSeconds + DAY.nightSeconds;

export const PLAYER = {
  radius: 26,
  speed: 305,
  swingRange: 92,
  swingCooldown: 0.48,
  gatherRange: 88,
  gatherTime: 0.36,
  upgradedGatherTime: 0.24,
  invulnerable: 0.9,
  maxHealth: 100,
  maxHunger: 100,
  maxWarmth: 100,
};

export const NEEDS = {
  hungerDrain: 0.56,
  starveDamage: 2.5,
  warmthDrainDay: 0.1,
  warmthDrainNight: 2.6,
  warmthGainFire: 20,
  warmthGainTorch: 5.5,
  freezeDamage: 2.0,
  berryHunger: 28,
  berryHealth: 6,
  rawMeatHunger: 18,
  rawMeatHealth: 2,
  roastMeatHunger: 54,
  roastMeatHealth: 22,
  regenHungerAbove: 68,
  regenPerSecond: 1.6,
};

export const NODES = {
  oak: { hp: 3, yield: 3, resource: 'wood', label: 'Wood' },
  pine: { hp: 2, yield: 2, resource: 'wood', label: 'Wood' },
  rock: { hp: 3, yield: 2, resource: 'stone', label: 'Stone' },
  bush: { hp: 1, yield: 2, resource: 'berries', label: 'Berries' },
};

export const BUILD = {
  campfire: { wood: 4, stone: 2, max: 4, lightRadius: 235, burnSeconds: 56, stokeSeconds: 28 },
  wall: { wood: 4, max: 6, hp: 4 },
  trap: { wood: 2, stone: 2, max: 4, uses: 2, damage: 2, stun: 1.8 },
  upgrade: { wood: 4, stone: 4 },
};

export const TORCH = { wood: 1, seconds: 16, lightRadius: 165 };

export const WOLF = {
  maxCount: 8,
  speedPerNight: 8,
  biteCooldown: 1.15,
  telegraphTime: 0.6,
  variants: {
    timber: { hp: 2, speed: 106, bite: 12, score: 25, scale: 1.0 },
    alpha: { hp: 4, speed: 96, bite: 18, score: 45, scale: 1.24 },
    prowler: { hp: 2, speed: 138, bite: 10, score: 35, scale: 0.9 },
  },
};

export const SCORE = { perDay: 120, perGather: 3, perBuild: 15, perCook: 20, perUpgrade: 60 };

/** Pre-allocated pool sizes: nothing in the inner loop allocates on the heap. */
export const POOLS = { wolves: 8, particles: 200, floats: 28, fires: 4, walls: 6, traps: 4 };

/** Weather particles share the main pool: autumn leaves by day, fireflies and mist at night. */
export const WEATHER = {
  leafEvery: 0.55,
  fireflyCount: 18,
  fireflyEvery: 0.35,
};

export const BEST_KEY = 'emberwood-survival-best';

/**
 * Semantic colour tokens. `sky` defines day/dusk/night gradients; `need` defines
 * the three survival meters; `danger` is reserved for threats and critical alerts;
 * `text` and `surface` govern the HUD and modal panels.
 */
export const TOKENS = {
  sky: {
    day: { top: '#5fa8d3', bottom: '#d8eed9' },
    dusk: { top: '#6d4c7d', bottom: '#f29f58' },
    night: { top: '#091322', bottom: '#182c46' },
  },
  sun: '#ffd873',
  moon: '#f4f1de',
  mountainFar: '#4c6756',
  hillFar: '#4f7044',
  hillNear: '#35502d',
  pine: '#243d29',
  ground: '#523722',
  groundDeep: '#3a2616',
  groundTop: '#6c8b3f',
  nightShade: '#0b1628',
  treeTrunk: '#563922',
  treeBark: '#3f2816',
  treeCanopy: ['#c97828', '#df9b36', '#749442', '#b55226'],
  pineCanopy: '#2a4d32',
  rock: '#8d939c',
  rockLight: '#aeb4bd',
  rockDark: '#5e646e',
  bush: '#3f6e34',
  bushLight: '#568c46',
  berry: '#df4848',
  playerCloak: '#b9782c',
  playerCloakDark: '#8b541a',
  playerHood: '#724418',
  playerScarf: '#d65c3b',
  playerSkin: '#ebb98a',
  axe: '#cfd5de',
  axeUpgraded: '#ffd66b',
  axeHandle: '#6b4a2f',
  wolf: '#6e7582',
  wolfDark: '#474e59',
  wolfAlpha: '#3d414a',
  wolfProwler: '#535a68',
  wolfEye: '#ff5a4e',
  fireCore: '#fff0a6',
  fireMid: '#ff9234',
  fireEdge: '#e6471c',
  ember: '#ffb347',
  text: { primary: '#f7ead0', muted: '#c9b48f' },
  surface: { panel: 'rgba(22, 16, 10, 0.80)', card: '#20180f', raised: '#2c2114' },
  accent: '#ffb347',
  good: '#7ad67e',
  need: { health: '#e84a3d', hunger: '#ff9f2e', warmth: '#5bc0be' },
  danger: '#ff8a7a',
  outline: 'rgba(20, 14, 6, 0.92)',
};

/** Type scale: one size, weight and unitless line-height per semantic role. */
export const TYPE = {
  title: { size: 44, weight: 700, height: 1.1 },
  heading: { size: 34, weight: 700, height: 1.15 },
  hudLarge: { size: 20, weight: 700, height: 1.2 },
  hud: { size: 17, weight: 700, height: 1.3 },
  body: { size: 16, weight: 400, height: 1.5 },
  small: { size: 13, weight: 400, height: 1.45 },
  caption: { size: 11, weight: 600, height: 1.35 },
  float: { size: 18, weight: 700, height: 1.3 },
  meterLabel: { size: 14, weight: 700, height: 1.3 },
  meterValue: { size: 14, weight: 700, height: 1.3 },
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
