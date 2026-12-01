// Emberwood Survival — deterministic setups for automated screenshots.
// One job: stage ?shot=start|play|night|end&seed=<n> in fixed, legible states
// showcasing day/night, rain weather, shelter, spear, wolves, bear, and HUD.

import { WORLD, DAY, PLAYER, WOLF_TYPES } from './config.js';
import { createWorld } from './world.js';

export function setupShot(name, seed) {
  const world = createWorld(seed);
  const p = world.player;

  if (name === 'start') {
    world.dayT = 14;
    world.banner = null;
    return { world, screen: 'title', dayT: 14 };
  }

  if (name === 'play') {
    // Mid-day: survivor beside campfire + shelter + chopped oak + mushrooms & herbs visible.
    world.dayT = 22;
    world.weather = 'clear';
    world.inv.wood = 9;
    world.inv.stone = 5;
    world.inv.berries = 5;
    world.inv.meat = 1;
    world.inv.torch = 1;
    world.inv.mushrooms = 2;
    world.inv.herbs = 2;
    p.x = 930;
    p.facing = 1;
    p.sheltered = false;
    world.builds.push({ type: 'shelter', x: 760, hp: 99, maxHp: 99, lit: false, triggers: 0 });
    world.builds.push({ type: 'fire', x: 760, hp: 99, maxHp: 99, lit: true, triggers: 0 });
    world.builds.push({ type: 'wall', x: 640, hp: PLAYER.wallHp, maxHp: PLAYER.wallHp, lit: false, triggers: 0 });
    // Place oak, mushroom, and herb clearly in camera view without crowding any rock beneath them.
    const oak = world.nodes.find((n) => n.kind === 'oak');
    const shroom = world.nodes.find((n) => n.kind === 'mushroom');
    const herb = world.nodes.find((n) => n.kind === 'herb');
    if (oak) { oak.x = 1005; oak.hits = 2; }
    if (shroom) { shroom.x = 1125; shroom.hits = 2; }
    if (herb) { herb.x = 1235; herb.hits = 2; }
    for (const n of world.nodes) {
      if (n !== oak && n !== shroom && n !== herb && n.x > 700 && n.x < 1300) {
        if (Math.abs(n.x - 1005) < 60 || Math.abs(n.x - 760) < 65 || Math.abs(n.x - 1125) < 55) {
          n.x = n.x < 900 ? 540 : 1380;
        }
      }
    }
    world.floats[0] = { active: true, x: 1005, y: WORLD.groundY - 125, vy: -30, life: 1.0, max: 1.15, text: '+2 Wood', color: '#f7f1e3' };
    world.banner = {
      text: 'Day 1 — Clear Dawn',
      sub: 'Forecast: Clear skies · 2 wolves tonight',
      until: 3.5,
      total: 4.0,
    };
    world.time = 1.2;
    world.gathered = 12;
    world.score = 164;
    return { world, screen: 'playing', dayT: 22 };
  }

  if (name === 'night') {
    // Day 3 Rainstorm Night: shelter protecting campfire, spike trap, wall, Spear & Axe II,
    // Bear charging from left, wolves with "!" parry telegraph & hit flash, off-screen threat arrow.
    world.day = 3;
    world.dayT = DAY.day + DAY.dusk + 12;
    world.weather = 'rain';
    world.waveIndex = 1;
    world.waveCount = 2;
    world.spear = true;
    world.axe2 = true;
    world.inv.wood = 14;
    world.inv.stone = 8;
    world.inv.berries = 6;
    world.inv.meat = 2;
    world.inv.torch = 0;
    world.inv.mushrooms = 3;
    world.inv.herbs = 2;
    world.needs.health = 82;
    world.needs.hunger = 88;
    world.needs.warmth = 76;
    p.x = 1180;
    p.facing = 1;
    p.torchT = 14;
    p.sheltered = true;
    p.swingAnim = 0.45;
    world.builds.push({ type: 'shelter', x: 1140, hp: 99, maxHp: 99, lit: false, triggers: 0 });
    world.builds.push({ type: 'fire', x: 1120, hp: 99, maxHp: 99, lit: true, triggers: 0 });
    world.builds.push({ type: 'wall', x: 980, hp: 3, maxHp: PLAYER.wallHp, lit: false, triggers: 0 });
    world.builds.push({ type: 'trap', x: 1320, hp: 2, maxHp: PLAYER.trapHp, lit: false, triggers: 0 });

    const threats = [
      { variant: 'bear', x: 855, state: 'approach', stateT: 0.4, hp: 7, flash: 0 },
      { variant: 'prowler', x: 1455, state: 'telegraph', stateT: 0.25, hp: 2, flash: 0 },
      { variant: 'timber', x: 1555, state: 'recover', stateT: 0.2, hp: 1, flash: 0.14 },
      { variant: 'alpha', x: 420, state: 'approach', stateT: 0, hp: 6, flash: 0 }, // off-screen left chevron
    ];
    // Clear small ground nodes right under the Bear and wolves in this staged frame.
    for (const n of world.nodes) {
      if (Math.abs(n.x - 855) < 55 || Math.abs(n.x - 1555) < 55 || Math.abs(n.x - 1455) < 45) {
        n.x = n.x < 1100 ? 690 : 1690;
      }
    }
    threats.forEach((s, i) => {
      const slot = world.wolfPool[i];
      const t = WOLF_TYPES[s.variant];
      slot.active = true;
      slot.variant = s.variant;
      slot.isBear = s.variant === 'bear';
      slot.hp = s.hp;
      slot.maxHp = t.hp;
      slot.x = s.x;
      slot.state = s.state;
      slot.stateT = s.stateT;
      slot.dir = s.x < p.x ? 1 : -1;
      slot.hitFlashT = s.flash;
    });
    world.floats[0] = { active: true, x: 1550, y: WORLD.groundY - 92, vy: -30, life: 0.95, max: 1.15, text: '-3', color: '#ff7a6e' };
    world.banner = null;
    world.score = 486;
    return { world, screen: 'playing', dayT: world.dayT };
  }

  // end: fallen on Day 4 night after surviving 3 days and repelling threats.
  world.day = 4;
  world.dayT = DAY.day + DAY.dusk + 10;
  world.weather = 'rain';
  world.needs.health = 0;
  world.needs.hunger = 64;
  world.needs.warmth = 42;
  world.cause = 'Taken by the Bear';
  world.inv.wood = 10;
  world.inv.stone = 6;
  world.inv.berries = 3;
  world.inv.meat = 3;
  world.inv.mushrooms = 2;
  world.inv.herbs = 1;
  world.score = 815;
  world.kills = 9;
  world.bearsRepelled = 1;
  world.gathered = 48;
  world.spear = true;
  world.axe2 = true;
  world.banner = null;
  p.x = 1180;
  world.builds.push({ type: 'shelter', x: 1120, hp: 99, maxHp: 99, lit: false, triggers: 0 });
  world.builds.push({ type: 'fire', x: 1120, hp: 99, maxHp: 99, lit: true, triggers: 0 });
  const bear = world.wolfPool[0];
  bear.active = true;
  bear.variant = 'bear';
  bear.isBear = true;
  bear.hp = 4;
  bear.maxHp = WOLF_TYPES.bear.hp;
  bear.x = 1245;
  bear.state = 'pace';
  bear.stateT = 1.0;
  bear.dir = -1;
  return { world, screen: 'over', dayT: world.dayT };
}

export const SHOT_NAMES = ['start', 'play', 'night', 'end'];
