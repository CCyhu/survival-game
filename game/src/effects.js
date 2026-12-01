// Combat & pickup juice: pooled particles, damage numbers, flying inventory popups, swing arcs and low-HP vignette.
import { CONFIG, FONT, ITEMS } from './config.js';
import { worldToScreenX, worldToScreenY } from './camera.js';

export function createEffectsPools() {
  const make = (n, fn) => Array.from({ length: n }, fn);
  return {
    particles: make(200, () => ({
      active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, max: 1, color: '#fff', size: 2, grav: 220,
    })),
    floaters: make(28, () => ({
      active: false, x: 0, y: 0, vy: -30, text: '', life: 0, max: 1.2, color: '#fff', size: 22,
    })),
    pickups: make(14, () => ({
      active: false, wx: 0, wy: 0, itemKey: 'wood', text: '', t: 0, dur: 0.95, bumped: false,
    })),
    slashes: make(6, () => ({
      active: false, x: 0, y: 0, facing: 1, t: 0, dur: 0.16, spear: false, axe2: false,
    })),
    uiFx: {
      slotBump: Object.fromEntries(ITEMS.map((it) => [it.key, 0])),
      craftPulse: {},
    },
  };
}

export function spawnParticles(world, x, y, color, n = 12, speed = 110, size = 3, grav = 240) {
  let made = 0;
  for (const p of world.particles) {
    if (made >= n) break;
    if (p.active) continue;
    p.active = true;
    p.x = x;
    p.y = y;
    const a = Math.random() * Math.PI * 2;
    const s = speed * (0.45 + Math.random() * 0.85);
    p.vx = Math.cos(a) * s;
    p.vy = Math.sin(a) * s - 45;
    p.life = p.max = 0.42 + Math.random() * 0.36;
    p.color = color;
    p.size = size + (Math.random() < 0.4 ? 1 : 0);
    p.grav = grav;
    made++;
  }
}

export function spawnHitBurst(world, x, y, dir, primaryColor = '#fff8dc') {
  let made = 0;
  for (const p of world.particles) {
    if (made >= 16) break;
    if (p.active) continue;
    p.active = true;
    p.x = x;
    p.y = y;
    const spread = (Math.random() - 0.5) * 1.4;
    const baseAngle = dir >= 0 ? spread : Math.PI + spread;
    const speed = 95 + Math.random() * 145;
    p.vx = Math.cos(baseAngle) * speed;
    p.vy = Math.sin(baseAngle) * speed - 35;
    p.life = p.max = 0.28 + Math.random() * 0.25;
    p.color = made % 3 === 0 ? '#ffc94a' : made % 3 === 1 ? primaryColor : '#ff5a4e';
    p.size = made % 4 === 0 ? 4 : 3;
    p.grav = 260;
    made++;
  }
}

export function spawnCraftBurst(world, x, y, actionKey) {
  spawnParticles(world, x, y - 24, '#ffd23e', 14, 120, 3, 120);
  spawnParticles(world, x, y - 24, '#8fe05a', 10, 95, 2, 90);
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
    world.uiFx.slotBump[itemKey] = Math.max(world.uiFx.slotBump[itemKey], 0.55);
  }
}

export function spawnSwingArc(world, x, y, facing, spear = false, axe2 = false) {
  const s = world.slashes.find((o) => !o.active) || world.slashes[0];
  s.active = true;
  s.x = x;
  s.y = y;
  s.facing = facing;
  s.t = 0;
  s.dur = spear ? 0.18 : 0.16;
  s.spear = spear;
  s.axe2 = axe2;
}

export function updateEffects(world, dt) {
  for (const pt of world.particles) {
    if (!pt.active) continue;
    pt.life -= dt;
    if (pt.life <= 0) { pt.active = false; continue; }
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.vy += pt.grav * dt;
    if (pt.y > CONFIG.groundY && pt.vy > 0) {
      pt.y = CONFIG.groundY;
      pt.vy *= -0.3;
      pt.vx *= 0.6;
    }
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
  // Rising glowing embers from every lit campfire.
  for (const f of world.fires) {
    if (Math.random() < dt * 7) {
      const p = world.particles.find((o) => !o.active);
      if (p) {
        p.active = true;
        p.x = f.x + (Math.random() - 0.5) * 18;
        p.y = CONFIG.groundY - 14;
        p.vx = (Math.random() - 0.5) * 18;
        p.vy = -30 - Math.random() * 34;
        p.life = p.max = 0.7 + Math.random() * 0.7;
        p.color = Math.random() < 0.45 ? '#ffd23e' : '#ff7a1a';
        p.size = 2;
        p.grav = -12;
      }
    }
  }
  for (const k of Object.keys(world.uiFx.slotBump)) {
    world.uiFx.slotBump[k] = Math.max(0, world.uiFx.slotBump[k] - dt * 3.2);
  }
  for (const k of Object.keys(world.uiFx.craftPulse)) {
    world.uiFx.craftPulse[k] = Math.max(0, world.uiFx.craftPulse[k] - dt * 2.4);
  }
}

// World-space particles and crisp slash arcs (drawn inside zoomed world space).
export function drawWorldEffects(ctx, world, cam) {
  const camX = Math.round(cam.x);
  for (const sl of world.slashes) {
    if (!sl.active) continue;
    const f = sl.t / sl.dur;
    const sx = Math.round(sl.x - camX);
    const sy = Math.round(sl.y);
    ctx.save();
    ctx.globalAlpha = (1 - f) * 0.92;
    if (sl.spear) {
      // Crisp horizontal spear thrust streak.
      const len = Math.round(48 + f * 30);
      const x0 = sl.facing > 0 ? sx + 10 : sx - 10 - len;
      ctx.fillStyle = '#fff8dc';
      ctx.fillRect(x0, sy - 3, len, 4);
      ctx.fillStyle = '#ffc94a';
      ctx.fillRect(x0 + 6, sy - 1, Math.max(4, len - 12), 2);
    } else {
      // Crisp stepped pixel cleave arc.
      ctx.strokeStyle = sl.axe2 ? '#ffd23e' : '#fff8e8';
      ctx.lineWidth = sl.axe2 ? 5 : 4;
      ctx.beginPath();
      if (sl.facing > 0) {
        ctx.arc(sx + 8, sy + 2, 34, -1.25 + f * 0.6, 0.55 + f * 0.35);
      } else {
        ctx.arc(sx - 8, sy + 2, 34, Math.PI - 0.55 - f * 0.35, Math.PI + 1.25 - f * 0.6);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  for (const pt of world.particles) {
    if (!pt.active) continue;
    const px = Math.round(pt.x - camX);
    if (px < -16 || px > cam.viewWorldW + 16) continue;
    ctx.globalAlpha = Math.min(1, (pt.life / pt.max) * 1.4);
    ctx.fillStyle = pt.color;
    ctx.fillRect(px, Math.round(pt.y), pt.size, pt.size);
  }
  ctx.globalAlpha = 1;
}

// Screen-space damage numbers, status popups, flying inventory pickups & low-HP vignette.
export function drawScreenEffects(ctx, world, cam, icons, slotCenters) {
  ctx.save();
  ctx.imageSmoothingEnabled = false;

  // Damage & status floaters (crisp heavy outline so readable when downscaled).
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const f of world.floaters) {
    if (!f.active) continue;
    const sx = worldToScreenX(cam, f.x);
    const sy = worldToScreenY(cam, f.y);
    const age = 1 - f.life / f.max;
    const pop = age < 0.14 ? 0.8 + (age / 0.14) * 0.32 : 1.0;
    const px = Math.round(f.size * pop);
    ctx.globalAlpha = Math.min(1, f.life * 2.2);
    ctx.font = `900 ${px}px ${FONT}`;
    ctx.lineWidth = 6;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#140c08';
    ctx.strokeText(f.text, sx, sy);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, sx, sy);
  }

  // Flying "+2 WOOD" pickup popups that pop up, then fly to their inventory slot.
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
      const easeOut = 1 - (1 - k) * (1 - k);
      y = startY - easeOut * 44;
      scale = 0.92 + Math.sin(k * Math.PI) * 0.18;
    } else {
      const k = (ratio - 0.48) / 0.52;
      const easeIn = k * k;
      x = startX + (target.x - startX) * easeIn;
      const arcLift = Math.sin(k * Math.PI) * 56;
      y = (startY - 44) + (target.y - (startY - 44)) * easeIn - arcLift;
      scale = 1 - k * 0.28;
      alpha = 1 - Math.max(0, (k - 0.72) / 0.28);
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

    // Pixel wood tag backing so pickup popup pops sharply against any sky or forest.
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

  // Low-health pulsing crimson vignette.
  const p = world.player;
  if (p.hp < 32 && p.hp > 0) {
    const pulse = 0.24 + 0.14 * Math.sin(world.time * 6);
    const vg = ctx.createRadialGradient(640, 360, 240, 640, 360, 720);
    vg.addColorStop(0, 'rgba(180, 20, 20, 0)');
    vg.addColorStop(1, `rgba(190, 22, 22, ${pulse})`);
    ctx.globalAlpha = 1;
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, CONFIG.viewW, CONFIG.viewH);
  }
  ctx.restore();
}
