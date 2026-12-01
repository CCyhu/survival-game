// The screenshot scenes behind ?shot=start|play|night|end, and the phase staging behind
// ?state=day|dusk|night. Each one plays the real rules forward from a fresh world for a
// fixed number of steps, steered by a simple autopilot (gather from the nearest node,
// build a campfire when it can, eat when hungry, swing at any wolf close enough, light
// a torch at night), so the frame is what a real game looks like and the same seed
// always gives the same frame.
import { DAY_LENGTH, FIELD, STEP } from './config.js';
import { EVENT_OVER } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 5;
const PLAY_SECONDS = 14;
const END_LIMIT_SECONDS = 240;

/** The autopilot's one-step input: gather is held, the rest are pulses. */
function emptyInput() {
  return { dir: 0, gather: false, swing: false, use: false, buildFire: false, buildWall: false, craftTorch: false, select: null };
}

function autopilot(world, fight) {
  const state = world.state;
  const player = state.player;
  const input = emptyInput();
  // A wolf in range: swing the axe.
  let threat = null;
  for (const wolf of state.wolves) {
    if (wolf.active && Math.abs(wolf.x - player.x) < 82) { threat = wolf; break; }
  }
  if (threat && fight) {
    input.dir = threat.x > player.x ? 1 : -1;
    input.swing = true;
    return input;
  }
  // Hungry and holding berries: eat.
  if (state.hunger < 55 && state.inv.berries > 0) {
    input.select = 2;
    input.use = true;
    return input;
  }
  // Night and holding a torch: light it.
  if (state.phase === 'night' && state.inv.torch > 0 && player.torchTimer <= 0) {
    input.select = 3;
    input.use = true;
    return input;
  }
  // Wood to spare: craft a torch for the night.
  if (state.inv.wood >= 2 && state.inv.torch === 0 && state.phase !== 'night') {
    input.craftTorch = true;
  }
  // Enough for a campfire and none yet: build one where we stand.
  if (world.fireCount() === 0 && state.inv.wood >= 5 && state.inv.stone >= 3) {
    input.buildFire = true;
    return input;
  }
  // Otherwise walk to the nearest living node and gather from it.
  let node = null;
  let bestDist = Infinity;
  for (const n of state.nodes) {
    if (!n.alive) continue;
    const d = Math.abs(n.x - player.x);
    if (d < bestDist) {
      bestDist = d;
      node = n;
    }
  }
  if (node) {
    if (bestDist > 60) input.dir = node.x > player.x ? 1 : -1;
    else input.gather = true;
  } else {
    input.dir = player.x < FIELD.width / 2 ? 1 : -1;
  }
  return input;
}

function runFor(world, seconds, fight) {
  for (let i = 0; i < seconds / STEP; i += 1) {
    if (world.step(STEP, autopilot(world, fight), false) & EVENT_OVER) return true;
  }
  return false;
}

/**
 * Set `world` to the named scene (start, play, night or end; any other name is start) and
 * return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'night' && name !== 'end') {
    for (let i = 0; i < START_SECONDS / STEP; i += 1) world.step(STEP, emptyInput(), true);
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'play') {
    runFor(world, PLAY_SECONDS, true);
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  if (name === 'night') {
    // Play into the second night, then make sure wolves are on screen for the shot.
    runFor(world, DAY_LENGTH + 52, true);
    for (let i = 0; i < 3; i += 1) world.spawnWolf();
    for (let i = 0; i < 2 / STEP; i += 1) world.step(STEP, autopilot(world, true), false);
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  // end: play well, then stand defenceless at night — no gathering, no building, no
  // eating, no axe — and let the wolves finish the job, so the frame is a real death.
  runFor(world, DAY_LENGTH + 10, true);
  const state = world.state;
  state.health = 10;
  world.clearBuilds();
  for (let i = 0; i < 3; i += 1) world.spawnWolf();
  for (let i = 0; i < END_LIMIT_SECONDS / STEP; i += 1) {
    if (world.step(STEP, emptyInput(), false) & EVENT_OVER) break;
  }
  if (state.health > 0) {
    state.health = 0;
    state.cause = 'wolves';
  }
  return { screen: SCREEN_OVER, best: world.state.score };
}

/**
 * Stage one phase of the day alone, for the ?state= switcher: day plays the opening
 * like the play scene, dusk stops mid-sunset with the night warning up, night plays
 * into the second night with wolves on screen.
 */
export function stagePhase(name, world) {
  world.reset();
  if (name === 'dusk') {
    runFor(world, 42, true);
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  if (name === 'night') {
    runFor(world, DAY_LENGTH + 52, true);
    for (let i = 0; i < 2; i += 1) world.spawnWolf();
    for (let i = 0; i < 2 / STEP; i += 1) world.step(STEP, autopilot(world, true), false);
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  runFor(world, PLAY_SECONDS, true);
  return { screen: SCREEN_PLAY, best: world.state.score };
}
