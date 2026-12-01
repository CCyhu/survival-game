// Emberwood Survival — the world: its ground, its needs, its wolves.
// One job: everything that changes when the clock ticks — movement, gathering,
// building, the three needs, and the wolf pack's approach/pace/telegraph/lunge
// hunt. Rendering never lives here; it only reads this state.

// Deterministic random: the same seed grows the same forest, so a screenshot
// setup can be replayed exactly.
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

import { WORLD, DAY, COSTS, WOLF_TYPES, NEEDS, PLAYER, SCORE } from './config.js';

export const SLOT_NAMES = ['Wood', 'Stone', 'Berries', 'Meat', 'Torch'];
export const SLOT_KEYS = ['wood', 'stone', 'berries', 'meat', 'torch'];

export function createWorld(seed) {
  const rand = mulberry32(seed);
  const nodes = [];
  // 8 oaks, 6 pines, 4 rocks, 4 berry bushes, spread so no two crowd a spot.
  // Evenly spaced spots with a jitter: 22 nodes across 2220px can never all
  // fit with an 82px exclusion window, so rejection sampling could spin
  // forever. A grid plus jitter always terminates and still looks natural.
  const spots = [];
  for (let i = 0; i < 22; i++) {
    spots.push(110 + i * ((WORLD.width - 220) / 21) + (rand() - 0.5) * 56);
  }
  const kinds = [
    ...Array(8).fill('oak'),
    ...Array(6).fill('pine'),
    ...Array(4).fill('rock'),
    ...Array(4).fill('berry'),
  ];
  kinds.forEach((kind, i) => {
    nodes.push({
      kind,
      x: spots[i],
      hits: kind === 'oak' ? 4 : kind === 'pine' ? 3 : kind === 'rock' ? 4 : 3,
      maxHits: kind === 'oak' ? 4 : kind === 'pine' ? 3 : kind === 'rock' ? 4 : 3,
      sway: rand() * Math.PI * 2,
    });
  });

  return {
    seed,
    rand,
    nodes,
    time: 0, // seconds since the run started
    day: 1,
    dayT: 0, // seconds into the current day
    score: 0,
    player: {
      x: WORLD.width / 2,
      facing: 1,
      moving: false,
      swingT: 0, // cooldown left
      swingAnim: 0, // swing visual, 0..1
      chopT: 0, // progress on the current node hit
      chopTarget: null,
      torchT: 0, // seconds of torch left
      hurtT: 0, // red flash after a bite
      walkTarget: null,
    },
    needs: { health: 100, hunger: 100, warmth: 100 },
    inv: { wood: 0, stone: 0, berries: 0, meat: 0, torch: 0 },
    selected: 0,
    axe2: false,
    builds: [], // { type: 'fire'|'wall'|'trap', x, hp, lit, triggers }
    wolves: [], // pooled slots, active flag
    wolfPool: Array.from({ length: 8 }, () => ({
      active: false, variant: 'timber', x: 0, hp: 3, state: 'approach',
      stateT: 0, dir: 1, biteCd: 0, lungeX: 0,
    })),
    // Particle pool: leaves by day, fireflies by night, embers by the fire.
    // Pre-allocated slots with an active flag — the loop never allocates.
    particles: Array.from({ length: 160 }, () => ({
      active: false, kind: 'leaf', x: 0, y: 0, vx: 0, vy: 0, life: 0, max: 1, size: 3, hue: 0,
    })),
    floats: Array.from({ length: 24 }, () => ({
      active: false, x: 0, y: 0, life: 0, text: '', color: '#f7f1e3',
    })),
    banner: null, // { text, sub, until }
    cause: '',
    kills: 0,
    gathered: 0,
    nightWolves: 0,
    wolvesSpawned: false,
    dawnCounted: false,
  };
}

// ---- small helpers the update step uses ----

export function nearestFire(world, x) {
  let best = Infinity;
  for (const b of world.builds) {
    if (b.type === 'fire') best = Math.min(best, Math.abs(b.x - x));
  }
  return best;
}

function spawnFloat(world, x, y, text, color) {
  const slot = world.floats.find((f) => !f.active);
  if (!slot) return;
  slot.active = true;
  slot.x = x;
  slot.y = y;
  slot.life = 1.1;
  slot.text = text;
  slot.color = color || '#f7f1e3';
}

function spawnParticle(world, kind, x, y, vx, vy, life, size, hue) {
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
}

function setBanner(world, text, sub, seconds) {
  world.banner = { text, sub: sub || '', until: world.time + seconds };
}

function payCost(world, cost) {
  for (const [key, n] of Object.entries(cost)) {
    if (world.inv[key] < n) return false;
  }
  for (const [key, n] of Object.entries(cost)) world.inv[key] -= n;
  return true;
}

// ---- wolves ----

function wolfCountForNight(day) {
  return Math.min(2 + (day - 1), 6);
}

function spawnWolves(world, audio) {
  const day = world.day;
  const count = wolfCountForNight(day);
  world.nightWolves = count;
  const variants = ['timber', 'timber'];
  if (day >= 2) variants.push('prowler');
  if (day >= 3) variants.push('alpha');
  for (let i = 0; i < count; i++) {
    const slot = world.wolfPool.find((w) => !w.active);
    if (!slot) break;
    const variant = variants[i % variants.length];
    const type = WOLF_TYPES[variant];
    slot.active = true;
    slot.variant = variant;
    slot.hp = type.hp;
    slot.x = world.rand() < 0.5 ? 30 : WORLD.width - 30;
    slot.state = 'approach';
    slot.stateT = 0;
    slot.dir = slot.x < world.player.x ? 1 : -1;
    slot.biteCd = 0;
  }
  setBanner(world, 'Night — wolves out.', `${count} ${count === 1 ? 'wolf' : 'wolves'} in the dark. Stay in the light!`, 3.2);
  if (audio) audio.play('howl');
}

// A wolf that leaves the fight drops meat: the hunt feeds the hunter.
function repelWolf(world, wolf, audio, parried) {
  wolf.active = false;
  world.kills += 1;
  world.score += SCORE.perRepel;
  world.inv.meat = Math.min(world.inv.meat + 1, 99);
  spawnFloat(world, wolf.x, WORLD.groundY - 90, parried ? 'PARRIED! +1 Meat' : '+1 Meat', '#ffb454');
  if (audio) audio.play('repel');
}

// ---- the fixed step: input -> update, one 1/60s tick at a time ----

export function updateWorld(world, input, dt, audio, sm) {
  const p = world.player;
  const needs = world.needs;

  // The clock and the phases. Dawn regrows the forest and pays the day.
  world.time += dt;
  world.dayT += dt;
  if (world.dayT >= DAY.total) {
    world.dayT -= DAY.total;
    world.day += 1;
    world.score += SCORE.perDay;
    for (const n of world.nodes) n.hits = n.maxHits;
    world.dawnCounted = true;
    setBanner(world, `Day ${world.day} — dawn.`, 'The forest regrows. Gather before dark.', 3.0);
    if (audio) audio.play('bell');
  }
  const phase = world.dayT < DAY.day ? 'day' : world.dayT < DAY.day + DAY.dusk ? 'dusk' : 'night';
  if (phase !== sm.phase) {
    sm.setPhase(phase);
    if (phase === 'dusk') {
      const count = wolfCountForNight(world.day);
      setBanner(world, `Dusk — ${count} ${count === 1 ? 'wolf comes' : 'wolves come'} tonight.`, 'Build a fire before the light goes.', 3.0);
    }
    if (phase === 'night' && !world.wolvesSpawned) {
      world.wolvesSpawned = true;
      spawnWolves(world, audio);
    }
    if (phase === 'day') world.wolvesSpawned = false;
  }
  sm.phaseT += dt;

  // ---- needs ----
  needs.hunger = Math.max(0, needs.hunger - NEEDS.hungerDrain * dt);
  const fireDist = nearestFire(world, p.x);
  const nearFire = fireDist < PLAYER.fireRadius;
  if (phase === 'night') {
    if (nearFire) needs.warmth = Math.min(100, needs.warmth + NEEDS.warmthNearFire * dt);
    else if (p.torchT > 0) needs.warmth = Math.max(0, needs.warmth - NEEDS.warmthTorchDrain * dt);
    else if (fireDist > 300) needs.warmth = Math.max(0, needs.warmth - NEEDS.warmthFarNightDrain * dt);
    else needs.warmth = Math.max(0, needs.warmth - NEEDS.warmthNightDrain * dt);
  } else {
    needs.warmth = Math.min(100, needs.warmth + NEEDS.warmthDayRegen * dt);
  }
  if (needs.hunger <= 0) needs.health -= NEEDS.healthStarve * dt;
  if (needs.warmth <= 0) needs.health -= NEEDS.healthFreeze * dt;
  if (needs.hunger > 60 && needs.warmth > 40 && needs.health > 0) {
    needs.health = Math.min(100, needs.health + NEEDS.healthRegen * dt);
  }
  if (needs.health <= 0) {
    needs.health = 0;
    world.cause = needs.hunger <= 0 ? 'Starved in the dark' : needs.warmth <= 0 ? 'Froze in the night' : 'Taken by the wolves';
    return 'DIE';
  }
  if (p.torchT > 0) p.torchT -= dt;
  if (p.hurtT > 0) p.hurtT -= dt;
  if (p.swingT > 0) p.swingT -= dt;
  if (p.swingAnim > 0) p.swingAnim = Math.max(0, p.swingAnim - dt * 3.2);

  // ---- movement: keys steer, a click walks to a point ----
  let axis = input.axis();
  if (axis !== 0) p.walkTarget = null; // keys override a click walk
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

  // ---- gathering: hold E beside a node to chop, pick or dig ----
  const chopTime = world.axe2 ? PLAYER.chopTimeAxe2 : PLAYER.chopTime;
  let target = null;
  let bestD = Infinity;
  for (const n of world.nodes || []) {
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
      const label = target.kind === 'oak' || target.kind === 'pine' ? 'Wood'
        : target.kind === 'rock' ? 'Stone' : 'Berries';
      const key = label.toLowerCase();
      world.inv[key] = Math.min(world.inv[key] + gain, 99);
      world.gathered += 1;
      world.score += SCORE.perGather;
      spawnFloat(world, target.x, WORLD.groundY - 120, `+${gain} ${label}`, '#f7f1e3');
      for (let i = 0; i < 5; i++) {
        spawnParticle(world, 'chip', target.x, WORLD.groundY - 90, (world.rand() - 0.5) * 120, -40 - world.rand() * 60, 0.5, 3, 0);
      }
      if (audio) audio.play('chop');
      if (target.hits <= 0) spawnFloat(world, target.x, WORLD.groundY - 150, 'Depleted — regrows at dawn', '#cfc6ae');
    }
  } else {
    p.chopT = 0;
    p.chopTarget = null;
  }

  // ---- axe swing: hits wolves in the arc; a swing during a telegraph parries ----
  if (input.wasPressed('SWING') && p.swingT <= 0) {
    p.swingT = world.axe2 ? PLAYER.swingCooldownAxe2 : PLAYER.swingCooldown;
    p.swingAnim = 1;
    const dmg = world.axe2 ? 2 : 1;
    if (audio) audio.play('swing');
    for (const w of world.wolfPool) {
      if (!w.active) continue;
      const dx = w.x - p.x;
      if (Math.abs(dx) > PLAYER.swingRange || Math.sign(dx) !== p.facing) continue;
      if (w.state === 'telegraph') {
        repelWolf(world, w, audio, true);
        continue;
      }
      w.hp -= dmg;
      spawnFloat(world, w.x, WORLD.groundY - 80, `-${dmg}`, '#ff6b5e');
      if (w.hp <= 0) repelWolf(world, w, audio, false);
      else { w.state = 'recover'; w.stateT = 0; }
    }
  }

  // ---- building and crafting ----
  const tryBuild = (action, cost, type) => {
    if (!input.wasPressed(action)) return;
    if (!payCost(world, cost)) {
      spawnFloat(world, p.x, WORLD.groundY - 110, 'Not enough resources', '#ff6b5e');
      if (audio) audio.play('deny');
      return;
    }
    if (type === 'fire') {
      world.builds.push({ type, x: p.x + p.facing * 60, hp: 99, lit: true, triggers: 0 });
      setBanner(world, 'Campfire lit.', 'Wolves keep their distance from the glow.', 2.2);
    } else if (type === 'wall') {
      world.builds.push({ type, x: p.x + p.facing * 70, hp: 3, lit: false, triggers: 0 });
    } else if (type === 'trap') {
      world.builds.push({ type, x: p.x + p.facing * 70, hp: 2, lit: false, triggers: 0 });
    }
    if (audio) audio.play('craft');
  };
  tryBuild('BUILD_FIRE', COSTS.fire, 'fire');
  tryBuild('BUILD_WALL', COSTS.wall, 'wall');
  tryBuild('BUILD_TRAP', COSTS.trap, 'trap');

  // T does one thing: light a torch. One in hand lights at once; otherwise
  // the key spends 1 wood to craft one and lights it in the same press.
  if (input.wasPressed('TORCH') && p.torchT <= 0) {
    if (world.inv.torch > 0) {
      world.inv.torch -= 1;
      p.torchT = PLAYER.torchSeconds;
      spawnFloat(world, p.x, WORLD.groundY - 110, 'Torch lit', '#ffb454');
      if (audio) audio.play('craft');
    } else if (payCost(world, COSTS.torch)) {
      p.torchT = PLAYER.torchSeconds;
      spawnFloat(world, p.x, WORLD.groundY - 110, 'Torch crafted and lit', '#ffb454');
      if (audio) audio.play('craft');
    } else {
      spawnFloat(world, p.x, WORLD.groundY - 110, 'Torch needs 1 wood', '#ff6b5e');
      if (audio) audio.play('deny');
    }
  }

  if (input.wasPressed('ROAST')) {
    if (world.inv.meat <= 0) {
      spawnFloat(world, p.x, WORLD.groundY - 110, 'No meat — repel a wolf first', '#ff6b5e');
    } else if (fireDist > PLAYER.fireRadius + 40) {
      spawnFloat(world, p.x, WORLD.groundY - 110, 'Roast only beside a campfire', '#ff6b5e');
    } else {
      world.inv.meat -= 1;
      needs.hunger = Math.min(100, needs.hunger + 50);
      needs.health = Math.min(100, needs.health + 10);
      world.score += SCORE.perRoast;
      spawnFloat(world, p.x, WORLD.groundY - 110, 'Roast eaten — Hunger +50', '#7dc98a');
      if (audio) audio.play('cook');
    }
  }

  if (input.wasPressed('AXE2')) {
    if (world.axe2) {
      spawnFloat(world, p.x, WORLD.groundY - 110, 'Axe II already forged', '#cfc6ae');
    } else if (!payCost(world, COSTS.axe2)) {
      spawnFloat(world, p.x, WORLD.groundY - 110, 'Axe II needs 6 wood + 4 stone', '#ff6b5e');
      if (audio) audio.play('deny');
    } else {
      world.axe2 = true;
      spawnFloat(world, p.x, WORLD.groundY - 110, 'Axe II forged — 2x damage, faster chopping', '#ffb454');
      if (audio) audio.play('craft');
    }
  }

  // ---- inventory: number keys select, Enter uses the selected slot ----
  for (let i = 0; i < 5; i++) {
    if (input.wasPressed(`SLOT_${i + 1}`)) world.selected = i;
  }
  if (input.wasPressed('USE')) {
    const key = SLOT_KEYS[world.selected];
    if (key === 'berries' && world.inv.berries > 0) {
      world.inv.berries -= 1;
      needs.hunger = Math.min(100, needs.hunger + 28);
      needs.health = Math.min(100, needs.health + 4);
      spawnFloat(world, p.x, WORLD.groundY - 110, 'Berries — Hunger +28', '#7dc98a');
      if (audio) audio.play('eat');
    } else if (key === 'meat' && world.inv.meat > 0) {
      world.inv.meat -= 1;
      needs.hunger = Math.min(100, needs.hunger + 10);
      needs.health = Math.max(0, needs.health - 5);
      spawnFloat(world, p.x, WORLD.groundY - 110, 'Raw meat — Hunger +10, Health -5', '#f2b705');
      if (audio) audio.play('eat');
    } else if (key === 'torch' && world.inv.torch > 0 && p.torchT <= 0) {
      world.inv.torch -= 1;
      p.torchT = PLAYER.torchSeconds;
      if (audio) audio.play('craft');
    }
  }

  // ---- wolves ----
  const died = updateWolves(world, dt, audio);
  if (died) return died;

  // ---- particles and floating text ----
  updateParticles(world, dt, phase);

  if (world.banner && world.time > world.banner.until) world.banner = null;
  return null;
}

function updateWolves(world, dt, audio) {
  const p = world.player;
  for (const w of world.wolfPool) {
    if (!w.active) continue;
    const type = WOLF_TYPES[w.variant];
    const fireDist = nearestFire(world, w.x);
    const inFirelight = fireDist < PLAYER.fireRadius;
    const dist = Math.abs(w.x - p.x);
    w.stateT += dt;
    w.dir = w.x < p.x ? 1 : -1;

    // Spike traps: a wolf that steps on one takes damage and breaks it.
    for (const b of world.builds) {
      if (b.type !== 'trap' || b.hp <= 0) continue;
      if (Math.abs(w.x - b.x) < 30) {
        b.hp -= 1;
        b.triggers += 1;
        w.hp -= 2;
        spawnFloat(world, w.x, WORLD.groundY - 80, 'Trap! -2', '#ff6b5e');
        if (w.hp <= 0) { repelWolf(world, w, audio, false); break; }
        w.state = 'recover';
        w.stateT = 0;
      }
    }
    if (!w.active) continue;

    // Walls block the pack: a wolf chews through in three bites.
    const wall = world.builds.find((b) => b.type === 'wall' && b.hp > 0 && Math.abs(b.x - w.x) < 26);
    if (wall && (w.state === 'approach' || w.state === 'lunge')) {
      if (w.stateT > 1.0) {
        w.stateT = 0;
        wall.hp -= 1;
        if (wall.hp <= 0) spawnFloat(world, wall.x, WORLD.groundY - 110, 'Wall broken!', '#ff6b5e');
      }
      continue;
    }

    switch (w.state) {
      case 'approach': {
        const speed = type.speed * (inFirelight && w.variant !== 'alpha' ? 0.4 : 1);
        w.x += w.dir * speed * dt;
        // Outside the firelight they close in; inside it (except alpha) they
        // stop and pace at the edge of the glow.
        if (dist < 240 || (inFirelight && w.variant !== 'alpha')) {
          w.state = 'pace';
          w.stateT = 0;
        }
        break;
      }
      case 'pace': {
        // Circle at the edge of the light, waiting for an opening.
        w.x += w.dir * 26 * dt * Math.sin(w.stateT * 1.4);
        if (w.stateT > type.pace) {
          w.state = 'telegraph';
          w.stateT = 0;
          if (audio) audio.play('snarl');
        }
        break;
      }
      case 'telegraph': {
        // The "!" is the parry window: swing now and the wolf flees.
        if (w.stateT > 0.6) {
          w.state = 'lunge';
          w.stateT = 0;
          w.lungeX = p.x;
        }
        break;
      }
      case 'lunge': {
        const lungeDir = w.lungeX >= w.x ? 1 : -1;
        w.x += lungeDir * type.speed * 3.1 * dt;
        if (Math.abs(w.x - p.x) < 42) {
          p.hurtT = 0.5;
          world.needs.health = Math.max(0, world.needs.health - type.bite);
          world.cause = 'Taken by the wolves';
          spawnFloat(world, p.x, WORLD.groundY - 110, `-${type.bite} Bite!`, '#ff6b5e');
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
    // A wolf that wanders off the world's edge is gone for the night.
    if (w.x < 10 || w.x > WORLD.width - 10) w.active = false;
  }
  return null;
}

function updateParticles(world, dt, phase) {
  const p = world.player;
  // Ambient spawns: leaves drift down by day, fireflies rise at night.
  const want = phase === 'night' ? 'firefly' : 'leaf';
  const active = world.particles.filter((pt) => pt.active && pt.kind === want).length;
  if (active < 26 && world.rand() < 0.35) {
    const x = Math.max(0, Math.min(WORLD.width, p.x + (world.rand() - 0.5) * 1400));
    if (want === 'leaf') {
      spawnParticle(world, 'leaf', x, -10, -14 - world.rand() * 22, 26 + world.rand() * 30, 9, 4 + world.rand() * 3, world.rand());
    } else {
      spawnParticle(world, 'firefly', x, WORLD.groundY - 60 - world.rand() * 260, (world.rand() - 0.5) * 16, -8 - world.rand() * 10, 6, 2.5, 0);
    }
  }
  // Embers above every lit fire.
  for (const b of world.builds) {
    if (b.type !== 'fire') continue;
    if (world.rand() < 0.25) {
      spawnParticle(world, 'ember', b.x + (world.rand() - 0.5) * 26, WORLD.groundY - 46, (world.rand() - 0.5) * 12, -34 - world.rand() * 26, 1.1, 2.5, 0);
    }
  }
  for (const pt of world.particles) {
    if (!pt.active) continue;
    pt.life -= dt;
    if (pt.life <= 0) { pt.active = false; continue; }
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    if (pt.kind === 'leaf') pt.x += Math.sin(pt.life * 6 + pt.size) * 14 * dt;
    if (pt.kind === 'firefly') pt.x += Math.sin(pt.life * 3) * 10 * dt;
    if (pt.y > WORLD.groundY + 6) pt.active = false;
  }
  for (const f of world.floats) {
    if (!f.active) continue;
    f.life -= dt;
    f.y -= 34 * dt;
    if (f.life <= 0) f.active = false;
  }
}
