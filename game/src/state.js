// Emberwood Survival — explicit state machine for screens, phases, and weather.
// One job: define every reachable screen and time-of-day phase as lookup tables,
// enforce legal transitions, generate contextual objectives, and handle ?state=.

// Screens. Each maps to its DOM overlay (null = canvas gameplay) and valid events.
export const STATE_TABLE = {
  title: { overlay: 'title-screen', events: ['START'] },
  playing: { overlay: null, events: ['PAUSE', 'DIE'] },
  paused: { overlay: 'pause-screen', events: ['RESUME', 'RESTART'] },
  over: { overlay: 'end-screen', events: ['RESTART'] },
};

// Phases of one 90s day. Darkness slides continuously in render.js; table holds targets.
export const PHASE_TABLE = {
  day: { darkness: 0, label: 'Daytime' },
  dusk: { darkness: 0.55, label: 'Dusk' },
  night: { darkness: 1, label: 'Night' },
};

// Legal moves: [from, event] -> to. Unlisted pairs are ignored.
const TRANSITIONS = {
  'title:START': 'playing',
  'playing:PAUSE': 'paused',
  'paused:RESUME': 'playing',
  'paused:RESTART': 'title',
  'playing:DIE': 'over',
  'over:RESTART': 'playing',
};

export class StateMachine {
  constructor() {
    this.screen = 'title';
    this.phase = 'day';
    this.phaseT = 0;
  }

  /** Attempt a transition; returns the destination screen or null if invalid. */
  transition(event) {
    const next = TRANSITIONS[`${this.screen}:${event}`];
    if (!next) return null;
    this.screen = next;
    return next;
  }

  /** Set the current time-of-day phase and reset the phase timer. */
  setPhase(phase) {
    if (!PHASE_TABLE[phase]) return;
    this.phase = phase;
    this.phaseT = 0;
  }

  get darkness() {
    return PHASE_TABLE[this.phase].darkness;
  }

  get phaseLabel() {
    return PHASE_TABLE[this.phase].label;
  }

  /**
   * Debug switcher: ?state=title|playing|paused|day|dusk|night|over|game-over|rain
   * stages that state directly for visual inspection.
   */
  applyDebugParam(search) {
    const raw = new URLSearchParams(search).get('state');
    if (!raw) return false;
    const want = raw === 'game-over' ? 'over' : raw;
    if (STATE_TABLE[want]) {
      this.screen = want;
      if (want === 'playing') this.phase = 'day';
      return true;
    }
    if (PHASE_TABLE[want]) {
      this.screen = 'playing';
      this.phase = want;
      return true;
    }
    if (want === 'rain') {
      this.screen = 'playing';
      this.phase = 'day';
      return 'rain';
    }
    return false;
  }
}

/** Return a single concise objective line for the pause menu based on live state. */
export function currentObjective(world, sm) {
  const hasFire = world.builds.some((b) => b.type === 'fire');
  const hasShelter = world.builds.some((b) => b.type === 'shelter');
  if (world.needs.health < 40) {
    return 'Low health — press F for a Bandage (2 Berries) or H to use an Herb.';
  }
  if (world.weather === 'rain' && !hasShelter) {
    return 'Heavy rain shrinks unsheltered fires — gather 8 Wood & 4 Stone and press S to build a Shelter.';
  }
  if (sm.phase === 'night') {
    return world.day >= 3
      ? 'Night wave active — watch for the Bear! Parry (!) with Space or thrust Spear (V).'
      : 'Hold the firelight through the night — parry (!) when a wolf telegraphs.';
  }
  if (sm.phase === 'dusk') {
    return hasFire
      ? 'Dusk is falling — place Walls (Q) or Traps (R) before the first wave arrives.'
      : 'Dusk is falling — gather 5 Wood & 3 Stone and press B to light a Campfire.';
  }
  if (!hasFire) {
    return 'Gather Wood & Stone (hold E) and press B to build a Campfire before dusk.';
  }
  if (!world.spear) {
    return 'Craft a Spear (V, 4W 2S) for longer combat reach, or gather Mushrooms and Herbs.';
  }
  return 'Stockpile supplies, fortify with Walls (Q) & Shelter (S), and prepare for escalating night waves.';
}
