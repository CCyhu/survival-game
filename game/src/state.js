// Explicit finite state machine for screens and day-night phases.
// Two orthogonal axes, with zero hidden boolean flags:
//
//   screens — title / playing / paused / over — controls which DOM overlay is
//     visible, whether the simulation runs live or in attract mode, and whether
//     player input is accepted.
//   phases  — day / dusk / night — controls light levels, campfire urgency,
//     wolf spawning, and ambient weather.
//
// Every screen transition goes through `transition(screen, event)` so invalid
// transitions are impossible. `?state=<name>` stages any single state directly
// (title, playing, paused, day, dusk, night, over) for isolated visual inspection.

export const SCREENS = {
  TITLE: 'title',
  PLAYING: 'playing',
  PAUSED: 'paused',
  OVER: 'over',
};

export const PHASES = {
  DAY: 'day',
  DUSK: 'dusk',
  NIGHT: 'night',
};

export const STATE_TABLE = {
  title: {
    overlay: 'title',
    world: 'attract',
    input: false,
    on: { confirm: 'playing', clickStart: 'playing' },
  },
  playing: {
    overlay: null,
    world: 'live',
    input: true,
    on: { pause: 'paused', over: 'over', hidden: 'paused' },
  },
  paused: {
    overlay: 'pause',
    world: 'frozen',
    input: false,
    on: { pause: 'playing', confirm: 'playing', clickResume: 'playing', clickRestart: 'title' },
  },
  over: {
    overlay: 'over',
    world: 'frozen',
    input: false,
    on: { confirm: 'playing', clickAgain: 'playing' },
  },
};

export const PHASE_TABLE = {
  day: { darkness: 0, wolves: false, banner: null },
  dusk: { darkness: 0.5, wolves: false, banner: 'dusk' },
  night: { darkness: 1, wolves: true, banner: 'night' },
};

export const DEBUG_STATES = ['title', 'playing', 'paused', 'day', 'dusk', 'night', 'over'];

/** Return the next screen for `event` from `screen`, or `screen` if no transition applies. */
export function transition(screen, event) {
  const row = STATE_TABLE[screen];
  if (!row) return screen;
  return row.on[event] || screen;
}

/** Extract a validated `?state=` parameter from a URL search string, or null. */
export function debugStateFromSearch(search) {
  const name = new URLSearchParams(search).get('state');
  return DEBUG_STATES.includes(name) ? name : null;
}
