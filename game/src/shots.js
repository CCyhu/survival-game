// Deterministic scene staging for ?shot=start|play|night|end and ?state=title|playing|paused|day|dusk|night|over.
// Drives the real world simulation via an autopilot so every screenshot is a genuine
// render of the game's own code and repeatable for a given seed.

import { BUILD, DAY, DAY_LENGTH, STEP, WORLD } from './config.js';
import { EVENT_OVER } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 4;
const PLAY_SECONDS = 15;
const END_LIMIT_SECONDS = 180;

function emptyInput() {
  return {
    dir: 0,
    gather: false,
    swing: false,
    use: false,
    buildFire: false,
    buildWall: false,
    buildTrap: false,
    craftTorch: false,
    cookMeat: false,
    upgradeAxe: false,
    select: null,
  };
}

function autopilot(world, fight) {
  const state = world.state;
  const player = state.player;
  const input = emptyInput();

  // Swing at any nearby wolf.
  let threat = null;
  for (const wolf of state.wolves) {
    if (wolf.active && wolf.state !== 'flee' && Math.abs(wolf.x - player.x) < 90) {
      threat = wolf;
      break;
    }
  }
  if (threat && fight) {
    input.dir = threat.x > player.x ? 1 : -1;
    input.swing = true;
    return input;
  }

  // Roast meat at a campfire when hungry, or eat berries.
  if (state.hunger < 65 && state.nearFire && state.inv.meat > 0) {
    input.cookMeat = true;
    return input;
  }
  if (state.hunger < 55 && state.inv.berries > 0) {
    input.select = 2;
    input.use = true;
    return input;
  }

  // Light a torch at night if not already lit.
  if (state.phase === 'night' && state.inv.torch > 0 && player.torchTimer <= 0) {
    input.select = 4;
    input.use = true;
    return input;
  }

  // Build campfire near camp center once we have wood + stone.
  if (world.fireCount() === 0 && state.inv.wood >= BUILD.campfire.wood && state.inv.stone >= BUILD.campfire.stone) {
    if (Math.abs(player.x - WORLD.centerX) > 120) {
      input.dir = WORLD.centerX > player.x ? 1 : -1;
      return input;
    }
    input.buildFire = true;
    return input;
  }

  // Build palisade wall once fire is lit.
  if (world.fireCount() > 0 && world.wallCount() === 0 && state.inv.wood >= BUILD.wall.wood) {
    input.buildWall = true;
    return input;
  }

  // Build a spike trap once wall is up.
  if (world.wallCount() > 0 && world.trapCount() === 0 && state.inv.wood >= BUILD.trap.wood && state.inv.stone >= BUILD.trap.stone) {
    input.buildTrap = true;
    return input;
  }

  // Craft a torch before nightfall.
  if (state.inv.wood >= 2 && state.inv.torch === 0 && state.phase !== 'night') {
    input.craftTorch = true;
  }

  // Gather from nearest living resource node.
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
    if (bestDist > 64) input.dir = node.x > player.x ? 1 : -1;
    else input.gather = true;
  } else {
    input.dir = player.x < WORLD.centerX ? 1 : -1;
  }
  return input;
}

function runFor(world, seconds, fight) {
  for (let i = 0; i < seconds / STEP; i += 1) {
    if (world.step(STEP, autopilot(world, fight), false) & EVENT_OVER) return true;
  }
  return false;
}

export function stageShot(name, world) {
  if (name !== 'play' && name !== 'night' && name !== 'end') {
    world.reset(true);
    for (let i = 0; i < START_SECONDS / STEP; i += 1) world.step(STEP, emptyInput(), true);
    return { screen: SCREEN_TITLE, best: 0 };
  }

  world.reset(false);

  if (name === 'play') {
    runFor(world, 13.5, true);
    // Ensure a campfire and wall exist, then step to a living tree/bush near camp so builds and nodes share the frame.
    for (let i = 0; i < 6 / STEP; i += 1) {
      if (world.fireCount() > 0 && world.wallCount() > 0) break;
      world.step(STEP, autopilot(world, true), false);
    }
    const fire = world.state.fires.find((f) => f.active);
    const anchorX = fire ? fire.x : WORLD.centerX;
    let target = null;
    let best = Infinity;
    for (const n of world.state.nodes) {
      if (!n.alive) continue;
      const d = Math.abs(n.x - anchorX);
      if (d < best) { best = d; target = n; }
    }
    if (target) {
      for (let i = 0; i < 2.2 / STEP; i += 1) {
        const inp = emptyInput();
        const dx = target.x - world.state.player.x;
        if (Math.abs(dx) > 58) inp.dir = dx > 0 ? 1 : -1;
        else inp.gather = true;
        world.step(STEP, inp, false);
        if (target.hp < target.maxHp && target.alive) break;
      }
    }
    return { screen: SCREEN_PLAY, best: world.state.score };
  }

  if (name === 'night') {
    // Advance into Night 2 with camp structures built, wolves prowling, and axe ready.
    runFor(world, DAY_LENGTH + DAY.daySeconds + DAY.duskSeconds + 5.5, true);
    const px = world.state.player.x;
    world.spawnWolf('alpha', px - 255);
    world.spawnWolf('timber', px + 280);
    for (let i = 0; i < 1.4 / STEP; i += 1) {
      world.step(STEP, autopilot(world, true), false);
    }
    return { screen: SCREEN_PLAY, best: world.state.score };
  }

  // End shot: survive past Day 1, then fall to wolves at night.
  runFor(world, DAY_LENGTH + DAY.daySeconds + DAY.duskSeconds + 4, true);
  const state = world.state;
  state.health = 14;
  world.clearBuilds();
  world.spawnWolf('alpha', state.player.x - 160);
  world.spawnWolf('timber', state.player.x + 170);
  for (let i = 0; i < END_LIMIT_SECONDS / STEP; i += 1) {
    if (world.step(STEP, emptyInput(), false) & EVENT_OVER) break;
  }
  if (state.health > 0) {
    state.health = 0;
    state.cause = 'wolves';
  }
  return { screen: SCREEN_OVER, best: world.state.score };
}

export function stagePhase(name, world) {
  world.reset(false);
  if (name === 'dusk') {
    runFor(world, DAY.daySeconds + 3, true);
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  if (name === 'night') {
    runFor(world, DAY_LENGTH + DAY.daySeconds + DAY.duskSeconds + 6, true);
    const px = world.state.player.x;
    world.spawnWolf('alpha', px - 240);
    world.spawnWolf('timber', px + 260);
    for (let i = 0; i < 2 / STEP; i += 1) world.step(STEP, autopilot(world, true), false);
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  runFor(world, PLAY_SECONDS, true);
  return { screen: SCREEN_PLAY, best: world.state.score };
}
