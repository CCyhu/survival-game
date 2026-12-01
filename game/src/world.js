// Core simulation and rules for Emberwood Survival, completely decoupled from
// DOM and canvas rendering. Manages the 2400px clearing, day/dusk/night clock,
// player needs (health, hunger, warmth), gatherable nodes, built structures
// (campfires, palisade walls, spike traps), crafting/upgrades, and multi-state
// wolf pack AI.
//
// Zero inner-loop heap allocations: wolves, campfires, walls, traps, particles,
// floating texts, stars and clouds are pre-allocated in fixed pools at startup.

import {
  BUILD, DAY, DAY_LENGTH, FIELD, NEEDS, NODES, PLAYER, POOLS, SCORE, TORCH, WEATHER, WOLF, WORLD,
} from './config.js';

export const EVENT_HIT = 1;
export const EVENT_GATHER = 2;
export const EVENT_EAT = 4;
export const EVENT_BUILD = 8;
export const EVENT_WOLF_DOWN = 16;
export const EVENT_OVER = 32;
export const EVENT_DAWN = 64;
export const EVENT_DUSK = 128;
export const EVENT_CHOP = 256;
export const EVENT_CRAFT = 512;
export const EVENT_HOWL = 1024;
export const EVENT_TRAP = 2048;
export const EVENT_COOK = 4096;

export const SLOT_NAMES = ['wood', 'stone', 'berries', 'meat', 'torch'];
export const SLOT_LABELS = ['Wood', 'Stone', 'Berries', 'Meat', 'Torch'];

function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

export function createWorld(random) {
  const player = {
    x: WORLD.centerX,
    facing: 1,
    walkPhase: 0,
    moving: false,
    swingTimer: 0,
    swingAnim: 0,
    gatherTimer: 0,
    gathering: null,
    invulnerable: 0,
    torchTimer: 0,
    axeTier: 1,
  };

  // Resource nodes distributed across the 2400px clearing with seeded variation.
  const nodes = [];
  const nodeSpots = [
    ['pine', 140], ['oak', 270], ['rock', 390], ['bush', 500],
    ['oak', 640], ['pine', 770], ['bush', 880], ['rock', 980],
    ['oak', 1090], ['bush', 1310], ['rock', 1410], ['oak', 1530],
    ['pine', 1660], ['bush', 1770], ['rock', 1880], ['oak', 2010],
    ['pine', 2140], ['bush', 2260],
  ];
  for (const [kind, x] of nodeSpots) {
    nodes.push({
      kind,
      x: clamp(x + (random() - 0.5) * 44, WORLD.margin + 20, WORLD.width - WORLD.margin - 20),
      hp: NODES[kind].hp,
      maxHp: NODES[kind].hp,
      alive: true,
      sway: random() * Math.PI * 2,
      canopy: Math.floor(random() * 4),
      scale: 0.9 + random() * 0.24,
      hitShake: 0,
    });
  }

  // Pre-allocated pools for dynamic entities and effects.
  const wolves = [];
  for (let i = 0; i < POOLS.wolves; i += 1) {
    wolves.push({
      active: false, variant: 'timber', x: 0, hp: 2, maxHp: 2,
      state: 'approach', biteTimer: 0, telegraphTimer: 0, stunTimer: 0,
      anim: 0, chewTarget: null, side: 1, patience: 0, scale: 1, hitFlash: 0,
    });
  }
  const fires = [];
  for (let i = 0; i < POOLS.fires; i += 1) fires.push({ active: false, x: 0, fuel: 0, maxFuel: BUILD.campfire.burnSeconds });
  const walls = [];
  for (let i = 0; i < POOLS.walls; i += 1) walls.push({ active: false, x: 0, hp: BUILD.wall.hp, maxHp: BUILD.wall.hp });
  const traps = [];
  for (let i = 0; i < POOLS.traps; i += 1) traps.push({ active: false, x: 0, uses: BUILD.trap.uses, maxUses: BUILD.trap.uses, snapAnim: 0 });

  const particles = [];
  for (let i = 0; i < POOLS.particles; i += 1) {
    particles.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1, kind: 'chip', seed: 0, size: 3 });
  }
  const floats = [];
  for (let i = 0; i < POOLS.floats; i += 1) {
    floats.push({ active: false, x: 0, y: 0, text: '', color: '#f7ead0', life: 0 });
  }

  // Background stars and slow-drifting clouds (seeded, non-allocating).
  const stars = [];
  for (let i = 0; i < 110; i += 1) {
    stars.push({ x: random() * FIELD.width, y: 18 + random() * 290, r: 0.6 + random() * 1.5, tw: random() * Math.PI * 2 });
  }
  const clouds = [];
  for (let i = 0; i < 7; i += 1) {
    clouds.push({ x: random() * (FIELD.width + 240) - 120, y: 78 + random() * 140, w: 110 + random() * 90, speed: 6 + random() * 8 });
  }

  let particleCursor = 0;
  let floatCursor = 0;

  const state = {
    player, nodes, wolves, fires, walls, traps, floats, particles, stars, clouds,
    cameraX: WORLD.centerX - FIELD.width / 2,
    shake: 0,
    day: 1,
    time: 0,
    health: PLAYER.maxHealth,
    hunger: PLAYER.maxHunger,
    warmth: PLAYER.maxWarmth,
    inv: { wood: 0, stone: 0, berries: 0, meat: 0, torch: 0 },
    selected: 0,
    score: 0,
    gathered: 0,
    wolvesDriven: 0,
    craftedCount: 0,
    cause: '',
    elapsed: 0,
    nightSpawned: 0,
    spawnTimer: 0,
    lastDamage: '',
    leafTimer: 0,
    fireflyTimer: 0,
    fireflies: 0,
    phase: 'day',
    nearFire: false,
  };

  function phaseAt(t) {
    if (t < DAY.daySeconds) return 'day';
    if (t < DAY.daySeconds + DAY.duskSeconds) return 'dusk';
    return 'night';
  }

  /** 0 at midday, 0.5 at dusk peak, 1 at midnight. */
  function darkness() {
    const t = state.time;
    const duskStart = DAY.daySeconds;
    const nightStart = DAY.daySeconds + DAY.duskSeconds;
    if (t < duskStart) return 0;
    if (t < nightStart) return (t - duskStart) / DAY.duskSeconds;
    if (t < DAY_LENGTH - 4) return 1;
    return Math.max(0, 1 - (t - (DAY_LENGTH - 4)) / 4);
  }

  function addFloat(x, y, text, color) {
    let adjustedY = y;
    for (const f of floats) {
      if (f.active && Math.abs(f.x - x) < 110 && Math.abs(f.y - adjustedY) < 22) {
        adjustedY = f.y - 24;
      }
    }
    let slot = null;
    for (let i = 0; i < POOLS.floats; i += 1) {
      floatCursor = (floatCursor + 1) % POOLS.floats;
      if (!floats[floatCursor].active) { slot = floats[floatCursor]; break; }
    }
    if (!slot) slot = floats[floatCursor];
    slot.active = true;
    slot.x = x;
    slot.y = adjustedY;
    slot.text = text;
    slot.color = color || '#f7ead0';
    slot.life = 1.45;
  }

  function addParticle(x, y, vx, vy, life, kind, size) {
    let slot = null;
    for (let i = 0; i < POOLS.particles; i += 1) {
      particleCursor = (particleCursor + 1) % POOLS.particles;
      if (!particles[particleCursor].active) { slot = particles[particleCursor]; break; }
    }
    if (!slot) slot = particles[particleCursor];
    slot.active = true;
    slot.x = x;
    slot.y = y;
    slot.vx = vx;
    slot.vy = vy;
    slot.life = life;
    slot.maxLife = life;
    slot.kind = kind;
    slot.seed = random() * Math.PI * 2;
    slot.size = size || 3;
  }

  function freeSlot(pool) {
    for (const slot of pool) if (!slot.active) return slot;
    return null;
  }

  function activeCount(pool) {
    let n = 0;
    for (const slot of pool) if (slot.active) n += 1;
    return n;
  }

  function nearestNode() {
    let best = null;
    let bestDist = PLAYER.gatherRange;
    for (const node of nodes) {
      if (!node.alive) continue;
      const d = Math.abs(node.x - player.x);
      if (d < bestDist) {
        bestDist = d;
        best = node;
      }
    }
    return best;
  }

  function nearestFire(x) {
    let best = null;
    let bestDist = Infinity;
    for (const fire of fires) {
      if (!fire.active) continue;
      const d = Math.abs(fire.x - x);
      if (d < bestDist) {
        bestDist = d;
        best = fire;
      }
    }
    return best;
  }

  function nearestFireDistance(x) {
    const fire = nearestFire(x);
    return fire ? Math.abs(fire.x - x) : Infinity;
  }

  function wolvesTonight() {
    if (state.day === 1) return 2;
    return Math.min(WOLF.maxCount, 1 + state.day);
  }

  function spawnWolf(forcedVariant, forcedX) {
    const wolf = freeSlot(wolves);
    if (!wolf) return null;
    let variant = forcedVariant;
    if (!variant) {
      const r = random();
      if (state.day >= 3 && r < 0.28) variant = 'prowler';
      else if (state.day >= 2 && r < 0.52) variant = 'alpha';
      else variant = 'timber';
    }
    const def = WOLF.variants[variant];
    wolf.active = true;
    wolf.variant = variant;
    wolf.hp = def.hp;
    wolf.maxHp = def.hp;
    wolf.scale = def.scale;
    wolf.side = random() < 0.5 ? -1 : 1;
    if (typeof forcedX === 'number') {
      wolf.x = forcedX;
      wolf.side = forcedX < player.x ? -1 : 1;
    } else {
      // Spawn just beyond the player's current camera view so threats enter visibly from the edges.
      const edgeOffset = FIELD.width * 0.52 + 40;
      wolf.x = clamp(player.x + wolf.side * edgeOffset, 24, WORLD.width - 24);
    }
    wolf.state = 'approach';
    wolf.biteTimer = 0;
    wolf.telegraphTimer = 0;
    wolf.stunTimer = 0;
    wolf.chewTarget = null;
    wolf.anim = random() * 2;
    wolf.patience = 2.5 + random() * 2;
    wolf.hitFlash = 0;
    return wolf;
  }

  function reset(attract) {
    player.x = WORLD.centerX;
    player.facing = 1;
    player.walkPhase = 0;
    player.moving = false;
    player.swingTimer = 0;
    player.swingAnim = 0;
    player.gatherTimer = 0;
    player.gathering = null;
    player.invulnerable = 0;
    player.torchTimer = 0;
    player.axeTier = 1;

    for (const node of nodes) {
      node.hp = NODES[node.kind].hp;
      node.alive = true;
      node.hitShake = 0;
    }
    for (const wolf of wolves) wolf.active = false;
    for (const fire of fires) fire.active = false;
    for (const wall of walls) wall.active = false;
    for (const trap of traps) trap.active = false;
    for (const f of floats) f.active = false;
    for (const p of particles) p.active = false;

    state.cameraX = WORLD.centerX - FIELD.width / 2;
    state.shake = 0;
    state.day = 1;
    state.time = attract ? 10 : 0;
    state.health = PLAYER.maxHealth;
    state.hunger = PLAYER.maxHunger;
    state.warmth = PLAYER.maxWarmth;
    state.inv = { wood: 0, stone: 0, berries: 0, meat: 0, torch: 0 };
    state.selected = 0;
    state.score = 0;
    state.gathered = 0;
    state.wolvesDriven = 0;
    state.craftedCount = 0;
    state.cause = '';
    state.elapsed = 0;
    state.nightSpawned = 0;
    state.spawnTimer = 0;
    state.lastDamage = '';
    state.leafTimer = 0;
    state.fireflyTimer = 0;
    state.fireflies = 0;
    state.phase = phaseAt(state.time);
    state.nearFire = false;

    if (attract) {
      // Title backdrop: keep camp on the left and survivor on the right of the centered card.
      fires[0].active = true;
      fires[0].x = WORLD.centerX - 380;
      fires[0].fuel = BUILD.campfire.burnSeconds;
      fires[0].maxFuel = BUILD.campfire.burnSeconds;
      walls[0].active = true;
      walls[0].x = WORLD.centerX - 465;
      walls[0].hp = BUILD.wall.hp;
      walls[0].maxHp = BUILD.wall.hp;
      traps[0].active = true;
      traps[0].x = WORLD.centerX - 305;
      traps[0].uses = BUILD.trap.uses;
      traps[0].maxUses = BUILD.trap.uses;
      player.x = WORLD.centerX + 380;
      player.facing = -1;
    }
  }

  function clearBuilds() {
    for (const fire of fires) fire.active = false;
    for (const wall of walls) wall.active = false;
    for (const trap of traps) trap.active = false;
  }

  function swingHits() {
    let down = 0;
    let hitAny = false;
    const baseDmg = player.axeTier >= 2 ? 2 : 1;
    for (const wolf of wolves) {
      if (!wolf.active) continue;
      const dx = wolf.x - player.x;
      if ((Math.sign(dx) === player.facing || Math.abs(dx) < 28) && Math.abs(dx) < PLAYER.swingRange) {
        hitAny = true;
        const isParry = wolf.state === 'telegraph' || wolf.state === 'lunge';
        const dmg = baseDmg + (isParry ? 1 : 0);
        wolf.hp -= dmg;
        wolf.hitFlash = 0.22;
        wolf.x = clamp(wolf.x + player.facing * (isParry ? 72 : 52), 20, WORLD.width - 20);
        if (isParry) {
          wolf.state = 'stun';
          wolf.stunTimer = 0.9;
          addFloat(wolf.x, FIELD.groundY - 104, 'Parry!', '#ffd66b');
        }
        for (let i = 0; i < 6; i += 1) {
          addParticle(wolf.x, FIELD.groundY - 38, (random() - 0.5) * 160, -40 - random() * 80, 0.45, 'spark', 3);
        }
        if (wolf.hp <= 0) {
          const def = WOLF.variants[wolf.variant];
          wolf.active = false;
          state.wolvesDriven += 1;
          state.score += def.score;
          state.inv.meat += 1;
          down += 1;
          addFloat(wolf.x, FIELD.groundY - 94, `+1 Meat · +${def.score}`, '#ffd66b');
        }
      }
    }
    if (hitAny) state.shake = Math.max(state.shake, 5);
    return down;
  }

  function wallInPath(wolf, dx) {
    for (const wall of walls) {
      if (!wall.active) continue;
      if (Math.abs(wall.x - wolf.x) < 36 && Math.sign(wall.x - wolf.x) === Math.sign(dx)) return wall;
    }
    return null;
  }

  function trapUnderWolf(wolf) {
    for (const trap of traps) {
      if (!trap.active) continue;
      if (Math.abs(trap.x - wolf.x) < 26) return trap;
    }
    return null;
  }

  function wolfBite(wolf, dx) {
    const def = WOLF.variants[wolf.variant];
    state.health -= def.bite;
    state.lastDamage = 'wolf';
    state.shake = Math.max(state.shake, 8);
    player.invulnerable = PLAYER.invulnerable;
    player.x = clamp(player.x + Math.sign(dx) * 42, WORLD.margin, WORLD.width - WORLD.margin);
    wolf.x = clamp(wolf.x + (dx > 0 ? -64 : 64), 20, WORLD.width - 20);
    wolf.biteTimer = WOLF.biteCooldown;
    for (let i = 0; i < 7; i += 1) {
      addParticle(player.x, FIELD.groundY - 38, (random() - 0.5) * 140, -50 - random() * 60, 0.4, 'blood', 3);
    }
    return EVENT_HIT;
  }

  function step(dt, input, harmless) {
    let events = 0;
    state.elapsed += dt;
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 26);

    const prevPhase = state.phase;
    state.time += dt;
    if (state.time >= DAY_LENGTH) {
      state.time -= DAY_LENGTH;
      state.day += 1;
      state.score += SCORE.perDay;
      for (const node of nodes) {
        node.hp = NODES[node.kind].hp;
        node.alive = true;
      }
      state.nightSpawned = 0;
      if (!harmless) {
        events |= EVENT_DAWN;
        addFloat(player.x, FIELD.groundY - 125, `Day ${state.day} — Dawn breaks! +${SCORE.perDay}`, '#ffd66b');
      }
    }
    state.phase = phaseAt(state.time);
    if (state.phase === 'dusk' && prevPhase === 'day' && !harmless) events |= EVENT_DUSK;
    if (state.phase === 'night' && prevPhase !== 'night') {
      state.nightSpawned = 0;
      state.spawnTimer = 0.6;
    }

    // Campfire fuel decay.
    for (const fire of fires) {
      if (!fire.active) continue;
      if (!harmless) {
        fire.fuel -= dt;
        if (fire.fuel <= 0) {
          fire.active = false;
          addFloat(fire.x, FIELD.groundY - 90, 'A campfire burned out', '#c9b48f');
        }
      }
    }

    const fireDist = nearestFireDistance(player.x);
    state.nearFire = fireDist < 120;

    // Needs: hunger & warmth drain, starvation & frostbite hurt, high hunger regenerates HP.
    if (!harmless) {
      state.hunger = Math.max(0, state.hunger - NEEDS.hungerDrain * dt);
      if (fireDist < BUILD.campfire.lightRadius) {
        state.warmth = Math.min(PLAYER.maxWarmth, state.warmth + NEEDS.warmthGainFire * dt);
      } else if (player.torchTimer > 0) {
        state.warmth = Math.min(PLAYER.maxWarmth, state.warmth + NEEDS.warmthGainTorch * dt);
      } else {
        const drain = state.phase === 'night' ? NEEDS.warmthDrainNight : state.phase === 'dusk' ? NEEDS.warmthDrainNight * 0.45 : NEEDS.warmthDrainDay;
        state.warmth = Math.max(0, state.warmth - drain * dt);
      }

      if (state.hunger === 0) {
        state.health -= NEEDS.starveDamage * dt;
        state.lastDamage = 'hunger';
      } else if (state.warmth === 0) {
        state.health -= NEEDS.freezeDamage * dt;
        state.lastDamage = 'cold';
      } else if (state.hunger > NEEDS.regenHungerAbove && state.warmth > 40 && state.health < PLAYER.maxHealth) {
        state.health = Math.min(PLAYER.maxHealth, state.health + NEEDS.regenPerSecond * dt);
      }
    }

    if (player.invulnerable > 0) player.invulnerable = Math.max(0, player.invulnerable - dt);
    if (player.swingTimer > 0) player.swingTimer -= dt;
    if (player.swingAnim > 0) player.swingAnim -= dt;
    if (player.torchTimer > 0) player.torchTimer -= dt;

    for (const node of nodes) {
      if (node.hitShake > 0) node.hitShake = Math.max(0, node.hitShake - dt * 18);
    }
    for (const trap of traps) {
      if (trap.snapAnim > 0) trap.snapAnim = Math.max(0, trap.snapAnim - dt * 4);
    }

    // Movement.
    const dir = input.dir || 0;
    if (dir !== 0) {
      player.facing = dir;
      player.moving = true;
      player.walkPhase += dt * 10;
      player.x = clamp(player.x + dir * PLAYER.speed * dt, WORLD.margin, WORLD.width - WORLD.margin);
    } else {
      player.moving = false;
    }

    // Camera smooth follow with look-ahead in facing direction (centered in attract mode).
    const targetCam = harmless
      ? WORLD.centerX - FIELD.width / 2
      : clamp(player.x + player.facing * 85 - FIELD.width / 2, 0, WORLD.width - FIELD.width);
    state.cameraX += (targetCam - state.cameraX) * Math.min(1, dt * 6.5);

    // Gathering (or stoking a low campfire if no node is closer).
    const node = nearestNode();
    const gatherSpeed = player.axeTier >= 2 ? PLAYER.upgradedGatherTime : PLAYER.gatherTime;
    if (input.gather && node && player.gatherTimer <= 0) {
      player.gathering = node;
      player.gatherTimer = gatherSpeed;
      player.facing = node.x >= player.x ? 1 : -1;
    }
    if (player.gatherTimer > 0) {
      player.gatherTimer -= dt;
      if (player.gatherTimer <= 0 && player.gathering && player.gathering.alive) {
        const hit = player.gathering;
        hit.hp -= 1;
        hit.hitShake = 1;
        player.swingAnim = 0.16;
        events |= EVENT_CHOP;
        state.shake = Math.max(state.shake, 2.2);
        const chipKind = hit.kind === 'rock' ? 'spark' : hit.kind === 'bush' ? 'leaf' : 'chip';
        for (let i = 0; i < 4; i += 1) {
          addParticle(hit.x, FIELD.groundY - 46, (random() - 0.5) * 130, -45 - random() * 65, 0.55, chipKind, 3.2);
        }
        if (hit.hp <= 0) {
          hit.alive = false;
          const def = NODES[hit.kind];
          state.inv[def.resource] += def.yield;
          state.gathered += def.yield;
          state.score += SCORE.perGather * def.yield;
          events |= EVENT_GATHER;
          addFloat(hit.x, FIELD.groundY - 110, `+${def.yield} ${def.label}`, '#ffd66b');
          for (let i = 0; i < 8; i += 1) {
            addParticle(hit.x, FIELD.groundY - 60, (random() - 0.5) * 150, -55 - random() * 75, 0.75, chipKind, 3.8);
          }
        }
        player.gathering = null;
      }
    }
    if (!input.gather) {
      player.gatherTimer = 0;
      player.gathering = null;
    }

    // Axe swing.
    if (input.swing && player.swingTimer <= 0) {
      player.swingTimer = PLAYER.swingCooldown;
      player.swingAnim = 0.28;
      events |= EVENT_CHOP;
      if (swingHits() > 0) events |= EVENT_WOLF_DOWN;
    }

    // Select inventory slot.
    if (input.select !== undefined && input.select !== null) {
      state.selected = clamp(input.select, 0, SLOT_NAMES.length - 1);
    }

    // Use selected item.
    if (input.use) {
      const slot = SLOT_NAMES[state.selected];
      if (slot === 'berries' && state.inv.berries > 0 && (state.hunger < PLAYER.maxHunger || state.health < PLAYER.maxHealth)) {
        state.inv.berries -= 1;
        state.hunger = Math.min(PLAYER.maxHunger, state.hunger + NEEDS.berryHunger);
        state.health = Math.min(PLAYER.maxHealth, state.health + NEEDS.berryHealth);
        events |= EVENT_EAT;
        addFloat(player.x, FIELD.groundY - 105, `Berries +${NEEDS.berryHunger} food`, '#ff9f2e');
      } else if (slot === 'meat' && state.inv.meat > 0) {
        if (state.nearFire) {
          // Using Meat beside a campfire automatically roasts it!
          state.inv.meat -= 1;
          state.hunger = Math.min(PLAYER.maxHunger, state.hunger + NEEDS.roastMeatHunger);
          state.health = Math.min(PLAYER.maxHealth, state.health + NEEDS.roastMeatHealth);
          state.warmth = Math.min(PLAYER.maxWarmth, state.warmth + 22);
          state.score += SCORE.perCook;
          events |= EVENT_COOK | EVENT_EAT;
          addFloat(player.x, FIELD.groundY - 115, `Roasted Meat! +${NEEDS.roastMeatHunger} food`, '#ffd66b');
        } else if (state.hunger < PLAYER.maxHunger) {
          state.inv.meat -= 1;
          state.hunger = Math.min(PLAYER.maxHunger, state.hunger + NEEDS.rawMeatHunger);
          state.health = Math.min(PLAYER.maxHealth, state.health + NEEDS.rawMeatHealth);
          events |= EVENT_EAT;
          addFloat(player.x, FIELD.groundY - 105, `Raw Meat +${NEEDS.rawMeatHunger} food`, '#ff9f2e');
        }
      } else if (slot === 'torch' && state.inv.torch > 0 && player.torchTimer <= 0) {
        state.inv.torch -= 1;
        player.torchTimer = TORCH.seconds;
        events |= EVENT_CRAFT;
        addFloat(player.x, FIELD.groundY - 105, 'Torch lit — wolves fear the flame', '#ffd66b');
      } else if (slot === 'wood' || slot === 'stone') {
        addFloat(player.x, FIELD.groundY - 105, 'Build: B fire · Q wall · R trap · U axe', '#c9b48f');
      } else {
        addFloat(player.x, FIELD.groundY - 105, `No ${SLOT_LABELS[state.selected].toLowerCase()} ready`, '#c9b48f');
      }
    }

    // Cook meat at nearest fire (`C`).
    if (input.cookMeat) {
      if (!state.nearFire) {
        addFloat(player.x, FIELD.groundY - 105, 'Stand near a campfire to roast meat', '#c9b48f');
      } else if (state.inv.meat <= 0) {
        addFloat(player.x, FIELD.groundY - 105, 'Hunt wolves for meat to roast', '#c9b48f');
      } else {
        state.inv.meat -= 1;
        state.hunger = Math.min(PLAYER.maxHunger, state.hunger + NEEDS.roastMeatHunger);
        state.health = Math.min(PLAYER.maxHealth, state.health + NEEDS.roastMeatHealth);
        state.warmth = Math.min(PLAYER.maxWarmth, state.warmth + 25);
        state.score += SCORE.perCook;
        events |= EVENT_COOK | EVENT_EAT;
        addFloat(player.x, FIELD.groundY - 115, `Roasted Meat! +${NEEDS.roastMeatHunger} food +${NEEDS.roastMeatHealth} HP`, '#ffd66b');
        for (let i = 0; i < 6; i += 1) {
          addParticle(player.x, FIELD.groundY - 40, (random() - 0.5) * 40, -50 - random() * 40, 0.7, 'ember', 2.5);
        }
      }
    }

    // Craft Torch (`T`).
    if (input.craftTorch) {
      if (state.inv.wood >= TORCH.wood && state.inv.torch < 9) {
        state.inv.wood -= TORCH.wood;
        state.inv.torch += 1;
        state.craftedCount += 1;
        events |= EVENT_CRAFT;
        addFloat(player.x, FIELD.groundY - 105, 'Crafted Torch', '#ffd66b');
      } else {
        addFloat(player.x, FIELD.groundY - 105, 'Need 1 Wood for a Torch', '#c9b48f');
      }
    }

    // Upgrade Axe (`U`).
    if (input.upgradeAxe) {
      if (player.axeTier >= 2) {
        addFloat(player.x, FIELD.groundY - 105, 'Ember Axe already forged', '#ffd66b');
      } else if (state.inv.wood < BUILD.upgrade.wood || state.inv.stone < BUILD.upgrade.stone) {
        addFloat(player.x, FIELD.groundY - 105, `Ember Axe needs ${BUILD.upgrade.wood} Wood + ${BUILD.upgrade.stone} Stone`, '#c9b48f');
      } else {
        state.inv.wood -= BUILD.upgrade.wood;
        state.inv.stone -= BUILD.upgrade.stone;
        player.axeTier = 2;
        state.craftedCount += 1;
        state.score += SCORE.perUpgrade;
        events |= EVENT_CRAFT;
        addFloat(player.x, FIELD.groundY - 118, 'Forged Ember Axe! 2x Damage', '#ffd66b');
        for (let i = 0; i < 10; i += 1) {
          addParticle(player.x + player.facing * 20, FIELD.groundY - 45, (random() - 0.5) * 160, -60 - random() * 90, 0.65, 'ember', 3.5);
        }
      }
    }

    // Build Campfire or Stoke nearby fire (`B`).
    if (input.buildFire) {
      const nearby = nearestFire(player.x);
      if (nearby && Math.abs(nearby.x - player.x) < 70 && nearby.fuel < nearby.maxFuel * 0.85) {
        if (state.inv.wood >= 1) {
          state.inv.wood -= 1;
          nearby.fuel = Math.min(nearby.maxFuel, nearby.fuel + BUILD.campfire.stokeSeconds);
          events |= EVENT_BUILD;
          addFloat(nearby.x, FIELD.groundY - 100, 'Stoked Campfire +28s', '#ffd66b');
        } else {
          addFloat(player.x, FIELD.groundY - 105, 'Need 1 Wood to stoke fire', '#c9b48f');
        }
      } else {
        const slot = freeSlot(fires);
        if (!slot) {
          addFloat(player.x, FIELD.groundY - 105, 'Max campfires lit', '#c9b48f');
        } else if (state.inv.wood < BUILD.campfire.wood || state.inv.stone < BUILD.campfire.stone) {
          addFloat(player.x, FIELD.groundY - 105, `Campfire needs ${BUILD.campfire.wood} Wood + ${BUILD.campfire.stone} Stone`, '#c9b48f');
        } else {
          state.inv.wood -= BUILD.campfire.wood;
          state.inv.stone -= BUILD.campfire.stone;
          slot.active = true;
          slot.x = clamp(player.x, WORLD.margin + 30, WORLD.width - WORLD.margin - 30);
          slot.fuel = BUILD.campfire.burnSeconds;
          slot.maxFuel = BUILD.campfire.burnSeconds;
          state.craftedCount += 1;
          state.score += SCORE.perBuild;
          events |= EVENT_BUILD;
          addFloat(slot.x, FIELD.groundY - 115, 'Campfire Built! Wolves fear the light', '#ffd66b');
        }
      }
    }

    // Build Palisade Wall (`Q`).
    if (input.buildWall) {
      const slot = freeSlot(walls);
      if (!slot) {
        addFloat(player.x, FIELD.groundY - 105, 'Max walls raised', '#c9b48f');
      } else if (state.inv.wood < BUILD.wall.wood) {
        addFloat(player.x, FIELD.groundY - 105, `Wall needs ${BUILD.wall.wood} Wood`, '#c9b48f');
      } else {
        state.inv.wood -= BUILD.wall.wood;
        slot.active = true;
        slot.x = clamp(player.x + player.facing * 56, WORLD.margin + 20, WORLD.width - WORLD.margin - 20);
        slot.hp = BUILD.wall.hp;
        slot.maxHp = BUILD.wall.hp;
        state.craftedCount += 1;
        state.score += SCORE.perBuild;
        events |= EVENT_BUILD;
        addFloat(slot.x, FIELD.groundY - 115, 'Palisade Wall Raised', '#ffd66b');
      }
    }

    // Build Spike Trap (`R`).
    if (input.buildTrap) {
      const slot = freeSlot(traps);
      if (!slot) {
        addFloat(player.x, FIELD.groundY - 105, 'Max spike traps set', '#c9b48f');
      } else if (state.inv.wood < BUILD.trap.wood || state.inv.stone < BUILD.trap.stone) {
        addFloat(player.x, FIELD.groundY - 105, `Trap needs ${BUILD.trap.wood} Wood + ${BUILD.trap.stone} Stone`, '#c9b48f');
      } else {
        state.inv.wood -= BUILD.trap.wood;
        state.inv.stone -= BUILD.trap.stone;
        slot.active = true;
        slot.x = clamp(player.x + player.facing * 72, WORLD.margin + 20, WORLD.width - WORLD.margin - 20);
        slot.uses = BUILD.trap.uses;
        slot.maxUses = BUILD.trap.uses;
        slot.snapAnim = 0;
        state.craftedCount += 1;
        state.score += SCORE.perBuild;
        events |= EVENT_BUILD;
        addFloat(slot.x, FIELD.groundY - 105, 'Spike Trap Set', '#ffd66b');
      }
    }

    // Night wolf spawning.
    if (state.phase === 'night' && !harmless) {
      if (state.nightSpawned < wolvesTonight()) {
        state.spawnTimer -= dt;
        if (state.spawnTimer <= 0) {
          spawnWolf();
          state.nightSpawned += 1;
          state.spawnTimer = 2.4;
          events |= EVENT_HOWL;
        }
      }
    }
    if (state.phase === 'day' && prevPhase === 'night') {
      for (const wolf of wolves) if (wolf.active) wolf.state = 'flee';
    }

    // Wolf AI state machine: approach -> pace -> telegraph -> lunge / chew / stun / flee.
    const torchLit = player.torchTimer > 0;
    for (const wolf of wolves) {
      if (!wolf.active) continue;
      const def = WOLF.variants[wolf.variant];
      const baseSpeed = def.speed + WOLF.speedPerNight * (state.day - 1);
      wolf.anim += dt * (wolf.state === 'lunge' ? 14 : 8.5);
      if (wolf.biteTimer > 0) wolf.biteTimer -= dt;
      if (wolf.hitFlash > 0) wolf.hitFlash -= dt;

      const dx = player.x - wolf.x;
      const dist = Math.abs(dx);
      const fire = nearestFire(wolf.x);
      const inFirelight = fire && Math.abs(fire.x - wolf.x) < BUILD.campfire.lightRadius;

      if (wolf.state === 'flee') {
        wolf.x += (wolf.x < player.x ? -1 : 1) * baseSpeed * 1.45 * dt;
        if (wolf.x < -60 || wolf.x > WORLD.width + 60) wolf.active = false;
        continue;
      }

      if (wolf.state === 'stun') {
        wolf.stunTimer -= dt;
        if (wolf.stunTimer <= 0) wolf.state = 'approach';
        continue;
      }

      // Trap collision check.
      const trap = trapUnderWolf(wolf);
      if (trap && wolf.state !== 'stun') {
        trap.uses -= 1;
        trap.snapAnim = 1;
        wolf.hp -= BUILD.trap.damage;
        wolf.hitFlash = 0.25;
        events |= EVENT_TRAP;
        state.shake = Math.max(state.shake, 4);
        for (let i = 0; i < 6; i += 1) {
          addParticle(trap.x, FIELD.groundY - 18, (random() - 0.5) * 140, -60 - random() * 60, 0.5, 'spark', 3);
        }
        if (trap.uses <= 0) trap.active = false;
        if (wolf.hp <= 0) {
          wolf.active = false;
          state.wolvesDriven += 1;
          state.score += def.score;
          state.inv.meat += 1;
          events |= EVENT_WOLF_DOWN;
          addFloat(wolf.x, FIELD.groundY - 94, `Trapped Wolf! +1 Meat`, '#ffd66b');
          continue;
        }
        wolf.state = 'stun';
        wolf.stunTimer = BUILD.trap.stun;
        addFloat(wolf.x, FIELD.groundY - 82, 'Snared!', '#ff9f2e');
        continue;
      }

      // Torch fear check.
      if (torchLit && dist < 240 && wolf.variant !== 'alpha') {
        wolf.state = 'flee';
        continue;
      }

      // Wall obstruction check.
      const wall = wallInPath(wolf, dx);
      if (wall) {
        wolf.state = 'chew';
        wolf.chewTarget = wall;
        if (wolf.biteTimer <= 0) {
          wolf.biteTimer = WOLF.biteCooldown;
          wall.hp -= 1;
          // Spiked palisade damages wolves chewing on it.
          if (wolf.variant !== 'alpha' || wall.hp === 1) {
            wolf.hp -= 0.5;
            wolf.hitFlash = 0.15;
          }
          for (let i = 0; i < 4; i += 1) {
            addParticle(wall.x, FIELD.groundY - 36, (random() - 0.5) * 110, -40 - random() * 50, 0.45, 'chip', 3);
          }
          if (wall.hp <= 0) {
            wall.active = false;
            addFloat(wall.x, FIELD.groundY - 110, 'Palisade breached!', '#ff8a7a');
            wolf.state = 'approach';
            wolf.chewTarget = null;
          }
          if (wolf.hp <= 0) {
            wolf.active = false;
            state.wolvesDriven += 1;
            state.score += def.score;
            state.inv.meat += 1;
            events |= EVENT_WOLF_DOWN;
            addFloat(wolf.x, FIELD.groundY - 90, `Wolf repelled! +1 Meat`, '#ffd66b');
          }
        }
        continue;
      }

      // Firelight pacing & telegraph-lunge rhythm.
      if (inFirelight && (wolf.state === 'approach' || wolf.state === 'pace')) {
        if (wolf.state !== 'pace') {
          wolf.state = 'pace';
          wolf.patience = wolf.variant === 'alpha' ? 2.0 : 3.2 + random() * 1.6;
        }
        wolf.patience -= dt;
        if (wolf.patience <= 0) {
          wolf.state = 'telegraph';
          wolf.telegraphTimer = WOLF.telegraphTime;
        } else {
          const edge = fire.x + (wolf.x >= fire.x ? 1 : -1) * BUILD.campfire.lightRadius;
          const toEdge = edge - wolf.x;
          if (Math.abs(toEdge) > 8) wolf.x += Math.sign(toEdge) * baseSpeed * 0.55 * dt;
          continue;
        }
      }

      if (wolf.state === 'telegraph') {
        wolf.telegraphTimer -= dt;
        if (wolf.telegraphTimer <= 0) wolf.state = 'lunge';
        continue;
      }

      if (wolf.state === 'lunge') {
        wolf.x += Math.sign(dx) * baseSpeed * 1.85 * dt;
        if (dist < 44 && player.invulnerable <= 0 && !harmless && wolf.biteTimer <= 0) {
          events |= wolfBite(wolf, dx);
          wolf.state = 'pace';
          wolf.patience = 2.6;
        } else if (dist > 340) {
          wolf.state = 'approach';
        }
        continue;
      }

      // Standard approach; enter telegraph when within pounce range.
      wolf.state = 'approach';
      if (dist < 145 && wolf.biteTimer <= 0) {
        wolf.state = 'telegraph';
        wolf.telegraphTimer = WOLF.telegraphTime;
      } else {
        wolf.x += Math.sign(dx) * baseSpeed * dt;
        if (dist < 42 && player.invulnerable <= 0 && !harmless && wolf.biteTimer <= 0) {
          events |= wolfBite(wolf, dx);
        }
      }
    }

    // Campfire embers and smoke.
    for (const fire of fires) {
      if (!fire.active) continue;
      if (random() < dt * 16) {
        addParticle(fire.x + (random() - 0.5) * 24, FIELD.groundY - 26, (random() - 0.5) * 18, -36 - random() * 34, 0.9 + random() * 0.6, 'ember', 2.6);
      }
      if (random() < dt * 4.5) {
        addParticle(fire.x + (random() - 0.5) * 12, FIELD.groundY - 42, -6 + (random() - 0.5) * 12, -24 - random() * 14, 1.5, 'smoke', 7);
      }
    }

    // Weather particles across the visible camera region.
    for (const cloud of clouds) {
      cloud.x += cloud.speed * dt;
      if (cloud.x - cloud.w > FIELD.width + 60) cloud.x = -cloud.w - 40;
    }

    if (state.phase === 'day' || state.phase === 'dusk') {
      state.leafTimer -= dt;
      if (state.leafTimer <= 0) {
        state.leafTimer = WEATHER.leafEvery * (0.6 + random() * 0.8);
        addParticle(state.cameraX + random() * (FIELD.width + 120), -10, -16 - random() * 20, 28 + random() * 24, 9, 'leaf', 4);
      }
    }
    if (state.phase === 'night' || state.phase === 'dusk') {
      state.fireflies = 0;
      for (const p of particles) if (p.active && p.kind === 'firefly') state.fireflies += 1;
      state.fireflyTimer -= dt;
      if (state.fireflyTimer <= 0 && state.fireflies < WEATHER.fireflyCount) {
        state.fireflyTimer = WEATHER.fireflyEvery;
        addParticle(
          state.cameraX + 40 + random() * (FIELD.width - 80),
          140 + random() * 380,
          (random() - 0.5) * 18,
          (random() - 0.5) * 12,
          5 + random() * 4,
          'firefly',
          2.5,
        );
      }
    }

    for (const p of particles) {
      if (!p.active) continue;
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.kind === 'leaf') p.x += Math.sin(state.elapsed * 2 + p.y * 0.025) * 14 * dt;
      if (p.kind === 'firefly') p.y += Math.sin(state.elapsed * 1.6 + p.seed) * 9 * dt;
      if (p.kind === 'chip' || p.kind === 'spark' || p.kind === 'blood') p.vy += 240 * dt;
      if (p.life <= 0 || p.y > FIELD.height + 20) p.active = false;
    }

    for (const f of floats) {
      if (!f.active) continue;
      f.life -= dt;
      f.y -= 28 * dt;
      if (f.life <= 0) f.active = false;
    }

    if (state.health <= 0 && !harmless) {
      state.health = 0;
      player.invulnerable = 0;
      player.torchTimer = 0;
      state.cause = state.lastDamage === 'hunger' ? 'starved' : state.lastDamage === 'cold' ? 'cold' : 'wolves';
      events |= EVENT_OVER;
    }
    return events;
  }

  reset(true);
  return {
    state, reset, step, darkness, phaseAt,
    spawnWolf, clearBuilds, nearestFireDistance,
    wolvesTonight,
    fireCount() { return activeCount(fires); },
    wallCount() { return activeCount(walls); },
    trapCount() { return activeCount(traps); },
  };
}
