// Emberwood Survival — the game's states, as tables, not scattered flags.
// One job: name every screen and every time-of-day phase the game can be in,
// the events that move between them, and a ?state= switcher that renders any
// one of them alone for a visual check.

// Screens. Each has the DOM overlay it shows (null means the canvas alone)
// and the events it answers. An event not listed for a screen is ignored.
export const STATE_TABLE = {
  title: { overlay: 'title-screen', events: ['START'] },
  playing: { overlay: null, events: ['PAUSE', 'DIE'] },
  paused: { overlay: 'pause-screen', events: ['RESUME', 'RESTART'] },
  over: { overlay: 'end-screen', events: ['RESTART'] },
};

// Phases of one day. darkness is 0 in full daylight and 1 at full night.
export const PHASE_TABLE = {
  day: { darkness: 0, label: 'Daytime' },
  dusk: { darkness: 0.55, label: 'Dusk' },
  night: { darkness: 1, label: 'Night' },
};

// Legal moves: [from, event] -> to. Anything not in the table is a no-op.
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
    this.phaseT = 0; // seconds into the current phase
  }

  // Returns the new screen, or null when the event does nothing here.
  transition(event) {
    const next = TRANSITIONS[`${this.screen}:${event}`];
    if (!next) return null;
    this.screen = next;
    return next;
  }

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

  // Debug switcher: ?state=title|playing|paused|day|dusk|night|over renders
  // that state alone, with mock data, so every state can be eyeballed in one
  // pass. A screen name sets the screen; a phase name sets the phase and
  // leaves the screen on playing.
  applyDebugParam(search) {
    const want = new URLSearchParams(search).get('state');
    if (!want) return false;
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
    return false;
  }
}
