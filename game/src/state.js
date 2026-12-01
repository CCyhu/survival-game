// Emberwood Survival — explicit state machine. One clear job: game states.
// Screen states: title, playing, paused, over. Day phases: day, dusk, night.
// A ?state=title|playing|paused|over URL switch renders that state for debug.
export const STATE_TABLE = {
  title: { canMove: false, canGather: false, showHud: true, showWorld: true },
  playing: { canMove: true, canGather: true, showHud: true, showWorld: true },
  paused: { canMove: false, canGather: false, showHud: true, showWorld: true },
  over: { canMove: false, canGather: false, showHud: true, showWorld: true },
};

export const PHASE_TABLE = {
  day: { label: 'Daytime', sky: 'day' },
  dusk: { label: 'Dusk', sky: 'dusk' },
  night: { label: 'Night', sky: 'night' },
};

export function phaseFor(dayTime, cfg) {
  if (dayTime < cfg.daySeconds) return 'day';
  if (dayTime < cfg.daySeconds + cfg.duskSeconds) return 'dusk';
  return 'night';
}

export function transition(world, next) {
  const from = world.state;
  if (from === next) return;
  if (!STATE_TABLE[next]) return;
  world.state = next;
  world.stateChangedAt = world.time;
  if (next === 'playing' && from === 'title') world.started = true;
  if (next === 'over') world.overAt = world.time;
}

export function debugStateFromUrl() {
  const m = /[?&]state=(title|playing|paused|over)/.exec(window.location.search);
  return m ? m[1] : null;
}
