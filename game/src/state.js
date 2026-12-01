// The game's state machine, in one table. Two axes, no hidden booleans:
//
//   screens — title / playing / paused / over — what the player sees, which DOM
//     overlay is up, and whether the world runs;
//   phases — day / dusk / night — where the clock is inside a playing game, and
//     what the world is allowed to do (wolves only spawn at night).
//
// A transition is a table lookup: `transition(screen, event)` returns the next
// screen, or the same one when the event means nothing there. The loop never
// sets a screen by hand. `?state=<name>` stages one state alone for a look —
// title, playing, paused, day, dusk, night or over — so every state can be
// rendered and checked without playing through to it.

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

/**
 * One row per screen: which DOM overlay it shows (null means none), whether the
 * world advances, whether the player can act, and which events move it where.
 * `world: 'attract'` runs the clock with nothing able to hurt or score, the
 * living backdrop behind the title card.
 */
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
    on: { pause: 'playing', confirm: 'playing', clickResume: 'playing' },
  },
  over: {
    overlay: 'over',
    world: 'frozen',
    input: false,
    on: { confirm: 'playing', clickAgain: 'playing' },
  },
};

/** One row per phase: what the light is doing and what the night brings. */
export const PHASE_TABLE = {
  day: { darkness: 0, wolves: false, banner: null },
  dusk: { darkness: 0.5, wolves: false, banner: 'dusk' },
  night: { darkness: 1, wolves: true, banner: 'night' },
};

/** Every state the `?state=` switcher can stage, in the order it lists them. */
export const DEBUG_STATES = ['title', 'playing', 'paused', 'day', 'dusk', 'night', 'over'];

/** The next screen for `event` in `screen`, or `screen` when nothing moves. */
export function transition(screen, event) {
  const row = STATE_TABLE[screen];
  if (!row) return screen;
  return row.on[event] || screen;
}

/** The `?state=` value from a query string, or null when it names no state. */
export function debugStateFromSearch(search) {
  const name = new URLSearchParams(search).get('state');
  return DEBUG_STATES.includes(name) ? name : null;
}
