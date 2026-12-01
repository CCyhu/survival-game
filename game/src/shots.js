// Emberwood Survival — screenshot scenes. One clear job: stage the 4 shots.
// Reads ?shot=start|play|night|end&seed= from the URL and arranges the world
// so each screenshot shows the game at its most complete, deterministically.
import { CONFIG } from './config.js';

function stockUp(world) {
  world.inv.wood = 14;
  world.inv.stone = 8;
  world.inv.berries = 6;
  world.inv.meat = 2;
  world.inv.torch = 0;
  world.inv.mushroom = 3;
  world.inv.herb = 2;
}

function buildCamp(world) {
  world.fires.push({ x: 1080 });
  world.walls.push({ x: 980, hp: 3 });
  world.shelters.push({ x: 1150 });
}

export function applyShot(scene, world) {
  const p = world.player;
  p.x = 1200;
  p.facing = 1;
  if (scene === 'start') {
    world.state = 'title';
    world.day = 1;
    world.dayTime = 12;
    world.phase = 'day';
    world.weather = 'clear';
    buildCamp(world);
    return;
  }
  if (scene === 'play') {
    world.state = 'playing';
    world.started = true;
    world.day = 1;
    world.dayTime = 20;
    world.phase = 'day';
    world.weather = 'clear';
    stockUp(world);
    buildCamp(world);
    world.fires.push({ x: 1240 });
    p.x = 1180;
    // A fresh gather in progress, mid-swing of the axe.
    p.gatherNode = world.nodes.find((n) => n.kind === 'oak') || null;
    p.gatherT = 0.55;
    p.swingT = 0.2;
    world.floaters[0] = { active: true, x: 1180, y: 470, text: '+2 Wood', life: 1.2, color: '#ffffff' };
    world.score = 164;
    return;
  }
  if (scene === 'night') {
    world.state = 'playing';
    world.started = true;
    world.day = 3;
    world.dayTime = CONFIG.daySeconds + CONFIG.duskSeconds + 10;
    world.phase = 'night';
    world.weather = 'rain';
    stockUp(world);
    buildCamp(world);
    world.fires.push({ x: 1240 });
    p.x = 1180;
    p.hp = 82;
    p.hunger = 88;
    p.warmth = 76;
    p.torchLeft = 14;
    p.spears = 1;
    p.axe2 = true;
    world.score = 486;
    world.wave.index = 1;
    world.wave.total = 2;
    // Threats on screen: timber pacing, prowler lunging in, alpha telegraphing.
    const kinds = ['timber', 'prowler', 'alpha'];
    const xs = [980, 1420, 1330];
    for (let i = 0; i < 3; i++) {
      const w = world.wolves[i];
      w.active = true;
      w.kind = kinds[i];
      w.x = xs[i];
      w.hp = w.maxHp = kinds[i] === 'alpha' ? 6 : kinds[i] === 'prowler' ? 1 : 2;
      w.state = kinds[i] === 'alpha' ? 'telegraph' : kinds[i] === 'prowler' ? 'lunge' : 'pace';
      w.t = 0.3;
      w.facing = xs[i] < p.x ? 1 : -1;
    }
    const b = world.bear;
    b.active = true;
    b.x = 900;
    b.hp = 9;
    b.state = 'approach';
    b.facing = 1;
    world.banner = { title: 'Day 3 — Rain Night', sub: 'Rain, lightning, and waves of wolves.', t: 5 };
    // A spear mid-flight for the "something happening" read.
    world.projectiles[0] = { active: false, x: 0, y: 0, vx: 0, dmg: 2 };
    world.floaters[0] = { active: true, x: 1380, y: 470, text: '-3', life: 1.0, color: '#ff5a4e' };
    return;
  }
  if (scene === 'end') {
    world.state = 'over';
    world.started = true;
    world.day = 4;
    world.dayTime = CONFIG.daySeconds + CONFIG.duskSeconds + 8;
    world.phase = 'night';
    world.weather = 'rain';
    stockUp(world);
    buildCamp(world);
    p.x = 1180;
    p.hp = 0;
    p.hunger = 64;
    p.warmth = 42;
    p.spears = 1;
    p.axe2 = true;
    world.score = 815;
    world.gathered = 48;
    world.repelled = 9;
    world.bearsRepelled = 1;
    world.cause = 'Taken by the bear';
    world.wave.index = 1;
    world.wave.total = 1;
    const b = world.bear;
    b.active = true;
    b.x = 950;
    b.hp = 7;
    b.state = 'approach';
    b.facing = 1;
    return;
  }
}

export function shotFromUrl() {
  const m = /[?&]shot=(start|play|night|end)/.exec(window.location.search);
  const s = /[?&]seed=(\d+)/.exec(window.location.search);
  return { shot: m ? m[1] : null, seed: s ? parseInt(s[1], 10) : 1 };
}
