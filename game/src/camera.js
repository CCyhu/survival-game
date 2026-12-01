// 2x integer-zoom camera: a 640x360 world viewport shown at 1280x720.
// Look-ahead follows the player's facing direction; shake is whole world
// pixels so the pixel grid never smears (codeart2d / web-gamedev rules).
import { CONFIG } from './config.js';

export function createCamera() {
  return { x: 0, shakeT: 0, shakeMag: 0, lockedX: null };
}

export function snapCamera(cam, player, shotCamX) {
  if (shotCamX !== null && shotCamX !== undefined) {
    cam.x = shotCamX;
    cam.lockedX = shotCamX;
    return;
  }
  cam.x = clampCam(player.x - CONFIG.viewWidth / 2 + player.facing * CONFIG.lookAhead);
}

export function clampCam(x) {
  return Math.max(0, Math.min(CONFIG.worldWidth - CONFIG.viewWidth, Math.round(x)));
}

export function updateCamera(cam, player, dt) {
  if (cam.lockedX !== null) { cam.x = cam.lockedX; return; }
  const target = clampCam(player.x - CONFIG.viewWidth / 2 + player.facing * CONFIG.lookAhead);
  const k = 1 - Math.exp(-CONFIG.cameraSmooth * dt);
  cam.x = Math.round(cam.x + (target - cam.x) * k);
  if (cam.shakeT > 0) cam.shakeT -= dt;
}

export function shakeCamera(cam, mag, dur) {
  cam.shakeMag = Math.max(cam.shakeMag, mag);
  cam.shakeT = Math.max(cam.shakeT, dur);
}

// Integer shake offset for this frame (whole pixels only).
export function shakeOffset(cam) {
  if (cam.shakeT <= 0) return { x: 0, y: 0 };
  const m = cam.shakeMag * (cam.shakeT / 0.25);
  return {
    x: Math.round((Math.random() * 2 - 1) * m),
    y: Math.round((Math.random() * 2 - 1) * m * 0.6),
  };
}
