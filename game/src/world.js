// Emberwood Survival — world simulation: gathering, crafting, weather, waves, and threats.
// One job: advance the deterministic fixed-timestep world state (needs, inventory,
// structures, rain, wolf waves, bear AI, and pooled particles/floats) with zero rendering.

import { WORLD, DAY, COSTS, WOLF_TYPES, NEEDS, PLAYER, SCORE } from './config.js';

export const SLOT_NAMES = ['Wood', 'Stone', 'Berries', 'Meat', 'Torch', 'Shroom', 'Herb'];
export const SLOT_KEYS = ['wood', 'stone', 'berries', 'meat', 'torch', 'mushrooms', 'herbs'];

/** Deterministic PRNG (Mulberry32) so seeded runs and screenshots replay identically. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Return the wave schedule for a given night. Waves escalate across days; Bear joins from Day 3. */
export function wolfWavePlan(day) {
  if (day <= 1) {
    return [{ t: 0, units: ['timber', 'timber'] }];
  }
  if (day === 2) {
    return [
      { t: 0, units: ['timber', 'prowler'] },
      { t: 13, units: ['timber', 'prowler'] },
    ];
  }
  if (day === 3) {
    return [
      { t: 0, units: ['timber', 'prowler', 'bear'] },
      { t: 13, units: ['alpha', 'prowler'] },
    ];
  }
  return [
    { t: 0, units: ['prowler', 'alpha', 'bear'] },
    { t: 10, units: ['timber', 'prowler', 'alpha'] },
    { t: 20, units: ['prowler', 'timber'] },
  ];
}

/** Summarize a night's threat counts for day-start forecasts and HUD badges. */
export function nightThreatSummary(day) {
  const plan = wolfWavePlan(day);
  let wolves = 0;
  let bears = 0;
  for (const wave of plan) {
    for (const u of wave.units) {
      if (u === 'bear') bears += 1;
      else wolves += 1;
    }
  }
  return { waves: plan.length, wolves, bears };
}

/** Deterministic daily weather: Day 1 stays clear; later days bring rainstorms. */
export function rollWeatherForDay(day, rand) {
  if (day <= 1) return 'clear';
  if (day === 2) return rand() < 0.45 ? 'rain' : 'clear';
  if (day === 3) return 'rain';
  return rand() < 0.65 ? 'rain' : 'clear';
}

function buildDayBannerText(day, weather, dawnBonus) {
  const sum = nightThreatSummary(day);
  const weatherLabel = weather === 'rain' ? 'Heavy Rain' : 'Clear skies';
  const threatLabel = `${sum.wolves} ${sum.wolves === 1 ? 'wolf' : 'wolves'}${sum.bears ? ' + Bear' : ''}`;
  const waveText = sum.waves > 1 ? ` in ${sum.waves} waves` : '';
  const title = dawnBonus > 0
    ? `Day ${day} — Dawn! (+${dawnBonus} Dawn Bonus)`
    : `Day ${day} — ${weather === 'rain' ? 'Rain Forecast' : 'Clear Dawn'}`;
  const sub = `Forecast: ${weatherLabel} · ${threatLabel}${waveText} tonight`;
  return { title, sub };
}

/** Build a fresh, deterministically seeded forest world. */
export function createWorld(seed) {
  const rand = mulberry32(seed);
  const nodes = [];
  // Four balanced zones of 7 nodes (28 total) guarantee wood, stone, food, and
  // medicine are scattered evenly across the 2400px forest rather than clumped.
  const zonePattern = ['oak', 'oak', 'pine', 'rock', 'berry', 'mushroom', 'herb'];
  const spots = [];
  for (let i = 0; i < 28; i++) {
    spots.push(95 + i * ((WORLD.width - 190) / 27) + (rand() - 0.5) * 44);
  }
  let idx = 0;
  for (let z = 0; z < 4; z++) {
    const bag = [...zonePattern];
    // Deterministic Fisher-Yates shuffle per zone.
    for (let j = bag.length - 1; j > 0; j--) {
      const k = Math.floor(rand() * (j + 1));
      const tmp = bag[j];
      bag[j] = bag[k];
      bag[k] = tmp;
    }
    // Trim extra mushrooms/herbs slightly in one zone to keep 8 oaks, 6 pines, 4 rocks, 4 berries, 3 shrooms, 3 herbs.
    for (const kind of bag) {
      const maxHits = kind === 'oak' ? 4 : kind === 'pine' ? 3 : kind === 'rock' ? 4 : kind === 'berry' ? 3 : 2;
      nodes.push({
        kind,
        x: spots[idx++],
        hits: maxHits,
        maxHits,
        sway: rand() * Math.PI * 2,
      });
    }
  }
  // Balance exact node counts across the 28 slots (replace 2 extra mushrooms/herbs with 2 pines, etc.)
  const counts = { oak: 0, pine: 0, rock: 0, berry: 0, mushroom: 0, herb: 0 };
  for (const n of nodes) counts[n.kind] += 1;
  // Rebalance one trailing mushroom/herb into pine/rock if needed? Actually 8 oaks, 4 pines, 4 rocks, 4 berries, 4 mushrooms, 4 herbs is even cleaner (or swap 1 mushroom & 1 herb into 2 pines for 8 oaks, 6 pines, 4 rocks, 4 berries, 3 mushrooms, 3 herbs).
  let swappedM = 0;
  let swappedH = 0;
  for (let i = nodes.length - 1; i >= 0; i--) {
    if (nodes[i].kind === 'mushroom' && swappedM < 1) {
      nodes[i].kind = 'pine';
      nodes[i].hits = 3;
      nodes[i].maxHits = 3;
      swappedM += 1;
    } else if (nodes[i].kind === 'herb' && swappedH < 1) {
      nodes[i].kind = 'pine';
      nodes[i].hits = 3;
      nodes[i].maxHits = 3;
      swappedH += 1;
    }
  }

  const weather = rollWeatherForDay(1, rand);
  const day1Banner = buildDayBannerText(1, weather, 0);

  return {
    seed,
    rand,
    nodes,
    time: 0,
    day: 1,
    dayT: 0,
    weather,
    score: 0,
    player: {
      x: WORLD.width / 2,
      facing: 1,
      moving: false,
      swingT: 0,
      swingAnim: 0,
      chopT: 0,
      chopTarget: null,
      torchT: 0,
      hurtT: 0,
      walkTarget: null,
      sheltered: false,
    },
    needs: { health: 100, hunger: 100, warmth: 100 },
    inv: { wood: 0, stone: 0, berries: 0, meat: 0, torch: 0, mushrooms: 0, herbs: 0 },
    selected: 0,
    axe2: false,
    spear: false,
    builds: [], // { type: 'fire'|'wall'|'trap'|'shelter', x, hp, maxHp, lit, triggers }
    wolfPool: Array.from({ length: 14 }, () => ({
      active: false, variant: 'timber', x: 0, hp: 3, maxHp: 3, state: 'approach',
      stateT: 0, dir: 1, biteCd: 0, lungeX: 0, hitFlashT: 0, isBear: false,
    })),
    particles: Array.from({ length: 260 }, () => ({
      active: false, kind: 'leaf', x: 0, y: 0, vx: 0, vy: 0, life: 0, max: 1, size: 3, hue: 0, color: '',
    })),
    rainPool: Array.from({ length: 140 }, (_, i) => ({
      active: true,
      x: (i * 97) % WORLD.width,
      y: (i * 67) % WORLD.groundY,
      len: 14 + (i % 5) * 3,
      speed: 520 + (i % 4) * 55,
    })),
    floats: Array.from({ length: 32 }, () => ({
      active: false, x: 0, y: 0, vy: -36, life: 0, max: 1.15, text: '', color: '#f7f1e3',
    })),
    banner: { text: day1Banner.title, sub: day1Banner.sub, until: 4.0, total: 4.0 },
    cause: '',
    kills: 0,
    bearsRepelled: 0,
    gathered: 0,
    nightWolves: 0,
    waveIndex: 0,
    waveCount: 1,
    nightElapsed: 0,
    shakeT: 0,
    shakeMag: 0,
  };
}

// ---- Spatial & state queries shared with render.js ----

/** Return true when position x sits underneath any built Shelter roof. */
export function isSheltered(world, x) {
  for (const b of world.builds) {
    if (b.type === 'shelter' && Math.abs(b.x - x) <= PLAYER.shelterRadius) return true;
  }
  return false;
}

/** Return the active light/warmth radius of a campfire (shrunk in rain unless sheltered). */
export function effectiveFireRadius(world, fire) {
  if (world.weather === 'rain' && !isSheltered(world, fire.x)) {
    return PLAYER.rainFireRadius;
  }
  return PLAYER.fireRadius;
}

/** Distance to the nearest campfire along with its effective radius and shelter state. */
export function nearestFireInfo(world, x) {
  let bestDist = Infinity;
  let bestRadius = PLAYER.fireRadius;
  let bestSheltered = false;
  for (const b of world.builds) {
    if (b.type !== 'fire') continue;
    const d = Math.abs(b.x - x);
    if (d < bestDist) {
      bestDist = d;
      bestRadius = effectiveFireRadius(world, b);
      bestSheltered = isSheltered(world, b.x);
    }
  }
  return { dist: bestDist, radius: bestRadius, sheltered: bestSheltered };
}

export function nearestFire(world, x) {
  return nearestFireInfo(world, x).dist;
}

// ---- Pooled VFX helpers (zero allocations during play) ----

function spawnFloat(world, x, y, text, color) {
  const slot = world.floats.find((f) => !f.active);
  if (!slot) return;
  slot.active = true;
  slot.x = x;
  slot.y = y;
  slot.vy = -38;
  slot.life = 1.15;
  slot.max = 1.15;
  slot.text = text;
  slot.color = color || '#f7f1e3';
}

function spawnParticle(world, kind, x, y, vx, vy, life, size, hue, color) {
  const slot = world.particles.find((p) => !p.active);
  if (!slot) return;
  slot.active = true;
  slot.kind = kind;
  slot.x = x;
  slot.y = y;
  slot.vx = vx;
  slot.vy = vy;
  slot.life = life;
  slot.max = life;
  slot.size = size;
  slot.hue = hue || 0;
  slot.color = color || '';
}

function spawnBurst(world, count, kind, x, y, speed, color, size) {
  for (let i = 0; i < count; i++) {
    const vx = (world.rand() - 0.5) * speed * 2;
    const vy = -35 - world.rand() * speed;
    spawnParticle(world, kind, x, y, vx, vy, 0.38 + world.rand() * 0.28, size || 3.2, world.rand(), color);
  }
}

function triggerShake(world, mag, dur) {
  if (mag >= world.shakeMag || world.shakeT <= 0) {
    world.shakeMag = mag;
  }
  world.shakeT = Math.max(world.shakeT, dur);
}

function setBanner(world, text, sub, seconds) {
  world.banner = { text, sub: sub || '', until: world.time + seconds, total: seconds };
}

function payCost(world, cost) {
  for (const [key, n] of Object.entries(cost)) {
    if (world.inv[key] < n) return false;
  }
  for (const [key, n] of Object.entries(cost)) world.inv[key] -= n;
  return true;
}

// ---- Threats & Waves ----

function spawnWaveUnits(world, units, waveNum, totalWaves, audio) {
  let spawnedBear = false;
  for (const variant of units) {
    const slot = world.wolfPool.find((w) => !w.active);
    if (!slot) break;
    const type = WOLF_TYPES[variant];
    slot.active = true;
    slot.variant = variant;
    slot.isBear = variant === 'bear';
    slot.hp = type.hp;
    slot.maxHp = type.hp;
    slot.x = world.rand() < 0.5 ? 36 : WORLD.width - 36;
    slot.state = 'approach';
    slot.stateT = 0;
    slot.dir = slot.x < world.player.x ? 1 : -1;
    slot.biteCd = 0;
    slot.hitFlashT = 0;
    if (slot.isBear) spawnedBear = true;
  }
  world.nightWolves = world.wolfPool.filter((w) => w.active).length;
  const heading = totalWaves > 1
    ? `Night Wave ${waveNum}/${totalWaves}${spawnedBear ? ' — Bear sighted!' : ''}`
    : 'Night — wolves out.';
  const sub = spawnedBear
    ? 'A towering Bear charges straight through walls and firelight!'
    : `${units.length} ${units.length === 1 ? 'wolf' : 'wolves'} entering the clearing.`;
  setBanner(world, heading, sub, 3.2);
  if (audio) audio.play(spawnedBear ? 'bear' : 'howl');
}

function repelThreat(world, w, audio, parried) {
  w.active = false;
  world.kills += 1;
  if (w.isBear) {
    world.bearsRepelled += 1;
    world.score += SCORE.perBear;
    world.inv.meat = Math.min(world.inv.meat + 3, 99);
    spawnFloat(world, w.x, WORLD.groundY - 120, 'BEAR FELLED! +3 Meat', '#ffb454');
    spawnBurst(world, 12, 'chip', w.x, WORLD.groundY - 60, 140, '#ffb454', 4);
  } else {
    world.score += SCORE.perRepel;
    world.inv.meat = Math.min(world.inv.meat + 1, 99);
    spawnFloat(world, w.x, WORLD.groundY - 90, parried ? 'PARRIED! +1 Meat' : '+1 Meat', '#ffb454');
    spawnBurst(world, 8, 'chip', w.x, WORLD.groundY - 45, 110, '#ffb454', 3.2);
  }
  if (audio) audio.play(parried ? 'parry' : 'repel');
}

// ---- Fixed-timestep update (1/60s) ----

export function updateWorld(world, input, dt, audio, sm) {
  const p = world.player;
  const needs = world.needs;

  // Clock, dawn regrow & bonus, and weather transitions.
  world.time += dt;
  world.dayT += dt;
  if (world.shakeT > 0) world.shakeT = Math.max(0, world.shakeT - dt);

  if (world.dayT >= DAY.total) {
    const completedDay = world.day;
    world.dayT -= DAY.total;
    world.day += 1;
    const dawnBonus = SCORE.dawnBonusBase + (completedDay - 1) * SCORE.dawnBonusPerDay;
    world.score += SCORE.perDay + dawnBonus;
    for (const n of world.nodes) n.hits = n.maxHits;
    world.weather = rollWeatherForDay(world.day, world.rand);
    world.waveIndex = 0;
    world.nightElapsed = 0;
    const dawn = buildDayBannerText(world.day, world.weather, dawnBonus);
    setBanner(world, dawn.title, dawn.sub, 3.8);
    spawnFloat(world, p.x, WORLD.groundY - 135, `+${SCORE.perDay + dawnBonus} Dawn Bonus!`, '#ffb454');
    spawnBurst(world, 12, 'heal', p.x, WORLD.groundY - 70, 90, '#ffb454', 3.5);
    if (audio) audio.play('bell');
  }

  const phase = world.dayT < DAY.day ? 'day' : world.dayT < DAY.day + DAY.dusk ? 'dusk' : 'night';
  if (phase !== sm.phase) {
    sm.setPhase(phase);
    if (phase === 'dusk') {
      const sum = nightThreatSummary(world.day);
      const rainNote = world.weather === 'rain' ? ' Rain shrinks unsheltered fires!' : '';
      setBanner(
        world,
        `Dusk — ${sum.wolves} wolves${sum.bears ? ' + Bear' : ''} tonight.`,
        `Build fires & defenses before dark.${rainNote}`,
        3.2,
      );
    }
    if (phase === 'night') {
      world.waveIndex = 0;
      world.nightElapsed = 0;
    }
    if (phase === 'day') {
      world.waveIndex = 0;
      world.nightElapsed = 0;
    }
  }
  sm.phaseT += dt;

  // Escalating night waves.
  if (phase === 'night') {
    const plan = wolfWavePlan(world.day);
    world.waveCount = plan.length;
    while (world.waveIndex < plan.length && world.nightElapsed >= plan[world.waveIndex].t) {
      const wave = plan[world.waveIndex];
      world.waveIndex += 1;
      spawnWaveUnits(world, wave.units, world.waveIndex, plan.length, audio);
    }
    world.nightElapsed += dt;
  }

  // ---- Needs: hunger, warmth (with rain + shelter), health ----
  needs.hunger = Math.max(0, needs.hunger - NEEDS.hungerDrain * dt);
  p.sheltered = isSheltered(world, p.x);
  const fireInfo = nearestFireInfo(world, p.x);
  const nearFire = fireInfo.dist < fireInfo.radius;
  const raining = world.weather === 'rain';

  if (phase === 'night') {
    if (nearFire) {
      needs.warmth = Math.min(100, needs.warmth + NEEDS.warmthNearFire * dt);
    } else if (p.torchT > 0) {
      const extra = raining && !p.sheltered ? NEEDS.rainWarmthPenalty * 0.6 : 0;
      needs.warmth = Math.max(0, needs.warmth - (NEEDS.warmthTorchDrain + extra) * dt);
    } else {
      const base = fireInfo.dist > 300 ? NEEDS.warmthFarNightDrain : NEEDS.warmthNightDrain;
      const rainDrain = raining && !p.sheltered ? NEEDS.rainWarmthPenalty : 0;
      const shield = p.sheltered ? 0.45 : 1.0;
      needs.warmth = Math.max(0, needs.warmth - (base * shield + rainDrain) * dt);
    }
  } else if (raining && !p.sheltered && !nearFire) {
    needs.warmth = Math.max(0, needs.warmth - NEEDS.rainDayDrain * dt);
  } else {
    const regen = nearFire ? NEEDS.warmthNearFire : p.sheltered ? NEEDS.shelterWarmthBonus : NEEDS.warmthDayRegen;
    needs.warmth = Math.min(100, needs.warmth + regen * dt);
  }

  if (needs.hunger <= 0) needs.health -= NEEDS.healthStarve * dt;
  if (needs.warmth <= 0) needs.health -= NEEDS.healthFreeze * dt;
  if (needs.hunger > 60 && needs.warmth > 40 && needs.health > 0) {
    needs.health = Math.min(100, needs.health + NEEDS.healthRegen * dt);
  }

  if (needs.health <= 0) {
    needs.health = 0;
    if (!world.cause) {
      world.cause = needs.hunger <= 0
        ? 'Starved in the dark'
        : needs.warmth <= 0
          ? (raining ? 'Froze in the storm' : 'Froze in the night')
          : 'Taken by the wolves';
    }
    return 'DIE';
  }

  if (p.torchT > 0) p.torchT = Math.max(0, p.torchT - dt);
  if (p.hurtT > 0) p.hurtT = Math.max(0, p.hurtT - dt);
  if (p.swingT > 0) p.swingT = Math.max(0, p.swingT - dt);
  if (p.swingAnim > 0) p.swingAnim = Math.max(0, p.swingAnim - dt * 3.4);

  // ---- Movement: keyboard overrides pointer walk target ----
  let axis = input.axis();
  if (axis !== 0) p.walkTarget = null;
  if (input.click && input.click.worldX != null) {
    p.walkTarget = Math.max(40, Math.min(WORLD.width - 40, input.click.worldX));
  }
  if (p.walkTarget != null) {
    const dx = p.walkTarget - p.x;
    if (Math.abs(dx) < 6) p.walkTarget = null;
    else axis = Math.sign(dx);
  }
  p.moving = axis !== 0;
  if (axis !== 0) {
    p.facing = axis;
    p.x = Math.max(40, Math.min(WORLD.width - 40, p.x + axis * PLAYER.speed * dt));
  }

  // ---- Gathering (hold E beside a resource node) ----
  const chopTime = world.axe2 ? PLAYER.chopTimeAxe2 : PLAYER.chopTime;
  let target = null;
  let bestD = Infinity;
  for (const n of world.nodes) {
    if (n.hits <= 0) continue;
    const d = Math.abs(n.x - p.x);
    if (d < PLAYER.gatherRange && d < bestD) { bestD = d; target = n; }
  }
  if (input.isHeld('GATHER') && target) {
    p.chopTarget = target;
    p.chopT += dt;
    if (p.chopT >= chopTime) {
      p.chopT = 0;
      target.hits -= 1;
      const gain = 2;
      const info = target.kind === 'oak' || target.kind === 'pine'
        ? { label: 'Wood', key: 'wood', color: '#c9b18a' }
        : target.kind === 'rock'
          ? { label: 'Stone', key: 'stone', color: '#aeb4bd' }
          : target.kind === 'berry'
            ? { label: 'Berries', key: 'berries', color: '#e85d52' }
            : target.kind === 'mushroom'
              ? { label: 'Shrooms', key: 'mushrooms', color: '#e6785e' }
              : { label: 'Herbs', key: 'herbs', color: '#7dc98a' };
      world.inv[info.key] = Math.min(world.inv[info.key] + gain, 99);
      world.gathered += 1;
      world.score += SCORE.perGather;
      spawnFloat(world, target.x, WORLD.groundY - 120, `+${gain} ${info.label}`, '#f7f1e3');
      spawnBurst(world, 7, 'chip', target.x, WORLD.groundY - 75, 95, info.color, 3.5);
      if (audio) audio.play(target.kind === 'oak' || target.kind === 'pine' || target.kind === 'rock' ? 'chop' : 'pickup');
      if (target.hits <= 0) {
        spawnBurst(world, 9, 'chip', target.x, WORLD.groundY - 60, 115, info.color, 4);
        spawnFloat(world, target.x, WORLD.groundY - 150, 'Depleted — regrows at dawn', '#cfc6ae');
      }
    }
  } else {
    p.chopT = 0;
    p.chopTarget = null;
  }

  // ---- Combat: Axe or Spear (V grants extended reach & stronger thrust) ----
  if (input.wasPressed('SWING') && p.swingT <= 0) {
    const hasSpear = world.spear;
    const range = hasSpear ? PLAYER.spearRange : PLAYER.swingRange;
    p.swingT = hasSpear
      ? PLAYER.swingCooldownSpear
      : world.axe2 ? PLAYER.swingCooldownAxe2 : PLAYER.swingCooldown;
    p.swingAnim = 1;
    const dmg = hasSpear ? (world.axe2 ? 3 : 2) : (world.axe2 ? 2 : 1);
    if (audio) audio.play(hasSpear ? 'spear' : 'swing');

    let hitSomething = false;
    for (const w of world.wolfPool) {
      if (!w.active) continue;
      const dx = w.x - p.x;
      if (Math.abs(dx) > range || (dx !== 0 && Math.sign(dx) !== p.facing)) continue;
      hitSomething = true;
      w.hitFlashT = 0.14;
      if (w.state === 'telegraph') {
        if (w.isBear) {
          // Bears are tanky: parrying their roar staggers and chunks them rather than 1-shotting.
          w.hp -= dmg + 2;
          triggerShake(world, 6, 0.18);
          spawnBurst(world, 10, 'chip', w.x, WORLD.groundY - 70, 125, '#ffb454', 3.5);
          if (w.hp <= 0) {
            repelThreat(world, w, audio, true);
          } else {
            spawnFloat(world, w.x, WORLD.groundY - 115, `PARRIED! -${dmg + 2}`, '#ffb454');
            w.state = 'recover';
            w.stateT = 0;
            w.x -= w.dir * 38;
            if (audio) audio.play('parry');
          }
          continue;
        }
        triggerShake(world, 4, 0.14);
        repelThreat(world, w, audio, true);
        continue;
      }
      w.hp -= dmg;
      spawnFloat(world, w.x, WORLD.groundY - (w.isBear ? 110 : 82), `-${dmg}`, '#ff7a6e');
      spawnBurst(world, 6, 'chip', w.x, WORLD.groundY - 45, 95, '#ff7a6e', 3);
      if (w.hp <= 0) {
        repelThreat(world, w, audio, false);
      } else {
        w.state = 'recover';
        w.stateT = 0;
        w.x -= w.dir * (w.isBear ? 14 : 24);
      }
    }
    if (hitSomething && hasSpear) triggerShake(world, 3, 0.1);
  }

  // ---- Building & Crafting ----
  const tryBuild = (action, cost, type) => {
    if (!input.wasPressed(action)) return;
    if (!payCost(world, cost)) {
      spawnFloat(world, p.x, WORLD.groundY - 110, 'Not enough resources', '#ff7a6e');
      if (audio) audio.play('deny');
      return;
    }
    let bx = Math.max(70, Math.min(WORLD.width - 70, p.x + p.facing * 64));
    if (type === 'fire') {
      world.builds.push({ type, x: bx, hp: 99, maxHp: 99, lit: true, triggers: 0 });
      setBanner(world, 'Campfire lit.', 'Wolves keep back; shelter it from rain with S.', 2.4);
      spawnBurst(world, 8, 'ember', bx, WORLD.groundY - 30, 80, '#ffb454', 3);
    } else if (type === 'wall') {
      world.builds.push({ type, x: bx, hp: PLAYER.wallHp, maxHp: PLAYER.wallHp, lit: false, triggers: 0 });
      spawnBurst(world, 7, 'chip', bx, WORLD.groundY - 40, 80, '#c9b18a', 3);
    } else if (type === 'trap') {
      world.builds.push({ type, x: bx, hp: PLAYER.trapHp, maxHp: PLAYER.trapHp, lit: false, triggers: 0 });
      spawnBurst(world, 6, 'chip', bx, WORLD.groundY - 18, 70, '#c9b18a', 3);
    } else if (type === 'shelter') {
      // Snap neatly over an adjacent campfire if standing beside one, else build right at player.
      const nearbyFire = world.builds.find((b) => b.type === 'fire' && Math.abs(b.x - p.x) < 75);
      bx = Math.max(90, Math.min(WORLD.width - 90, nearbyFire ? nearbyFire.x : p.x));
      world.builds.push({ type, x: bx, hp: 99, maxHp: 99, lit: false, triggers: 0 });
      setBanner(world, 'Shelter built.', 'Stand under it to stay dry and keep your fire at full radius.', 2.6);
      spawnFloat(world, bx, WORLD.groundY - 125, 'Shelter built!', '#7dc98a');
      spawnBurst(world, 10, 'chip', bx, WORLD.groundY - 80, 95, '#c9b18a', 3.5);
    }
    if (audio) audio.play('craft');
  };
  tryBuild('BUILD_FIRE', COSTS.fire, 'fire');
  tryBuild('BUILD_WALL', COSTS.wall, 'wall');
  tryBuild('BUILD_TRAP', COSTS.trap, 'trap');
  tryBuild('BUILD_SHELTER', COSTS.shelter, 'shelter');
  p.sheltered = isSheltered(world, p.x);

  // T: light carried torch, or craft + light for 1 wood.
  if (input.wasPressed('TORCH') && p.torchT <= 0) {
    if (world.inv.torch > 0) {
      world.inv.torch -= 1;
      p.torchT = PLAYER.torchSeconds;
      spawnFloat(world, p.x, WORLD.groundY - 110, 'Torch lit', '#ffb454');
      if (audio) audio.play('craft');
    } else if (payCost(world, COSTS.torch)) {
      p.torchT = PLAYER.torchSeconds;
      spawnFloat(world, p.x, WORLD.groundY - 110, 'Torch crafted & lit', '#ffb454');
      if (audio) audio.play('craft');
    } else {
      spawnFloat(world, p.x, WORLD.groundY - 110, 'Torch needs 1 Wood', '#ff7a6e');
      if (audio) audio.play('deny');
    }
  }

  // F: Bandage (2 Berries -> heals 30 Health).
  if (input.wasPressed('BANDAGE')) {
    if (needs.health >= 100) {
      spawnFloat(world, p.x, WORLD.groundY - 110, 'Health already full', '#cfc6ae');
    } else if (!payCost(world, COSTS.bandage)) {
      spawnFloat(world, p.x, WORLD.groundY - 110, 'Bandage needs 2 Berries', '#ff7a6e');
      if (audio) audio.play('deny');
    } else {
      needs.health = Math.min(100, needs.health + NEEDS.bandageHeal);
      world.score += SCORE.perBandage;
      spawnFloat(world, p.x, WORLD.groundY - 110, `Bandage +${NEEDS.bandageHeal} HP`, '#7dc98a');
      spawnBurst(world, 9, 'heal', p.x, WORLD.groundY - 55, 75, '#7dc98a', 3.4);
      if (audio) audio.play('heal');
    }
  }

  // H: Use Herb (1 Herb -> heals 10 Health).
  if (input.wasPressed('USE_HERB')) {
    useHerb(world, audio);
  }

  // C: Roast Meat beside a campfire.
  if (input.wasPressed('ROAST')) {
    if (world.inv.meat <= 0) {
      spawnFloat(world, p.x, WORLD.groundY - 110, 'No meat — repel a wolf first', '#ff7a6e');
      if (audio) audio.play('deny');
    } else if (fireInfo.dist > fireInfo.radius + 45) {
      spawnFloat(world, p.x, WORLD.groundY - 110, 'Stand beside a campfire to roast', '#ff7a6e');
      if (audio) audio.play('deny');
    } else {
      world.inv.meat -= 1;
      needs.hunger = Math.min(100, needs.hunger + NEEDS.roastHunger);
      needs.health = Math.min(100, needs.health + NEEDS.roastHealth);
      world.score += SCORE.perRoast;
      spawnFloat(world, p.x, WORLD.groundY - 110, `Roast +${NEEDS.roastHunger} Hunger`, '#7dc98a');
      spawnBurst(world, 7, 'ember', p.x, WORLD.groundY - 45, 65, '#ffb454', 3);
      if (audio) audio.play('cook');
    }
  }

  // K: Cook Mushroom beside a campfire (+25 Hunger, zero health penalty).
  if (input.wasPressed('COOK_SHROOM')) {
    if (world.inv.mushrooms <= 0) {
      spawnFloat(world, p.x, WORLD.groundY - 110, 'No mushrooms gathered', '#ff7a6e');
      if (audio) audio.play('deny');
    } else if (fireInfo.dist > fireInfo.radius + 45) {
      spawnFloat(world, p.x, WORLD.groundY - 110, 'Cook mushrooms beside a campfire', '#ff7a6e');
      if (audio) audio.play('deny');
    } else {
      world.inv.mushrooms -= 1;
      needs.hunger = Math.min(100, needs.hunger + NEEDS.mushroomCookHunger);
      world.score += SCORE.perCookShroom;
      spawnFloat(world, p.x, WORLD.groundY - 110, `Cooked Shroom +${NEEDS.mushroomCookHunger} Hunger`, '#7dc98a');
      spawnBurst(world, 7, 'ember', p.x, WORLD.groundY - 45, 65, '#ffb454', 3);
      if (audio) audio.play('cook');
    }
  }

  // V: Spear (4 Wood, 2 Stone -> long reach & higher thrust damage).
  if (input.wasPressed('CRAFT_SPEAR')) {
    if (world.spear) {
      spawnFloat(world, p.x, WORLD.groundY - 110, 'Spear already equipped', '#cfc6ae');
    } else if (!payCost(world, COSTS.spear)) {
      spawnFloat(world, p.x, WORLD.groundY - 110, 'Spear needs 4 Wood + 2 Stone', '#ff7a6e');
      if (audio) audio.play('deny');
    } else {
      world.spear = true;
      spawnFloat(world, p.x, WORLD.groundY - 110, 'Spear crafted — long reach!', '#ffb454');
      spawnBurst(world, 9, 'chip', p.x, WORLD.groundY - 55, 90, '#ffb454', 3.5);
      if (audio) audio.play('craft');
    }
  }

  // U: Axe II (6 Wood, 4 Stone -> faster chopping & stronger strikes).
  if (input.wasPressed('AXE2')) {
    if (world.axe2) {
      spawnFloat(world, p.x, WORLD.groundY - 110, 'Axe II already forged', '#cfc6ae');
    } else if (!payCost(world, COSTS.axe2)) {
      spawnFloat(world, p.x, WORLD.groundY - 110, 'Axe II needs 6 Wood + 4 Stone', '#ff7a6e');
      if (audio) audio.play('deny');
    } else {
      world.axe2 = true;
      spawnFloat(world, p.x, WORLD.groundY - 110, 'Axe II forged — 2x speed & power', '#ffb454');
      spawnBurst(world, 9, 'chip', p.x, WORLD.groundY - 55, 90, '#ffb454', 3.5);
      if (audio) audio.play('craft');
    }
  }

  // ---- Inventory selection (1–7) and Enter-to-use ----
  for (let i = 0; i < SLOT_KEYS.length; i++) {
    if (input.wasPressed(`SLOT_${i + 1}`)) world.selected = i;
  }
  if (input.wasPressed('USE')) {
    const key = SLOT_KEYS[world.selected];
    if (key === 'berries' && world.inv.berries > 0) {
      world.inv.berries -= 1;
      needs.hunger = Math.min(100, needs.hunger + NEEDS.berryHunger);
      needs.health = Math.min(100, needs.health + NEEDS.berryHealth);
      spawnFloat(world, p.x, WORLD.groundY - 110, `Berries +${NEEDS.berryHunger} Hunger`, '#7dc98a');
      if (audio) audio.play('eat');
    } else if (key === 'meat' && world.inv.meat > 0) {
      world.inv.meat -= 1;
      needs.hunger = Math.min(100, needs.hunger + NEEDS.rawMeatHunger);
      needs.health = Math.max(0, needs.health + NEEDS.rawMeatHealth);
      spawnFloat(world, p.x, WORLD.groundY - 110, 'Raw meat +10 Hunger, -5 HP', '#f2b705');
      if (audio) audio.play('eat');
      if (needs.health <= 0) { world.cause = 'Sickened by raw meat'; return 'DIE'; }
    } else if (key === 'torch' && world.inv.torch > 0 && p.torchT <= 0) {
      world.inv.torch -= 1;
      p.torchT = PLAYER.torchSeconds;
      spawnFloat(world, p.x, WORLD.groundY - 110, 'Torch lit', '#ffb454');
      if (audio) audio.play('craft');
    } else if (key === 'mushrooms' && world.inv.mushrooms > 0) {
      world.inv.mushrooms -= 1;
      needs.hunger = Math.min(100, needs.hunger + NEEDS.mushroomRawHunger);
      needs.health = Math.max(0, needs.health + NEEDS.mushroomRawHealth);
      spawnFloat(world, p.x, WORLD.groundY - 110, 'Raw Shroom +10 Hunger, -5 HP', '#f2b705');
      if (audio) audio.play('eat');
      if (needs.health <= 0) { world.cause = 'Poisoned by raw mushrooms'; return 'DIE'; }
    } else if (key === 'herbs') {
      useHerb(world, audio);
    }
  }

  // ---- Threats (Wolves + Bear) ----
  const died = updateThreats(world, dt, audio);
  if (died) return died;

  // ---- Particles, Rain, Floating Text ----
  updateParticles(world, dt, phase);
  if (world.banner && world.time > world.banner.until) world.banner = null;
  return null;
}

function useHerb(world, audio) {
  const p = world.player;
  const needs = world.needs;
  if (world.inv.herbs <= 0) {
    spawnFloat(world, p.x, WORLD.groundY - 110, 'No herbs gathered', '#ff7a6e');
    if (audio) audio.play('deny');
    return;
  }
  if (needs.health >= 100) {
    spawnFloat(world, p.x, WORLD.groundY - 110, 'Health already full', '#cfc6ae');
    return;
  }
  world.inv.herbs -= 1;
  needs.health = Math.min(100, needs.health + NEEDS.herbHeal);
  spawnFloat(world, p.x, WORLD.groundY - 110, `Herb +${NEEDS.herbHeal} HP`, '#7dc98a');
  spawnBurst(world, 7, 'heal', p.x, WORLD.groundY - 55, 65, '#7dc98a', 3);
  if (audio) audio.play('heal');
}

function updateThreats(world, dt, audio) {
  const p = world.player;
  for (const w of world.wolfPool) {
    if (!w.active) continue;
    const type = WOLF_TYPES[w.variant];
    const fireInfo = nearestFireInfo(world, w.x);
    const inFirelight = fireInfo.dist < fireInfo.radius;
    const dist = Math.abs(w.x - p.x);
    w.stateT += dt;
    if (w.hitFlashT > 0) w.hitFlashT = Math.max(0, w.hitFlashT - dt);
    w.dir = w.x < p.x ? 1 : -1;

    // Spike traps damage threats that step onto them.
    for (const b of world.builds) {
      if (b.type !== 'trap' || b.hp <= 0) continue;
      if (Math.abs(w.x - b.x) < 30) {
        b.hp -= 1;
        b.triggers += 1;
        w.hp -= 2;
        w.hitFlashT = 0.14;
        spawnFloat(world, w.x, WORLD.groundY - 85, 'Trap! -2', '#ff7a6e');
        spawnBurst(world, 6, 'chip', w.x, WORLD.groundY - 25, 80, '#ff7a6e', 3);
        if (w.hp <= 0) { repelThreat(world, w, audio, false); break; }
        w.state = 'recover';
        w.stateT = 0;
      }
    }
    if (!w.active) continue;

    // Walls block approaching threats: wolves chew through in 3 bites, Bear smashes in 2 hits!
    const wall = world.builds.find((b) => b.type === 'wall' && b.hp > 0 && Math.abs(b.x - w.x) < (w.isBear ? 34 : 26));
    if (wall && (w.state === 'approach' || w.state === 'lunge')) {
      if (w.stateT > 0.95) {
        w.stateT = 0;
        wall.hp -= type.wallDmg;
        if (w.isBear) triggerShake(world, 6, 0.18);
        spawnBurst(world, 6, 'chip', wall.x, WORLD.groundY - 40, 85, '#c9b18a', 3);
        if (wall.hp <= 0) {
          spawnFloat(world, wall.x, WORLD.groundY - 110, w.isBear ? 'Bear smashed wall!' : 'Wall broken!', '#ff7a6e');
          if (audio) audio.play('wallBreak');
        } else {
          if (audio) audio.play('chop');
        }
      }
      continue;
    }

    switch (w.state) {
      case 'approach': {
        const ignoreFire = w.variant === 'alpha' || w.isBear;
        const speed = type.speed * (inFirelight && !ignoreFire ? 0.4 : 1);
        w.x += w.dir * speed * dt;
        if (dist < (w.isBear ? 185 : 240) || (inFirelight && !ignoreFire)) {
          w.state = 'pace';
          w.stateT = 0;
        }
        break;
      }
      case 'pace': {
        w.x += w.dir * (w.isBear ? 18 : 26) * dt * Math.sin(w.stateT * 1.4);
        if (w.stateT > type.pace) {
          w.state = 'telegraph';
          w.stateT = 0;
          if (audio) audio.play(w.isBear ? 'bear' : 'snarl');
        }
        break;
      }
      case 'telegraph': {
        const windowDur = w.isBear ? 0.72 : 0.6;
        if (w.stateT > windowDur) {
          w.state = 'lunge';
          w.stateT = 0;
          w.lungeX = p.x;
          triggerShake(world, w.isBear ? 6 : 3.5, 0.15);
        }
        break;
      }
      case 'lunge': {
        const lungeDir = w.lungeX >= w.x ? 1 : -1;
        w.x += lungeDir * type.speed * (w.isBear ? 2.8 : 3.1) * dt;
        if (Math.abs(w.x - p.x) < (w.isBear ? 52 : 42)) {
          p.hurtT = 0.55;
          world.needs.health = Math.max(0, world.needs.health - type.bite);
          world.cause = w.isBear ? 'Taken by the Bear' : 'Taken by the wolves';
          triggerShake(world, w.isBear ? 13 : 9, 0.28);
          spawnFloat(world, p.x, WORLD.groundY - 110, `-${type.bite} ${w.isBear ? 'Maul!' : 'Bite!'}`, '#ff7a6e');
          if (audio) audio.play('hurt');
          w.state = 'recover';
          w.stateT = 0;
          if (world.needs.health <= 0) return 'DIE';
        } else if (w.stateT > 0.55) {
          w.state = 'recover';
          w.stateT = 0;
        }
        break;
      }
      case 'recover': {
        w.x -= w.dir * 40 * dt;
        if (w.stateT > 1.0) { w.state = 'approach'; w.stateT = 0; }
        break;
      }
      default:
        break;
    }
    if (w.x < 10 || w.x > WORLD.width - 10) w.active = false;
  }
  return null;
}

function updateParticles(world, dt, phase) {
  const p = world.player;
  const want = phase === 'night' ? 'firefly' : 'leaf';
  const activeCount = world.particles.filter((pt) => pt.active && pt.kind === want).length;
  if (activeCount < 26 && world.rand() < 0.35) {
    const x = Math.max(0, Math.min(WORLD.width, p.x + (world.rand() - 0.5) * 1400));
    if (want === 'leaf') {
      spawnParticle(world, 'leaf', x, -10, -14 - world.rand() * 22, 26 + world.rand() * 30, 9, 4 + world.rand() * 3, world.rand(), '');
    } else {
      spawnParticle(world, 'firefly', x, WORLD.groundY - 60 - world.rand() * 260, (world.rand() - 0.5) * 16, -8 - world.rand() * 10, 6, 2.5, 0, '');
    }
  }

  for (const b of world.builds) {
    if (b.type !== 'fire') continue;
    const wet = world.weather === 'rain' && !isSheltered(world, b.x);
    if (world.rand() < (wet ? 0.14 : 0.25)) {
      spawnParticle(world, 'ember', b.x + (world.rand() - 0.5) * 24, WORLD.groundY - (wet ? 32 : 46), (world.rand() - 0.5) * 12, -34 - world.rand() * 26, 1.1, 2.5, 0, '');
    }
  }

  // Update pooled rain drops and spawn ground/roof splashes during rain.
  if (world.weather === 'rain') {
    for (const r of world.rainPool) {
      r.x -= r.speed * 0.22 * dt;
      r.y += r.speed * dt;
      const shelteredRoof = isSheltered(world, r.x) && r.y >= WORLD.groundY - 104 && r.y <= WORLD.groundY - 92;
      if (shelteredRoof || r.y >= WORLD.groundY) {
        const hitY = shelteredRoof ? WORLD.groundY - 102 : WORLD.groundY;
        if (world.rand() < 0.12) {
          spawnParticle(world, 'splash', r.x, hitY, (world.rand() - 0.5) * 36, -24 - world.rand() * 22, 0.22, 2, 0, '');
        }
        r.y = -20 - world.rand() * 90;
        r.x = Math.max(0, Math.min(WORLD.width, p.x + (world.rand() - 0.5) * 1600));
      }
      if (r.x < 0) r.x += WORLD.width;
    }
  }

  for (const pt of world.particles) {
    if (!pt.active) continue;
    pt.life -= dt;
    if (pt.life <= 0) { pt.active = false; continue; }
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    if (pt.kind === 'chip') pt.vy += 260 * dt;
    if (pt.kind === 'leaf') pt.x += Math.sin(pt.life * 6 + pt.size) * 14 * dt;
    if (pt.kind === 'firefly') pt.x += Math.sin(pt.life * 3) * 10 * dt;
    if (pt.y > WORLD.groundY + 6) pt.active = false;
  }

  for (const f of world.floats) {
    if (!f.active) continue;
    f.life -= dt;
    f.y += f.vy * dt;
    f.vy *= 0.96;
    if (f.life <= 0) f.active = false;
  }
}
