// Integer-zoom world camera: smooth look-ahead, bounds clamping and trauma-squared deterministic screen shake.
import { CONFIG } from './config.js';
import { smoothNoise1D } from './rng.js';

export function createCamera(cfg = CONFIG) {
  const zoom = cfg.zoom;
  return {
    x: 0,
    zoom,
    viewWorldW: cfg.viewW / zoom,
    viewWorldH: cfg.viewH / zoom,
    groundY: cfg.groundY,
    shakeX: 0,
    shakeY: 0,
    lockedX: null,
  };
}

export function addTrauma(world, amount) {
  world.trauma = Math.min(1, (world.trauma || 0) + amount);
}

export function clampCameraX(cam, x, cfg = CONFIG) {
  return Math.max(0, Math.min(cfg.worldWidth - cam.viewWorldW, x));
}

export function targetCameraX(cam, player, cfg = CONFIG) {
  if (cam.lockedX !== null) return clampCameraX(cam, cam.lockedX, cfg);
  return clampCameraX(
    cam,
    player.x - cam.viewWorldW / 2 + player.facing * cfg.lookAhead,
    cfg,
  );
}

export function snapCamera(cam, player, cfg = CONFIG, overrideX = null) {
  cam.lockedX = overrideX;
  cam.x = targetCameraX(cam, player, cfg);
  cam.shakeX = 0;
  cam.shakeY = 0;
}

// Trauma-based shake (Squirrel Eiserloh GDC 2016 concept): offset = round(maxShake * trauma^2 * noise(t)).
export function updateCamera(cam, player, world, cfg, dt) {
  const target = targetCameraX(cam, player, cfg);
  const k = 1 - Math.exp(-cfg.camFollow * dt);
  cam.x += (target - cam.x) * k;

  const tr = world.trauma || 0;
  if (tr > 0.01) {
    const shake = tr * tr * cfg.maxShakePx;
    const t = world.time * 28;
    // Integer screen pixels so sprites never land on half-pixels.
    cam.shakeX = Math.round(shake * smoothNoise1D(t, 101));
    cam.shakeY = Math.round(shake * 0.72 * smoothNoise1D(t + 17.3, 211));
  } else {
    cam.shakeX = 0;
    cam.shakeY = 0;
  }
}

export function worldToScreenX(cam, wx) {
  return Math.round((wx - Math.round(cam.x)) * cam.zoom) + cam.shakeX;
}

export function worldToScreenY(cam, wy) {
  return Math.round(wy * cam.zoom) + cam.shakeY;
}

export function isVisibleX(cam, wx, margin = 120) {
  const sx = wx - cam.x;
  return sx > -margin && sx < cam.viewWorldW + margin;
}
