// Layered autumn woodland environment: offscreen baked parallax strips, sunbeams, swaying grass/wildflowers,
// mossy stumps, pebbles, rain puddles with campfire reflections & ripples, falling leaves and fireflies.
import { CONFIG } from './config.js';
import { mulberry32 } from './rng.js';
import { drawSprite } from './pixelart.js';
import { isVisibleX } from './camera.js';
import { skyMood } from './lighting.js';

const GROUND = CONFIG.groundY;

let farStrip = null;
let nearStrip = null;
let groundStrip = null;

function makeOffscreen(w, h) {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const cx = cv.getContext('2d');
  cx.imageSmoothingEnabled = false;
  return [cv, cx];
}

// Pre-bake tiled parallax forest layers and detailed ground floor once at boot (zero per-frame allocations).
export function initEnvironment(props) {
  const drawWrapped = (cx, img, x, y, w, h, stripW) => {
    cx.drawImage(img, Math.round(x), Math.round(y), Math.round(w), Math.round(h));
    if (x < 0) cx.drawImage(img, Math.round(x + stripW), Math.round(y), Math.round(w), Math.round(h));
    if (x + w > stripW) cx.drawImage(img, Math.round(x - stripW), Math.round(y), Math.round(w), Math.round(h));
  };

  // Far misty pine treeline (960x144 world units, wrapped seamlessly).
  const [fc, fctx] = makeOffscreen(960, 144);
  farStrip = fc;
  for (let i = 0; i < 20; i++) {
    const x = i * 48 + ((i * 19) % 14) - 6;
    const spr = props.pines[i % props.pines.length];
    const h = 84 + ((i * 23) % 44);
    const w = Math.round((spr.w / spr.h) * h);
    drawWrapped(fctx, spr.img, x, 144 - h, w, h, 960);
  }
  fctx.globalCompositeOperation = 'source-atop';
  fctx.fillStyle = 'rgba(26, 44, 70, 0.62)';
  fctx.fillRect(0, 0, 960, 144);
  fctx.globalCompositeOperation = 'source-over';

  // Near autumn woodland: staggered deep pines, warm golden oaks & mossy base boulders.
  const [nc, nctx] = makeOffscreen(960, 156);
  nearStrip = nc;
  for (let i = 0; i < 14; i++) {
    const x = i * 68 + ((i * 29) % 18) - 8;
    const isOak = i % 3 === 1;
    const spr = isOak
      ? props.oaks[i % props.oaks.length]
      : props.pines[(i * 3) % props.pines.length];
    const scale = isOak ? 0.88 : 0.94;
    const w = Math.round(spr.w * scale);
    const h = Math.round(spr.h * scale);
    drawWrapped(nctx, spr.img, x - 10, 156 - h, w, h, 960);
  }
  // Base woodland brush & boulders along the near treeline floor
  for (let i = 0; i < 12; i++) {
    const x = i * 80 + 18;
    const spr = i % 2 === 0 ? props.bush : props.rocks[i % props.rocks.length];
    drawWrapped(nctx, spr.img, x, 156 - spr.h + 2, spr.w, spr.h, 960);
  }
  nctx.globalCompositeOperation = 'source-atop';
  nctx.fillStyle = 'rgba(18, 28, 32, 0.42)';
  nctx.fillRect(0, 0, 960, 156);
  nctx.globalCompositeOperation = 'source-over';

  // Detailed ground floor strip (640x96 world px = 20 crisp 32x32 tiles).
  const [gc, gctx] = makeOffscreen(640, 96);
  groundStrip = gc;
  const tops = props.groundTop;
  const subs = props.groundSub;
  for (let i = 0; i < 20; i++) {
    const x = i * 32;
    // Mix grass, lush moss, and subtle footpath patches
    const ti = (i === 9 || i === 10 || i === 11) ? 3 : (i % 5 === 2 ? 2 : (i * 7) % 2);
    gctx.drawImage(tops[ti].img, x, 0);
    gctx.drawImage(subs[i % subs.length].img, x, 32);
    gctx.drawImage(subs[(i + 1) % subs.length].img, x, 64);
  }
  // Crisp top turf rim shadow so ground plane cleanly separates from feet & objects.
  gctx.fillStyle = 'rgba(20, 12, 10, 0.48)';
  gctx.fillRect(0, 0, 640, 1);
  // Subtle horizontal earth depth shading toward bottom dock
  const soilG = gctx.createLinearGradient(0, 16, 0, 96);
  soilG.addColorStop(0, 'rgba(16, 10, 8, 0)');
  soilG.addColorStop(1, 'rgba(14, 9, 8, 0.48)');
  gctx.fillStyle = soilG;
  gctx.fillRect(0, 16, 640, 80);
}

// Deterministic world-space micro-environment props (swaying grass tufts, wildflowers, stumps, pebbles, rain puddles).
export function createWorldDetails(seed) {
  const rng = mulberry32(seed * 97 + 13);
  const tufts = [];
  for (let x = 24; x < CONFIG.worldWidth - 24; x += 22 + Math.floor(rng() * 18)) {
    tufts.push({
      x,
      variant: rng() < 0.5 ? 0 : 1,
      phase: rng() * Math.PI * 2,
      yOff: rng() < 0.35 ? 1 : 0,
    });
  }
  const flowers = [];
  for (let x = 40; x < CONFIG.worldWidth - 40; x += 58 + Math.floor(rng() * 54)) {
    flowers.push({
      x,
      kind: Math.floor(rng() * 3),
      phase: rng() * Math.PI * 2,
    });
  }
  const decals = [];
  for (let x = 70; x < CONFIG.worldWidth - 70; x += 95 + Math.floor(rng() * 85)) {
    decals.push({
      x,
      kind: rng() < 0.34 ? 'stump' : 'pebbles',
    });
  }
  const puddles = [];
  for (let x = 86; x < CONFIG.worldWidth - 86; x += 82 + Math.floor(rng() * 58)) {
    puddles.push({
      x,
      w: 28 + Math.floor(rng() * 18),
      phase: rng() * Math.PI * 2,
    });
  }
  return { tufts, flowers, decals, puddles };
}

// Draw far & near parallax treelines + atmospheric diagonal sunbeams filtering through clear day/dusk woods.
export function drawParallaxLayers(ctx, world, cam) {
  const camX = Math.round(cam.x);
  const vw = cam.viewWorldW;
  const { duskAmt, nightAmt } = skyMood(world);

  // Far misty treeline (0.20x parallax)
  const farOff = -Math.round((camX * 0.20) % 960);
  ctx.globalAlpha = nightAmt > 0.5 ? 0.54 : duskAmt > 0.3 ? 0.84 : 0.90;
  for (let x = farOff - 960; x < vw + 960; x += 960) {
    ctx.drawImage(farStrip, Math.round(x), GROUND - 138);
  }

  // Diagonal golden sunbeam shafts filtering between far & near trees (clear day/dusk only).
  if (world.weather !== 'rain' && nightAmt < 0.35) {
    const beamAlpha = (1 - nightAmt * 2.8) * (duskAmt > 0.3 ? 0.085 : 0.065);
    if (beamAlpha > 0.005) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = duskAmt > 0.35
        ? `rgba(255, 178, 86, ${beamAlpha})`
        : `rgba(255, 244, 194, ${beamAlpha})`;
      const beamOff = -Math.round((camX * 0.32) % 320);
      for (let bx = beamOff - 160; bx < vw + 240; bx += 160) {
        ctx.beginPath();
        ctx.moveTo(bx + 60, 0);
        ctx.lineTo(bx + 106, 0);
        ctx.lineTo(bx + 20, GROUND);
        ctx.lineTo(bx - 30, GROUND);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
  }

  // Near detailed woodland treeline (0.45x parallax)
  const nearOff = -Math.round((camX * 0.45) % 960);
  ctx.globalAlpha = nightAmt > 0.5 ? 0.78 : 1;
  for (let x = nearOff - 960; x < vw + 960; x += 960) {
    ctx.drawImage(nearStrip, Math.round(x), GROUND - 152);
  }
  ctx.globalAlpha = 1;
}

// Draw tiled ground strip, worn dirt patches near campfires, mossy stumps, pebbles, rain puddles, swaying tufts & flowers.
export function drawGroundAndDecals(ctx, world, cam, spr) {
  const camX = Math.round(cam.x);
  const vw = cam.viewWorldW;
  const details = world.details;
  const raining = world.weather === 'rain';
  const t = world.time;

  // 1. Base tiled ground floor
  const gOff = -Math.round(camX % 640);
  for (let x = gOff - 640; x < vw + 640; x += 640) {
    ctx.drawImage(groundStrip, Math.round(x), GROUND);
  }

  // 2. Warm compacted campfire earth hearth patch beneath each campfire
  for (const f of world.fires) {
    if (!isVisibleX(cam, f.x, 70)) continue;
    const fx = Math.round(f.x - camX);
    ctx.fillStyle = '#5a3a24';
    ctx.fillRect(fx - 34, GROUND + 1, 68, 4);
    ctx.fillStyle = '#3b2418';
    ctx.fillRect(fx - 26, GROUND + 2, 52, 3);
  }

  if (!details) return;

  // 3. Stumps & pebble clusters anchored along the turf
  for (const d of details.decals) {
    if (!isVisibleX(cam, d.x, 40)) continue;
    // Skip right on top of a campfire
    if (world.fires.some((f) => Math.abs(f.x - d.x) < 34)) continue;
    const dx = Math.round(d.x - camX);
    if (d.kind === 'stump') {
      drawSprite(ctx, spr.stump, dx - Math.round(spr.stump.w / 2), GROUND - spr.stump.h + 3);
    } else {
      drawSprite(ctx, spr.pebbles, dx - Math.round(spr.pebbles.w / 2), GROUND - 2);
    }
  }

  // 4. Shimmering rain puddles with campfire reflections & concentric pixel ripples (during rain!)
  if (raining) {
    const { nightAmt } = skyMood(world);
    for (const pd of details.puddles) {
      if (!isVisibleX(cam, pd.x, 60)) continue;
      // Stay dry under shelters!
      if (world.shelters.some((s) => Math.abs(s.x - pd.x) < 42)) continue;
      const px = Math.round(pd.x - camX - pd.w / 2);
      // Dark wet rim + sky-tinted reflective surface
      ctx.fillStyle = 'rgba(18, 24, 42, 0.72)';
      ctx.fillRect(px - 1, GROUND + 1, pd.w + 2, 4);
      ctx.fillStyle = nightAmt > 0.5 ? 'rgba(64, 94, 146, 0.68)' : 'rgba(128, 168, 206, 0.68)';
      ctx.fillRect(px, GROUND + 2, pd.w, 2);

      // Warm golden reflection shimmer if a lit campfire is nearby!
      for (const f of world.fires) {
        if ((f.fuel ?? 100) <= 0) continue;
        const dist = Math.abs(f.x - pd.x);
        if (dist < 180) {
          const glow = Math.max(0.2, 1 - dist / 180) * (0.65 + 0.35 * Math.sin(t * 10 + pd.phase));
          ctx.fillStyle = `rgba(255, 168, 62, ${(glow * 0.65).toFixed(2)})`;
          const rw = Math.max(4, Math.round(pd.w * 0.55));
          ctx.fillRect(px + Math.round((pd.w - rw) / 2), GROUND + 2, rw, 2);
        }
      }

      // Animated pixel raindrop ripple expanding across the puddle
      const rip = (t * 2.4 + pd.phase) % 1;
      const rx = Math.round(px + pd.w * 0.5);
      const rad = Math.round(rip * (pd.w * 0.38));
      ctx.fillStyle = `rgba(220, 240, 255, ${((1 - rip) * 0.85).toFixed(2)})`;
      ctx.fillRect(rx - rad, GROUND + 2, 2, 1);
      ctx.fillRect(rx + rad - 1, GROUND + 2, 2, 1);
    }
  }

  // 5. Swaying foreground grass tufts & wildflowers (breeze intensifies slightly in rain)
  const windFreq = raining ? 4.2 : 2.1;
  for (const gt of details.tufts) {
    if (!isVisibleX(cam, gt.x, 24)) continue;
    if (world.fires.some((f) => Math.abs(f.x - gt.x) < 28)) continue;
    const wave = Math.sin(t * windFreq + gt.phase + gt.x * 0.02);
    const fIdx = wave > 0.38 ? 1 : wave < -0.38 ? 2 : 0;
    const img = spr.grassTufts[gt.variant][fIdx];
    drawSprite(ctx, img, Math.round(gt.x - camX - img.w / 2), GROUND - img.h + 2 + gt.yOff);
  }
  for (const fl of details.flowers) {
    if (!isVisibleX(cam, fl.x, 24)) continue;
    if (world.fires.some((f) => Math.abs(f.x - fl.x) < 30)) continue;
    const fIdx = Math.sin(t * windFreq + fl.phase) > 0.25 ? 1 : 0;
    const img = spr.flowers[fl.kind][fIdx];
    drawSprite(ctx, img, Math.round(fl.x - camX - img.w / 2), GROUND - img.h + 2);
  }
}

// Tumbling autumn leaves (day/dusk) & glowing bobbing fireflies (dusk/night).
export function drawAmbientCritters(ctx, world, cam) {
  const camX = Math.round(cam.x);
  const { duskAmt, nightAmt } = skyMood(world);

  if (nightAmt < 0.7) {
    const leafAlpha = 1 - nightAmt;
    ctx.globalAlpha = leafAlpha;
    for (const l of world.leaves) {
      if (!isVisibleX(cam, l.x, 20)) continue;
      const lx = Math.round(l.x - camX);
      const ly = Math.round(l.y);
      const flip = Math.sin(world.time * 4 + l.seed) > 0;
      ctx.fillStyle = l.color;
      ctx.fillRect(lx, ly, flip ? 3 : 2, flip ? 2 : 3);
      ctx.fillStyle = '#7a2922';
      ctx.fillRect(lx + (flip ? 2 : 1), ly + 1, 1, 1);
    }
    ctx.globalAlpha = 1;
  }

  const flyAlpha = Math.max(nightAmt, duskAmt * 0.75);
  if (flyAlpha > 0.1) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const f of world.fireflies) {
      if (!isVisibleX(cam, f.x, 20)) continue;
      const pulse = 0.35 + 0.65 * Math.abs(Math.sin(f.phase * 2.1));
      const a = pulse * flyAlpha;
      const fx = Math.round(f.x - camX);
      const fy = Math.round(f.y);
      // Tiny soft halo + bright pixel core
      ctx.fillStyle = `rgba(198, 245, 96, ${(a * 0.32).toFixed(2)})`;
      ctx.fillRect(fx - 2, fy - 2, 6, 6);
      ctx.fillStyle = `rgba(240, 255, 168, ${Math.min(1, a).toFixed(2)})`;
      ctx.fillRect(fx, fy, 2, 2);
    }
    ctx.restore();
  }
}
