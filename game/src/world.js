// The game's rules and state, with no drawing and no browser in it: the survivor, the
// day/night clock, hunger and health, gatherable trees/rocks/bushes, campfires and walls
// the player builds, and the wolves that come at night. step() advances one fixed step
// and returns what happened as bit flags, so the caller can react (sounds, announcements)
// without the world knowing about screens or sound. Nothing here allocates after
// createWorld returns, except the small float/particle lists which are capped.
import {
  BUILD, DAY_LENGTH, FIELD, NEEDS, NODES, PLAYER, SCORE, TORCH, WOLF,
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

export const SLOT_NAMES = ['wood', 'stone', 'berries', 'torch'];
export const SLOT_LABELS = ['Wood', 'Stone', 'Berries', 'Torch'];

const MAX_WOLVES = 6;
const MAX_FLOATS = 24;
const MAX_PARTICLES = 120;

function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

export function createWorld(random) {
  const player = {
    x: FIELD.width / 2, facing: 1, walkPhase: 0, moving: false,
    swingTimer: 0, swingAnim: 0, gatherTimer: 0, gathering: null,
    invulnerable: 0, torchTimer: 0,
  };
  // Fixed node spots with a seeded jitter, so every seed plays a different clearing.
  const nodes = [];
  const nodeSpots = [
    ['tree', 150], ['tree', 330], ['tree', 520], ['tree', 760], ['tree', 1010], ['tree', 1180],
    ['rock', 230], ['rock', 640], ['rock', 940],
    ['bush', 420], ['bush', 850], ['bush', 1120],
  ];
  for (const [kind, x] of nodeSpots) {
    nodes.push({
      kind, x: x + (random() - 0.5) * 60, hp: NODES[kind].hp, maxHp: NODES[kind].hp,
      alive: true, sway: random() * Math.PI * 2, canopy: Math.floor(random() * 4),
    });
  }
  const wolves = [];
  for (let i = 0; i < MAX_WOLVES; i += 1) {
    wolves.push({ active: false, x: 0, hp: WOLF.hp, state: 'approach', biteTimer: 0, anim: 0, chewTarget: null, side: 1, patience: 0 });
  }
  const fires = [];
  const walls = [];
  const floats = [];
  const particles = [];
  // Star positions, fixed per seed so the night sky never shimmers between frames.
  const stars = [];
  for (let i = 0; i < 90; i += 1) stars.push({ x: random() * FIELD.width, y: random() * 300, r: 0.6 + random() * 1.4, tw: random() * Math.PI * 2 });

  const state = {
    player, nodes, wolves, fires, walls, floats, particles, stars,
    day: 1, time: 0, health: PLAYER.maxHealth, hunger: PLAYER.maxHunger,
    inv: { wood: 0, stone: 0, berries: 0, torch: 0 },
    selected: 0, score: 0, gathered: 0, wolvesDriven: 0,
    cause: '', elapsed: 0, nightSpawned: 0, spawnTimer: 0, lastDamage: '',
    leafTimer: 0, phase: 'day',
  };

  function phaseAt(t) {
    if (t < 40) return 'day';
    if (t < 46) return 'dusk';
    return 'night';
  }

  /** 0 at noon, 1 at midnight: how dark the world is right now. */
  function darkness() {
    const t = state.time;
    if (t < 40) return 0;
    if (t < 46) return (t - 40) / 6;
    if (t < 62) return 1;
    return 1 - (t - 62) / 4;
  }

  function addFloat(x, y, text, color) {
    if (floats.length >= MAX_FLOATS) floats.shift();
    floats.push({ x, y, text, color: color || '#f7ead0', life: 1.4 });
  }

  function addParticle(x, y, vx, vy, life, kind) {
    if (particles.length >= MAX_PARTICLES) particles.shift();
    particles.push({ x, y, vx, vy, life, maxLife: life, kind });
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
      const d = Math.abs(fire.x - x);
      if (d < bestDist) {
        bestDist = d;
        best = fire;
      }
    }
    return best === null ? null : { fire: best, dist: bestDist };
  }

  function freeWolf() {
    for (const wolf of wolves) if (!wolf.active) return wolf;
    return null;
  }

  function spawnWolf() {
    const wolf = freeWolf();
    if (!wolf) return;
    wolf.active = true;
    wolf.hp = WOLF.hp;
    wolf.side = random() < 0.5 ? -1 : 1;
    wolf.x = wolf.side < 0 ? -40 : FIELD.width + 40;
    wolf.state = 'approach';
    wolf.biteTimer = 0;
    wolf.chewTarget = null;
    wolf.anim = random() * 2;
  }

  function wolvesTonight() {
    return Math.min(WOLF.maxCount, 1 + (state.day - 1));
  }

  function reset() {
    player.x = FIELD.width / 2;
    player.facing = 1;
    player.walkPhase = 0;
    player.moving = false;
    player.swingTimer = 0;
    player.swingAnim = 0;
    player.gatherTimer = 0;
    player.gathering = null;
    player.invulnerable = 0;
    player.torchTimer = 0;
    for (const node of nodes) {
      node.hp = NODES[node.kind].hp;
      node.alive = true;
    }
    for (const wolf of wolves) wolf.active = false;
    fires.length = 0;
    walls.length = 0;
    floats.length = 0;
    particles.length = 0;
    state.day = 1;
    state.time = 0;
    state.health = PLAYER.maxHealth;
    state.hunger = PLAYER.maxHunger;
    state.inv = { wood: 0, stone: 0, berries: 0, torch: 0 };
    state.selected = 0;
    state.score = 0;
    state.gathered = 0;
    state.wolvesDriven = 0;
    state.cause = '';
    state.elapsed = 0;
    state.nightSpawned = 0;
    state.spawnTimer = 0;
    state.lastDamage = '';
    state.leafTimer = 0;
    state.phase = 'day';
  }

  /**
   * One fixed step. `input` is { dir, gather, swing, use, buildFire, buildWall, craftTorch,
   * select } where gather is held and the rest are one-shot pulses. With `harmless` set (the
   * title screen's backdrop) time passes but nothing hurts the player and nothing scores.
   */
  function step(dt, input, harmless) {
    let events = 0;
    state.elapsed += dt;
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
        addFloat(player.x, FIELD.groundY - 120, `Day ${state.day} — the forest wakes`, '#ffd66b');
      }
    }
    state.phase = phaseAt(state.time);
    if (state.phase === 'dusk' && prevPhase === 'day' && !harmless) events |= EVENT_DUSK;
    if (state.phase === 'night' && prevPhase !== 'night') {
      state.nightSpawned = 0;
      state.spawnTimer = 0.5;
    }

    // Needs: hunger drains, starvation hurts, a full belly heals.
    if (!harmless) {
      state.hunger = Math.max(0, state.hunger - NEEDS.hungerDrain * dt);
      if (state.hunger === 0) {
        state.health -= NEEDS.starveDamage * dt;
        state.lastDamage = 'hunger';
      } else if (state.hunger > NEEDS.regenHungerAbove && state.health < PLAYER.maxHealth) {
        state.health = Math.min(PLAYER.maxHealth, state.health + NEEDS.regenPerSecond * dt);
      }
    }
    if (player.invulnerable > 0) player.invulnerable = Math.max(0, player.invulnerable - dt);
    if (player.swingTimer > 0) player.swingTimer -= dt;
    if (player.swingAnim > 0) player.swingAnim -= dt;
    if (player.torchTimer > 0) player.torchTimer -= dt;

    // Movement.
    const dir = input.dir || 0;
    if (dir !== 0) {
      player.facing = dir;
      player.moving = true;
      player.walkPhase += dt * 9;
      player.x = clamp(player.x + dir * PLAYER.speed * dt, 50, FIELD.width - 50);
    } else {
      player.moving = false;
    }

    // Gathering: hold E beside a tree, rock or bush and the axe works on its own.
    const node = nearestNode();
    if (input.gather && node && player.gatherTimer <= 0) {
      player.gathering = node;
      player.gatherTimer = PLAYER.gatherTime;
    }
    if (player.gatherTimer > 0) {
      player.gatherTimer -= dt;
      if (player.gatherTimer <= 0 && player.gathering && player.gathering.alive) {
        const hit = player.gathering;
        hit.hp -= 1;
        events |= EVENT_CHOP;
        if (hit.hp <= 0) {
          hit.alive = false;
          const def = NODES[hit.kind];
          state.inv[def.resource] += def.yield;
          state.gathered += def.yield;
          state.score += SCORE.perGather * def.yield;
          events |= EVENT_GATHER;
          addFloat(hit.x, FIELD.groundY - 110, `+${def.yield} ${def.label}`, '#ffd66b');
          for (let i = 0; i < 6; i += 1) addParticle(hit.x, FIELD.groundY - 60, (random() - 0.5) * 120, -40 - random() * 60, 0.7, 'chip');
        }
        player.gathering = null;
      }
    }
    if (!input.gather) {
      player.gatherTimer = 0;
      player.gathering = null;
    }

    // Axe swing: hits every wolf in front of the player.
    if (input.swing && player.swingTimer <= 0) {
      player.swingTimer = PLAYER.swingCooldown;
      player.swingAnim = 0.28;
      events |= EVENT_CHOP;
      for (const wolf of wolves) {
        if (!wolf.active) continue;
        const dx = wolf.x - player.x;
        if (Math.sign(dx) === player.facing || Math.abs(dx) < 20) {
          if (Math.abs(dx) < PLAYER.swingRange) {
            wolf.hp -= 1;
            wolf.x += player.facing * 46;
            if (wolf.hp <= 0) {
              wolf.active = false;
              state.wolvesDriven += 1;
              state.score += SCORE.perWolf;
              events |= EVENT_WOLF_DOWN;
              addFloat(wolf.x, FIELD.groundY - 90, 'Wolf driven off! +25', '#ffd66b');
            }
          }
        }
      }
    }

    // Use the selected inventory slot.
    if (input.use) {
      const slot = SLOT_NAMES[state.selected];
      if (slot === 'berries' && state.inv.berries > 0 && state.hunger < PLAYER.maxHunger) {
        state.inv.berries -= 1;
        state.hunger = Math.min(PLAYER.maxHunger, state.hunger + NEEDS.berryHunger);
        state.health = Math.min(PLAYER.maxHealth, state.health + NEEDS.berryHealth);
        events |= EVENT_EAT;
        addFloat(player.x, FIELD.groundY - 100, 'Ate berries  +34 food', '#ff9f2e');
      } else if (slot === 'torch' && state.inv.torch > 0 && player.torchTimer <= 0) {
        state.inv.torch -= 1;
        player.torchTimer = TORCH.seconds;
        events |= EVENT_CRAFT;
        addFloat(player.x, FIELD.groundY - 100, 'Torch lit — wolves keep back', '#ffd66b');
      } else if (slot === 'wood' || slot === 'stone') {
        addFloat(player.x, FIELD.groundY - 100, 'Build with B (fire) or Q (wall)', '#c9b48f');
      } else if (slot === 'berries') {
        addFloat(player.x, FIELD.groundY - 100, 'No berries — gather from bushes', '#c9b48f');
      }
    }
    if (input.select !== undefined && input.select !== null) {
      state.selected = clamp(input.select, 0, 3);
    }

    // Craft a torch from one wood.
    if (input.craftTorch) {
      if (state.inv.wood >= TORCH.wood && state.inv.torch < 9) {
        state.inv.wood -= TORCH.wood;
        state.inv.torch += 1;
        events |= EVENT_CRAFT;
        addFloat(player.x, FIELD.groundY - 100, 'Crafted a torch', '#ffd66b');
      } else {
        addFloat(player.x, FIELD.groundY - 100, 'Need 1 wood for a torch', '#c9b48f');
      }
    }

    // Build a campfire: 5 wood + 3 stone, at the player's feet.
    if (input.buildFire) {
      if (fires.length >= BUILD.campfire.max) {
        addFloat(player.x, FIELD.groundY - 100, 'No room for another fire', '#c9b48f');
      } else if (state.inv.wood < BUILD.campfire.wood || state.inv.stone < BUILD.campfire.stone) {
        addFloat(player.x, FIELD.groundY - 100, 'Campfire needs 5 wood + 3 stone', '#c9b48f');
      } else {
        state.inv.wood -= BUILD.campfire.wood;
        state.inv.stone -= BUILD.campfire.stone;
        fires.push({ x: clamp(player.x, 90, FIELD.width - 90), lit: true });
        state.score += SCORE.perBuild;
        events |= EVENT_BUILD;
        addFloat(player.x, FIELD.groundY - 110, 'Campfire built — wolves fear the light', '#ffd66b');
      }
    }

    // Build a wooden wall: 4 wood, blocks wolves until they chew through it.
    if (input.buildWall) {
      if (walls.length >= BUILD.wall.max) {
        addFloat(player.x, FIELD.groundY - 100, 'No room for another wall', '#c9b48f');
      } else if (state.inv.wood < BUILD.wall.wood) {
        addFloat(player.x, FIELD.groundY - 100, 'A wall needs 4 wood', '#c9b48f');
      } else {
        state.inv.wood -= BUILD.wall.wood;
        walls.push({ x: clamp(player.x + player.facing * 52, 70, FIELD.width - 70), hp: BUILD.wall.hp, maxHp: BUILD.wall.hp });
        state.score += SCORE.perBuild;
        events |= EVENT_BUILD;
        addFloat(player.x, FIELD.groundY - 110, 'Wall raised', '#ffd66b');
      }
    }

    // Night spawns: wolves slip in from the edges, one at a time.
    if (state.phase === 'night' && !harmless) {
      if (state.nightSpawned < wolvesTonight()) {
        state.spawnTimer -= dt;
        if (state.spawnTimer <= 0) {
          spawnWolf();
          state.nightSpawned += 1;
          state.spawnTimer = 2.2;
          events |= EVENT_HOWL;
        }
      }
    }
    if (state.phase === 'day' && prevPhase === 'night') {
      for (const wolf of wolves) if (wolf.active) wolf.state = 'flee';
    }

    // Wolves: approach, pace outside firelight, flee from a lit torch, chew walls, bite.
    const torchLit = player.torchTimer > 0;
    for (const wolf of wolves) {
      if (!wolf.active) continue;
      wolf.anim += dt * 8;
      if (wolf.biteTimer > 0) wolf.biteTimer -= dt;
      const dx = player.x - wolf.x;
      const dist = Math.abs(dx);
      const nearFire = nearestFire(wolf.x);
      const inFirelight = nearFire && nearFire.dist < BUILD.campfire.lightRadius;
      if (wolf.state === 'flee') {
        wolf.x += (dx > 0 ? -1 : 1) * WOLF.speed * 1.4 * dt;
        if (wolf.x < -60 || wolf.x > FIELD.width + 60) wolf.active = false;
        continue;
      }
      if (torchLit && dist < 280) {
        wolf.state = 'flee';
        continue;
      }
      if (inFirelight && (wolf.state === 'approach' || wolf.state === 'pace')) {
        // Pace at the edge of the firelight, snarling — then lose patience and lunge
        // through the light for one bite, so a campfire is shelter, not a wall.
        if (wolf.state !== 'pace') {
          wolf.state = 'pace';
          wolf.patience = 3 + random() * 2;
        }
        wolf.patience -= dt;
        if (wolf.patience <= 0) {
          wolf.state = 'lunge';
        } else {
          const edge = nearFire.fire.x + (dx > 0 ? 1 : -1) * BUILD.campfire.lightRadius;
          const toEdge = edge - wolf.x;
          if (Math.abs(toEdge) > 6) wolf.x += Math.sign(toEdge) * WOLF.speed * 0.5 * dt;
          continue;
        }
      }
      if (wolf.state === 'lunge') {
        const speed = WOLF.speed + WOLF.speedPerNight * (state.day - 1);
        wolf.x += Math.sign(dx) * speed * 1.9 * dt;
        if (dist < 42 && player.invulnerable <= 0 && !harmless && wolf.biteTimer <= 0) {
          state.health -= WOLF.bite;
          state.lastDamage = 'wolf';
          player.invulnerable = PLAYER.invulnerable;
          player.x = clamp(player.x + (dx > 0 ? 1 : -1) * 36, 50, FIELD.width - 50);
          wolf.x += dx > 0 ? -70 : 70;
          wolf.biteTimer = WOLF.biteCooldown;
          wolf.state = 'pace';
          events |= EVENT_HIT;
        } else if (dist > 340) {
          wolf.state = 'approach';
        }
        continue;
      }
      // A wall in the way: stop and chew it.
      let wall = null;
      for (const w of walls) {
        if (Math.abs(w.x - wolf.x) < 34 && Math.sign(w.x - wolf.x) === Math.sign(dx)) { wall = w; break; }
      }
      if (wall) {
        wolf.state = 'chew';
        wolf.chewTarget = wall;
        if (wolf.biteTimer <= 0) {
          wolf.biteTimer = WOLF.biteCooldown;
          wall.hp -= 1;
          if (wall.hp <= 0) {
            walls.splice(walls.indexOf(wall), 1);
            addFloat(wall.x, FIELD.groundY - 110, 'A wall was chewed through!', '#ff5a4e');
            wolf.state = 'approach';
            wolf.chewTarget = null;
          }
        }
        continue;
      }
      wolf.state = 'approach';
      const speed = WOLF.speed + WOLF.speedPerNight * (state.day - 1);
      wolf.x += Math.sign(dx) * speed * dt;
      if (dist < 42 && player.invulnerable <= 0 && !harmless) {
        state.health -= WOLF.bite;
        state.lastDamage = 'wolf';
        player.invulnerable = PLAYER.invulnerable;
        player.x = clamp(player.x + (dx > 0 ? -1 : 1) * -36, 50, FIELD.width - 50);
        wolf.x += dx > 0 ? -70 : 70;
        wolf.biteTimer = WOLF.biteCooldown;
        events |= EVENT_HIT;
      }
    }

    // Campfire embers and drifting autumn leaves.
    for (const fire of fires) {
      if (random() < dt * 14) {
        addParticle(fire.x + (random() - 0.5) * 26, FIELD.groundY - 26, (random() - 0.5) * 14, -34 - random() * 30, 0.9 + random() * 0.6, 'ember');
      }
    }
    if (state.phase === 'day') {
      state.leafTimer -= dt;
      if (state.leafTimer <= 0) {
        state.leafTimer = 0.5 + random() * 0.8;
        addParticle(random() * FIELD.width, -10, -14 - random() * 20, 26 + random() * 22, 9, 'leaf');
      }
    }
    for (let i = particles.length - 1; i >= 0; i -= 1) {
      const p = particles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.kind === 'leaf') p.x += Math.sin(state.elapsed * 2 + p.y * 0.02) * 12 * dt;
      if (p.life <= 0 || p.y > FIELD.height + 20) particles.splice(i, 1);
    }
    for (let i = floats.length - 1; i >= 0; i -= 1) {
      const f = floats[i];
      f.life -= dt;
      f.y -= 26 * dt;
      if (f.life <= 0) floats.splice(i, 1);
    }

    if (state.health <= 0 && !harmless) {
      state.health = 0;
      state.cause = state.lastDamage === 'hunger' ? 'starved' : 'wolves';
      events |= EVENT_OVER;
    }
    return events;
  }

  reset();
  return {
    state, reset, step, darkness, phaseAt,
    spawnWolf,
    /** The wolves due tonight, for the HUD's night warning. */
    wolvesTonight,
  };
}
