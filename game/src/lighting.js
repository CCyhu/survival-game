// Atmosphere & lighting: day-dusk-night sky grading, moon/stars, darkness holes, additive firelight, rim light, rain, fog, lightning.
import { CONFIG } from './config.js';
import { effectiveFireRadius } from './world.js';
import { drawSprite } from './pixelart.js';

const VIEW_W = CONFIG.viewW;
const VIEW_H = CONFIG.viewH;

// Half-res offscreen canvas for the night darkness mask (fast + soft radial cutouts).
let darkCanvas = null;
let darkCtx = null;
let moonCanvas = null;

function ensureDarkBuffer() {
  if (!darkCanvas) {
    darkCanvas = document.createElement('canvas');
    darkCanvas.width = VIEW_W / 2;
    darkCanvas.height = VIEW_H / 2;
    darkCtx = darkCanvas.getContext('2d');
  }
  if (!moonCanvas) {
    // True transparent crescent moon so any sky gradient shows cleanly through the shadow side.
    moonCanvas = document.createElement('canvas');
    moonCanvas.width = 64;
    moonCanvas.height = 64;
    const mc = moonCanvas.getContext('2d');
    mc.fillStyle = '#f6f2e2';
    mc.beginPath();
    mc.arc(32, 32, 24, 0, Math.PI * 2);
    mc.fill();
    mc.globalCompositeOperation = 'destination-out';
    mc.beginPath();
    mc.arc(43, 25, 21, 0, Math.PI * 2);
    mc.fill();
    mc.globalCompositeOperation = 'source-over';
  }
}

function lerp(a, b, t) { return a + (b - a) * t; }
function lerpRgb(c1, c2, t) {
  return `rgb(${Math.round(lerp(c1[0], c2[0], t))},${Math.round(lerp(c1[1], c2[1], t))},${Math.round(lerp(c1[2], c2[2], t))})`;
}

// Compute smooth colour-grading weights for day → dusk → night.
export function skyMood(world) {
  const dt = world.dayTime;
  const dayS = CONFIG.daySeconds;
  const duskS = CONFIG.duskSeconds;
  const nightS = CONFIG.nightSeconds;
  let duskAmt = 0;
  let nightAmt = 0;
  if (dt < dayS - 6) {
    duskAmt = 0; nightAmt = 0;
  } else if (dt < dayS) {
    duskAmt = (dt - (dayS - 6)) / 6;
  } else if (dt < dayS + duskS * 0.55) {
    duskAmt = 1;
  } else if (dt < dayS + duskS) {
    const f = (dt - (dayS + duskS * 0.55)) / (duskS * 0.45);
    duskAmt = 1 - f;
    nightAmt = f;
  } else if (dt < dayS + duskS + nightS - 4) {
    nightAmt = 1;
  } else {
    const f = (dt - (dayS + duskS + nightS - 4)) / 4;
    nightAmt = 1 - f * 0.7;
    duskAmt = f * 0.7;
  }
  return { duskAmt, nightAmt };
}

function blendTriple(dayC, duskC, nightC, duskAmt, nightAmt) {
  const dayAmt = Math.max(0, 1 - duskAmt - nightAmt);
  const r = dayC[0] * dayAmt + duskC[0] * duskAmt + nightC[0] * nightAmt;
  const g = dayC[1] * dayAmt + duskC[1] * duskAmt + nightC[1] * nightAmt;
  const b = dayC[2] * dayAmt + duskC[2] * duskAmt + nightC[2] * nightAmt;
  return `rgb(${Math.round(r)},${Math.round(g)},${Math.round(b)})`;
}

// Sky gradient, distant mountain ridge, sun / moon / stars, and lightning bolt.
export function drawSkyAndAtmosphere(ctx, world, cam) {
  const { duskAmt, nightAmt } = skyMood(world);
  const rain = world.weather === 'rain';
  const flash = Math.min(1, world.lightningT > 0 ? world.lightningT * 3.5 : 0);

  let topCol = blendTriple([86, 164, 218], [46, 34, 78], [7, 12, 30], duskAmt, nightAmt);
  let midCol = blendTriple([156, 206, 232], [186, 82, 54], [18, 28, 56], duskAmt, nightAmt);
  let botCol = blendTriple([242, 224, 188], [244, 158, 72], [28, 42, 74], duskAmt, nightAmt);
  if (rain) {
    topCol = lerpRgb([14, 22, 42], [44, 58, 76], 1 - nightAmt);
    midCol = lerpRgb([22, 34, 58], [76, 92, 108], 1 - nightAmt);
    botCol = lerpRgb([30, 44, 68], [116, 128, 138], 1 - nightAmt);
  }

  const skyG = ctx.createLinearGradient(0, 0, 0, CONFIG.groundScreenY);
  skyG.addColorStop(0, topCol);
  skyG.addColorStop(0.58, midCol);
  skyG.addColorStop(1, botCol);
  ctx.fillStyle = skyG;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  // Subtle autumn cloud bands by day / dusk.
  if (nightAmt < 0.7) {
    const cloudAlpha = (1 - nightAmt) * (rain ? 0.22 : 0.28);
    ctx.fillStyle = duskAmt > 0.4 ? `rgba(255, 198, 136, ${cloudAlpha})` : `rgba(255, 250, 240, ${cloudAlpha})`;
    const drift = (world.time * 4 + cam.x * 0.08) % 640;
    for (let i = 0; i < 6; i++) {
      const cx = Math.round(((i * 250 - drift) % (VIEW_W + 260) + VIEW_W + 260) % (VIEW_W + 260) - 130);
      const cy = 96 + (i % 3) * 44;
      const cw = 96 + (i % 3) * 36;
      ctx.fillRect(cx, cy, cw, 12);
      ctx.fillRect(cx + 16, cy - 8, cw - 32, 8);
    }
  }

  // Sun by day and dusk.
  const t = world.dayTime / CONFIG.dayLength;
  if (nightAmt < 0.85 && !rain) {
    const sunAlpha = Math.max(0, 1 - nightAmt * 1.2);
    const sx = Math.round(180 + t * 920);
    const sy = Math.round(duskAmt > 0.3 ? 210 + duskAmt * 140 : 128 + Math.sin(t * 3.14) * 46);
    ctx.save();
    ctx.globalAlpha = sunAlpha;
    const halo = ctx.createRadialGradient(sx, sy, 18, sx, sy, 120);
    halo.addColorStop(0, duskAmt > 0.4 ? 'rgba(255, 148, 60, 0.55)' : 'rgba(255, 232, 130, 0.48)');
    halo.addColorStop(1, 'rgba(255, 180, 70, 0)');
    ctx.fillStyle = halo;
    ctx.fillRect(sx - 120, sy - 120, 240, 240);
    // Crisp stepped pixel sun disc.
    ctx.fillStyle = duskAmt > 0.4 ? '#ff9d3b' : '#ffe270';
    ctx.fillRect(sx - 24, sy - 20, 48, 40);
    ctx.fillRect(sx - 20, sy - 24, 40, 48);
    ctx.fillStyle = '#fff5c8';
    ctx.fillRect(sx - 16, sy - 16, 32, 32);
    ctx.restore();
  }

  // Stars and crescent moon at dusk and night.
  const starVis = Math.max(nightAmt, duskAmt * 0.45);
  if (starVis > 0.05) {
    ensureDarkBuffer();
    ctx.save();
    for (let i = 0; i < 68; i++) {
      const sx = ((i * 197 + 43) % (VIEW_W - 20)) + 10;
      const sy = ((i * 89 + 29) % 280) + 64;
      const twinkle = 0.55 + 0.45 * Math.sin(world.time * (1.8 + (i % 5) * 0.6) + i * 1.7);
      const sz = i % 7 === 0 ? 4 : 2;
      ctx.globalAlpha = starVis * twinkle * (rain ? 0.55 : 0.92);
      ctx.fillStyle = i % 5 === 0 ? '#ffdca8' : '#e6f0ff';
      ctx.fillRect(sx, sy, sz, sz);
    }
    // Crescent moon with soft moonbeam halo (clear of radar & top banner).
    const mx = 890;
    const my = 152;
    const mHalo = ctx.createRadialGradient(mx, my, 16, mx, my, 106);
    mHalo.addColorStop(0, `rgba(216, 232, 255, ${0.28 * starVis})`);
    mHalo.addColorStop(1, 'rgba(180, 210, 255, 0)');
    ctx.globalAlpha = 1;
    ctx.fillStyle = mHalo;
    ctx.fillRect(mx - 106, my - 106, 212, 212);

    ctx.globalAlpha = starVis * (rain ? 0.85 : 1);
    ctx.drawImage(moonCanvas, mx - 32, my - 32);
    ctx.restore();
  }

  // Lightning bolt in the stormy night sky.
  if (flash > 0.08) {
    ctx.save();
    ctx.fillStyle = `rgba(205, 225, 255, ${flash * 0.24})`;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    if (flash > 0.35) {
      const bx = 260 + ((Math.floor(world.time * 3) * 317) % 760);
      ctx.strokeStyle = `rgba(240, 248, 255, ${Math.min(1, flash * 1.1)})`;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(bx, 60);
      ctx.lineTo(bx - 18, 140);
      ctx.lineTo(bx + 10, 190);
      ctx.lineTo(bx - 22, 290);
      ctx.lineTo(bx + 4, 360);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Distant autumn ridge silhouette (parallax 0.1x) for depth.
  const ridgeCol = blendTriple([96, 128, 146], [88, 52, 68], [16, 24, 46], duskAmt, nightAmt);
  const ridgeOff = -Math.round((cam.x * 0.14) % 480);
  ctx.fillStyle = ridgeCol;
  ctx.beginPath();
  ctx.moveTo(0, CONFIG.groundScreenY);
  for (let x = ridgeOff - 480; x <= VIEW_W + 480; x += 120) {
    const h = 150 + ((Math.abs(x - ridgeOff) * 29) % 90);
    ctx.lineTo(x, CONFIG.groundScreenY - h);
    ctx.lineTo(x + 60, CONFIG.groundScreenY - h + 34);
  }
  ctx.lineTo(VIEW_W, CONFIG.groundScreenY);
  ctx.closePath();
  ctx.fill();
}

// Compute warm fire/torch rim-light direction & strength for a creature at world X.
export function computeFireRim(world, wx) {
  const { duskAmt, nightAmt } = skyMood(world);
  const strengthBase = Math.max(nightAmt, duskAmt * 0.72, 0.22);
  let bestDist = 1e9;
  let lightX = wx;
  for (const f of world.fires) {
    const d = Math.abs(f.x - wx);
    if (d < bestDist) { bestDist = d; lightX = f.x; }
  }
  if (world.player.torchLeft > 0) {
    const d = Math.abs(world.player.x - wx);
    if (d > 8 && d < bestDist) { bestDist = d; lightX = world.player.x; }
  }
  const maxR = 290;
  if (bestDist > maxR) return null;
  const falloff = 1 - bestDist / maxR;
  const alpha = Math.min(0.85, falloff * falloff * 0.95 * strengthBase + 0.15 * falloff * nightAmt);
  if (alpha < 0.08) return null;
  // rimL lights the left edge of the sprite (when light is to the left); rimR lights the right edge.
  return { lightOnLeft: lightX < wx, alpha };
}

// Draw the directional fire rim-light mask on top of a creature sprite.
export function drawRimLight(ctx, spr, x, y, flip, rim) {
  if (!rim) return;
  // When sprite is flipped horizontally, its local left edge appears on the right in world space.
  const wantLocalLeft = flip ? !rim.lightOnLeft : rim.lightOnLeft;
  const layer = wantLocalLeft ? 'rimL' : 'rimR';
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  drawSprite(ctx, spr, x, y, flip, layer, rim.alpha);
  ctx.restore();
}

// Punch radial light holes into an offscreen darkness mask, composite over world,
// then layer warm flickering additive ('lighter') firelight pools on top.
export function drawDarknessAndFirelight(ctx, world, cam) {
  ensureDarkBuffer();
  const { duskAmt, nightAmt } = skyMood(world);
  const rain = world.weather === 'rain';
  const flash = Math.min(1, world.lightningT > 0 ? world.lightningT * 3.5 : 0);
  const zoom = cam.zoom;
  const camX = Math.round(cam.x);
  const fireR = effectiveFireRadius(world);
  const t = world.time;

  // 1. Night / dusk darkness mask with punched firelight & torch cutouts.
  let darkAlpha = nightAmt * (rain ? 0.66 : 0.60) + duskAmt * 0.20;
  if (flash > 0.05) darkAlpha = Math.max(0.12, darkAlpha - flash * 0.42);

  if (darkAlpha > 0.02) {
    const dw = darkCanvas.width;
    const dh = darkCanvas.height;
    darkCtx.globalCompositeOperation = 'source-over';
    darkCtx.clearRect(0, 0, dw, dh);
    darkCtx.fillStyle = duskAmt > nightAmt
      ? `rgba(28, 16, 40, ${darkAlpha})`
      : `rgba(6, 10, 28, ${darkAlpha})`;
    darkCtx.fillRect(0, 0, dw, dh);

    darkCtx.globalCompositeOperation = 'destination-out';
    const punch = (wx, wy, worldRadius, peak = 1) => {
      // Half-res buffer: 1 screen px = 0.5 buffer px, and 1 world px = zoom screen px = zoom/2 buffer px.
      const bx = ((wx - camX) * zoom + cam.shakeX) * 0.5;
      const by = (wy * zoom + cam.shakeY) * 0.5;
      const br = worldRadius * zoom * 0.5;
      if (bx < -br || bx > dw + br) return;
      const g = darkCtx.createRadialGradient(bx, by, br * 0.1, bx, by, br);
      g.addColorStop(0, `rgba(0,0,0,${peak})`);
      g.addColorStop(0.55, `rgba(0,0,0,${peak * 0.72})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      darkCtx.fillStyle = g;
      darkCtx.fillRect(bx - br, by - br, br * 2, br * 2);
    };

    for (let i = 0; i < world.fires.length; i++) {
      const f = world.fires[i];
      const flick = 1 + Math.sin(t * 11 + i * 2.1) * 0.045 + Math.sin(t * 23 + i) * 0.025;
      punch(f.x, CONFIG.groundY - 18, fireR * 1.15 * flick, 0.96);
    }
    if (world.player.torchLeft > 0) {
      const flick = 1 + Math.sin(t * 14) * 0.05;
      punch(world.player.x + world.player.facing * 14, CONFIG.groundY - 38, 155 * flick, 0.88);
    }
    // Subtle moonlit visibility halo around hero and nearby threats so silhouettes stay legible.
    punch(world.player.x, CONFIG.groundY - 32, 85, 0.42);
    for (const w of world.wolves) {
      if (w.active) punch(w.x, CONFIG.groundY - 18, 52, 0.28);
    }
    if (world.bear.active) {
      punch(world.bear.x, CONFIG.groundY - 26, 72, 0.34);
    }

    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(darkCanvas, 0, 0, VIEW_W, VIEW_H);
    ctx.imageSmoothingEnabled = false;
    ctx.restore();
  }

  // 2. Additive ('lighter') warm firelight radial glow pools with flicker (visible at dusk, night, and gently in daytime).
  const glowScale = Math.max(0.28, duskAmt * 0.78 + nightAmt * 1.0);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < world.fires.length; i++) {
    const f = world.fires[i];
    const sx = Math.round((f.x - camX) * zoom) + cam.shakeX;
    const sy = Math.round((CONFIG.groundY - 14) * zoom) + cam.shakeY;
    const flick = 1 + Math.sin(t * 12 + i * 1.7) * 0.055 + Math.cos(t * 21 + i * 3) * 0.025;
    const r = Math.round(fireR * zoom * 0.92 * flick);
    if (sx < -r || sx > VIEW_W + r) continue;
    const g = ctx.createRadialGradient(sx, sy, 12, sx, sy, r);
    g.addColorStop(0, `rgba(255, 200, 95, ${0.2 * glowScale})`);
    g.addColorStop(0.32, `rgba(255, 132, 40, ${0.16 * glowScale})`);
    g.addColorStop(0.7, `rgba(220, 74, 24, ${0.09 * glowScale})`);
    g.addColorStop(1, 'rgba(220, 60, 18, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(sx - r, sy - r, r * 2, r * 2);
  }
  if (world.player.torchLeft > 0) {
    const sx = Math.round((world.player.x + world.player.facing * 14 - camX) * zoom) + cam.shakeX;
    const sy = Math.round((CONFIG.groundY - 38) * zoom) + cam.shakeY;
    const flick = 1 + Math.sin(t * 15) * 0.06;
    const r = Math.round(135 * zoom * flick);
    const g = ctx.createRadialGradient(sx, sy, 8, sx, sy, r);
    g.addColorStop(0, `rgba(255, 215, 110, ${0.12 * glowScale})`);
    g.addColorStop(0.45, `rgba(255, 136, 40, ${0.07 * glowScale})`);
    g.addColorStop(1, 'rgba(255, 120, 30, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(sx - r, sy - r, r * 2, r * 2);
  }
  ctx.restore();
}

// Draw emissive eyes and flame cores AFTER darkness so threats gleam unmistakably at night.
export function drawNightEmissives(ctx, world, cam, sprites, getWolfSprite, getBearSprite) {
  const { duskAmt, nightAmt } = skyMood(world);
  const zoom = cam.zoom;
  const camX = Math.round(cam.x);
  const eyeGlow = Math.max(nightAmt, duskAmt * 0.6);

  ctx.save();
  ctx.translate(cam.shakeX, cam.shakeY);
  ctx.scale(zoom, zoom);
  ctx.imageSmoothingEnabled = false;

  // Campfire bright flame cores cut cleanly through darkness.
  const fIdx = Math.floor(world.time * 8) % sprites.flames.length;
  const flameSpr = sprites.flames[fIdx];
  for (const f of world.fires) {
    const sx = Math.round(f.x - camX - flameSpr.w / 2);
    if (sx < -60 || sx > cam.viewWorldW + 60) continue;
    drawSprite(ctx, flameSpr, sx, Math.round(CONFIG.groundY - flameSpr.h - 4), false, 'glow', 0.9);
  }

  // Wolf glowing eyes + subtle eye glare halo.
  if (eyeGlow > 0.15) {
    for (const w of world.wolves) {
      if (!w.active) continue;
      const img = getWolfSprite(w, sprites);
      const sx = Math.round(w.x - camX - img.w / 2);
      if (sx < -80 || sx > cam.viewWorldW + 80) continue;
      const yOff = w.state === 'lunge' ? -6 : 0;
      const sy = Math.round(CONFIG.groundY - img.h + yOff);
      drawSprite(ctx, img, sx, sy, w.facing < 0, 'glow', Math.min(1, eyeGlow + 0.2));
    }
    const b = world.bear;
    if (b.active) {
      const img = getBearSprite(b, sprites);
      const sx = Math.round(b.x - camX - img.w / 2);
      if (sx > -100 && sx < cam.viewWorldW + 100) {
        drawSprite(ctx, img, sx, Math.round(CONFIG.groundY - img.h), b.facing < 0, 'glow', Math.min(1, eyeGlow + 0.2));
      }
    }
  }
  ctx.restore();
}

// Rain streaks, ground/shelter splashes, and drifting mist/fog bands.
export function drawWeather(ctx, world, cam) {
  const { duskAmt, nightAmt } = skyMood(world);
  const rain = world.weather === 'rain';
  const gY = CONFIG.groundScreenY;

  // Low fog bands at dusk, night, or rain.
  const fogStrength = rain ? 0.22 : nightAmt * 0.15 + duskAmt * 0.08;
  if (fogStrength > 0.02) {
    ctx.save();
    for (let i = 0; i < 3; i++) {
      const bandY = gY - 58 - i * 44;
      const fg = ctx.createLinearGradient(0, bandY - 34, 0, bandY + 50);
      const col = rain ? '185, 206, 232' : nightAmt > 0.5 ? '130, 160, 215' : '240, 196, 150';
      fg.addColorStop(0, `rgba(${col}, 0)`);
      fg.addColorStop(0.5, `rgba(${col}, ${fogStrength * (1 - i * 0.22)})`);
      fg.addColorStop(1, `rgba(${col}, 0)`);
      ctx.fillStyle = fg;
      const shift = Math.round(Math.sin(world.time * (0.28 + i * 0.12) + i * 2) * 50);
      ctx.fillRect(shift - 60, bandY - 34, VIEW_W + 120, 84);
    }
    ctx.restore();
  }

  if (!rain) return;

  // Two-layer slanted rain streaks.
  ctx.save();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(198, 224, 255, 0.52)';
  ctx.beginPath();
  for (let i = 0; i < world.raindrops.length; i++) {
    const r = world.raindrops[i];
    const len = i % 3 === 0 ? 22 : 15;
    const rx = Math.round(r.x);
    const ry = Math.round(r.y);
    if (ry > gY + 12) continue;
    ctx.moveTo(rx, ry);
    ctx.lineTo(rx - 6, ry + len);
  }
  ctx.stroke();

  // Crisp pixel rain splashes along the ground (skipping right under shelters!).
  const camX = Math.round(cam.x);
  ctx.fillStyle = 'rgba(210, 234, 255, 0.72)';
  for (let i = 0; i < 26; i++) {
    const phase = (world.time * 4.5 + i * 0.67) % 1;
    const sx = ((i * 157 + Math.floor(world.time * 3) * 31) % (VIEW_W - 40)) + 20;
    const wx = camX + sx / cam.zoom;
    const underShelter = world.shelters.some((s) => Math.abs(s.x - wx) < 42);
    const sy = underShelter ? gY - 118 : gY + (i % 3) * 6;
    const spread = Math.round(phase * 8);
    const lift = Math.round(Math.sin(phase * Math.PI) * 6);
    ctx.globalAlpha = (1 - phase) * 0.78;
    ctx.fillRect(sx - spread - 2, sy - lift, 3, 2);
    ctx.fillRect(sx + spread, sy - lift, 3, 2);
  }
  ctx.restore();
}
