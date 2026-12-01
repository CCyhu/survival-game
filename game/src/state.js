// Explicit game state machine: title / playing / paused / game-over, each
// crossed with the day phase (day / dusk / night). States are named the way
// the game talks about them; a ?state= URL switcher jumps straight to one
// for debugging (state-machine skill).
import { CONFIG } from './config.js';

export const STATES = ['title', 'playing', 'paused', 'over'];
export const PHASES = ['day', 'dusk', 'night'];

// Phase from the day clock (seconds into the 90s day).
export function phaseFor(dayTime) {
  if (dayTime < CONFIG.dayEnd) return 'day';
  if (dayTime < CONFIG.duskEnd) return 'dusk';
  return 'night';
}

// Read ?state=title|playing|paused|over from the URL, if present.
export function debugStateFromUrl() {
  const m = /[?&]state=(title|playing|paused|over)/.exec(window.location.search);
  return m ? m[1] : null;
}

// Weather for a day, drawn from the world's seeded rng (deterministic).
// Day 1 is always clear; later days can rain.
export function weatherForDay(world, day) {
  if (day <= 1) return 'clear';
  const roll = world.rng();
  if (day === 2) return roll < 0.4 ? 'rain' : 'clear';
  return roll < 0.55 ? 'rain' : 'clear';
}

// How many wolves tonight (shown in the dawn forecast banner).
export function wolvesTonight(day) {
  return 2 + day;
}

// Move the world between UI states, stamping the change time for transitions.
export function transition(world, next) {
  world.prevState = world.state;
  world.state = next;
  world.stateChangedAt = world.time;
}
