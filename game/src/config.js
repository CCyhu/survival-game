// Emberwood Survival: every tuning number and colour in one place. The playfield is a
// fixed 1280x720 logical area; the renderer scales it to the window, so no rule below
// depends on the screen size. Autumn forest palette: deep pine, amber, ember orange.

export const FIELD = { width: 1280, height: 720, groundY: 664 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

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

export const BEST_KEY = 'emberwood-survival-best';

export const PALETTE = {
  skyDayTop: '#7ec8e3',
  skyDayBottom: '#cfeeda',
  skyDuskTop: '#e8915a',
  skyDuskBottom: '#f7c873',
  skyNightTop: '#0d1b2e',
  skyNightBottom: '#1d3550',
  sun: '#ffd66b',
  moon: '#f4f1de',
  hillFar: '#5d7d4a',
  hillNear: '#3e5c33',
  ground: '#6b4a2f',
  groundTop: '#7d9b4a',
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
  hudPanel: 'rgba(20, 16, 10, 0.72)',
  hudText: '#f7ead0',
  hudMuted: '#c9b48f',
  health: '#e84a3d',
  hunger: '#ff9f2e',
  accent: '#ffb347',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
