// Explicit game state machine: screen states (title/playing/paused/over), day phases (day/dusk/night) and ?state= debug switch.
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
  world.prevState = from;
  world.state = next;
  world.stateChangedAt = world.time;
  // Trigger subtle iris/curtain wipe on major screen transitions (title ↔ playing ↔ over).
  if ((from === 'title' && next === 'playing') || next === 'over' || next === 'title') {
    world.transitionT = 1.0;
  }
  if (next === 'playing' && from === 'title') world.started = true;
  if (next === 'over') world.overAt = world.time;
}

export function debugStateFromUrl() {
  const m = /[?&]state=(title|playing|paused|over)/.exec(window.location.search);
  return m ? m[1] : null;
}
