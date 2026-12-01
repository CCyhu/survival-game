// Zoomed world camera: integer-friendly zoom, smooth look-ahead, bounds clamping, shake and coordinate transforms.
import { CONFIG } from './config.js';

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

// Instant camera placement (used on boot, restart, and deterministic ?shot= staging).
export function snapCamera(cam, player, cfg = CONFIG, overrideX = null) {
  cam.lockedX = overrideX;
  cam.x = targetCameraX(cam, player, cfg);
  cam.shakeX = 0;
  cam.shakeY = 0;
}

export function updateCamera(cam, player, world, cfg, dt) {
  const target = targetCameraX(cam, player, cfg);
  const k = 1 - Math.exp(-cfg.camFollow * dt);
  cam.x += (target - cam.x) * k;
  if (world.shake > 0.35) {
    // Integer screen-pixel shake so sprites never land on sub-pixels.
    cam.shakeX = Math.round((Math.random() - 0.5) * world.shake * 2);
    cam.shakeY = Math.round((Math.random() - 0.5) * world.shake * 1.4);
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
