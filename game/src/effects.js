// Game-feel & juice pools (zero per-frame allocations): normal & additive particles (embers, smoke, dust, chips, sparks),
// parry shockwave rings, stepped pixel slash arcs, easeOutBack damage/pickup popups, heartbeat vignette & screen transitions.
import { CONFIG, FONT, ITEMS } from './config.js';
import { worldToScreenX, worldToScreenY } from './camera.js';
import { easeOutBack, easeOutCubic, easeInQuad } from './easing.js';

export function createEffectsPools() {
  const make = (n, fn) => Array.from({ length: n }, fn);
  return {
    particles: make(280, () => ({
      active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, max: 1,
      color: '#fff', size: 2, grav: 220, drag: 1, blend: 'normal',
    })),
    rings: make(10, () => ({
      active: false, x: 0, y: 0, r0: 6, r1: 52, t: 0, dur: 0.34, color: '#ffc94a', width: 3,
    })),
    floaters: make(30, () => ({
      active: false, x: 0, y: 0, vy: -32, text: '', life: 0, max: 1.25, color: '#fff', size: 22,
    })),
    pickups: make(16, () => ({
      active: false, wx: 0, wy: 0, itemKey: 'wood', text: '', t: 0, dur: 1.0, bumped: false,
    })),
    slashes: make(8, () => ({
      active: false, x: 0, y: 0, facing: 1, t: 0, dur: 0.17, spear: false, axe2: false,
    })),
    uiFx: {
      slotBump: Object.fromEntries(ITEMS.map((it) => [it.key, 0])),
      craftPulse: {},
    },
  };
}

function allocParticle(world) {
  for (const p of world.particles) {
    if (!p.active) return p;
  }
  return null;
}

export function spawnParticles(world, x, y, color, n = 12, speed = 110, size = 3, grav = 240, blend = 'normal') {
  const rng = world.rng;
  for (let i = 0; i < n; i++) {
    const p = allocParticle(world);
    if (!p) break;
    p.active = true;
    p.x = x;
    p.y = y;
    const a = rng() * Math.PI * 2;
    const s = speed * (0.45 + rng() * 0.85);
    p.vx = Math.cos(a) * s;
    p.vy = Math.sin(a) * s - 42;
    p.life = p.max = 0.40 + rng() * 0.36;
    p.color = color;
    p.size = size + (rng() < 0.35 ? 1 : 0);
    p.grav = grav;
    p.drag = 0.98;
    p.blend = blend;
  }
}

export function spawnShockRing(world, x, y, r0 = 8, r1 = 56, color = '#ffd23e', dur = 0.32, width = 3) {
  const ring = world.rings.find((o) => !o.active) || world.rings[0];
  ring.active = true;
  ring.x = x;
  ring.y = y;
  ring.r0 = r0;
  ring.r1 = r1;
  ring.t = 0;
  ring.dur = dur;
  ring.color = color;
  ring.width = width;
}

// Footstep / paw dust puff when running across soil.
export function spawnFootDust(world, x, dir = 1, n = 3) {
  const rng = world.rng;
  for (let i = 0; i < n; i++) {
    const p = allocParticle(world);
    if (!p) break;
    p.active = true;
    p.x = x + (rng() - 0.5) * 6;
    p.y = CONFIG.groundY - 1;
    p.vx = -dir * (14 + rng() * 24) + (rng() - 0.5) * 14;
    p.vy = -12 - rng() * 18;
    p.life = p.max = 0.26 + rng() * 0.18;
    p.color = i % 2 === 0 ? '#a8845c' : '#7a5a3a';
    p.size = 2;
    p.grav = 38;
    p.drag = 0.92;
    p.blend = 'normal';
  }
}

// Directional wood chips / rock shards + glint sparks when gathering.
export function spawnGatherChips(world, x, y, kind, color) {
  const rng = world.rng;
  const isRock = kind === 'rock';
  spawnParticles(world, x, y, color, 12, 115, 3, 250, 'normal');
  if (isRock) {
    // Bright additive sparks on stone mining!
    spawnParticles(world, x, y - 4, '#fff4c0', 8, 130, 2, 160, 'add');
  } else if (kind === 'oak' || kind === 'pine') {
    // Falling foliage leaves from chopped canopy
    const leafCol = kind === 'oak' ? (rng() < 0.5 ? '#ffb84a' : '#e2742a') : '#4f9a5a';
    spawnParticles(world, x, y - 34, leafCol, 7, 55, 2, 48, 'normal');
  }
}

export function spawnHitBurst(world, x, y, dir, primaryColor = '#fff8dc') {
  const rng = world.rng;
  for (let i = 0; i < 18; i++) {
    const p = allocParticle(world);
    if (!p) break;
    p.active = true;
    p.x = x;
    p.y = y;
    const spread = (rng() - 0.5) * 1.45;
    const baseAngle = dir >= 0 ? spread : Math.PI + spread;
    const speed = 95 + rng() * 155;
    p.vx = Math.cos(baseAngle) * speed;
    p.vy = Math.sin(baseAngle) * speed - 35;
    p.life = p.max = 0.28 + rng() * 0.26;
    p.color = i % 3 === 0 ? '#ffc94a' : i % 3 === 1 ? primaryColor : '#ff5a4e';
    p.size = i % 4 === 0 ? 4 : 2;
    p.grav = 250;
    p.drag = 0.96;
    p.blend = i % 2 === 0 ? 'add' : 'normal';
  }
}

export function spawnParryBurst(world, x, y, dir) {
  spawnShockRing(world, x, y, 8, 66, '#fff4c0', 0.34, 4);
  spawnShockRing(world, x, y, 4, 44, '#ffc94a', 0.26, 2);
  spawnHitBurst(world, x, y, dir, '#fff4c0');
  spawnParticles(world, x, y, '#ffd845', 16, 160, 3, 120, 'add');
}

export function spawnCraftBurst(world, x, y, actionKey) {
  spawnShockRing(world, x, y - 24, 6, 42, '#ffd845', 0.30, 2);
  spawnParticles(world, x, y - 24, '#ffd23e', 14, 125, 3, 110, 'add');
  spawnParticles(world, x, y - 24, '#8fe05a', 10, 95, 2, 85, 'add');
  if (actionKey) world.uiFx.craftPulse[actionKey] = 1.0;
}

export function spawnFloater(world, x, y, text, color = '#fff4dc', size = 22) {
  const f = world.floaters.find((o) => !o.active) || world.floaters[0];
  f.active = true;
  f.x = x;
  f.y = y;
  f.vy = -34;
  f.text = text;
  f.life = f.max = 1.25;
  f.color = color;
  f.size = size;
}

export function spawnPickupPopup(world, wx, wy, itemKey, amount, label) {
  const p = world.pickups.find((o) => !o.active) || world.pickups[0];
  p.active = true;
  p.wx = wx;
  p.wy = wy;
  p.itemKey = itemKey;
  p.text = `+${amount} ${label}`;
  p.t = 0;
  p.dur = 1.05;
  p.bumped = false;
  if (world.uiFx.slotBump[itemKey] !== undefined) {
    world.uiFx.slotBump[itemKey] = Math.max(world.uiFx.slotBump[itemKey], 0.62);
  }
}

export function spawnSwingArc(world, x, y, facing, spear = false, axe2 = false) {
  const s = world.slashes.find((o) => !o.active) || world.slashes[0];
  s.active = true;
  s.x = x;
  s.y = y;
  s.facing = facing;
  s.t = 0;
  s.dur = spear ? 0.18 : 0.17;
  s.spear = spear;
  s.axe2 = axe2;
}

export function updateEffects(world, dt) {
  const rng = world.rng;
  for (const pt of world.particles) {
    if (!pt.active) continue;
    pt.life -= dt;
    if (pt.life <= 0) { pt.active = false; continue; }
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.vy += pt.grav * dt;
    if (pt.drag !== 1) pt.vx *= Math.pow(pt.drag, dt * 60);
    if (pt.y > CONFIG.groundY && pt.vy > 0 && pt.grav > 0) {
      pt.y = CONFIG.groundY;
      pt.vy *= -0.32;
      pt.vx *= 0.62;
    }
  }
  for (const r of world.rings) {
    if (!r.active) continue;
    r.t += dt;
    if (r.t >= r.dur) r.active = false;
  }
  for (const f of world.floaters) {
    if (!f.active) continue;
    f.life -= dt;
    f.y += f.vy * dt;
    f.vy *= Math.pow(0.18, dt);
    if (f.life <= 0) f.active = false;
  }
  for (const pk of world.pickups) {
    if (!pk.active) continue;
    pk.t += dt;
    if (pk.t >= pk.dur) {
      pk.active = false;
      if (!pk.bumped && world.uiFx.slotBump[pk.itemKey] !== undefined) {
        pk.bumped = true;
        world.uiFx.slotBump[pk.itemKey] = 1.0;
      }
    }
  }
  for (const sl of world.slashes) {
    if (!sl.active) continue;
    sl.t += dt;
    if (sl.t >= sl.dur) sl.active = false;
  }

  // Rising glowing embers AND curling grey smoke wisps from every lit campfire!
  for (const f of world.fires) {
    const fuel = f.fuel ?? CONFIG.fireMaxFuel;
    if (fuel <= 0) continue;
    const rate = fuel < 28 ? 3.5 : 8.5;
    if (rng() < dt * rate) {
      const p = allocParticle(world);
      if (p) {
        p.active = true;
        p.x = f.x + (rng() - 0.5) * 20;
        p.y = CONFIG.groundY - 14;
        p.vx = (rng() - 0.5) * 18;
        p.vy = -30 - rng() * 36;
        p.life = p.max = 0.75 + rng() * 0.75;
        p.color = rng() < 0.45 ? '#ffd845' : '#ff7a1a';
        p.size = 2;
        p.grav = -12;
        p.drag = 0.99;
        p.blend = 'add';
      }
    }
    if (rng() < dt * 4.2) {
      const s = allocParticle(world);
      if (s) {
        s.active = true;
        s.x = f.x + (rng() - 0.5) * 14;
        s.y = CONFIG.groundY - 26;
        s.vx = -6 - rng() * 10;
        s.vy = -18 - rng() * 14;
        s.life = s.max = 1.2 + rng() * 0.8;
        s.color = 'rgba(182, 186, 206, 0.36)';
        s.size = 4;
        s.grav = -4;
        s.drag = 0.99;
        s.blend = 'normal';
      }
    }
  }

  for (const k of Object.keys(world.uiFx.slotBump)) {
    world.uiFx.slotBump[k] = Math.max(0, world.uiFx.slotBump[k] - dt * 2.8);
  }
  for (const k of Object.keys(world.uiFx.craftPulse)) {
    world.uiFx.craftPulse[k] = Math.max(0, world.uiFx.craftPulse[k] - dt * 2.2);
  }
  if (world.transitionT > 0) {
    world.transitionT = Math.max(0, world.transitionT - dt * 2.4);
  }
}

// World-space particles (normal + additive), parry rings & crisp slash arcs (drawn in zoomed world space).
export function drawWorldEffects(ctx, world, cam) {
  const camX = Math.round(cam.x);

  // Expanding shockwave rings (parry / stoke / craft)
  for (const r of world.rings) {
    if (!r.active) continue;
    const f = easeOutCubic(r.t / r.dur);
    const rx = Math.round(r.x - camX);
    const ry = Math.round(r.y);
    const rad = Math.round(r.r0 + (r.r1 - r.r0) * f);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = Math.max(0, (1 - r.t / r.dur) * 0.92);
    ctx.strokeStyle = r.color;
    ctx.lineWidth = r.width;
    ctx.beginPath();
    ctx.arc(rx, ry, rad, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Crisp stepped pixel slash arcs & spear thrusts
  for (const sl of world.slashes) {
    if (!sl.active) continue;
    const f = sl.t / sl.dur;
    const sx = Math.round(sl.x - camX);
    const sy = Math.round(sl.y);
    ctx.save();
    ctx.globalAlpha = (1 - f) * 0.92;
    if (sl.spear) {
      const len = Math.round(48 + f * 30);
      const x0 = sl.facing > 0 ? sx + 10 : sx - 10 - len;
      ctx.fillStyle = '#fff8dc';
      ctx.fillRect(x0, sy - 3, len, 4);
      ctx.fillStyle = '#ffc94a';
      ctx.fillRect(x0 + 6, sy - 1, Math.max(4, len - 12), 2);
    } else {
      // Crisp stepped pixel cleave smear (inner gold highlight + outer ivory arc)
      const rad = sl.axe2 ? 36 : 32;
      const steps = 14;
      const a0 = sl.facing > 0 ? (-1.3 + f * 0.55) : (Math.PI - 0.55 - f * 0.35);
      const a1 = sl.facing > 0 ? (0.55 + f * 0.35) : (Math.PI + 1.3 - f * 0.55);
      for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        const ang = a0 + (a1 - a0) * u;
        const ax = Math.round(sx + sl.facing * 8 + Math.cos(ang) * rad);
        const ay = Math.round(sy + 2 + Math.sin(ang) * rad);
        const thick = u > 0.25 && u < 0.85 ? (sl.axe2 ? 5 : 4) : 2;
        ctx.fillStyle = sl.axe2 ? '#ffd845' : '#fff8e8';
        ctx.fillRect(ax - Math.floor(thick / 2), ay - Math.floor(thick / 2), thick, thick);
      }
    }
    ctx.restore();
  }

  // Pass 1: normal-blend particles (smoke, dust, wood chips, stone shards)
  for (const pt of world.particles) {
    if (!pt.active || pt.blend === 'add') continue;
    const px = Math.round(pt.x - camX);
    if (px < -16 || px > cam.viewWorldW + 16) continue;
    ctx.globalAlpha = Math.min(1, (pt.life / pt.max) * 1.45);
    ctx.fillStyle = pt.color;
    ctx.fillRect(px, Math.round(pt.y), pt.size, pt.size);
  }
  // Pass 2: additive-blend glowing particles (fire embers, parry sparks, stone sparks)
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const pt of world.particles) {
    if (!pt.active || pt.blend !== 'add') continue;
    const px = Math.round(pt.x - camX);
    if (px < -16 || px > cam.viewWorldW + 16) continue;
    ctx.globalAlpha = Math.min(1, (pt.life / pt.max) * 1.5);
    ctx.fillStyle = pt.color;
    ctx.fillRect(px, Math.round(pt.y), pt.size, pt.size);
  }
  ctx.restore();
  ctx.globalAlpha = 1;
}

// Screen-space eased damage numbers, flying inventory pickup tags, heartbeat vignette & screen wipe transition.
export function drawScreenEffects(ctx, world, cam, icons, slotCenters) {
  ctx.save();
  ctx.imageSmoothingEnabled = false;

  // Outlined damage & status floaters with easeOutBack pop-in!
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const f of world.floaters) {
    if (!f.active) continue;
    const sx = worldToScreenX(cam, f.x);
    const sy = worldToScreenY(cam, f.y);
    const age = 1 - f.life / f.max;
    const pop = age < 0.22 ? 0.65 + 0.35 * easeOutBack(age / 0.22) : 1.0;
    const px = Math.round(f.size * pop);
    ctx.globalAlpha = Math.min(1, f.life * 2.3);
    ctx.font = `900 ${px}px ${FONT}`;
    ctx.lineWidth = 6;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#140c08';
    ctx.strokeText(f.text, sx, sy);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, sx, sy);
  }

  // Flying "+2 WOOD" pickup tags with easeOutBack rise → eased parabolic arc into inventory slot!
  for (const pk of world.pickups) {
    if (!pk.active) continue;
    const startX = worldToScreenX(cam, pk.wx);
    const startY = worldToScreenY(cam, pk.wy);
    const target = slotCenters[pk.itemKey] || { x: 120, y: 660 };
    const ratio = pk.t / pk.dur;
    let x = startX;
    let y = startY;
    let scale = 1;
    let alpha = 1;
    if (ratio < 0.48) {
      const k = ratio / 0.48;
      y = startY - easeOutCubic(k) * 44;
      scale = 0.72 + 0.28 * easeOutBack(Math.min(1, k * 1.4));
    } else {
      const k = (ratio - 0.48) / 0.52;
      const e = easeInQuad(k);
      x = startX + (target.x - startX) * e;
      const arcLift = Math.sin(k * Math.PI) * 58;
      y = (startY - 44) + (target.y - (startY - 44)) * e - arcLift;
      scale = 1 - k * 0.26;
      alpha = 1 - Math.max(0, (k - 0.74) / 0.26);
    }
    ctx.globalAlpha = alpha;
    const ic = icons[pk.itemKey];
    const fontSz = Math.round(21 * scale);
    ctx.font = `900 ${fontSz}px ${FONT}`;
    const textW = ctx.measureText(pk.text).width;
    const iconW = ic ? Math.round(ic.w * 2 * scale) : 0;
    const padX = 10;
    const boxW = Math.round(textW + iconW + padX * 2 + (iconW ? 6 : 0));
    const boxH = Math.round(32 * scale);
    const bx = Math.round(x - boxW / 2);
    const by = Math.round(y - boxH / 2);

    ctx.fillStyle = '#140c08';
    ctx.fillRect(bx - 2, by - 2, boxW + 4, boxH + 4);
    ctx.fillStyle = '#3d2818';
    ctx.fillRect(bx, by, boxW, boxH);
    ctx.fillStyle = '#ffc94a';
    ctx.fillRect(bx, by, boxW, 2);

    if (ic) {
      const ih = Math.round(ic.h * 2 * scale);
      ctx.drawImage(ic.img, bx + padX, Math.round(y - ih / 2), iconW, ih);
    }
    ctx.textAlign = 'left';
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#140c08';
    const tx = bx + padX + (iconW ? iconW + 6 : 0);
    ctx.strokeText(pk.text, tx, Math.round(y + 1));
    ctx.fillStyle = '#fff4dc';
    ctx.fillText(pk.text, tx, Math.round(y + 1));
  }

  // Low-health realistic double-beat ("lub-dub") pulsing crimson vignette!
  const p = world.player;
  if (p.hp < 32 && p.hp > 0) {
    const cycle = (world.time * 1.35) % 1;
    const beat = Math.exp(-Math.pow((cycle - 0.14) / 0.06, 2)) + 0.72 * Math.exp(-Math.pow((cycle - 0.32) / 0.07, 2));
    const pulse = 0.22 + 0.24 * beat;
    const vg = ctx.createRadialGradient(640, 360, 230, 640, 360, 720);
    vg.addColorStop(0, 'rgba(180, 20, 20, 0)');
    vg.addColorStop(1, `rgba(195, 22, 22, ${pulse.toFixed(3)})`);
    ctx.globalAlpha = 1;
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, CONFIG.viewW, CONFIG.viewH);
  }

  // Smooth fade curtain on major screen transitions (title → playing → game over).
  if (world.transitionT > 0.01) {
    ctx.globalAlpha = easeOutCubic(world.transitionT) * 0.65;
    ctx.fillStyle = '#090d1a';
    ctx.fillRect(0, 0, CONFIG.viewW, CONFIG.viewH);
  }
  ctx.restore();
}
