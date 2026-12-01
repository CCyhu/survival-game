// Day/night light and weather: phase-graded sky tints, night darkness with
// flickering light holes cut around fires and torches, warm additive glow,
// glowing predator eyes, double-layer slanted rain, fog bands and lightning.
// One file, one job: everything about how the world *looks* in light.
import { CONFIG } from './config.js';

// Sky colors per phase: [top, horizon] for day, dusk and night.
export const SKY = {
  day: ['#7ec3e8', '#cfeecf'],
  dusk: ['#e8894a', '#f7c46a'],
  night: ['#0c1230', '#1d2a52'],
};

export function skyColors(world) {
  return SKY[world.phase];
}

// How dark the night overlay is (0 = day, 1 = full night).
export function darkness(world) {
  if (world.phase === 'day') return 0;
  if (world.phase === 'dusk') return 0.32;
  return 0.52;
}

// Flickering light radius for a fire at time t (world seconds).
export function fireFlicker(world, seedOff) {
  return CONFIG.fireRadius + Math.sin(world.time * 7 + seedOff) * 8 + Math.sin(world.time * 13 + seedOff * 2) * 4;
}

// Rain state helpers.
export function isRaining(world) {
  return world.weather === 'rain';
}

// Spawn rain drops across the camera view (two layers, different speeds).
export function spawnRain(world, camX) {
  const fx = world.fx;
  let spawned = 0;
  for (const r of fx.rain) {
    if (spawned >= 6) break;
    if (r.active) continue;
    r.active = true;
    r.layer = Math.random() < 0.5 ? 0 : 1;
    r.x = camX + Math.random() * CONFIG.viewWidth;
    r.y = -10 - Math.random() * 40;
    r.vy = r.layer === 0 ? 260 : 380;
    spawned++;
  }
}

// Spawn a falling leaf above the camera view (daytime only).
export function spawnLeaf(world, camX) {
  const fx = world.fx;
  for (const l of fx.leaves) {
    if (l.active) continue;
    l.active = true;
    l.x = camX + Math.random() * CONFIG.viewWidth;
    l.y = -8;
    l.vy = 18 + Math.random() * 14;
    l.sway = Math.random() * Math.PI * 2;
    l.phase = 0;
    l.color = ['#d07a2e', '#c23b2e', '#e8a33d'][Math.floor(Math.random() * 3)];
    return;
  }
}

// Spawn a firefly near the player (night only).
export function spawnFirefly(world, camX) {
  const fx = world.fx;
  for (const f of fx.fireflies) {
    if (f.active) continue;
    f.active = true;
    f.x = camX + 60 + Math.random() * (CONFIG.viewWidth - 120);
    f.y = 120 + Math.random() * 140;
    f.phase = Math.random() * Math.PI * 2;
    f.speed = 0.6 + Math.random() * 0.8;
    return;
  }
}
