// Emberwood Survival — world simulation. One clear job: the game rules.
// Needs, gathering, crafting, combat, wolf/bear AI, waves, weather, dawn.
// Deterministic: mulberry32(seed); nodes placed on a jittered grid (never
// rejection sampling, which can hang). Object pools for particles/floaters.
import { CONFIG, COSTS } from './config.js';
import { phaseFor } from './state.js';

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function wolfWavePlan(day) {
  // Wolves tonight grow with the day; a bear joins from Day 3.
  return { wolves: 2 + day, bears: day >= 3 ? 1 : 0 };
}

export function effectiveFireRadius(world) {
  const raining = world.weather === 'rain';
  if (!raining) return CONFIG.fireRadius;
  return world.player.sheltered ? CONFIG.fireRadius : 140;
}

function makePool(n, factory) {
  const arr = [];
  for (let i = 0; i < n; i++) arr.push(factory());
  return arr;
}

export function createWorld(seed = 1) {
  const rng = mulberry32(seed);
  const nodes = [];
  // Jittered grid: 22 slots across 2220px, never overlapping, never hanging.
  const kinds = ['oak', 'pine', 'rock', 'bush', 'mushroom', 'herb'];
  const weights = [0.3, 0.25, 0.15, 0.12, 0.1, 0.08];
  for (let i = 0; i < 22; i++) {
    const x = 90 + i * 100 + rng() * 60;
    let r = rng();
    let kind = kinds[0];
    for (let k = 0; k < kinds.length; k++) {
      if (r < weights[k]) { kind = kinds[k]; break; }
      r -= weights[k];
    }
    nodes.push({ kind, x, hp: kind === 'rock' ? 3 : 2, maxHp: kind === 'rock' ? 3 : 2, y: 0 });
  }
  const world = {
    seed, rng, time: 0, day: 1, dayTime: 0, phase: 'day',
    weather: 'clear', state: 'title', started: false, overAt: 0, stateChangedAt: 0,
    player: {
      x: 1200, y: 0, facing: 1, moving: false, walkPhase: 0,
      hp: 100, hunger: 100, warmth: 100,
      axe2: false, spears: 0, spearCd: 0, torchLeft: 0,
      swingT: 0, swingCd: 0, hurtT: 0, sheltered: false, gatherT: 0, gatherNode: null,
    },
    inv: { wood: 0, stone: 0, berries: 0, meat: 0, torch: 0, mushroom: 0, herb: 0 },
    nodes,
    fires: [], walls: [], traps: [], shelters: [],
    wolves: makePool(CONFIG.maxWolves, () => ({
      active: false, kind: 'timber', x: 0, y: 0, hp: 2, maxHp: 2,
      state: 'approach', t: 0, facing: -1, walkPhase: 0, flashT: 0, chewT: 0,
    })),
    bear: {
      active: false, x: 0, y: 0, hp: 12, maxHp: 12, state: 'approach', t: 0,
      facing: -1, walkPhase: 0, flashT: 0, smashT: 0,
    },
    projectiles: makePool(4, () => ({ active: false, x: 0, y: 0, vx: 0, dmg: 2 })),
    particles: makePool(160, () => ({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, max: 1, color: '#fff', size: 2 })),
    floaters: makePool(24, () => ({ active: false, x: 0, y: 0, text: '', life: 0, color: '#fff' })),
    leaves: makePool(40, () => ({ x: 0, y: 0, vy: 0, sway: 0, seed: 0 })),
    fireflies: makePool(24, () => ({ x: 0, y: 0, phase: 0 })),
    raindrops: makePool(120, () => ({ x: 0, y: 0, speed: 0 })),
    score: 0, gathered: 0, repelled: 0, bearsRepelled: 0,
    wave: { index: 0, total: 0, spawned: 0, timer: 0, bearsSpawned: 0 },
    shake: 0, cause: '',
    banner: { title: '', sub: '', t: 0 },
    forecast: { weather: 'clear', wolves: 3 },
    muted: false,
  };
  for (const l of world.leaves) { l.x = rng() * 2400; l.y = rng() * 400; l.vy = 20 + rng() * 30; l.sway = rng() * 6.28; l.seed = rng() * 6.28; }
  for (const f of world.fireflies) { f.x = rng() * 2400; f.y = 300 + rng() * 220; f.phase = rng() * 6.28; }
  for (const r of world.raindrops) { r.x = rng() * 1280; r.y = rng() * 720; r.speed = 500 + rng() * 300; }
  startDay(world, true);
  return world;
}

export function startDay(world, first = false) {
  const plan = wolfWavePlan(world.day);
  world.forecast = {
    weather: world.day >= 2 && world.rng() < 0.35 ? 'rain' : 'clear',
    wolves: plan.wolves,
  };
  world.weather = world.forecast.weather;
  const dawn = world.weather === 'rain' ? 'Rainy Dawn' : 'Clear Dawn';
  world.banner = {
    title: `Day ${world.day} — ${dawn}`,
    sub: `Forecast: ${world.weather === 'rain' ? 'Rain' : 'Clear skies'} · ${plan.wolves} wolves tonight`,
    t: 4,
  };
  // Dawn regrows everything; dawn bonus after the first day.
  for (const n of world.nodes) n.hp = n.maxHp;
  if (!first) {
    world.score += CONFIG.dawnBonus;
    addFloater(world, world.player.x, 420, `+${CONFIG.dawnBonus} DAWN BONUS`, '#f2c14e');
  }
}

function addFloater(world, x, y, text, color) {
  const f = world.floaters.find((o) => !o.active) || world.floaters[0];
  f.active = true; f.x = x; f.y = y; f.text = text; f.life = 1.4; f.color = color;
}

function burst(world, x, y, color, n = 10, speed = 90) {
  let made = 0;
  for (const p of world.particles) {
    if (made >= n) break;
    if (p.active) continue;
    p.active = true;
    p.x = x; p.y = y;
    const a = Math.random() * 6.283;
    const s = speed * (0.4 + Math.random() * 0.8);
    p.vx = Math.cos(a) * s;
    p.vy = Math.sin(a) * s - 40;
    p.life = p.max = 0.5 + Math.random() * 0.4;
    p.color = color;
    p.size = 2 + Math.random() * 2;
    made++;
  }
}

function nearestFire(world, x) {
  let best = null;
  let bd = 1e9;
  for (const f of world.fires) {
    const d = Math.abs(f.x - x);
    if (d < bd) { bd = d; best = f; }
  }
  return { fire: best, dist: bd };
}

function hasItems(inv, cost) {
  return Object.entries(cost).every(([k, v]) => (inv[k] || 0) >= v);
}
function payItems(inv, cost) {
  for (const [k, v] of Object.entries(cost)) inv[k] -= v;
}

function spawnWolf(world, kind) {
  const w = world.wolves.find((o) => !o.active);
  if (!w) return;
  const fromLeft = Math.random() < 0.5;
  w.active = true;
  w.kind = kind;
  w.x = fromLeft ? -40 : CONFIG.worldWidth + 40;
  w.y = 0;
  w.maxHp = kind === 'alpha' ? 6 : kind === 'prowler' ? 1 : 2;
  w.hp = w.maxHp;
  w.state = 'approach';
  w.t = 0;
  w.facing = fromLeft ? 1 : -1;
  w.flashT = 0;
}

function spawnBear(world) {
  const b = world.bear;
  if (b.active) return;
  const fromLeft = Math.random() < 0.5;
  b.active = true;
  b.x = fromLeft ? -60 : CONFIG.worldWidth + 60;
  b.hp = b.maxHp = 12;
  b.state = 'approach';
  b.t = 0;
  b.facing = fromLeft ? 1 : -1;
  b.flashT = 0;
}

function hurtPlayer(world, dmg, cause, audio) {
  const p = world.player;
  if (p.hurtT > 0) return;
  p.hp = Math.max(0, p.hp - dmg);
  p.hurtT = 0.6;
  world.shake = Math.max(world.shake, 10);
  world.cause = cause;
  if (audio) audio.hurt();
  burst(world, p.x, 500, '#d95763', 12, 140);
  if (p.hp <= 0) {
    world.state = 'over';
    world.overAt = world.time;
  }
}

function damageWolf(world, w, dmg, audio) {
  w.hp -= dmg;
  w.flashT = 0.18;
  if (audio) audio.hit();
  burst(world, w.x, 520, '#ffffff', 8, 120);
  if (w.hp <= 0) {
    w.active = false;
    world.repelled++;
    world.score += 20;
    world.inv.meat += 1;
    addFloater(world, w.x, 470, '+20 REPELLED · +1 MEAT', '#7fce5a');
  }
}

function updateWolves(world, dt, audio) {
  const p = world.player;
  const fireR = effectiveFireRadius(world);
  const { fire, dist: fireDist } = nearestFire(world, p.x);
  const nearFire = fire && fireDist < fireR;
  for (const w of world.wolves) {
    if (!w.active) continue;
    w.t += dt;
    w.flashT = Math.max(0, w.flashT - dt);
    const dx = p.x - w.x;
    const adx = Math.abs(dx);
    const dir = dx === 0 ? 1 : Math.sign(dx);
    w.facing = dir;
    const speed = w.kind === 'prowler' ? CONFIG.prowlerSpeed : w.kind === 'alpha' ? CONFIG.alphaSpeed : CONFIG.wolfSpeed;
    const inFire = fire && Math.abs(w.x - fire.x) < fireR;
    // Wolves will not enter firelight — except the alpha.
    const blocked = inFire && w.kind !== 'alpha' && w.state !== 'flee';
    if (w.state === 'flee') {
      w.x -= dir * 260 * dt;
      if (Math.abs(w.x - p.x) > 700) w.active = false;
    } else if (w.state === 'approach') {
      if (!blocked) {
        w.x += dir * speed * dt;
        w.walkPhase += dt * 10;
      }
      if (adx < 240) { w.state = 'pace'; w.t = 0; }
    } else if (w.state === 'pace') {
      w.x += dir * speed * 0.35 * dt;
      if (w.t > 2.2 + Math.random() * 0.8) { w.state = 'telegraph'; w.t = 0; if (audio) audio.howl(); }
    } else if (w.state === 'telegraph') {
      if (w.t > 0.6) { w.state = 'lunge'; w.t = 0; }
    } else if (w.state === 'lunge') {
      w.x += dir * CONFIG.wolfLungeSpeed * dt;
      if (adx < 46) {
        hurtPlayer(world, w.kind === 'alpha' ? 14 : w.kind === 'prowler' ? 6 : 8, 'Taken by the wolves', audio);
        w.state = 'recover'; w.t = 0;
      } else if (w.t > 0.4) { w.state = 'recover'; w.t = 0; }
    } else if (w.state === 'recover') {
      if (w.t > 1) { w.state = 'approach'; w.t = 0; }
    }
    // Walls: a wolf in the way stops and chews.
    for (const wall of world.walls) {
      if (wall.hp > 0 && Math.abs(w.x - wall.x) < 42 && w.state !== 'flee') {
        w.chewT += dt;
        if (w.chewT > 1.2) {
          w.chewT = 0;
          wall.hp -= 1;
          if (audio) audio.hit();
          burst(world, wall.x, 520, '#8b5e3c', 6, 70);
        }
      }
    }
    // Spike traps.
    for (const trap of world.traps) {
      if (trap.armed && Math.abs(w.x - trap.x) < 30) {
        trap.armed = false;
        damageWolf(world, w, 2, audio);
        addFloater(world, trap.x, 480, '-2 TRAP', '#f2c14e');
      }
    }
    // Torch light keeps wolves 50px off.
    if (p.torchLeft > 0 && adx < 50 && w.state !== 'flee') {
      w.x -= dir * 120 * dt;
    }
    void nearFire;
  }
  world.walls = world.walls.filter((w) => w.hp > 0);
}

function updateBear(world, dt, audio) {
  const b = world.bear;
  if (!b.active) return;
  const p = world.player;
  b.t += dt;
  b.flashT = Math.max(0, b.flashT - dt);
  const dx = p.x - b.x;
  const dir = dx === 0 ? 1 : Math.sign(dx);
  b.facing = dir;
  if (b.state === 'approach') {
    b.x += dir * CONFIG.bearSpeed * dt;
    b.walkPhase += dt * 6;
    if (Math.abs(dx) < 300) { b.state = 'pace'; b.t = 0; }
  } else if (b.state === 'pace') {
    b.x += dir * 30 * dt;
    if (b.t > 1.6) { b.state = 'telegraph'; b.t = 0; if (audio) audio.roar(); }
  } else if (b.state === 'telegraph') {
    if (b.t > 0.7) { b.state = 'lunge'; b.t = 0; }
  } else if (b.state === 'lunge') {
    b.x += dir * 300 * dt;
    if (Math.abs(dx) < 56) {
      hurtPlayer(world, 20, 'Taken by the bear', audio);
      b.state = 'recover'; b.t = 0;
    } else if (b.t > 0.5) { b.state = 'recover'; b.t = 0; }
  } else if (b.state === 'recover') {
    if (b.t > 1.2) { b.state = 'approach'; b.t = 0; }
  }
  for (const wall of world.walls) {
    if (wall.hp > 0 && Math.abs(b.x - wall.x) < 48) {
      b.smashT += dt;
      if (b.smashT > 1.5) {
        b.smashT = 0;
        wall.hp -= 2;
        world.shake = Math.max(world.shake, 8);
        if (audio) audio.hit();
        burst(world, wall.x, 520, '#8b5e3c', 10, 100);
      }
    }
  }
  for (const trap of world.traps) {
    if (trap.armed && Math.abs(b.x - trap.x) < 34) {
      trap.armed = false;
      b.hp -= 2;
      b.flashT = 0.18;
      addFloater(world, trap.x, 480, '-2 TRAP', '#f2c14e');
      if (b.hp <= 0) {
        b.active = false;
        world.bearsRepelled++;
        world.repelled++;
        world.score += 60;
        world.inv.meat += 3;
        addFloater(world, b.x, 460, '+60 BEAR REPELLED · +3 MEAT', '#f2c14e');
      }
    }
  }
}

function tryGather(world, dt, input, audio) {
  const p = world.player;
  let best = null;
  let bd = CONFIG.gatherRange;
  for (const n of world.nodes) {
    if (n.hp <= 0) continue;
    const d = Math.abs(n.x - p.x);
    if (d < bd) { bd = d; best = n; }
  }
  if (input.isHeld('gather') && best) {
    if (p.gatherNode !== best) { p.gatherNode = best; p.gatherT = 0; }
    p.gatherT += dt;
    if (p.gatherT >= CONFIG.gatherTime) {
      p.gatherT = 0;
      best.hp -= 1;
      const yields = { oak: ['wood', 2], pine: ['wood', 2], rock: ['stone', 2], bush: ['berries', 3], mushroom: ['mushroom', 2], herb: ['herb', 2] };
      const [key, amt] = yields[best.kind];
      world.inv[key] += amt;
      world.gathered += amt;
      world.score += 5;
      addFloater(world, best.x, 460, `+${amt} ${key.toUpperCase()}`, '#ffffff');
      burst(world, best.x, 520, '#e8a83e', 10, 90);
      if (audio) audio.chop();
    }
  } else {
    p.gatherNode = null;
    p.gatherT = 0;
  }
  return best;
}

function tryCraft(world, input, audio) {
  const p = world.player;
  const inv = world.inv;
  const { fire, dist } = nearestFire(world, p.x);
  const nearFire = fire && dist < 140;
  const place = (dx) => Math.max(60, Math.min(CONFIG.worldWidth - 60, p.x + dx));
  const acts = [
    ['fire', () => hasItems(inv, COSTS.fire) && (payItems(inv, COSTS.fire), world.fires.push({ x: place(50) }), true)],
    ['wall', () => hasItems(inv, COSTS.wall) && (payItems(inv, COSTS.wall), world.walls.push({ x: place(70), hp: 3 }), true)],
    ['trap', () => hasItems(inv, COSTS.trap) && (payItems(inv, COSTS.trap), world.traps.push({ x: place(60), armed: true }), true)],
    ['torch', () => hasItems(inv, COSTS.torch) && (payItems(inv, COSTS.torch), inv.torch += 1, p.torchLeft = CONFIG.torchSeconds, true)],
    ['axe2', () => !p.axe2 && hasItems(inv, COSTS.axe2) && (payItems(inv, COSTS.axe2), p.axe2 = true, true)],
    ['shelter', () => hasItems(inv, COSTS.shelter) && (payItems(inv, COSTS.shelter), world.shelters.push({ x: place(0) }), true)],
    ['bandage', () => hasItems(inv, COSTS.bandage) && (payItems(inv, COSTS.bandage), p.hp = Math.min(100, p.hp + 30), true)],
    ['spear', () => hasItems(inv, COSTS.spear) && (payItems(inv, COSTS.spear), p.spears += 1, true)],
    ['herb', () => inv.herb > 0 && (inv.herb -= 1, p.hp = Math.min(100, p.hp + 10), true)],
  ];
  for (const [key, fn] of acts) {
    if (input.wasPressed(key)) {
      if (fn()) {
        if (audio) audio.build();
        addFloater(world, p.x, 440, key.toUpperCase() + ' READY', '#7fce5a');
      }
    }
  }
  if (input.wasPressed('roast')) {
    if (inv.meat > 0 && nearFire) {
      inv.meat -= 1;
      p.hunger = Math.min(100, p.hunger + 50);
      if (audio) audio.cook();
      addFloater(world, p.x, 440, '+50 HUNGER · ROASTED', '#ffd23e');
    }
  }
  if (input.wasPressed('cook')) {
    if (inv.mushroom > 0 && nearFire) {
      inv.mushroom -= 1;
      p.hunger = Math.min(100, p.hunger + 25);
      if (audio) audio.cook();
      addFloater(world, p.x, 440, '+25 HUNGER · COOKED', '#ffd23e');
    }
  }
}

function trySwing(world, input, audio) {
  const p = world.player;
  p.swingCd = Math.max(0, p.swingCd - 1 / 60);
  p.spearCd = Math.max(0, p.spearCd - 1 / 60);
  if (!input.wasPressed('swing') || p.swingCd > 0) return;
  const dmg = p.axe2 ? CONFIG.axe2Damage : CONFIG.axeDamage;
  p.swingT = 0.28;
  p.swingCd = p.axe2 ? 0.3 : 0.45;
  if (audio) audio.swing();
  const range = CONFIG.axeRange;
  const hx = p.x + p.facing * range * 0.6;
  let parried = false;
  for (const w of world.wolves) {
    if (!w.active) continue;
    if (Math.abs(w.x - hx) < range * 0.6 + 30) {
      if (w.state === 'telegraph') {
        w.state = 'flee';
        w.t = 0;
        world.inv.meat += 1;
        world.score += 25;
        parried = true;
        addFloater(world, w.x, 460, '+25 PARRY!', '#f2c14e');
        if (audio) audio.parry();
      } else {
        damageWolf(world, w, dmg, audio);
      }
    }
  }
  const b = world.bear;
  if (b.active && Math.abs(b.x - hx) < range * 0.6 + 40) {
    b.hp -= dmg;
    b.flashT = 0.18;
    if (audio) audio.hit();
    if (b.hp <= 0) {
      b.active = false;
      world.bearsRepelled++;
      world.repelled++;
      world.score += 60;
      world.inv.meat += 3;
      addFloater(world, b.x, 460, '+60 BEAR REPELLED · +3 MEAT', '#f2c14e');
    }
  }
  void parried;
}

function trySpearThrust(world, input, audio) {
  const p = world.player;
  if (!input.wasPressed('spear') || p.spears <= 0 || p.spearCd > 0) return;
  p.spears -= 1;
  p.spearCd = 0.9;
  p.swingT = 0.3;
  if (audio) audio.swing();
  const hx = p.x + p.facing * CONFIG.spearRange * 0.6;
  for (const w of world.wolves) {
    if (!w.active) continue;
    if (Math.abs(w.x - hx) < CONFIG.spearRange * 0.6 + 30) damageWolf(world, w, CONFIG.spearDamage, audio);
  }
  const b = world.bear;
  if (b.active && Math.abs(b.x - hx) < CONFIG.spearRange * 0.6 + 40) {
    b.hp -= CONFIG.spearDamage;
    b.flashT = 0.18;
    if (b.hp <= 0) {
      b.active = false;
      world.bearsRepelled++;
      world.repelled++;
      world.score += 60;
      world.inv.meat += 3;
      addFloater(world, b.x, 460, '+60 BEAR REPELLED · +3 MEAT', '#f2c14e');
    }
  }
}

export function updateWorld(world, input, audio, dt) {
  const p = world.player;
  world.time += dt;
  world.banner.t = Math.max(0, world.banner.t - dt);
  world.shake = Math.max(0, world.shake - dt * 26);
  p.hurtT = Math.max(0, p.hurtT - dt);
  p.swingT = Math.max(0, p.swingT - dt);
  if (p.torchLeft > 0) p.torchLeft -= dt;

  // Day clock.
  world.dayTime += dt;
  if (world.dayTime >= CONFIG.dayLength) {
    world.dayTime = 0;
    world.day += 1;
    startDay(world);
    if (audio) audio.dawn();
  }
  world.phase = phaseFor(world.dayTime, CONFIG);

  // Movement.
  let mx = 0;
  if (input.isHeld('left')) mx -= 1;
  if (input.isHeld('right')) mx += 1;
  p.moving = mx !== 0;
  if (mx !== 0) {
    p.facing = mx;
    p.x = Math.max(40, Math.min(CONFIG.worldWidth - 40, p.x + mx * CONFIG.playerSpeed * dt));
    p.walkPhase += dt * 11;
  }

  // Needs.
  const night = world.phase === 'night';
  const raining = world.weather === 'rain';
  const { fire, dist: fireDist } = nearestFire(world, p.x);
  const fireR = effectiveFireRadius(world);
  const nearFire = fire && fireDist < fireR;
  p.sheltered = world.shelters.some((s) => Math.abs(s.x - p.x) < 90);
  p.hunger = Math.max(0, p.hunger - (night ? 1.1 : 0.9) * dt);
  let warmDrain = night ? 1.6 : 0.4;
  if (raining && !p.sheltered) warmDrain += 1.2;
  if (nearFire) warmDrain = -6;
  if (p.torchLeft > 0) warmDrain -= 2;
  p.warmth = Math.max(0, Math.min(100, p.warmth - warmDrain * dt));
  if (p.hunger <= 0) { p.hp = Math.max(0, p.hp - 2 * dt); world.cause = 'Starved in the clearing'; }
  if (p.warmth <= 0) { p.hp = Math.max(0, p.hp - 2 * dt); world.cause = 'Froze in the dark'; }
  if (p.hp <= 0 && world.state !== 'over') {
    world.state = 'over';
    world.overAt = world.time;
    if (!world.cause) world.cause = 'Taken by the night';
  }

  // Night waves: spawn the night's wolves in groups, bear from Day 3.
  const plan = wolfWavePlan(world.day);
  if (night) {
    world.wave.total = Math.ceil(plan.wolves / 3);
    if (world.wave.index === 0) {
      world.wave.index = 1;
      world.wave.timer = 0.5;
      world.wave.spawned = 0;
      world.wave.bearsSpawned = 0;
    }
    world.wave.timer -= dt;
    if (world.wave.timer <= 0 && world.wave.spawned < plan.wolves) {
      const n = Math.min(3, plan.wolves - world.wave.spawned);
      for (let i = 0; i < n; i++) {
        const kind = world.day >= 3 && Math.random() < 0.25 ? 'alpha' : world.day >= 2 && Math.random() < 0.4 ? 'prowler' : 'timber';
        spawnWolf(world, kind);
        world.wave.spawned++;
      }
      world.wave.index = Math.min(world.wave.total, world.wave.index + 1);
      world.wave.timer = 8;
    }
    if (plan.bears > world.wave.bearsSpawned && world.dayTime > CONFIG.daySeconds + 12) {
      spawnBear(world);
      world.wave.bearsSpawned++;
    }
  } else {
    world.wave.index = 0;
    world.wave.spawned = 0;
  }

  tryGather(world, dt, input, audio);
  tryCraft(world, input, audio);
  trySwing(world, input, audio);
  trySpearThrust(world, input, audio);
  updateWolves(world, dt, audio);
  updateBear(world, dt, audio);

  // Particles, floaters, ambience.
  for (const pt of world.particles) {
    if (!pt.active) continue;
    pt.life -= dt;
    if (pt.life <= 0) { pt.active = false; continue; }
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.vy += 260 * dt;
  }
  for (const f of world.floaters) {
    if (!f.active) continue;
    f.life -= dt;
    f.y -= 34 * dt;
    if (f.life <= 0) f.active = false;
  }
  for (const l of world.leaves) {
    if (world.phase === 'night') continue;
    l.y += l.vy * dt;
    l.x += Math.sin(world.time + l.seed) * 22 * dt;
    if (l.y > 560) { l.y = -10; l.x = 60 + Math.random() * 2280; }
  }
  for (const f of world.fireflies) {
    f.phase += dt;
    f.x += Math.sin(f.phase * 0.7) * 12 * dt;
    f.y += Math.cos(f.phase * 0.5) * 8 * dt;
  }
  for (const r of world.raindrops) {
    r.y += r.speed * dt;
    r.x -= 60 * dt;
    if (r.y > 720) { r.y = -20; r.x = Math.random() * 1400; }
  }
  if (audio) audio.updateAmbience(dt, raining, nearFire);
}
