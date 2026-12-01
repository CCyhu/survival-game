// World simulation: needs, gathering, crafting, combat with hit-stop and
// knockback, wolf/bear AI, waves, weather and dawn. One file, one job: the
// rules of Emberwood, nothing about drawing or DOM.
import { CONFIG, COSTS } from './config.js';
import { phaseFor, weatherForDay, wolvesTonight, transition } from './state.js';
import { mulberry32 } from './rng.js';
import {
  createEffectsPools, spawnParticles, spawnHitBurst, spawnCraftBurst,
  spawnFloater, spawnPickupPopup, spawnSwingArc, updateEffects,
} from './effects.js';
import { shakeCamera } from './camera.js';
import { spawnRain, spawnLeaf, spawnFirefly } from './lighting.js';

// ---------------------------------------------------------------- creation
// THE ROCK FIX (v5.1): the old draw (24 jittered slots, rock weight 0.16)
// could leave a world with a single rock 1100px from spawn, so Day 1 had no
// stone and no fire. Now four slots are forced to rock on every seed:
// slots 2, 8, 12, 18 spread across the map, and slot 12 sits at
// x = 1208..1260 — within 60px of the spawn (1200). The other 20 slots draw
// from the old weights with rock removed, so every seed has >= 4 rocks and
// one is always next to spawn. Same seeded rng, so layouts stay reproducible.
const ROCK_SLOTS = [2, 8, 12, 18];
const NODE_KINDS = ['oak', 'pine', 'bush', 'mushroom', 'herb'];
const NODE_WEIGHTS = [0.333, 0.286, 0.143, 0.131, 0.107];

export function createWorld(seed = 1) {
  const rng = mulberry32(seed);
  const nodes = [];
  for (let i = 0; i < 24; i++) {
    const x = 80 + i * 94 + rng() * 52;
    rng(); // kind draw, consumed on every slot so the stream stays stable
    let kind;
    if (ROCK_SLOTS.includes(i)) {
      kind = 'rock';
    } else {
      // Re-draw the kind from a second stream value for variety.
      const r = rng();
      let acc = 0;
      kind = NODE_KINDS[NODE_KINDS.length - 1];
      for (let k = 0; k < NODE_KINDS.length; k++) {
        acc += NODE_WEIGHTS[k];
        if (r < acc) { kind = NODE_KINDS[k]; break; }
      }
    }
    nodes.push({
      kind, x, y: 0,
      hp: kind === 'rock' ? 3 : 2,
      maxHp: kind === 'rock' ? 3 : 2,
      variant: i % 3,
      shakeT: 0,
    });
  }
  const fx = createEffectsPools();
  const world = {
    seed, rng, time: 0, day: 1, dayTime: 0, phase: 'day',
    weather: 'clear', state: 'title', prevState: 'title',
    started: false, overAt: 0, stateChangedAt: 0,
    hitStop: 0, lightningT: 0, lightningCd: 5.5,
    player: {
      x: CONFIG.playerSpawnX, y: 0, vx: 0, facing: 1, moving: false, walkPhase: 0,
      hp: 100, hunger: 100, warmth: 100,
      axe2: false, spears: 0, spearCd: 0, torchLeft: 0,
      swingT: 0, swingCd: 0, hurtT: 0, flashT: 0, sheltered: false,
      gatherT: 0, gatherNode: null,
    },
    inv: { wood: 0, stone: 0, berries: 0, meat: 0, torch: 0, mushroom: 0, herb: 0 },
    nodes,
    fires: [], walls: [], traps: [], shelters: [],
    wolves: [],
    bear: { active: false, x: 0, hp: 12, maxHp: 12, state: 'approach', t: 0, facing: -1, flashT: 0, chewT: 0, swipeT: 0 },
    fx,
    banner: { title: '', sub: '', t: 0 },
    score: 0, gathered: 0, repelled: 0, bearsRepelled: 0,
    wave: 0, waveTotal: 0, spawnedThisNight: 0, wave2At: 75,
    cause: '',
    leafT: 0, fireflyT: 0,
    cam: null,
  };
  for (let i = 0; i < CONFIG.maxWolves; i++) {
    world.wolves.push({ active: false, kind: 'timber', x: 0, vx: 0, hp: 2, maxHp: 2, state: 'approach', t: 0, facing: -1, walkPhase: 0, flashT: 0, chewT: 0, fleeT: 0 });
  }
  setDawnBanner(world);
  return world;
}

export function setDawnBanner(world) {
  world.banner.title = `Day ${world.day} — ${world.weather === 'rain' ? 'Rain' : 'Clear'} ${world.phase === 'day' ? 'Dawn' : ''}`.trim();
  world.banner.sub = world.weather === 'rain'
    ? `Rain, lightning, and waves of wolves.`
    : `Forecast: ${world.weather === 'rain' ? 'Rain' : 'Clear skies'} · ${wolvesTonight(world.day)} wolves tonight`;
  world.banner.t = 4;
}

// ---------------------------------------------------------------- helpers
function nearestFire(world, x) {
  let best = null;
  let bd = Infinity;
  for (const f of world.fires) {
    const d = Math.abs(f.x - x);
    if (d < bd) { bd = d; best = f; }
  }
  return { fire: best, dist: bd };
}

export function effectiveFireRadius(world) {
  if (world.weather !== 'rain') return CONFIG.fireRadius;
  return world.player.sheltered ? CONFIG.fireRadius : CONFIG.fireRadiusRain;
}

function nearFire(world, x) {
  const { dist } = nearestFire(world, x);
  return dist < effectiveFireRadius(world);
}

function canAfford(world, cost) {
  for (const [k, v] of Object.entries(cost)) {
    if (k === 'label' || k === 'cost') continue;
    if ((world.inv[k] || 0) < v) return false;
  }
  return true;
}

function payCost(world, cost) {
  for (const [k, v] of Object.entries(cost)) {
    if (k === 'label' || k === 'cost') continue;
    world.inv[k] -= v;
  }
}

function damagePlayer(world, dmg, cause, fromDir, audio) {
  const p = world.player;
  if (world.state !== 'playing' || p.hp <= 0) return;
  p.hp = Math.max(0, p.hp - dmg);
  p.hurtT = 0.35;
  p.flashT = 0.2;
  p.vx = fromDir * CONFIG.playerSpeed * 0.9;
  world.hitStop = 0.06;
  if (world.cam) shakeCamera(world.cam, 5, 0.25);
  spawnHitBurst(world, p.x, CONFIG.groundY - 30, '#ff5a4e');
  spawnFloater(world, p.x, CONFIG.groundY - 72, `-${dmg}`, '#ff5a4e', 13);
  if (audio) audio.hurt();
  world.cause = cause;
  if (p.hp <= 0) {
    world.state = 'over';
    world.overAt = world.time;
    if (!world.cause) world.cause = 'Taken by the night';
  }
}

function damageWolf(world, w, dmg, dir, audio) {
  w.hp -= dmg;
  w.flashT = 0.18;
  w.vx = dir * 160;
  world.hitStop = 0.05;
  spawnHitBurst(world, w.x, CONFIG.groundY - 24, '#ffd23e');
  spawnFloater(world, w.x, CONFIG.groundY - 52, `-${dmg}`, '#ffd23e', 12);
  if (audio) audio.chop();
  if (w.hp <= 0) {
    w.active = false;
    world.repelled++;
    world.score += 40;
    world.inv.meat += 1;
    spawnFloater(world, w.x, CONFIG.groundY - 60, '+1 MEAT  +40', '#ffd23e', 11);
    spawnParticles(world, w.x, CONFIG.groundY - 20, '#9a9a92', 12, 110, 3);
    if (audio) audio.pickup();
  }
}

function damageBear(world, dmg, dir, audio) {
  const b = world.bear;
  b.hp -= dmg;
  b.flashT = 0.18;
  world.hitStop = 0.07;
  spawnHitBurst(world, b.x, CONFIG.groundY - 40, '#ffd23e');
  spawnFloater(world, b.x, CONFIG.groundY - 80, `-${dmg}`, '#ffd23e', 13);
  if (audio) audio.chop();
  if (b.hp <= 0) {
    b.active = false;
    world.bearsRepelled++;
    world.score += 100;
    world.inv.meat += 3;
    spawnFloater(world, b.x, CONFIG.groundY - 90, 'BEAR REPELLED +100', '#ffd23e', 13);
    if (audio) audio.bearRoar();
  }
}

// ---------------------------------------------------------------- gathering
const YIELDS = {
  oak: ['wood', 2, 'WOOD', '#c08a50'],
  pine: ['wood', 2, 'WOOD', '#a8723e'],
  rock: ['stone', 2, 'STONE', '#b8bac4'],
  bush: ['berries', 3, 'BERRY', '#e04058'],
  mushroom: ['mushroom', 2, 'SHROOM', '#e05050'],
  herb: ['herb', 2, 'HERB', '#7cc04e'],
};

function tryGather(world, dt, input, audio) {
  const p = world.player;
  for (const n of world.nodes) {
    if (n.shakeT > 0) n.shakeT = Math.max(0, n.shakeT - dt);
  }
  let best = null;
  let bd = CONFIG.gatherRange;
  for (const n of world.nodes) {
    if (n.hp <= 0) continue;
    const d = Math.abs(n.x - p.x);
    if (d < bd) { bd = d; best = n; }
  }
  if (input.isHeld('gather') && best) {
    if (p.gatherNode !== best) { p.gatherNode = best; p.gatherT = 0; }
    const isTree = best.kind === 'oak' || best.kind === 'pine';
    const needT = (isTree && p.axe2) ? CONFIG.gatherTimeAxe2 : CONFIG.gatherTime;
    p.gatherT += dt;
    p.gatherNeedT = needT;
    p.facing = best.x >= p.x ? 1 : -1;
    if (p.gatherT >= needT) {
      p.gatherT = 0;
      best.hp -= 1;
      best.shakeT = 0.22;
      p.swingT = 0.22;
      const [key, amt, label, chipCol] = YIELDS[best.kind];
      world.inv[key] += amt;
      world.gathered += amt;
      world.score += 5;
      spawnPickupPopup(world, best.x, CONFIG.groundY - 46, key, amt, label);
      spawnParticles(world, best.x, CONFIG.groundY - 26, chipCol, 14, 115, 3);
      if (audio) { audio.chop(); audio.pickup(); }
    }
  } else {
    p.gatherNode = null;
    p.gatherT = 0;
  }
  return best;
}

// ---------------------------------------------------------------- crafting
function tryCraft(world, input, audio) {
  const p = world.player;
  const place = (dx) => Math.max(60, Math.min(CONFIG.worldWidth - 60, p.x + dx));
  const craftFail = (msg) => spawnFloater(world, p.x, CONFIG.groundY - 70, msg, '#ff8a7a', 11);

  if (input.wasPressed('fire')) {
    if (world.fires.length >= CONFIG.maxFires) return craftFail('TOO MANY FIRES');
    if (!canAfford(world, COSTS.fire)) return craftFail('NEED 5W 3S');
    payCost(world, COSTS.fire);
    world.fires.push({ x: place(40), seed: world.time });
    spawnCraftBurst(world, place(40), CONFIG.groundY);
    if (audio) audio.craft();
  }
  if (input.wasPressed('wall')) {
    if (world.walls.length >= CONFIG.maxWalls) return craftFail('TOO MANY WALLS');
    if (!canAfford(world, COSTS.wall)) return craftFail('NEED 4W');
    payCost(world, COSTS.wall);
    world.walls.push({ x: place(50), hp: CONFIG.wallWolfChews });
    spawnCraftBurst(world, place(50), CONFIG.groundY);
    if (audio) audio.craft();
  }
  if (input.wasPressed('trap')) {
    if (world.traps.length >= CONFIG.maxTraps) return craftFail('TOO MANY TRAPS');
    if (!canAfford(world, COSTS.trap)) return craftFail('NEED 3W 2S');
    payCost(world, COSTS.trap);
    world.traps.push({ x: place(40), armed: true });
    spawnCraftBurst(world, place(40), CONFIG.groundY);
    if (audio) audio.craft();
  }
  if (input.wasPressed('shelter')) {
    if (world.shelters.length >= CONFIG.maxShelters) return craftFail('TOO MANY SHELTERS');
    if (!canAfford(world, COSTS.shelter)) return craftFail('NEED 8W 4S');
    payCost(world, COSTS.shelter);
    world.shelters.push({ x: place(0) });
    spawnCraftBurst(world, place(0), CONFIG.groundY);
    if (audio) audio.craft();
  }
  if (input.wasPressed('axe2')) {
    if (p.axe2) return craftFail('AXE II READY');
    if (!canAfford(world, COSTS.axe2)) return craftFail('NEED 6W 4S');
    payCost(world, COSTS.axe2);
    p.axe2 = true;
    spawnCraftBurst(world, p.x, CONFIG.groundY);
    spawnFloater(world, p.x, CONFIG.groundY - 70, 'EMBER AXE II', '#ffd23e', 12);
    if (audio) audio.craft();
  }
  if (input.wasPressed('torch')) {
    if (!canAfford(world, COSTS.torch)) return craftFail('NEED 1W');
    payCost(world, COSTS.torch);
    p.torchLeft = 20;
    world.inv.torch += 1;
    if (audio) audio.craft();
  }
  if (input.wasPressed('bandage')) {
    if (!canAfford(world, COSTS.bandage)) return craftFail('NEED 2 BERRIES');
    payCost(world, COSTS.bandage);
    p.hp = Math.min(100, p.hp + 30);
    spawnFloater(world, p.x, CONFIG.groundY - 70, '+30 HP', '#7ce08a', 12);
    if (audio) audio.eat();
  }
  if (input.wasPressed('herb')) {
    if (!canAfford(world, COSTS.herb)) return craftFail('NEED 1 HERB');
    payCost(world, COSTS.herb);
    p.hp = Math.min(100, p.hp + 10);
    spawnFloater(world, p.x, CONFIG.groundY - 70, '+10 HP', '#7ce08a', 12);
    if (audio) audio.eat();
  }
  if (input.wasPressed('roast')) {
    if (!canAfford(world, COSTS.roast)) return craftFail('NEED 1 MEAT');
    if (!nearFire(world, p.x)) return craftFail('NEED FIRE');
    payCost(world, COSTS.roast);
    p.hunger = Math.min(100, p.hunger + 50);
    spawnFloater(world, p.x, CONFIG.groundY - 70, '+50 HUNGER', '#ffd23e', 12);
    if (audio) audio.cook();
  }
  if (input.wasPressed('cook')) {
    if (!canAfford(world, COSTS.cook)) return craftFail('NEED 1 SHROOM');
    if (nearFire(world, p.x)) {
      payCost(world, COSTS.cook);
      p.hunger = Math.min(100, p.hunger + 25);
      spawnFloater(world, p.x, CONFIG.groundY - 70, '+25 HUNGER', '#ffd23e', 12);
      if (audio) audio.cook();
    } else {
      // Raw mushroom: +10 hunger, -5 health.
      payCost(world, COSTS.cook);
      p.hunger = Math.min(100, p.hunger + 10);
      p.hp = Math.max(1, p.hp - 5);
      spawnFloater(world, p.x, CONFIG.groundY - 70, '+10 HUNGER -5 HP', '#ff8a7a', 11);
      if (audio) audio.eat();
    }
  }
  if (input.wasPressed('eatBerry')) {
    if (!canAfford(world, COSTS.eatBerry)) return craftFail('NEED 1 BERRY');
    payCost(world, COSTS.eatBerry);
    p.hunger = Math.min(100, p.hunger + 15);
    p.hp = Math.min(100, p.hp + 2);
    spawnFloater(world, p.x, CONFIG.groundY - 70, '+15 HUNGER', '#ffd23e', 12);
    if (audio) audio.eat();
  }
  if (input.wasPressed('spear')) {
    if (p.spears > 0) {
      // Throw a spear at the nearest threat in facing range.
      p.spears -= 1;
      p.spearCd = 0.4;
      const vx = p.facing * 520;
      for (const pr of world.fx.spears) {
        if (pr.active) continue;
        pr.active = true; pr.x = p.x + p.facing * 30; pr.y = CONFIG.groundY - 34;
        pr.vx = vx; pr.dmg = 2; pr.life = 1.2;
        break;
      }
      if (audio) audio.swing();
    } else {
      if (!canAfford(world, COSTS.spear)) return craftFail('NEED 4W 2S');
      if (p.spears >= 3) return craftFail('SPEARS FULL');
      payCost(world, COSTS.spear);
      p.spears += 1;
      spawnFloater(world, p.x, CONFIG.groundY - 70, '+1 SPEAR', '#ffd23e', 12);
      if (audio) audio.craft();
    }
  }
}

// ---------------------------------------------------------------- combat
function trySwing(world, input, audio) {
  const p = world.player;
  if (p.swingCd > 0) return;
  if (!input.wasPressed('swing')) return;
  p.swingCd = 0.45;
  p.swingT = 0.22;
  const range = CONFIG.axeRange;
  const hx = p.x + p.facing * range * 0.58;
  spawnSwingArc(world, hx, CONFIG.groundY - 34, p.facing);
  if (audio) audio.swing();
  const dmg = p.axe2 ? 2 : 1;
  for (const w of world.wolves) {
    if (!w.active) continue;
    if (Math.abs(w.x - hx) < range * 0.6 + 32) {
      if (w.state === 'telegraph') {
        // Parry: the wolf flees, drops meat, +25 score.
        w.state = 'flee';
        w.fleeT = 2.5;
        w.hp = Math.max(1, w.hp);
        world.score += 25;
        world.inv.meat += 1;
        spawnFloater(world, w.x, CONFIG.groundY - 60, 'PARRY! +25  +1 MEAT', '#ffd23e', 12);
        if (audio) audio.parry();
      } else {
        damageWolf(world, w, dmg, p.facing, audio);
      }
    }
  }
  const b = world.bear;
  if (b.active && Math.abs(b.x - hx) < range * 0.6 + 42) {
    damageBear(world, dmg, p.facing, audio);
  }
}

function updateSpears(world, audio) {
  for (const pr of world.fx.spears) {
    if (!pr.active) continue;
    for (const w of world.wolves) {
      if (!w.active) continue;
      if (Math.abs(w.x - pr.x) < 30) {
        pr.active = false;
        damageWolf(world, w, pr.dmg, Math.sign(pr.vx) || 1, audio);
        break;
      }
    }
    const b = world.bear;
    if (pr.active && b.active && Math.abs(b.x - pr.x) < 40) {
      pr.active = false;
      damageBear(world, pr.dmg, Math.sign(pr.vx) || 1, audio);
    }
  }
}

// ---------------------------------------------------------------- wolves
function wolfWavePlan(day) {
  return { wolves: 2 + day, bears: day >= 3 ? 1 : 0 };
}

function spawnWolf(world, kind, fromLeft) {
  for (const w of world.wolves) {
    if (w.active) continue;
    w.active = true;
    w.kind = kind;
    w.x = fromLeft ? -40 : CONFIG.worldWidth + 40;
    w.vx = 0;
    w.hp = kind === 'alpha' ? 6 : kind === 'prowler' ? 1 : 2;
    w.maxHp = w.hp;
    w.state = 'approach';
    w.t = 1 + Math.random() * 2;
    w.facing = fromLeft ? 1 : -1;
    w.walkPhase = Math.random() * 6;
    w.flashT = 0;
    w.chewT = 0;
    w.fleeT = 0;
    return w;
  }
  return null;
}

function spawnBear(world, fromLeft) {
  const b = world.bear;
  b.active = true;
  b.x = fromLeft ? -60 : CONFIG.worldWidth + 60;
  b.hp = 12; b.maxHp = 12;
  b.state = 'approach'; b.t = 0;
  b.facing = fromLeft ? 1 : -1;
  b.flashT = 0; b.chewT = 0; b.swipeT = 0;
}

function spawnWave(world, count, audio) {
  const plan = wolfWavePlan(world.day);
  for (let i = 0; i < count; i++) {
    let kind = 'timber';
    if (world.day >= 3 && i === 0) kind = 'alpha';
    else if (world.day >= 2 && Math.random() < 0.4) kind = 'prowler';
    const w = spawnWolf(world, kind, Math.random() < 0.5);
    if (w && audio) audio.howl();
  }
  if (plan.bears > 0 && !world.bear.active && world.wave === 1) {
    spawnBear(world, Math.random() < 0.5);
    if (audio) audio.bearRoar();
  }
}

function fireBlocks(world, x, kind) {
  if (kind === 'alpha') return false;
  for (const f of world.fires) {
    if (Math.abs(f.x - x) < effectiveFireRadius(world) * 0.8) return true;
  }
  return false;
}

function updateWolves(world, dt, audio) {
  const p = world.player;
  for (const w of world.wolves) {
    if (!w.active) continue;
    if (w.flashT > 0) w.flashT -= dt;
    w.walkPhase += dt * 8;
    const dx = p.x - w.x;
    const adx = Math.abs(dx);
    const dir = Math.sign(dx) || 1;
    w.facing = dir;

    if (w.state === 'flee') {
      w.x += -dir * 170 * dt;
      w.fleeT -= dt;
      if (w.fleeT <= 0 || w.x < -60 || w.x > CONFIG.worldWidth + 60) w.active = false;
      continue;
    }

    // Traps: stepping on an armed trap hurts the wolf and disarms it.
    for (const t of world.traps) {
      if (t.armed && Math.abs(t.x - w.x) < 12) {
        t.armed = false;
        w.hp -= CONFIG.trapDamage;
        spawnParticles(world, w.x, CONFIG.groundY - 10, '#ffd23e', 8, 100, 2);
        if (w.hp <= 0) { w.active = false; world.repelled++; world.score += 40; }
      }
    }
    if (!w.active) continue;

    // Walls: a wolf blocked by a wall chews through it (3 chews).
    let blockedByWall = null;
    for (const wall of world.walls) {
      if (Math.abs(wall.x - w.x) < 30 && Math.sign(wall.x - w.x) === dir) { blockedByWall = wall; break; }
    }
    if (blockedByWall) {
      w.chewT += dt;
      if (w.chewT > 0.8) {
        w.chewT = 0;
        blockedByWall.hp -= 1;
        spawnParticles(world, blockedByWall.x, CONFIG.groundY - 20, '#8a6a42', 6, 80, 2);
        if (blockedByWall.hp <= 0) world.walls.splice(world.walls.indexOf(blockedByWall), 1);
      }
      continue;
    }

    const speed = w.kind === 'prowler' ? CONFIG.wolfSpeedProwler : w.kind === 'alpha' ? CONFIG.wolfSpeedAlpha : CONFIG.wolfSpeedTimber;
    if (w.state === 'approach') {
      if (adx > 150) {
        const nextX = w.x + dir * speed * dt;
        if (!fireBlocks(world, nextX, w.kind)) w.x = nextX;
        else w.state = 'pace';
      } else {
        w.state = 'pace';
        w.t = 1.2 + Math.random() * 1.6;
      }
    } else if (w.state === 'pace') {
      w.t -= dt;
      w.x += dir * speed * 0.35 * dt;
      if (w.t <= 0) { w.state = 'telegraph'; w.t = 0.7; }
    } else if (w.state === 'telegraph') {
      w.t -= dt;
      if (w.t <= 0) { w.state = 'lunge'; w.t = 0.35; }
    } else if (w.state === 'lunge') {
      w.t -= dt;
      w.x += dir * 320 * dt;
      if (adx < 44) {
        damagePlayer(world, CONFIG.wolfBite, 'Mauled by a wolf', dir, audio);
        w.state = 'recover';
        w.t = 1.0;
      } else if (w.t <= 0) {
        w.state = 'recover';
        w.t = 1.0;
      }
    } else if (w.state === 'recover') {
      w.t -= dt;
      if (w.t <= 0) w.state = 'approach';
    }
    if (Math.abs(w.vx) > 2) {
      w.x = Math.max(-40, Math.min(CONFIG.worldWidth + 40, w.x + w.vx * dt));
      w.vx *= Math.pow(0.015, dt);
    }
  }
}

function updateBear(world, dt, audio) {
  const b = world.bear;
  const p = world.player;
  if (!b.active) return;
  if (b.flashT > 0) b.flashT -= dt;
  const dx = p.x - b.x;
  const adx = Math.abs(dx);
  const dir = Math.sign(dx) || 1;
  b.facing = dir;
  if (b.swipeT > 0) {
    b.swipeT -= dt;
    if (b.swipeT <= 0 && adx < 80) {
      damagePlayer(world, CONFIG.bearSwipe, 'Mauled by a bear', dir, audio);
    }
    return;
  }
  let blockedByWall = null;
  for (const wall of world.walls) {
    if (Math.abs(wall.x - b.x) < 36 && Math.sign(wall.x - b.x) === dir) { blockedByWall = wall; break; }
  }
  if (blockedByWall) {
    b.chewT += dt;
    if (b.chewT > 0.9) {
      b.chewT = 0;
      blockedByWall.hp -= 1;
      spawnParticles(world, blockedByWall.x, CONFIG.groundY - 20, '#8a6a42', 8, 90, 2);
      if (blockedByWall.hp <= 0) world.walls.splice(world.walls.indexOf(blockedByWall), 1);
    }
    return;
  }
  for (const t of world.traps) {
    if (t.armed && Math.abs(t.x - b.x) < 14) {
      t.armed = false;
      b.hp -= CONFIG.trapDamage;
      if (b.hp <= 0) {
        b.active = false;
        world.bearsRepelled++;
        world.score += 100;
      }
    }
  }
  if (!b.active) return;
  if (adx > 70) {
    b.x += dir * CONFIG.bearSpeed * dt;
  } else {
    b.state = 'swipe';
    b.swipeT = 0.5;
    if (audio) audio.bearRoar();
  }
  if (Math.abs(b.vx) > 2) {
    b.x = Math.max(-60, Math.min(CONFIG.worldWidth + 60, b.x + b.vx * dt));
    b.vx *= Math.pow(0.02, dt);
  }
}

// ---------------------------------------------------------------- main update
export function updateWorld(world, input, audio, dt) {
  const p = world.player;
  if (world.hitStop > 0) {
    world.hitStop -= dt;
    return;
  }
  world.time += dt;

  // Day clock, phase changes, dawn and dusk.
  const prevPhase = world.phase;
  world.dayTime += dt;
  if (world.dayTime >= CONFIG.daySeconds) {
    world.dayTime -= CONFIG.daySeconds;
    world.day += 1;
    world.weather = weatherForDay(world, world.day);
    for (const n of world.nodes) n.hp = n.maxHp;
    world.score += CONFIG.dawnBonus;
    spawnFloater(world, p.x, CONFIG.groundY - 82, `+${CONFIG.dawnBonus} DAWN BONUS`, '#ffc94a', 13);
    spawnCraftBurst(world, p.x, CONFIG.groundY);
    setDawnBanner(world);
    world.wave = 0;
    world.spawnedThisNight = 0;
    if (audio) audio.dawnBell();
  }
  world.phase = phaseFor(world.dayTime);
  if (prevPhase !== world.phase) {
    if (world.phase === 'night') {
      const plan = wolfWavePlan(world.day);
      world.waveTotal = plan.wolves;
      world.wave = 1;
      const first = Math.ceil(plan.wolves / 2);
      world.spawnedThisNight = first;
      spawnWave(world, first, audio);
      world.banner.title = `Night ${world.day} — ${world.weather === 'rain' ? 'Rain' : 'Clear'}`;
      world.banner.sub = `${plan.wolves} wolves tonight${plan.bears ? ' · a bear stirs' : ''}`;
      world.banner.t = 3;
    }
    if (world.phase === 'dusk') {
      world.banner.title = `Dusk — Day ${world.day}`;
      world.banner.sub = 'Night is coming. Light a fire.';
      world.banner.t = 3;
    }
  }
  if (world.phase === 'night' && world.wave === 1 && world.dayTime >= world.wave2At) {
    world.wave = 2;
    const rest = world.waveTotal - world.spawnedThisNight;
    world.spawnedThisNight += rest;
    spawnWave(world, rest, audio);
  }
  if (world.banner.t > 0) world.banner.t -= dt;

  // Lightning on rain nights.
  if (world.weather === 'rain' && world.phase === 'night') {
    world.lightningCd -= dt;
    if (world.lightningCd <= 0) {
      world.lightningCd = 5 + Math.random() * 4;
      world.lightningT = 0.12;
      if (audio) audio.thunder();
    }
  }
  if (world.lightningT > 0) world.lightningT -= dt;

  // Shelter check (standing under a shelter in the rain).
  p.sheltered = false;
  for (const s of world.shelters) {
    if (Math.abs(s.x - p.x) < 70) { p.sheltered = true; break; }
  }

  // Needs.
  p.hunger = Math.max(0, p.hunger - CONFIG.hungerDrain * dt);
  if (world.phase === 'night') {
    let drain = CONFIG.warmthNightDrain;
    if (world.weather === 'rain') drain += CONFIG.warmthRainExtra;
    if (nearFire(world, p.x)) p.warmth = Math.min(100, p.warmth + CONFIG.warmthFireRecover * dt);
    else if (p.sheltered && world.weather === 'rain') p.warmth = Math.min(100, p.warmth + CONFIG.warmthShelterRecover * dt);
    else p.warmth = Math.max(0, p.warmth - drain * dt);
  } else {
    if (nearFire(world, p.x)) p.warmth = Math.min(100, p.warmth + CONFIG.warmthFireRecover * dt);
    else p.warmth = Math.min(100, p.warmth + 0.8 * dt);
  }
  if (p.torchLeft > 0) p.torchLeft -= dt;
  if (p.hunger <= 0) {
    p.hp = Math.max(0, p.hp - CONFIG.hpStarveDrain * dt);
    world.cause = 'Starved in the wild';
  }
  if (p.warmth <= 0) {
    p.hp = Math.max(0, p.hp - CONFIG.hpFreezeDrain * dt);
    world.cause = 'Frozen in the dark';
  }
  if (p.hp <= 0 && world.state === 'playing') {
    world.state = 'over';
    world.overAt = world.time;
    if (!world.cause) world.cause = 'Taken by the night';
    return;
  }

  // Movement (with knockback velocity decaying).
  const mx = (input.isHeld('right') ? 1 : 0) - (input.isHeld('left') ? 1 : 0);
  p.moving = mx !== 0;
  if (mx !== 0) p.facing = mx;
  if (Math.abs(p.vx) > 2) {
    p.x = Math.max(40, Math.min(CONFIG.worldWidth - 40, p.x + p.vx * dt));
    p.vx *= Math.pow(0.01, dt);
  } else {
    p.x = Math.max(40, Math.min(CONFIG.worldWidth - 40, p.x + mx * CONFIG.playerSpeed * dt));
  }
  if (p.moving) p.walkPhase += dt * 10;
  if (p.swingCd > 0) p.swingCd -= dt;
  if (p.swingT > 0) p.swingT -= dt;
  if (p.hurtT > 0) p.hurtT -= dt;
  if (p.flashT > 0) p.flashT -= dt;
  if (p.spearCd > 0) p.spearCd -= dt;

  tryGather(world, dt, input, audio);
  tryCraft(world, input, audio);
  trySwing(world, input, audio);
  updateSpears(world, audio);
  updateWolves(world, dt, audio);
  updateBear(world, dt, audio);
  updateEffects(world, dt);

  // Ambience: leaves by day, fireflies by night, rain when raining.
  world.leafT -= dt;
  if (world.phase === 'day' && world.leafT <= 0) {
    world.leafT = 0.4;
    if (world.cam) spawnLeaf(world, world.cam.x);
  }
  world.fireflyT -= dt;
  if (world.phase === 'night' && world.fireflyT <= 0) {
    world.fireflyT = 0.8;
    if (world.cam) spawnFirefly(world, world.cam.x);
  }
  if (world.weather === 'rain' && world.cam) spawnRain(world, world.cam.x);
  if (audio) {
    audio.setAmbience({
      fire: nearFire(world, p.x) ? 1 : 0,
      rain: world.weather === 'rain' ? 1 : 0,
      wind: 1,
    });
  }
}

// Threat count for the radar label.
export function threatCount(world) {
  let n = 0;
  for (const w of world.wolves) if (w.active) n++;
  if (world.bear.active) n++;
  return n;
}
