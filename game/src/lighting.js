// Atmosphere, layered lighting & dynamic shadows: banded pixel skies, cratered moon, starfield, forked lightning,
// sun/fire-driven directional contact shadows, ambient occlusion, quantized 4-band firelight cutouts, rim light & weather.
import { CONFIG } from './config.js';
import { smoothNoise1D } from './rng.js';
import { effectiveFireRadius } from './world.js';
import { drawSprite } from './pixelart.js';

const VIEW_W = CONFIG.viewW;
const VIEW_H = CONFIG.viewH;

let darkCanvas = null;
let darkCtx = null;
let moonCanvas = null;

function ensureBuffers() {
  if (!darkCanvas) {
    darkCanvas = document.createElement('canvas');
    darkCanvas.width = VIEW_W / 2;
    darkCanvas.height = VIEW_H / 2;
    darkCtx = darkCanvas.getContext('2d');
    darkCtx.imageSmoothingEnabled = false;
  }
  if (!moonCanvas) {
    // Hand-crafted pixel crescent moon with subtle craters (baked at crisp 2x pixels onto 64x64 offscreen canvas).
    moonCanvas = document.createElement('canvas');
    moonCanvas.width = 64;
    moonCanvas.height = 64;
    const mc = moonCanvas.getContext('2d');
    mc.imageSmoothingEnabled = false;
    const cx = 32;
    const cy = 32;
    for (let y = 4; y < 60; y += 2) {
      for (let x = 4; x < 60; x += 2) {
        const dMain = Math.hypot(x - cx, y - cy);
        const dCut = Math.hypot(x - (cx + 11), y - (cy - 7));
        if (dMain <= 22 && dCut >= 19) {
          // Subtle lunar craters & warm ivory rim
          let col = '#f6f0de';
          if (dMain > 19.5) col = '#fffbe8';
          else if ((x === 22 && y === 36) || (x === 24 && y === 36) || (x === 18 && y === 26) || (x === 28 && y === 44)) {
            col = '#d2d4df';
          } else if (dCut < 21.5) {
            col = '#dce4f2';
          }
          mc.fillStyle = col;
          mc.fillRect(x, y, 2, 2);
        }
      }
    }
  }
}

function lerp(a, b, t) { return a + (b - a) * t; }
function lerpRgbArr(c1, c2, t) {
  return [
    Math.round(lerp(c1[0], c2[0], t)),
    Math.round(lerp(c1[1], c2[1], t)),
    Math.round(lerp(c1[2], c2[2], t)),
  ];
}
function rgbStr(c) { return `rgb(${c[0]},${c[1]},${c[2]})`; }

// Smooth colour-grading weights for day → dramatic twilight dusk → deep night.
export function skyMood(world) {
  const dt = world.dayTime;
  const dayS = CONFIG.daySeconds;
  const duskS = CONFIG.duskSeconds;
  const nightS = CONFIG.nightSeconds;
  let duskAmt = 0;
  let nightAmt = 0;
  if (dt < dayS - 6) {
    duskAmt = 0;
    nightAmt = 0;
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

function blendTripleArr(dayC, duskC, nightC, duskAmt, nightAmt) {
  const dayAmt = Math.max(0, 1 - duskAmt - nightAmt);
  return [
    Math.round(dayC[0] * dayAmt + duskC[0] * duskAmt + nightC[0] * nightAmt),
    Math.round(dayC[1] * dayAmt + duskC[1] * duskAmt + nightC[1] * nightAmt),
    Math.round(dayC[2] * dayAmt + duskC[2] * duskAmt + nightC[2] * nightAmt),
  ];
}

// Banded pixel sky, layered clouds, pixel sun/corona, cratered moon, starfield, forked lightning & twin mountain ridges.
export function drawSkyAndAtmosphere(ctx, world, cam) {
  const { duskAmt, nightAmt } = skyMood(world);
  const rain = world.weather === 'rain';
  const flash = Math.min(1, world.lightningT > 0 ? world.lightningT * 3.8 : 0);

  let topA = blendTripleArr([68, 148, 212], [32, 22, 68], [6, 10, 28], duskAmt, nightAmt);
  let midA = blendTripleArr([144, 198, 232], [176, 68, 62], [14, 24, 54], duskAmt, nightAmt);
  let botA = blendTripleArr([246, 226, 184], [250, 152, 66], [24, 38, 72], duskAmt, nightAmt);
  if (rain) {
    topA = lerpRgbArr([10, 16, 34], [38, 52, 72], 1 - nightAmt);
    midA = lerpRgbArr([18, 28, 52], [68, 84, 104], 1 - nightAmt);
    botA = lerpRgbArr([26, 40, 64], [108, 122, 136], 1 - nightAmt);
  }

  // Crisp stepped pixel sky bands (16 horizontal atmospheric bands for refined pixel-art aesthetic).
  const bands = 16;
  const bandH = Math.ceil(CONFIG.groundScreenY / bands);
  for (let i = 0; i < bands; i++) {
    const f = i / (bands - 1);
    const col = f < 0.56
      ? lerpRgbArr(topA, midA, f / 0.56)
      : lerpRgbArr(midA, botA, (f - 0.56) / 0.44);
    ctx.fillStyle = rgbStr(col);
    ctx.fillRect(0, i * bandH, VIEW_W, bandH + 1);
  }
  ctx.fillStyle = rgbStr(botA);
  ctx.fillRect(0, CONFIG.groundScreenY, VIEW_W, VIEW_H - CONFIG.groundScreenY);

  // Subtle horizon glow band at dusk & sunny day.
  if (!rain && nightAmt < 0.6) {
    const hg = ctx.createLinearGradient(0, CONFIG.groundScreenY - 180, 0, CONFIG.groundScreenY);
    const glowCol = duskAmt > 0.35 ? `rgba(255, 138, 52, ${(0.38 * duskAmt).toFixed(2)})` : 'rgba(255, 236, 178, 0.22)';
    hg.addColorStop(0, 'rgba(255, 180, 90, 0)');
    hg.addColorStop(1, glowCol);
    ctx.fillStyle = hg;
    ctx.fillRect(0, CONFIG.groundScreenY - 180, VIEW_W, 180);
  }

  // Multi-tone crisp pixel clouds with sunlit tops and shaded bellies.
  const cloudVis = rain ? 0.42 : (1 - nightAmt * 0.72) * 0.42;
  if (cloudVis > 0.05) {
    const drift = (world.time * (rain ? 9 : 4.5) + cam.x * 0.08) % 720;
    const topC = rain
      ? (nightAmt > 0.5 ? `rgba(54, 70, 98, ${cloudVis})` : `rgba(148, 164, 182, ${cloudVis})`)
      : duskAmt > 0.35
        ? `rgba(255, 198, 132, ${cloudVis + 0.14})`
        : `rgba(255, 252, 242, ${cloudVis + 0.12})`;
    const botC = rain
      ? (nightAmt > 0.5 ? `rgba(24, 34, 56, ${cloudVis})` : `rgba(88, 102, 122, ${cloudVis})`)
      : duskAmt > 0.35
        ? `rgba(142, 62, 74, ${cloudVis})`
        : `rgba(176, 206, 228, ${cloudVis * 0.85})`;
    for (let i = 0; i < 7; i++) {
      const cx = Math.round(((i * 214 - drift) % (VIEW_W + 280) + VIEW_W + 280) % (VIEW_W + 280) - 140);
      const cy = 84 + (i % 3) * 42 + (i % 2) * 14;
      const cw = 92 + (i % 3) * 42;
      ctx.fillStyle = botC;
      ctx.fillRect(cx + 4, cy + 10, cw - 8, 10);
      ctx.fillRect(cx, cy + 4, cw, 10);
      ctx.fillStyle = topC;
      ctx.fillRect(cx + 6, cy + 2, cw - 12, 8);
      ctx.fillRect(cx + 18, cy - 6, cw - 36, 8);
      ctx.fillRect(cx + 30, cy - 12, Math.max(16, cw - 68), 6);
    }
  }

  // Stars & cratered crescent moon at dusk and night.
  const starVis = Math.max(nightAmt, duskAmt * 0.62);
  if (starVis > 0.05) {
    ensureBuffers();
    ctx.save();
    // Delicate diagonal Milky Way star-dust shimmer on clear nights
    if (!rain && nightAmt > 0.35) {
      for (let i = 0; i < 36; i++) {
        const mx = 140 + ((i * 37) % 980);
        const my = 76 + ((i * 23 + Math.floor(mx * 0.14)) % 190);
        ctx.fillStyle = `rgba(175, 205, 255, ${(0.18 * nightAmt).toFixed(2)})`;
        ctx.fillRect(mx, my, 2, 2);
      }
    }
    for (let i = 0; i < 78; i++) {
      const sx = ((i * 197 + 43) % (VIEW_W - 24)) + 12;
      const sy = ((i * 89 + 29) % 276) + 64;
      const twinkle = 0.5 + 0.5 * Math.sin(world.time * (1.7 + (i % 5) * 0.55) + i * 1.9);
      ctx.globalAlpha = starVis * twinkle * (rain ? 0.45 : 0.94);
      ctx.fillStyle = i % 5 === 0 ? '#ffe0a8' : i % 7 === 0 ? '#c4e0ff' : '#eef5ff';
      if (i % 11 === 0 && !rain) {
        // Crisp 4-point pixel sparkle star
        ctx.fillRect(sx - 2, sy, 6, 2);
        ctx.fillRect(sx, sy - 2, 2, 6);
      } else {
        const sz = i % 6 === 0 ? 4 : 2;
        ctx.fillRect(sx, sy, sz, sz);
      }
    }

    // Crescent moon in unobstructed sky pocket (clear of title card, banner, Game Over card AND radar!).
    const mx = 978;
    const my = 144;
    ctx.globalAlpha = 1;
    const rings = [
      [82, `rgba(180, 212, 255, ${(0.06 * starVis).toFixed(3)})`],
      [56, `rgba(202, 224, 255, ${(0.10 * starVis).toFixed(3)})`],
      [38, `rgba(224, 238, 255, ${(0.14 * starVis).toFixed(3)})`],
    ];
    for (const [r, col] of rings) {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(mx, my, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = starVis * (rain ? 0.88 : 1);
    ctx.drawImage(moonCanvas, mx - 32, my - 32);
    ctx.restore();
  }

  // Pixel sun with stepped corona rings by day and golden-crimson sunset dusk.
  const t = world.dayTime / CONFIG.dayLength;
  if (nightAmt < 0.8 && !rain) {
    const sunAlpha = Math.max(0, 1 - nightAmt * 1.25);
    const sx = Math.round(180 + t * 920);
    const sy = Math.round(duskAmt > 0.25 ? 204 + duskAmt * 150 : 124 + Math.sin(t * Math.PI) * 44);
    ctx.save();
    ctx.globalAlpha = sunAlpha;
    const sunRings = duskAmt > 0.35
      ? [[118, 'rgba(255, 118, 44, 0.14)'], [76, 'rgba(255, 152, 58, 0.22)'], [46, 'rgba(255, 198, 92, 0.32)']]
      : [[112, 'rgba(255, 228, 128, 0.14)'], [72, 'rgba(255, 238, 154, 0.22)'], [44, 'rgba(255, 246, 188, 0.30)']];
    for (const [r, col] of sunRings) {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();
    }
    // Crisp stepped pixel sun disc
    ctx.fillStyle = duskAmt > 0.35 ? '#ff9436' : '#ffe066';
    ctx.fillRect(sx - 24, sy - 18, 48, 36);
    ctx.fillRect(sx - 18, sy - 24, 36, 48);
    ctx.fillStyle = duskAmt > 0.35 ? '#ffc966' : '#fff2a8';
    ctx.fillRect(sx - 16, sy - 16, 32, 32);
    ctx.fillStyle = '#fffce0';
    ctx.fillRect(sx - 10, sy - 10, 20, 20);
    ctx.restore();
  }

  // Forked pixel lightning bolt during stormy nights (strikes cleanly in open storm sky)!
  if (flash > 0.06) {
    ctx.save();
    ctx.fillStyle = `rgba(204, 226, 255, ${(flash * 0.22).toFixed(3)})`;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    if (flash > 0.28) {
      const bx = 352 + ((Math.floor(world.time * 3) * 193) % 120);
      const pts = [
        [bx, 62], [bx - 24, 134], [bx + 10, 188], [bx - 26, 274], [bx + 6, 348], [bx - 10, 412],
      ];
      // Outer blue-white electric halo
      ctx.strokeStyle = `rgba(154, 206, 255, ${(Math.min(1, flash) * 0.55).toFixed(2)})`;
      ctx.lineWidth = 10;
      ctx.beginPath();
      pts.forEach(([px, py], idx) => (idx === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
      ctx.stroke();
      // Crisp bright white-core bolt + two forked branches
      ctx.strokeStyle = `rgba(248, 252, 255, ${Math.min(1, flash * 1.15).toFixed(2)})`;
      ctx.lineWidth = 4;
      ctx.beginPath();
      pts.forEach(([px, py], idx) => (idx === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
      ctx.moveTo(pts[1][0], pts[1][1]);
      ctx.lineTo(pts[1][0] + 42, pts[1][1] + 58);
      ctx.lineTo(pts[1][0] + 64, pts[1][1] + 92);
      ctx.moveTo(pts[2][0], pts[2][1]);
      ctx.lineTo(pts[2][0] - 46, pts[2][1] + 48);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Twin layered distant mountain ridges (0.07x far ridge + 0.14x closer jagged ridge) for rich depth!
  const farRidgeCol = rgbStr(blendTripleArr([118, 152, 174], [94, 52, 76], [14, 22, 44], duskAmt, nightAmt));
  const farOff = -Math.round((cam.x * 0.07) % 640);
  ctx.fillStyle = farRidgeCol;
  ctx.beginPath();
  ctx.moveTo(0, CONFIG.groundScreenY);
  for (let x = farOff - 640; x <= VIEW_W + 640; x += 160) {
    const h = 196 + ((Math.abs(x - farOff) * 37) % 76);
    ctx.lineTo(x, CONFIG.groundScreenY - h);
    ctx.lineTo(x + 76, CONFIG.groundScreenY - h + 46);
  }
  ctx.lineTo(VIEW_W, CONFIG.groundScreenY);
  ctx.closePath();
  ctx.fill();

  const nearRidgeCol = rgbStr(blendTripleArr([78, 108, 126], [68, 38, 58], [10, 16, 34], duskAmt, nightAmt));
  const nearOff = -Math.round((cam.x * 0.14) % 480);
  ctx.fillStyle = nearRidgeCol;
  ctx.beginPath();
  ctx.moveTo(0, CONFIG.groundScreenY);
  for (let x = nearOff - 480; x <= VIEW_W + 480; x += 120) {
    const h = 148 + ((Math.abs(x - nearOff) * 29) % 86);
    ctx.lineTo(x, CONFIG.groundScreenY - h);
    ctx.lineTo(x + 58, CONFIG.groundScreenY - h + 32);
  }
  ctx.lineTo(VIEW_W, CONFIG.groundScreenY);
  ctx.closePath();
  ctx.fill();
}

// Crisp ambient occlusion grounding band tucked under tree trunks, boulders, walls, bushes & shelters.
export function drawAmbientOcclusion(ctx, cx, w, h = 5, alpha = 0.42) {
  const rx = Math.round(w / 2);
  const ry = Math.round(h / 2);
  const x = Math.round(cx);
  const y = Math.round(CONFIG.groundY + 2);
  ctx.fillStyle = `rgba(12, 8, 12, ${(alpha * 0.55).toFixed(2)})`;
  ctx.fillRect(x - rx - 2, y - ry + 1, w + 4, Math.max(2, h - 1));
  ctx.fillStyle = `rgba(10, 6, 12, ${alpha.toFixed(2)})`;
  ctx.fillRect(x - rx + 3, y - ry, Math.max(4, w - 6), h);
}

// Compute active campfire intensity (0 when out, smoothly scales with fuel %).
export function fireFuelFactor(fire) {
  const fuel = fire.fuel ?? CONFIG.fireMaxFuel;
  if (fuel <= 0) return 0;
  return Math.max(0.45, Math.min(1, 0.35 + (fuel / CONFIG.fireMaxFuel) * 0.72));
}

// Dynamic directional contact shadow that stretches/rotates with the sun by day/dusk
// AND points cleanly away from the nearest lit campfire at night!
export function drawDynamicShadow(ctx, world, spr, wx, groundY, flip = false, camX = 0) {
  if (!spr || !spr.shadow) return;
  const { duskAmt, nightAmt } = skyMood(world);
  let skew = 0;
  let scaleY = 0.24;
  let alpha = 0.24;

  if (nightAmt > 0.45) {
    // Find nearest lit campfire (or held torch) — shadow projects AWAY from the flame!
    let bestDist = 1e9;
    let lx = null;
    for (const f of world.fires) {
      if ((f.fuel ?? CONFIG.fireMaxFuel) <= 0) continue;
      const d = Math.abs(f.x - wx);
      if (d < bestDist) { bestDist = d; lx = f.x; }
    }
    if (lx === null && world.player.torchLeft > 0 && Math.abs(world.player.x - wx) > 6) {
      lx = world.player.x;
      bestDist = Math.abs(world.player.x - wx);
    }
    if (lx === null || bestDist > 260) return;
    const dir = wx >= lx ? 1 : -1;
    const reach = Math.min(1.25, 0.36 + (bestDist / 180) * 0.90);
    skew = dir * reach;
    scaleY = 0.24;
    alpha = Math.max(0.14, (1 - bestDist / 260) * 0.42);
  } else {
    // Daytime & Dusk: sun moves left → right across the sky, casting long warm shadows away from the sun!
    const sunFrac = Math.min(1, world.dayTime / (CONFIG.daySeconds + CONFIG.duskSeconds));
    skew = (0.5 - sunFrac) * 1.55;
    if (duskAmt > 0.2) skew = -0.82 - duskAmt * 0.48;
    scaleY = 0.22 + Math.abs(skew) * 0.05;
    alpha = world.weather === 'rain' ? 0.16 : 0.32 + duskAmt * 0.10;
  }

  const sx = Math.round(wx - camX);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(sx, Math.round(groundY + 2));
  ctx.transform(flip ? -1 : 1, 0, skew, scaleY, 0, 0);
  ctx.drawImage(spr.shadow, -Math.round(spr.w / 2), -spr.h);
  ctx.restore();
}

// Compute warm directional fire/torch rim-light strength & side for a sprite at world X.
export function computeFireRim(world, wx) {
  const { duskAmt, nightAmt } = skyMood(world);
  const strengthBase = Math.max(nightAmt, duskAmt * 0.78, 0.24);
  let bestScore = 0;
  let lightX = wx;

  for (const f of world.fires) {
    const ff = fireFuelFactor(f);
    if (ff <= 0) continue;
    const d = Math.abs(f.x - wx);
    const maxR = 300 * ff;
    if (d < maxR) {
      const score = (1 - d / maxR) * ff;
      if (score > bestScore) { bestScore = score; lightX = f.x; }
    }
  }
  if (world.player.torchLeft > 0) {
    const d = Math.abs(world.player.x - wx);
    if (d > 6 && d < 200) {
      const score = (1 - d / 200) * 0.82;
      if (score > bestScore) { bestScore = score; lightX = world.player.x; }
    }
  }
  if (bestScore <= 0.05) return null;
  const alpha = Math.min(0.88, bestScore * bestScore * 0.96 * strengthBase + 0.18 * bestScore * nightAmt);
  if (alpha < 0.08) return null;
  return { lightOnLeft: lightX < wx, alpha };
}

export function drawRimLight(ctx, spr, x, y, flip, rim) {
  if (!rim) return;
  const wantLocalLeft = flip ? !rim.lightOnLeft : rim.lightOnLeft;
  const layer = wantLocalLeft ? 'rimL' : 'rimR';
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  drawSprite(ctx, spr, x, y, flip, layer, rim.alpha);
  ctx.restore();
}

// Quantized 4-band pixel-art light cutouts on offscreen darkness canvas + warm flickering additive firelight pools.
export function drawDarknessAndFirelight(ctx, world, cam) {
  ensureBuffers();
  const { duskAmt, nightAmt } = skyMood(world);
  const rain = world.weather === 'rain';
  const flash = Math.min(1, world.lightningT > 0 ? world.lightningT * 3.8 : 0);
  const zoom = cam.zoom;
  const camX = Math.round(cam.x);
  const fireR = effectiveFireRadius(world);
  const t = world.time;

  let darkAlpha = nightAmt * (rain ? 0.68 : 0.62) + duskAmt * 0.24;
  if (flash > 0.05) darkAlpha = Math.max(0.12, darkAlpha - flash * 0.44);

  if (darkAlpha > 0.02) {
    const dw = darkCanvas.width;
    const dh = darkCanvas.height;
    darkCtx.globalCompositeOperation = 'source-over';
    darkCtx.clearRect(0, 0, dw, dh);
    darkCtx.fillStyle = duskAmt > nightAmt
      ? `rgba(26, 14, 42, ${darkAlpha.toFixed(3)})`
      : `rgba(6, 10, 28, ${darkAlpha.toFixed(3)})`;
    darkCtx.fillRect(0, 0, dw, dh);

    // Punch crisp 5-band quantized light holes (smooth yet distinctively pixel-art banded!).
    darkCtx.globalCompositeOperation = 'destination-out';
    const punchBanded = (wx, wy, worldRadius, peak = 1) => {
      const bx = Math.round(((wx - camX) * zoom + cam.shakeX) * 0.5);
      const by = Math.round((wy * zoom + cam.shakeY) * 0.5);
      const br = Math.round(worldRadius * zoom * 0.5);
      if (bx < -br || bx > dw + br) return;
      const bands = [
        [1.00, peak * 0.18],
        [0.84, peak * 0.34],
        [0.66, peak * 0.54],
        [0.48, peak * 0.78],
        [0.32, peak * 0.96],
      ];
      for (const [frac, a] of bands) {
        darkCtx.fillStyle = `rgba(0,0,0,${Math.min(1, a).toFixed(3)})`;
        darkCtx.beginPath();
        darkCtx.arc(bx, by, Math.max(4, Math.round(br * frac)), 0, Math.PI * 2);
        darkCtx.fill();
      }
    };

    for (let i = 0; i < world.fires.length; i++) {
      const f = world.fires[i];
      const ff = fireFuelFactor(f);
      if (ff <= 0) continue;
      const flick = 1 + smoothNoise1D(t * 7.5 + i * 5.1, 41) * 0.065;
      punchBanded(f.x, CONFIG.groundY - 16, fireR * 1.15 * ff * flick, 0.98);
    }
    // Warm shelter hanging lantern soft light pool!
    for (let i = 0; i < world.shelters.length; i++) {
      const s = world.shelters[i];
      const flick = 1 + smoothNoise1D(t * 5.2 + i * 3.7, 73) * 0.04;
      punchBanded(s.x + 12, CONFIG.groundY - 48, 56 * flick, 0.52);
    }
    if (world.player.torchLeft > 0) {
      const flick = 1 + smoothNoise1D(t * 9.5, 97) * 0.06;
      punchBanded(world.player.x + world.player.facing * 18, CONFIG.groundY - 36, 138 * flick, 0.85);
    }
    // Moonlit silhouette readability cutouts on hero and active threats
    punchBanded(world.player.x, CONFIG.groundY - 32, 86, 0.44);
    for (const w of world.wolves) {
      if (w.active) punchBanded(w.x, CONFIG.groundY - 18, 56, 0.30);
    }
    if (world.bear.active) {
      punchBanded(world.bear.x, CONFIG.groundY - 28, 78, 0.36);
    }

    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(darkCanvas, 0, 0, VIEW_W, VIEW_H);
    ctx.restore();
  }

  // Warm additive ('lighter') multi-band flickering firelight pools (calibrated so hero stays rich & never washed out!).
  const glowScale = Math.max(0.28, duskAmt * 0.78 + nightAmt * 0.92);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const drawWarmBands = (sx, sy, r, scale) => {
    if (sx < -r || sx > VIEW_W + r) return;
    const rings = [
      [1.00, `rgba(215, 72, 20, ${(0.06 * scale).toFixed(3)})`],
      [0.68, `rgba(255, 124, 34, ${(0.085 * scale).toFixed(3)})`],
      [0.42, `rgba(255, 174, 58, ${(0.105 * scale).toFixed(3)})`],
      [0.20, `rgba(255, 220, 118, ${(0.11 * scale).toFixed(3)})`],
    ];
    for (const [frac, col] of rings) {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(sx, sy, Math.max(6, Math.round(r * frac)), 0, Math.PI * 2);
      ctx.fill();
    }
  };

  for (let i = 0; i < world.fires.length; i++) {
    const f = world.fires[i];
    const ff = fireFuelFactor(f);
    if (ff <= 0) continue;
    const sx = Math.round((f.x - camX) * zoom) + cam.shakeX;
    const sy = Math.round((CONFIG.groundY - 14) * zoom) + cam.shakeY;
    const flick = 1 + smoothNoise1D(t * 8.2 + i * 4.3, 19) * 0.075;
    drawWarmBands(sx, sy, Math.round(fireR * zoom * 0.86 * ff * flick), glowScale * ff);
    // Warm elliptical firelight splash hugging the ground hearth & nearby boots!
    ctx.fillStyle = `rgba(255, 152, 48, ${(0.18 * glowScale * ff).toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(sx, CONFIG.groundScreenY + 4, Math.round(160 * ff), 16, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let i = 0; i < world.shelters.length; i++) {
    const s = world.shelters[i];
    const sx = Math.round((s.x + 12 - camX) * zoom) + cam.shakeX;
    const sy = Math.round((CONFIG.groundY - 48) * zoom) + cam.shakeY;
    drawWarmBands(sx, sy, 56, glowScale * 0.36);
  }
  if (world.player.torchLeft > 0) {
    const sx = Math.round((world.player.x + world.player.facing * 18 - camX) * zoom) + cam.shakeX;
    const sy = Math.round((CONFIG.groundY - 36) * zoom) + cam.shakeY;
    const flick = 1 + smoothNoise1D(t * 10, 53) * 0.06;
    drawWarmBands(sx, sy, Math.round(108 * zoom * flick), glowScale * 0.50);
  }
  ctx.restore();
}

// Draw emissive eyes, shelter lanterns, held torch flames & campfire flame cores AFTER darkness.
export function drawNightEmissives(ctx, world, cam, sprites, getWolfSprite, getBearSprite) {
  const { duskAmt, nightAmt } = skyMood(world);
  const zoom = cam.zoom;
  const camX = Math.round(cam.x);
  const eyeGlow = Math.max(nightAmt, duskAmt * 0.72);

  ctx.save();
  ctx.translate(cam.shakeX, cam.shakeY);
  ctx.scale(zoom, zoom);
  ctx.imageSmoothingEnabled = false;

  // Campfire bright flame cores
  for (let i = 0; i < world.fires.length; i++) {
    const f = world.fires[i];
    const fuel = f.fuel ?? CONFIG.fireMaxFuel;
    if (fuel <= 0) continue;
    const low = fuel < 28;
    const arr = low ? sprites.flamesLow : sprites.flames;
    const flameSpr = arr[(Math.floor(world.time * 10) + i) % arr.length];
    const sx = Math.round(f.x - camX - flameSpr.w / 2);
    if (sx < -60 || sx > cam.viewWorldW + 60) continue;
    drawSprite(ctx, flameSpr, sx, Math.round(CONFIG.groundY - flameSpr.h - (low ? 4 : 6)), false, 'glow', 0.94);
  }

  // Shelter hanging lantern glow
  for (const s of world.shelters) {
    const sx = Math.round(s.x - camX - sprites.shelter.w / 2);
    if (sx < -100 || sx > cam.viewWorldW + 100) continue;
    drawSprite(ctx, sprites.shelter, sx, Math.round(CONFIG.groundY - sprites.shelter.h + 2), false, 'glow', Math.max(0.45, eyeGlow));
  }

  // Glowing wolf & bear eyes cut fiercely through dusk/night darkness!
  if (eyeGlow > 0.12) {
    for (const w of world.wolves) {
      if (!w.active) continue;
      const img = getWolfSprite(w, sprites);
      const sx = Math.round(w.x - camX - img.w / 2);
      if (sx < -90 || sx > cam.viewWorldW + 90) continue;
      const yOff = w.state === 'lunge' ? -6 : 0;
      const sy = Math.round(CONFIG.groundY - img.h + 2 + yOff);
      drawSprite(ctx, img, sx, sy, w.facing < 0, 'glow', Math.min(1, eyeGlow + 0.25));
    }
    const b = world.bear;
    if (b.active) {
      const img = getBearSprite(b, sprites);
      const sx = Math.round(b.x - camX - img.w / 2);
      if (sx > -120 && sx < cam.viewWorldW + 120) {
        drawSprite(ctx, img, sx, Math.round(CONFIG.groundY - img.h + 2), b.facing < 0, 'glow', Math.min(1, eyeGlow + 0.25));
      }
    }
  }
  ctx.restore();
}

// Layered mist/fog bands, two-layer slanted rain streaks, and ground + shelter roof splashes.
export function drawWeather(ctx, world, cam) {
  const { duskAmt, nightAmt } = skyMood(world);
  const rain = world.weather === 'rain';
  const gY = CONFIG.groundScreenY;

  // Low atmospheric fog bands (stronger on rainy nights, dusk & Game Over aftermath).
  const fogStrength = world.fogBoost
    ? world.fogBoost
    : rain
      ? 0.24
      : nightAmt * 0.16 + duskAmt * 0.09;
  if (fogStrength > 0.02) {
    ctx.save();
    for (let i = 0; i < 3; i++) {
      const bandY = gY - 52 - i * 48;
      const fg = ctx.createLinearGradient(0, bandY - 38, 0, bandY + 54);
      const col = rain ? '185, 208, 236' : nightAmt > 0.5 ? '132, 166, 224' : '246, 198, 148';
      fg.addColorStop(0, `rgba(${col}, 0)`);
      fg.addColorStop(0.5, `rgba(${col}, ${(fogStrength * (1 - i * 0.22)).toFixed(3)})`);
      fg.addColorStop(1, `rgba(${col}, 0)`);
      ctx.fillStyle = fg;
      const shift = Math.round(Math.sin(world.time * (0.28 + i * 0.12) + i * 2) * 56);
      ctx.fillRect(shift - 64, bandY - 38, VIEW_W + 128, 92);
    }
    ctx.restore();
  }

  if (!rain) return;

  // Background softer rain layer + foreground crisp slanted rain streaks.
  ctx.save();
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(176, 208, 245, 0.34)';
  ctx.beginPath();
  for (let i = 0; i < world.raindrops.length; i += 2) {
    const r = world.raindrops[i];
    const rx = Math.round(r.x);
    const ry = Math.round(r.y);
    if (ry > gY + 10) continue;
    ctx.moveTo(rx, ry);
    ctx.lineTo(rx - 4, ry + 13);
  }
  ctx.stroke();

  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(208, 232, 255, 0.58)';
  ctx.beginPath();
  for (let i = 1; i < world.raindrops.length; i += 2) {
    const r = world.raindrops[i];
    const len = i % 3 === 0 ? 24 : 16;
    const rx = Math.round(r.x);
    const ry = Math.round(r.y);
    if (ry > gY + 12) continue;
    ctx.moveTo(rx, ry);
    ctx.lineTo(rx - 6, ry + len);
  }
  ctx.stroke();

  // Crisp pixel rain splashes along the ground (bouncing cleanly off shelter roofs!).
  const camX = Math.round(cam.x);
  ctx.fillStyle = 'rgba(220, 240, 255, 0.78)';
  for (let i = 0; i < 32; i++) {
    const phase = (world.time * 4.6 + i * 0.61) % 1;
    const sx = ((i * 157 + Math.floor(world.time * 3) * 31) % (VIEW_W - 40)) + 20;
    const wx = camX + sx / cam.zoom;
    const underShelter = world.shelters.some((s) => Math.abs(s.x - wx) < 42);
    const sy = underShelter ? gY - 144 : gY + (i % 3) * 6;
    const spread = Math.round(phase * 9);
    const lift = Math.round(Math.sin(phase * Math.PI) * 6);
    ctx.globalAlpha = (1 - phase) * 0.82;
    ctx.fillRect(sx - spread - 2, sy - lift, 3, 2);
    ctx.fillRect(sx + spread, sy - lift, 3, 2);
  }
  ctx.restore();
}
