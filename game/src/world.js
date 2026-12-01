// World simulation: needs, campfire fuel & stoking, gathering, crafting + Tier-2 stone walls,
// combat with hit-stop/knockback/parry slow-mo & combos, daily goals, wolf/bear AI, waves, weather & dawn.
import { CONFIG, COSTS, DAY_GOALS } from './config.js';
import { phaseFor } from './state.js';
import { mulberry32 } from './rng.js';
import { addTrauma } from './camera.js';
import { createWorldDetails } from './environment.js';
import {
  createEffectsPools,
  spawnParticles,
  spawnShockRing,
  spawnFootDust,
  spawnGatherChips,
  spawnHitBurst,
  spawnParryBurst,
  spawnCraftBurst,
  spawnFloater,
  spawnPickupPopup,
  spawnSwingArc,
  updateEffects,
} from './effects.js';

export { mulberry32 };

export function wolfWavePlan(day) {
  return { wolves: 2 + day, bears: day >= 3 ? 1 : 0 };
}

export function effectiveFireRadius(world, fire = null) {
  const raining = world.weather === 'rain';
  const base = !raining ? CONFIG.fireRadius : world.player.sheltered ? CONFIG.fireRadius : 148;
  if (!fire) return base;
  const fuel = fire.fuel ?? CONFIG.fireMaxFuel;
  if (fuel <= 0) return 0;
  return base * Math.max(0.45, Math.min(1, 0.38 + (fuel / CONFIG.fireMaxFuel) * 0.68));
}

function makePool(n, factory) {
  const arr = [];
  for (let i = 0; i < n; i++) arr.push(factory());
  return arr;
}

function goalForDay(day) {
  const tpl = DAY_GOALS[Math.min(day - 1, DAY_GOALS.length - 1)];
  return { ...tpl, progress: 0, done: false };
}

function advanceGoal(world, goalId, amount, audio) {
  const g = world.goal;
  if (!g || g.done || g.id !== goalId) return;
  g.progress = Math.min(g.target, g.progress + amount);
  if (g.progress >= g.target) {
    g.done = true;
    world.score += g.rewardScore;
    if (audio) audio.goal();
    spawnShockRing(world, world.player.x, CONFIG.groundY - 30, 8, 74, '#ffd845', 0.42, 3);
    spawnCraftBurst(world, world.player.x, CONFIG.groundY, null);
    spawnFloater(world, world.player.x, CONFIG.groundY - 96, `GOAL DONE! ${g.rewardText}`, '#ffd845', 26);
  }
}

export function createWorld(seed = 1) {
  const rng = mulberry32(seed);
  const nodes = [];
  const kinds = ['oak', 'pine', 'rock', 'bush', 'mushroom', 'herb'];
  const weights = [0.28, 0.24, 0.16, 0.12, 0.11, 0.09];
  for (let i = 0; i < 24; i++) {
    const x = 80 + i * 94 + rng() * 52;
    let r = rng();
    let kind = kinds[0];
    for (let k = 0; k < kinds.length; k++) {
      if (r < weights[k]) { kind = kinds[k]; break; }
      r -= weights[k];
    }
    nodes.push({
      kind, x, y: 0,
      hp: kind === 'rock' ? 3 : 2,
      maxHp: kind === 'rock' ? 3 : 2,
      variant: i % 4,
      shakeT: 0,
    });
  }
  const fx = createEffectsPools();
  const world = {
    seed, rng, time: 0, day: 1, dayTime: 0, phase: 'day',
    weather: 'clear', state: 'title', prevState: 'title',
    started: false, overAt: 0, stateChangedAt: 0,
    hitStop: 0, slowMoT: 0, trauma: 0, transitionT: 0, fogBoost: 0,
    lightningT: 0, lightningCd: 5.5,
    player: {
      x: 1200, y: 0, vx: 0, facing: 1, moving: false, walkPhase: 0, dustAccum: 0,
      hp: 100, hunger: 100, warmth: 100,
      axe2: false, spears: 0, spearCd: 0, torchLeft: 0,
      swingT: 0, swingCd: 0, hurtT: 0, flashT: 0, sheltered: false,
      gatherT: 0, gatherNode: null,
    },
    inv: { wood: 0, stone: 0, berries: 0, meat: 0, torch: 0, mushroom: 0, herb: 0 },
    nodes,
    details: createWorldDetails(seed),
    fires: [], walls: [], traps: [], shelters: [],
    wolves: makePool(CONFIG.maxWolves, () => ({
      active: false, kind: 'timber', x: 0, y: 0, vx: 0, hp: 2, maxHp: 2,
      state: 'approach', t: 0, facing: -1, walkPhase: 0, flashT: 0, chewT: 0,
    })),
    bear: {
      active: false, x: 0, y: 0, vx: 0, hp: 12, maxHp: 12, state: 'approach', t: 0,
      facing: -1, walkPhase: 0, flashT: 0, smashT: 0,
    },
    projectiles: makePool(6, () => ({ active: false, x: 0, y: 0, vx: 0, dmg: 2, life: 0 })),
    ...fx,
    leaves: makePool(48, () => ({ x: 0, y: 0, vy: 0, sway: 0, seed: 0, color: '#e8a83e' })),
    fireflies: makePool(34, () => ({ x: 0, y: 0, phase: 0 })),
    raindrops: makePool(160, () => ({ x: 0, y: 0, speed: 0 })),
    score: 0, gathered: 0, repelled: 0, bearsRepelled: 0, parries: 0, crafted: 0,
    parryCombo: 0, parryComboT: 0,
    goal: goalForDay(1),
    wave: { index: 0, total: 0, spawned: 0, timer: 0, bearsSpawned: 0 },
    cause: '',
    banner: { title: '', sub: '', t: 0 },
    forecast: { weather: 'clear', wolves: 3 },
    muted: false,
  };
  const leafCols = ['#ffc44d', '#e67628', '#d84a24', '#f6c850'];
  for (let i = 0; i < world.leaves.length; i++) {
    const l = world.leaves[i];
    l.x = rng() * 2400;
    l.y = rng() * CONFIG.groundY;
    l.vy = 14 + rng() * 22;
    l.sway = rng() * 6.28;
    l.seed = rng() * 6.28;
    l.color = leafCols[i % leafCols.length];
  }
  for (const f of world.fireflies) {
    f.x = rng() * 2400;
    f.y = CONFIG.groundY - 120 + rng() * 105;
    f.phase = rng() * 6.28;
  }
  for (const r of world.raindrops) {
    r.x = rng() * CONFIG.viewW;
    r.y = rng() * CONFIG.viewH;
    r.speed = 560 + rng() * 340;
  }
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
  world.goal = goalForDay(world.day);
  const dawn = world.weather === 'rain' ? 'Rainy Dawn' : 'Clear Dawn';
  world.banner = {
    title: `DAY ${world.day} — ${dawn.toUpperCase()}`,
    sub: `Forecast: ${world.weather === 'rain' ? 'Rain' : 'Clear skies'} · ${plan.wolves} wolves tonight${plan.bears ? ' + BEAR' : ''}`,
    t: 4.2,
  };
  for (const n of world.nodes) n.hp = n.maxHp;
  if (!first) {
    world.score += CONFIG.dawnBonus;
    spawnShockRing(world, world.player.x, CONFIG.groundY - 24, 10, 80, '#ffd845', 0.45, 3);
    spawnFloater(world, world.player.x, CONFIG.groundY - 84, `+${CONFIG.dawnBonus} DAWN BONUS`, '#ffc94a', 26);
    spawnCraftBurst(world, world.player.x, CONFIG.groundY, null);
  }
}

export function nearestFire(world, x, requireLit = false) {
  let best = null;
  let bd = 1e9;
  for (const f of world.fires) {
    if (requireLit && (f.fuel ?? CONFIG.fireMaxFuel) <= 0) continue;
    const d = Math.abs(f.x - x);
    if (d < bd) { bd = d; best = f; }
  }
  return { fire: best, dist: bd };
}

export function nearestUpgradeableWall(world, x) {
  let best = null;
  let bd = 100;
  for (const w of world.walls) {
    if ((w.tier || 1) >= 2 || w.hp <= 0) continue;
    const d = Math.abs(w.x - x);
    if (d < bd) { bd = d; best = w; }
  }
  return best;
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
  const fromLeft = world.rng() < 0.5;
  w.active = true;
  w.kind = kind;
  w.x = fromLeft ? -40 : CONFIG.worldWidth + 40;
  w.y = 0;
  w.vx = 0;
  w.maxHp = kind === 'alpha' ? 6 : kind === 'prowler' ? 1 : 2;
  w.hp = w.maxHp;
  w.state = 'approach';
  w.t = 0;
  w.facing = fromLeft ? 1 : -1;
  w.flashT = 0;
  w.chewT = 0;
}

function spawnBear(world) {
  const b = world.bear;
  if (b.active) return;
  const fromLeft = world.rng() < 0.5;
  b.active = true;
  b.x = fromLeft ? -60 : CONFIG.worldWidth + 60;
  b.vx = 0;
  b.hp = b.maxHp = 12;
  b.state = 'approach';
  b.t = 0;
  b.facing = fromLeft ? 1 : -1;
  b.flashT = 0;
  b.smashT = 0;
}

function hurtPlayer(world, dmg, cause, fromDir, audio) {
  const p = world.player;
  if (p.hurtT > 0) return;
  p.hp = Math.max(0, p.hp - dmg);
  p.hurtT = 0.65;
  p.flashT = 0.16;
  p.vx = fromDir * CONFIG.knockback * 0.85;
  world.parryCombo = 0;
  world.parryComboT = 0;
  world.hitStop = Math.max(world.hitStop, CONFIG.hitStopFrames + 1);
  addTrauma(world, 0.55);
  world.cause = cause;
  if (audio) audio.hurt();
  spawnHitBurst(world, p.x, CONFIG.groundY - 30, fromDir, '#ff5a4e');
  spawnFloater(world, p.x, CONFIG.groundY - 72, `-${dmg}`, '#ff5a4e', 28);
  if (p.hp <= 0) {
    world.state = 'over';
    world.overAt = world.time;
    world.transitionT = 0.7;
    if (audio) audio.gameOver();
  }
}

function damageWolf(world, w, dmg, knockDir, audio, label = null) {
  w.hp -= dmg;
  w.flashT = 0.18;
  w.vx = knockDir * CONFIG.knockback;
  world.hitStop = Math.max(world.hitStop, CONFIG.hitStopFrames);
  addTrauma(world, 0.28);
  if (audio) audio.hit();
  spawnHitBurst(world, w.x, CONFIG.groundY - 22, knockDir, '#fff8dc');
  spawnFloater(world, w.x, CONFIG.groundY - 56, label || `-${dmg}`, label ? '#ffc94a' : '#ff6b57', 26);
  if (w.hp <= 0) {
    w.active = false;
    world.repelled++;
    world.score += 20;
    world.inv.meat += 1;
    world.hitStop = Math.max(world.hitStop, CONFIG.hitStopFrames + 2);
    addTrauma(world, 0.32);
    spawnPickupPopup(world, w.x, CONFIG.groundY - 38, 'meat', 1, 'MEAT');
    spawnFloater(world, w.x, CONFIG.groundY - 78, '+20 REPELLED', '#8fe05a', 22);
    spawnParticles(world, w.x, CONFIG.groundY - 22, '#ffc94a', 16, 135, 3, 220, 'add');
    advanceGoal(world, 'repel_night', 1, audio);
  }
}

function damageBear(world, dmg, knockDir, audio, label = null) {
  const b = world.bear;
  b.hp -= dmg;
  b.flashT = 0.18;
  b.vx = knockDir * CONFIG.knockback * 0.55;
  world.hitStop = Math.max(world.hitStop, CONFIG.hitStopFrames + 1);
  addTrauma(world, 0.38);
  if (audio) audio.hit();
  spawnHitBurst(world, b.x, CONFIG.groundY - 32, knockDir, '#ffd23e');
  spawnFloater(world, b.x, CONFIG.groundY - 74, label || `-${dmg}`, label ? '#ffc94a' : '#ff6b57', 28);
  if (b.hp <= 0) {
    b.active = false;
    world.bearsRepelled++;
    world.repelled++;
    world.score += 60;
    world.inv.meat += 3;
    world.hitStop = Math.max(world.hitStop, CONFIG.hitStopFrames + 3);
    addTrauma(world, 0.65);
    spawnShockRing(world, b.x, CONFIG.groundY - 30, 12, 86, '#ffd845', 0.45, 4);
    spawnPickupPopup(world, b.x, CONFIG.groundY - 46, 'meat', 3, 'MEAT');
    spawnFloater(world, b.x, CONFIG.groundY - 88, '+60 BEAR REPELLED!', '#ffc94a', 26);
    spawnParticles(world, b.x, CONFIG.groundY - 30, '#ffc94a', 26, 165, 4, 210, 'add');
    advanceGoal(world, 'repel_night', 2, audio);
  }
}

function updateFires(world, dt) {
  const raining = world.weather === 'rain';
  for (const f of world.fires) {
    if (f.fuel === undefined) f.fuel = CONFIG.fireMaxFuel;
    if (f.maxFuel === undefined) f.maxFuel = CONFIG.fireMaxFuel;
    if (f.fuel <= 0) continue;
    const shelteredFire = world.shelters.some((s) => Math.abs(s.x - f.x) < 95);
    const rate = raining && !shelteredFire ? CONFIG.fireBurnRain : CONFIG.fireBurnClear;
    f.fuel = Math.max(0, f.fuel - rate * dt);
  }
}

function updateWolves(world, dt, audio) {
  const p = world.player;
  const { fire } = nearestFire(world, p.x, true);
  const fireR = fire ? effectiveFireRadius(world, fire) : 0;
  for (const w of world.wolves) {
    if (!w.active) continue;
    w.t += dt;
    w.flashT = Math.max(0, w.flashT - dt);
    if (Math.abs(w.vx) > 2) {
      w.x = Math.max(-40, Math.min(CONFIG.worldWidth + 40, w.x + w.vx * dt));
      w.vx *= Math.pow(0.015, dt);
    }
    const dx = p.x - w.x;
    const adx = Math.abs(dx);
    const dir = dx === 0 ? 1 : Math.sign(dx);
    w.facing = w.state === 'flee' ? -dir : dir;
    const speed = w.kind === 'prowler' ? CONFIG.prowlerSpeed : w.kind === 'alpha' ? CONFIG.alphaSpeed : CONFIG.wolfSpeed;
    const inFire = fire && fireR > 0 && Math.abs(w.x - fire.x) < fireR;
    // Lit campfire keeps timber & prowler wolves out; only the Alpha dares enter firelight.
    const blocked = inFire && w.kind !== 'alpha' && w.state !== 'flee';
    if (w.state === 'flee') {
      w.x -= dir * 260 * dt;
      w.walkPhase += dt * 14;
      if (Math.abs(w.x - p.x) > 760) w.active = false;
    } else if (w.state === 'approach') {
      if (!blocked) {
        w.x += dir * speed * dt;
        w.walkPhase += dt * 10;
      }
      if (adx < 240) { w.state = 'pace'; w.t = 0; }
    } else if (w.state === 'pace') {
      if (!blocked) {
        w.x += dir * speed * 0.35 * dt;
        w.walkPhase += dt * 6;
      }
      if (w.t > 2.0 + world.rng() * 0.8) {
        w.state = 'telegraph';
        w.t = 0;
        if (audio) audio.howl();
      }
    } else if (w.state === 'telegraph') {
      if (w.t > 0.65) { w.state = 'lunge'; w.t = 0; }
    } else if (w.state === 'lunge') {
      w.x += dir * CONFIG.wolfLungeSpeed * dt;
      if (adx < 46) {
        hurtPlayer(world, w.kind === 'alpha' ? 14 : w.kind === 'prowler' ? 6 : 8, 'Taken by the wolves', dir, audio);
        w.state = 'recover'; w.t = 0;
      } else if (w.t > 0.4) { w.state = 'recover'; w.t = 0; }
    } else if (w.state === 'recover') {
      if (w.t > 1) { w.state = 'approach'; w.t = 0; }
    }
    // Walls: wolves stop and chew (3 bites Wood Wall, 7 bites Stone Wall).
    for (const wall of world.walls) {
      if (wall.hp > 0 && Math.abs(w.x - wall.x) < 42 && w.state !== 'flee') {
        w.x = wall.x + (w.x < wall.x ? -42 : 42);
        w.chewT += dt;
        if (w.chewT > 1.2) {
          w.chewT = 0;
          wall.hp -= 1;
          addTrauma(world, 0.22);
          if (audio) audio.hit();
          const chipCol = (wall.tier || 1) >= 2 ? '#b8bec8' : '#a8723e';
          spawnParticles(world, wall.x, CONFIG.groundY - 22, chipCol, 9, 95, 3);
        }
      }
    }
    for (const trap of world.traps) {
      if (trap.armed && Math.abs(w.x - trap.x) < 30) {
        trap.armed = false;
        damageWolf(world, w, 2, -dir, audio, '-2 TRAP');
      }
    }
    if (p.torchLeft > 0 && adx < 54 && w.state !== 'flee') {
      w.x -= dir * 130 * dt;
    }
  }
  world.walls = world.walls.filter((w) => w.hp > 0);
}

function updateBear(world, dt, audio) {
  const b = world.bear;
  if (!b.active) return;
  const p = world.player;
  b.t += dt;
  b.flashT = Math.max(0, b.flashT - dt);
  if (Math.abs(b.vx) > 2) {
    b.x = Math.max(-60, Math.min(CONFIG.worldWidth + 60, b.x + b.vx * dt));
    b.vx *= Math.pow(0.02, dt);
  }
  const dx = p.x - b.x;
  const dir = dx === 0 ? 1 : Math.sign(dx);
  b.facing = dir;
  if (b.state === 'approach') {
    b.x += dir * CONFIG.bearSpeed * dt;
    b.walkPhase += dt * 6;
    if (Math.abs(dx) < 280) { b.state = 'pace'; b.t = 0; }
  } else if (b.state === 'pace') {
    b.x += dir * 30 * dt;
    b.walkPhase += dt * 4;
    if (b.t > 1.6) { b.state = 'telegraph'; b.t = 0; if (audio) audio.roar(); }
  } else if (b.state === 'telegraph') {
    if (b.t > 0.7) { b.state = 'lunge'; b.t = 0; }
  } else if (b.state === 'lunge') {
    b.x += dir * 300 * dt;
    if (Math.abs(dx) < 58) {
      hurtPlayer(world, 20, 'Taken by the bear', dir, audio);
      b.state = 'recover'; b.t = 0;
    } else if (b.t > 0.5) { b.state = 'recover'; b.t = 0; }
  } else if (b.state === 'recover') {
    if (b.t > 1.2) { b.state = 'approach'; b.t = 0; }
  }
  // Bear smashes Wood Walls in 2 blows, Stone Walls in 4 heavy blows!
  for (const wall of world.walls) {
    if (wall.hp > 0 && Math.abs(b.x - wall.x) < 48) {
      b.x = wall.x + (b.x < wall.x ? -48 : 48);
      b.smashT += dt;
      if (b.smashT > 1.5) {
        b.smashT = 0;
        wall.hp -= 2;
        addTrauma(world, 0.45);
        if (audio) audio.hit();
        const chipCol = (wall.tier || 1) >= 2 ? '#b8bec8' : '#a8723e';
        spawnParticles(world, wall.x, CONFIG.groundY - 26, chipCol, 14, 125, 3);
      }
    }
  }
  for (const trap of world.traps) {
    if (trap.armed && Math.abs(b.x - trap.x) < 34) {
      trap.armed = false;
      damageBear(world, 2, -dir, audio, '-2 TRAP');
    }
  }
}

function updateProjectiles(world, dt, audio) {
  for (const pr of world.projectiles) {
    if (!pr.active) continue;
    pr.life -= dt;
    pr.x += pr.vx * dt;
    if (pr.life <= 0 || pr.x < 0 || pr.x > CONFIG.worldWidth) {
      pr.active = false;
      continue;
    }
    const dir = Math.sign(pr.vx) || 1;
    for (const w of world.wolves) {
      if (!w.active) continue;
      if (Math.abs(w.x - pr.x) < 28) {
        pr.active = false;
        damageWolf(world, w, pr.dmg, dir, audio);
        break;
      }
    }
    if (pr.active && world.bear.active && Math.abs(world.bear.x - pr.x) < 38) {
      pr.active = false;
      damageBear(world, pr.dmg, dir, audio);
    }
  }
}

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
    const needT = (isTree && p.axe2) ? CONFIG.gatherTime * 0.6 : CONFIG.gatherTime;
    p.gatherT += dt;
    p.facing = best.x >= p.x ? 1 : -1;
    if (p.gatherT >= needT) {
      p.gatherT = 0;
      best.hp -= 1;
      best.shakeT = 0.22;
      p.swingT = 0.22;
      addTrauma(world, best.kind === 'rock' ? 0.18 : 0.14);
      const yields = {
        oak: ['wood', 2, 'WOOD', '#c08a50'],
        pine: ['wood', 2, 'WOOD', '#a8723e'],
        rock: ['stone', 2, 'STONE', '#b8bac4'],
        bush: ['berries', 3, 'BERRY', '#e04058'],
        mushroom: ['mushroom', 2, 'SHROOM', '#e05050'],
        herb: ['herb', 2, 'HERB', '#7cc04e'],
      };
      const [key, amt, label, chipCol] = yields[best.kind];
      world.inv[key] += amt;
      world.gathered += amt;
      world.score += 5;
      spawnPickupPopup(world, best.x, CONFIG.groundY - 46, key, amt, label);
      spawnGatherChips(world, best.x, CONFIG.groundY - 26, best.kind, chipCol);
      if (audio) {
        if (best.kind === 'rock') audio.mine();
        else if (isTree) audio.chop();
        else audio.forage();
        audio.pickup();
      }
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
  const { fire: litFire, dist: litDist } = nearestFire(world, p.x, true);
  const nearLitFire = litFire && litDist < 140;
  const { fire: anyFire, dist: anyFireDist } = nearestFire(world, p.x, false);
  const place = (dx) => Math.max(60, Math.min(CONFIG.worldWidth - 60, p.x + dx));
  let craftedSpearThisFrame = false;

  // G: Stoke or Relight nearest campfire (+45% Fuel for 2 Wood)
  if (input.wasPressed('stoke')) {
    if (anyFire && anyFireDist < 220 && hasItems(inv, COSTS.stoke)) {
      payItems(inv, COSTS.stoke);
      anyFire.fuel = Math.min(CONFIG.fireMaxFuel, (anyFire.fuel || 0) + CONFIG.stokeFuel);
      world.crafted++;
      world.score += 10;
      if (audio) audio.stoke();
      spawnShockRing(world, anyFire.x, CONFIG.groundY - 16, 6, 52, '#ff9a1a', 0.34, 3);
      spawnParticles(world, anyFire.x, CONFIG.groundY - 18, '#ffd845', 16, 120, 3, -25, 'add');
      world.uiFx.craftPulse.stoke = 1.0;
      spawnFloater(world, anyFire.x, CONFIG.groundY - 62, `+${CONFIG.stokeFuel}% FIRE FUEL`, '#ffd845', 23);
      advanceGoal(world, 'fortify', 1, audio);
    } else if (anyFire && anyFireDist >= 220) {
      spawnFloater(world, p.x, CONFIG.groundY - 76, 'MOVE NEAR FIRE TO STOKE', '#ff9a42', 19);
    }
  }

  // Q: Upgrade nearby Wood Wall → Tier-2 Stone Wall (3 Stone, 7 HP) OR build new Wood Wall (4 Wood, 3 HP)
  if (input.wasPressed('wall')) {
    const upg = nearestUpgradeableWall(world, p.x);
    if (upg && hasItems(inv, COSTS.wallStone)) {
      payItems(inv, COSTS.wallStone);
      upg.tier = 2;
      upg.maxHp = CONFIG.wallStoneHp;
      upg.hp = CONFIG.wallStoneHp;
      world.crafted++;
      world.score += 20;
      if (audio) audio.craft();
      spawnCraftBurst(world, upg.x, CONFIG.groundY, 'wall');
      spawnFloater(world, upg.x, CONFIG.groundY - 68, 'STONE WALL TIER II!', '#d0d4de', 24);
      advanceGoal(world, 'fortify', 1, audio);
    } else if (hasItems(inv, COSTS.wall)) {
      payItems(inv, COSTS.wall);
      world.walls.push({ x: place(p.facing * 72), hp: CONFIG.wallWoodHp, maxHp: CONFIG.wallWoodHp, tier: 1 });
      world.crafted++;
      if (audio) audio.build();
      spawnCraftBurst(world, p.x, CONFIG.groundY, 'wall');
      spawnFloater(world, p.x, CONFIG.groundY - 78, 'WOOD WALL BUILT', '#8fe05a', 23);
    }
  }

  const acts = [
    ['fire', 'CAMPFIRE LIT!', () => {
      if (!hasItems(inv, COSTS.fire)) return false;
      payItems(inv, COSTS.fire);
      world.fires.push({ x: place(p.facing * 52), fuel: CONFIG.fireMaxFuel, maxFuel: CONFIG.fireMaxFuel });
      advanceGoal(world, 'build_fire', 1, audio);
      return true;
    }],
    ['trap', 'SPIKE TRAP', () => hasItems(inv, COSTS.trap) && (payItems(inv, COSTS.trap), world.traps.push({ x: place(p.facing * 62), armed: true }), true)],
    ['torch', 'TORCH LIT', () => hasItems(inv, COSTS.torch) && (payItems(inv, COSTS.torch), inv.torch += 1, p.torchLeft = CONFIG.torchSeconds, true)],
    ['axe2', 'AXE II FORGED!', () => !p.axe2 && hasItems(inv, COSTS.axe2) && (payItems(inv, COSTS.axe2), p.axe2 = true, true)],
    ['shelter', 'SHELTER BUILT', () => hasItems(inv, COSTS.shelter) && (payItems(inv, COSTS.shelter), world.shelters.push({ x: place(0) }), true)],
    ['bandage', '+30 HP BANDAGE', () => hasItems(inv, COSTS.bandage) && (payItems(inv, COSTS.bandage), p.hp = Math.min(100, p.hp + 30), true)],
    ['spear', 'SPEAR CRAFTED', () => hasItems(inv, COSTS.spear) && (payItems(inv, COSTS.spear), p.spears += 1, craftedSpearThisFrame = true, true)],
    ['herb', '+10 HP HERB', () => inv.herb > 0 && (inv.herb -= 1, p.hp = Math.min(100, p.hp + 10), true)],
  ];
  for (const [key, msg, fn] of acts) {
    if (input.wasPressed(key)) {
      if (fn()) {
        world.crafted++;
        if (audio) (key === 'axe2' || key === 'spear' ? audio.craft() : key === 'herb' || key === 'bandage' ? audio.eat() : audio.build());
        spawnCraftBurst(world, p.x, CONFIG.groundY, key);
        spawnFloater(world, p.x, CONFIG.groundY - 78, msg, '#8fe05a', 23);
      }
    }
  }
  if (input.wasPressed('roast') && inv.meat > 0 && nearLitFire) {
    inv.meat -= 1;
    p.hunger = Math.min(100, p.hunger + 50);
    world.crafted++;
    if (audio) audio.cook();
    spawnCraftBurst(world, p.x, CONFIG.groundY, 'roast');
    spawnFloater(world, p.x, CONFIG.groundY - 78, '+50 HUNGER · ROASTED', '#ffd23e', 23);
  }
  if (input.wasPressed('cook') && inv.mushroom > 0) {
    inv.mushroom -= 1;
    if (nearLitFire) {
      p.hunger = Math.min(100, p.hunger + 25);
      world.crafted++;
      if (audio) audio.cook();
      spawnCraftBurst(world, p.x, CONFIG.groundY, 'cook');
      spawnFloater(world, p.x, CONFIG.groundY - 78, '+25 HUNGER · COOKED', '#ffd23e', 23);
    } else {
      p.hunger = Math.min(100, p.hunger + 10);
      p.hp = Math.max(1, p.hp - 5);
      if (audio) audio.eat();
      world.uiFx.craftPulse.cook = 1.0;
      spawnFloater(world, p.x, CONFIG.groundY - 78, '+10 HUNGER · -5 HP RAW', '#ff8c42', 22);
    }
  }
  return craftedSpearThisFrame;
}

function launchSpearProjectile(world, p) {
  const pr = world.projectiles.find((o) => !o.active);
  if (!pr) return;
  pr.active = true;
  pr.x = p.x + p.facing * 24;
  pr.y = CONFIG.groundY - 34;
  pr.vx = p.facing * 520;
  pr.dmg = CONFIG.spearDamage;
  pr.life = 0.42;
}

function tryCombat(world, input, audio, craftedSpearThisFrame) {
  const p = world.player;
  p.swingCd = Math.max(0, p.swingCd - 1 / 60);
  p.spearCd = Math.max(0, p.spearCd - 1 / 60);

  if (!craftedSpearThisFrame && input.wasPressed('spear') && p.spears > 0 && p.spearCd <= 0) {
    p.spears -= 1;
    p.spearCd = 0.7;
    p.swingT = 0.28;
    if (audio) audio.spearThrow();
    spawnSwingArc(world, p.x, CONFIG.groundY - 34, p.facing, true, false);
    launchSpearProjectile(world, p);
    return;
  }

  if (!input.wasPressed('swing') || p.swingCd > 0) return;
  const useSpear = p.spears > 0;
  const range = useSpear ? CONFIG.spearRange : CONFIG.axeRange;
  const dmg = useSpear ? CONFIG.spearDamage : (p.axe2 ? CONFIG.axe2Damage : CONFIG.axeDamage);
  p.swingT = 0.28;
  p.swingCd = p.axe2 ? 0.3 : 0.42;
  if (audio) audio.swing();
  spawnSwingArc(world, p.x, CONFIG.groundY - 34, p.facing, useSpear, p.axe2);

  const hx = p.x + p.facing * range * 0.58;
  for (const w of world.wolves) {
    if (!w.active) continue;
    if (Math.abs(w.x - hx) < range * 0.6 + 32) {
      if (w.state === 'telegraph') {
        // Rewarding Parry: slow-mo burst + combo multiplier + expanding gold rings + meat + score!
        w.state = 'flee';
        w.t = 0;
        w.vx = p.facing * CONFIG.knockback * 1.45;
        w.flashT = 0.24;
        world.parries++;
        world.parryCombo = Math.min(5, (world.parryCombo || 0) + 1);
        world.parryComboT = CONFIG.parryComboWindow;
        const pts = 25 * world.parryCombo;
        world.hitStop = Math.max(world.hitStop, CONFIG.hitStopFrames + 2);
        world.slowMoT = CONFIG.parrySlowMoDur;
        addTrauma(world, 0.48);
        world.inv.meat += 1;
        world.score += pts;
        spawnParryBurst(world, w.x, CONFIG.groundY - 26, p.facing);
        spawnPickupPopup(world, w.x, CONFIG.groundY - 38, 'meat', 1, 'MEAT');
        const txt = world.parryCombo > 1 ? `PARRY ×${world.parryCombo}! +${pts}` : `+${pts} PARRY!`;
        spawnFloater(world, w.x, CONFIG.groundY - 78, txt, '#ffd845', 29);
        if (audio) audio.parry();
        advanceGoal(world, 'repel_night', 1, audio);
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

export function updateWorld(world, input, audio, realDt) {
  const p = world.player;
  world.trauma = Math.max(0, (world.trauma || 0) - CONFIG.traumaDecay * realDt);
  world.banner.t = Math.max(0, world.banner.t - realDt);
  world.lightningT = Math.max(0, world.lightningT - realDt);

  if (world.parryComboT > 0) {
    world.parryComboT = Math.max(0, world.parryComboT - realDt);
    if (world.parryComboT <= 0) world.parryCombo = 0;
  }

  // Hit-stop freeze frames: pause world physics briefly while keeping flashes & sparks alive.
  if (world.hitStop > 0) {
    world.hitStop -= 1;
    updateEffects(world, realDt * 0.25);
    return;
  }

  // Parry slow-motion reward (160ms dramatic time dilation)
  let dt = realDt;
  if (world.slowMoT > 0) {
    world.slowMoT = Math.max(0, world.slowMoT - realDt);
    dt = realDt * 0.28;
  }

  world.time += dt;
  p.hurtT = Math.max(0, p.hurtT - dt);
  p.flashT = Math.max(0, p.flashT - dt);
  p.swingT = Math.max(0, p.swingT - dt);
  if (p.torchLeft > 0) p.torchLeft = Math.max(0, p.torchLeft - dt);

  // Day clock (90s: 50 day, 10 dusk, 30 night).
  world.dayTime += dt;
  if (world.dayTime >= CONFIG.dayLength) {
    world.dayTime = 0;
    world.day += 1;
    startDay(world);
    if (audio) audio.dawn();
  }
  world.phase = phaseFor(world.dayTime, CONFIG);

  // Lightning flashes on rainy nights.
  if (world.weather === 'rain' && world.phase === 'night') {
    world.lightningCd -= dt;
    if (world.lightningCd <= 0) {
      world.lightningT = 0.30;
      world.lightningCd = 5 + world.rng() * 7;
      addTrauma(world, 0.22);
      if (audio) audio.thunder();
    }
  }

  // Player movement + footstep dust puffs + knockback decay.
  let mx = 0;
  if (input.isHeld('left')) mx -= 1;
  if (input.isHeld('right')) mx += 1;
  p.moving = mx !== 0;
  if (mx !== 0) {
    p.facing = mx;
    p.x = Math.max(40, Math.min(CONFIG.worldWidth - 40, p.x + mx * CONFIG.playerSpeed * dt));
    p.walkPhase += dt * 11;
    p.dustAccum = (p.dustAccum || 0) + dt;
    if (p.dustAccum >= 0.24) {
      p.dustAccum = 0;
      spawnFootDust(world, p.x - mx * 6, mx, 3);
    }
  }
  if (Math.abs(p.vx) > 2) {
    p.x = Math.max(40, Math.min(CONFIG.worldWidth - 40, p.x + p.vx * dt));
    p.vx *= Math.pow(0.015, dt);
  }

  // Burn down lit campfires.
  updateFires(world, dt);

  // Needs (Health, Hunger, Warmth).
  const night = world.phase === 'night';
  const raining = world.weather === 'rain';
  const { fire, dist: fireDist } = nearestFire(world, p.x, true);
  const fireR = fire ? effectiveFireRadius(world, fire) : 0;
  const nearFire = Boolean(fire && fireDist < fireR);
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
    world.transitionT = 0.7;
    if (!world.cause) world.cause = 'Taken by the night';
    if (audio) audio.gameOver();
  }

  // Night waves: escalating wolf packs + Day 3 Bear.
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
        const kind = world.day >= 3 && world.rng() < 0.28 ? 'alpha' : world.day >= 2 && world.rng() < 0.4 ? 'prowler' : 'timber';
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
  const craftedSpear = tryCraft(world, input, audio);
  tryCombat(world, input, audio, craftedSpear);
  updateWolves(world, dt, audio);
  updateBear(world, dt, audio);
  updateProjectiles(world, dt, audio);
  updateEffects(world, dt);

  // Ambient leaves, fireflies, raindrops.
  for (const l of world.leaves) {
    if (world.phase === 'night') continue;
    l.y += l.vy * dt;
    l.x += Math.sin(world.time * 1.4 + l.seed) * 18 * dt;
    if (l.y > CONFIG.groundY) { l.y = -10; l.x = 60 + world.rng() * 2280; }
  }
  for (const f of world.fireflies) {
    f.phase += dt;
    f.x += Math.sin(f.phase * 0.7) * 12 * dt;
    f.y += Math.cos(f.phase * 0.5) * 8 * dt;
  }
  for (const r of world.raindrops) {
    r.y += r.speed * dt;
    r.x -= 95 * dt;
    if (r.y > CONFIG.viewH) { r.y = -20; r.x = world.rng() * (CONFIG.viewW + 140); }
  }
  if (audio) audio.updateAmbience(realDt, raining, nearFire, world.phase, p.hp > 0 && p.hp < 32);
}
