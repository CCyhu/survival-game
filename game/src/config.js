// Emberwood Survival — every tuning number, colour and type size in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to the
// window, so no rule below depends on the screen size.
//
// Colours are semantic tokens, not raw values: a token names a job (sky at dusk,
// the health fill, danger text) and the renderer and page only ever use tokens.
// Measured contrast on the dark panel (#20180f): primary text 14.71:1, muted text
// 8.68:1, accent 9.83:1, danger 7.65:1 — all pass 4.5:1. The one pair that failed
// in v1.0 was light text drawn *inside* the health/hunger fills (3.22:1 and
// 1.72:1), so the HUD now puts every label and number outside the fill.
//
// Type is one small scale: each role is a single decision of size, weight and
// line-height, and headings descend with their level (44 title, 34 heading).
// Autumn forest palette: deep pine, amber, ember orange.

export const FIELD = { width: 1280, height: 720, groundY: 664 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** The canvas buffer is scaled by devicePixelRatio, capped here so a 3x phone screen does not triple the pixels. */
export const DPR_MAX = 2;

/** One full day: 40 s of daylight, a 6 s dusk, then 20 s of night. */
export const DAY = { daySeconds: 40, duskSeconds: 6, nightSeconds: 20 };
export const DAY_LENGTH = DAY.daySeconds + DAY.duskSeconds + DAY.nightSeconds;

export const PLAYER = {
  radius: 26,
  speed: 290,
  swingRange: 82,
  swingCooldown: 0.55, // seconds between axe swings
  gatherRange: 88,
  gatherTime: 0.45, // seconds of chopping per hit
  invulnerable: 1.0,
  maxHealth: 100,
  maxHunger: 100,
};

export const NEEDS = {
  hungerDrain: 0.62, // hunger points lost per second
  starveDamage: 2.2, // health lost per second while hunger is 0
  berryHunger: 34, // hunger restored by eating berries
  berryHealth: 6, // health restored by eating berries
  regenHungerAbove: 70, // health regens only while hunger is above this
  regenPerSecond: 1.4,
};

export const NODES = {
  tree: { hp: 3, yield: 2, resource: 'wood', label: 'Wood' },
  rock: { hp: 3, yield: 2, resource: 'stone', label: 'Stone' },
  bush: { hp: 1, yield: 2, resource: 'berries', label: 'Berries' },
};

export const BUILD = {
  campfire: { wood: 5, stone: 3, max: 3, lightRadius: 215 },
  wall: { wood: 4, max: 4, hp: 3 },
};

export const TORCH = { wood: 1, seconds: 12, lightRadius: 155 };

export const WOLF = {
  maxCount: 5,
  speed: 96,
  speedPerNight: 9,
  hp: 2,
  bite: 12,
  biteCooldown: 1.2,
};

export const SCORE = { perDay: 100, perWolf: 25, perGather: 2, perBuild: 10 };

/** Object-pool sizes: nothing in the inner loop allocates, so the pools are sized up front. */
export const POOLS = { wolves: 6, particles: 140, floats: 24, fires: 3, walls: 4 };

/** Weather: leaves drift by day, fireflies by night, both from the particle pool. */
export const WEATHER = {
  leafEvery: 0.7, // seconds between falling leaves, on average
  fireflyCount: 14, // fireflies kept aloft through the night
  fireflyEvery: 0.4,
};

export const BEST_KEY = 'emberwood-survival-best';

/**
 * Semantic colour tokens. `sky` holds one gradient per phase of the day; `need`
 * holds the two survival meters; `danger` is the one warning hue and is never
 * used for anything else; `text` and `surface` are the HUD's ink and panels.
 */
export const TOKENS = {
  sky: {
    day: { top: '#7ec8e3', bottom: '#cfeeda' },
    dusk: { top: '#e8915a', bottom: '#f7c873' },
    night: { top: '#0d1b2e', bottom: '#1d3550' },
  },
  sun: '#ffd66b',
  moon: '#f4f1de',
  hillFar: '#5d7d4a',
  hillNear: '#3e5c33',
  pine: '#2c4630',
  ground: '#6b4a2f',
  groundTop: '#7d9b4a',
  nightShade: '#0d1b2e',
  treeTrunk: '#5a3d24',
  treeCanopy: ['#c97b2d', '#d99a3d', '#7d9b4a', '#b45a2a'],
  rock: '#8a8f98',
  rockDark: '#6b7280',
  bush: '#4a7a3d',
  berry: '#d64545',
  playerCloak: '#b4762a',
  playerHood: '#7a4a1a',
  playerSkin: '#e8b98a',
  axe: '#c8ccd4',
  axeHandle: '#6b4a2f',
  wolf: '#6b7280',
  wolfDark: '#4b5563',
  wolfEye: '#ff5a4e',
  fireCore: '#ffd66b',
  fireMid: '#ff8a3d',
  fireEdge: '#e84a1d',
  ember: '#ffb347',
  text: { primary: '#f7ead0', muted: '#c9b48f' },
  surface: { panel: 'rgba(20, 16, 10, 0.72)', card: '#20180f', raised: '#2a2013' },
  accent: '#ffb347',
  need: { health: '#e84a3d', hunger: '#ff9f2e' },
  danger: '#ff8a7a',
  outline: 'rgba(24, 16, 6, 0.9)',
};

/** One type scale for the whole game: size, weight and unitless line-height per role. */
export const TYPE = {
  title: { size: 44, weight: 700, height: 1.1 },
  heading: { size: 34, weight: 700, height: 1.15 },
  hudLarge: { size: 22, weight: 700, height: 1.2 },
  hud: { size: 18, weight: 700, height: 1.3 },
  body: { size: 17, weight: 400, height: 1.5 },
  small: { size: 14, weight: 400, height: 1.45 },
  caption: { size: 12, weight: 400, height: 1.4 },
  float: { size: 19, weight: 700, height: 1.3 },
  meterLabel: { size: 16, weight: 700, height: 1.3 },
  meterValue: { size: 16, weight: 700, height: 1.3 },
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
