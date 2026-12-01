// Juice: pooled particles, floating combat text, hit-stop, screen shake and
// pickup popups that fly into the HUD inventory slot. Object pools only —
// nothing is allocated inside the game loop (web-gamedev rule).
import { CONFIG } from './config.js';

function makePool(n, factory) {
  const arr = [];
  for (let i = 0; i < n; i++) arr.push(factory());
  return arr;
}

export function createEffectsPools() {
  return {
    particles: makePool(140, () => ({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1, size: 2, color: '#ffffff', grav: 0 })),
    floaters: makePool(28, () => ({ active: false, x: 0, y: 0, vy: 0, life: 0, maxLife: 1, text: '', color: '#ffffff', size: 11 })),
    pickups: makePool(12, () => ({ active: false, sx: 0, sy: 0, tx: 0, ty: 0, t: 0, key: 'wood', slot: null })),
    swings: makePool(6, () => ({ active: false, x: 0, y: 0, dir: 1, t: 0, maxT: 0.18 })),
    spears: makePool(6, () => ({ active: false, x: 0, y: 0, vx: 0, dmg: 2, life: 0 })),
    leaves: makePool(40, () => ({ active: false, x: 0, y: 0, vy: 0, sway: 0, phase: 0, color: '#d07a2e' })),
    fireflies: makePool(30, () => ({ active: false, x: 0, y: 0, phase: 0, speed: 0 })),
    rain: makePool(90, () => ({ active: false, x: 0, y: 0, vy: 0, layer: 0 })),
    splashes: makePool(24, () => ({ active: false, x: 0, y: 0, life: 0 })),
  };
}

export function spawnParticles(world, x, y, color, n, speed, size) {
  let made = 0;
  for (const p of world.fx.particles) {
    if (made >= n) break;
    if (p.active) continue;
    const a = Math.random() * Math.PI * 2;
    const s = speed * (0.4 + Math.random() * 0.8);
    p.active = true; p.x = x; p.y = y;
    p.vx = Math.cos(a) * s; p.vy = Math.sin(a) * s - speed * 0.3;
    p.life = p.maxLife = 0.4 + Math.random() * 0.4;
    p.size = size; p.color = color; p.grav = 160;
    made++;
  }
}

export function spawnHitBurst(world, x, y, color) {
  spawnParticles(world, x, y, color, 10, 130, 3);
}

export function spawnFloater(world, x, y, text, color, size = 11) {
  for (const f of world.fx.floaters) {
    if (f.active) continue;
    f.active = true; f.x = x; f.y = y; f.vy = -26;
    f.life = f.maxLife = 1.0; f.text = text; f.color = color; f.size = size;
    return;
  }
}

export function spawnPickupPopup(world, x, y, key, amt, label) {
  spawnFloater(world, x, y, `+${amt} ${label}`, '#ffd23e', 10);
  for (const p of world.fx.pickups) {
    if (p.active) continue;
    p.active = true; p.sx = x; p.sy = y; p.t = 0; p.key = key;
    return;
  }
}

export function spawnSwingArc(world, x, y, dir) {
  for (const s of world.fx.swings) {
    if (s.active) continue;
    s.active = true; s.x = x; s.y = y; s.dir = dir; s.t = 0; s.maxT = 0.18;
    return;
  }
}

export function spawnCraftBurst(world, x, y) {
  spawnParticles(world, x, y - 20, '#ffd23e', 16, 120, 3);
  spawnParticles(world, x, y - 20, '#ff9a1a', 10, 90, 2);
}

// Advance all pooled effects by dt (seconds). One function, one job.
export function updateEffects(world, dt) {
  const fx = world.fx;
  for (const p of fx.particles) {
    if (!p.active) continue;
    p.life -= dt;
    if (p.life <= 0) { p.active = false; continue; }
    p.vy += p.grav * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }
  for (const f of fx.floaters) {
    if (!f.active) continue;
    f.life -= dt;
    if (f.life <= 0) { f.active = false; continue; }
    f.y += f.vy * dt;
  }
  for (const p of fx.pickups) {
    if (!p.active) continue;
    p.t += dt * 1.6;
    if (p.t >= 1) { p.active = false; if (p.slot) p.slot.bump(); }
  }
  for (const s of fx.swings) {
    if (!s.active) continue;
    s.t += dt;
    if (s.t >= s.maxT) s.active = false;
  }
  for (const s of fx.spears) {
    if (!s.active) continue;
    s.life -= dt;
    s.x += s.vx * dt;
    if (s.life <= 0 || s.x < 0 || s.x > CONFIG.worldWidth) s.active = false;
  }
  for (const l of fx.leaves) {
    if (!l.active) continue;
    l.phase += dt;
    l.y += l.vy * dt;
    l.x += Math.sin(l.phase * 2 + l.sway) * 12 * dt;
    if (l.y > CONFIG.groundY + 40) l.active = false;
  }
  for (const f of fx.fireflies) {
    if (!f.active) continue;
    f.phase += dt * f.speed;
    f.x += Math.sin(f.phase) * 14 * dt;
    f.y += Math.cos(f.phase * 0.7) * 10 * dt;
  }
  for (const r of fx.rain) {
    if (!r.active) continue;
    r.y += r.vy * dt;
    r.x += (r.layer === 0 ? 60 : 110) * dt;
    if (r.y > CONFIG.groundY + 30) {
      r.active = false;
      for (const s of fx.splashes) {
        if (s.active) continue;
        s.active = true; s.x = r.x; s.y = CONFIG.groundY + 26; s.life = 0.25;
        break;
      }
    }
  }
  for (const s of fx.splashes) {
    if (!s.active) continue;
    s.life -= dt;
    if (s.life <= 0) s.active = false;
  }
}
