// Canvas renderer: sky, parallax, ground, nodes, structures, characters,
// threats, effects, lighting and weather — all drawn to a 640x360 world
// canvas, then upscaled 2x (integer) to the display canvas with smoothing
// off, so every pixel stays crisp. One file, one job: drawing.
// The world canvas IS the viewport: every draw converts world x to screen x
// with (x - camX), so no context transform can drift the pixel grid.
import { CONFIG } from './config.js';
import { drawSprite, drawSpriteFlipped } from './pixelart.js';
import { mulberry32 } from './rng.js';
import { shakeOffset } from './camera.js';
import { SKY, darkness, fireFlicker, isRaining } from './lighting.js';
import { threatCount, effectiveFireRadius } from './world.js';

let worldCanvas = null;
let worldCtx = null;
let darkCanvas = null;
let darkCtx = null;
let mountainsFar = null;
let treelineNear = null;
let groundStrip = null;
let stars = [];

// Pre-render static strips once (web-gamedev offscreen rule).
function makeStrip(w, h, draw) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  draw(cv.getContext('2d'), w, h);
  return cv;
}

export function initRenderer() {
  worldCanvas = document.createElement('canvas');
  worldCanvas.width = CONFIG.viewWidth;
  worldCanvas.height = CONFIG.viewHeight;
  worldCtx = worldCanvas.getContext('2d');
  worldCtx.imageSmoothingEnabled = false;
  // The night overlay lives on its OWN canvas: punching light holes with
  // destination-out must never erase the world underneath (the v5.1 bug
  // erased the campfire flame and part of the player instead).
  darkCanvas = document.createElement('canvas');
  darkCanvas.width = CONFIG.viewWidth;
  darkCanvas.height = CONFIG.viewHeight;
  darkCtx = darkCanvas.getContext('2d');

  const rng = mulberry32(99);
  mountainsFar = makeStrip(640, 120, (c) => {
    c.fillStyle = '#8a7a8a';
    c.beginPath();
    c.moveTo(0, 120);
    let x = 0;
    while (x < 640) {
      const peak = 30 + rng() * 55;
      const wdt = 60 + rng() * 90;
      c.lineTo(x + wdt / 2, 120 - peak);
      c.lineTo(x + wdt, 120);
      x += wdt;
    }
    c.lineTo(640, 120);
    c.closePath();
    c.fill();
  });
  treelineNear = makeStrip(640, 90, (c) => {
    c.fillStyle = '#2c4f22';
    for (let x = 0; x < 640; x += 14) {
      const h = 34 + rng() * 40;
      c.beginPath();
      c.moveTo(x, 90);
      c.lineTo(x + 7, 90 - h);
      c.lineTo(x + 14, 90);
      c.closePath();
      c.fill();
    }
  });
  groundStrip = makeStrip(640, 60, (c) => {
    c.fillStyle = '#6b5a2e';
    c.fillRect(0, 0, 640, 60);
    for (let i = 0; i < 420; i++) {
      const cols = ['#7a6a38', '#5d4f26', '#8a7a42', '#a85a1e'];
      c.fillStyle = cols[Math.floor(rng() * cols.length)];
      c.fillRect(Math.floor(rng() * 640), Math.floor(rng() * 60), 2, 2);
    }
    for (let i = 0; i < 26; i++) {
      c.fillStyle = '#4a6b2f';
      const x = Math.floor(rng() * 640);
      c.fillRect(x, 6 + Math.floor(rng() * 20), 1, 4);
      c.fillRect(x + 2, 6 + Math.floor(rng() * 20), 1, 3);
    }
  });
  stars = [];
  for (let i = 0; i < 70; i++) {
    stars.push({ x: rng() * 640, y: rng() * 150, tw: rng() * Math.PI * 2 });
  }
}

function drawSky(ctx, world) {
  const [top, horizon] = SKY[world.phase];
  const g = ctx.createLinearGradient(0, 0, 0, CONFIG.groundY);
  g.addColorStop(0, top);
  g.addColorStop(1, horizon);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, CONFIG.viewWidth, CONFIG.groundY);
}

function drawSunMoon(ctx, world) {
  if (world.phase === 'day' || world.phase === 'dusk') {
    const t = world.dayTime / CONFIG.dayEnd;
    const sx = 60 + t * 420;
    const sy = 150 - Math.sin(t * Math.PI) * 90;
    ctx.fillStyle = '#ffd23e';
    ctx.fillRect(Math.round(sx) - 10, Math.round(sy) - 10, 20, 20);
    ctx.fillStyle = '#fff3b0';
    ctx.fillRect(Math.round(sx) - 6, Math.round(sy) - 6, 12, 12);
  }
  if (world.phase === 'night') {
    const t = (world.dayTime - CONFIG.duskEnd) / (CONFIG.daySeconds - CONFIG.duskEnd);
    const mx = 480 - t * 360;
    const my = 60 + Math.sin(t * Math.PI) * 30;
    // Pale pixel moon with crater squares and a soft halo, big enough to
    // read as a moon (a dark cut made it read as a thin grey sliver before).
    ctx.fillStyle = 'rgba(232,228,218,0.12)';
    ctx.fillRect(Math.round(mx) - 17, Math.round(my) - 17, 34, 34);
    ctx.fillStyle = '#e8e4da';
    ctx.fillRect(Math.round(mx) - 12, Math.round(my) - 12, 24, 24);
    ctx.fillStyle = '#b8b4ac';
    ctx.fillRect(Math.round(mx) - 6, Math.round(my) - 5, 5, 5);
    ctx.fillRect(Math.round(mx) + 3, Math.round(my) + 3, 4, 4);
    for (const s of stars) {
      const a = 0.4 + 0.6 * Math.abs(Math.sin(world.time * 0.8 + s.tw));
      ctx.globalAlpha = a;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(Math.round(s.x), Math.round(s.y), 2, 2);
    }
    ctx.globalAlpha = 1;
  }
  if (world.phase !== 'night') {
    // Pixel puffs, not flat bars: stepped clusters of soft white squares
    // drifting at two speeds, so the sky never shows a plain rectangle.
    drawCloud(ctx, world, 0.55, 0.5);
    drawCloud(ctx, world, 0.85, 0.35);
  }
}

// One drifting cloud: three stepped puffs of white squares at low alpha.
function drawCloud(ctx, world, alpha, speed) {
  const span = 760;
  const base = ((world.time * 6 * speed) % span) - 60;
  const puffs = [
    { dx: 0, dy: 0, w: 64 },
    { dx: 90, dy: 26, w: 52 },
    { dx: 200, dy: 8, w: 70 },
  ];
  ctx.fillStyle = `rgba(255,255,255,${alpha})`;
  for (const p of puffs) {
    const x = Math.round(base + p.dx);
    const y = 36 + p.dy;
    // Stepped silhouette: narrow top row, wide middle, wide base.
    ctx.fillRect(x + 10, y, p.w - 20, 5);
    ctx.fillRect(x + 4, y + 5, p.w - 8, 5);
    ctx.fillRect(x, y + 10, p.w, 5);
  }
}

function drawParallax(ctx, camX, world) {
  const farOff = -Math.round((camX * 0.25) % 640);
  ctx.drawImage(mountainsFar, farOff, CONFIG.groundY - 120);
  ctx.drawImage(mountainsFar, farOff + 640, CONFIG.groundY - 120);
  const nearOff = -Math.round((camX * 0.5) % 640);
  ctx.drawImage(treelineNear, nearOff, CONFIG.groundY - 88);
  ctx.drawImage(treelineNear, nearOff + 640, CONFIG.groundY - 88);
  if (world.phase === 'night') {
    ctx.fillStyle = 'rgba(12,18,48,0.25)';
    ctx.fillRect(0, 0, CONFIG.viewWidth, CONFIG.groundY);
  } else if (world.phase === 'dusk') {
    ctx.fillStyle = 'rgba(232,137,74,0.18)';
    ctx.fillRect(0, 0, CONFIG.viewWidth, CONFIG.groundY);
  }
}

function drawGround(ctx, camX) {
  const off = -Math.round(camX % 640);
  ctx.drawImage(groundStrip, off, CONFIG.groundY);
  ctx.drawImage(groundStrip, off + 640, CONFIG.groundY);
  ctx.fillStyle = '#4a3d20';
  ctx.fillRect(0, CONFIG.groundY, CONFIG.viewWidth, 2);
}

function nodeSprite(n, props) {
  switch (n.kind) {
    case 'oak': return n.variant % 2 === 0 ? props.oakA : props.oakB;
    case 'pine': return n.variant % 2 === 0 ? props.pineA : props.pineB;
    case 'rock': return props.rock;
    case 'bush': return props.bush;
    case 'mushroom': return props.mushroom;
    case 'herb': return props.herb;
    default: return props.oakA;
  }
}

function drawNodes(ctx, world, props, camX) {
  for (const n of world.nodes) {
    if (n.hp <= 0) continue;
    const spr = nodeSprite(n, props);
    const shakeX = n.shakeT > 0 ? Math.round((Math.random() * 2 - 1) * 2) : 0;
    const sx = Math.round(n.x - camX - spr.width / 2 + shakeX);
    const sy = CONFIG.groundY - spr.height + 2;
    if (sx < -spr.width || sx > CONFIG.viewWidth) continue;
    drawSprite(ctx, spr, sx, sy);
    if (n.hp < n.maxHp) {
      ctx.fillStyle = 'rgba(36,26,18,0.35)';
      ctx.fillRect(sx, sy, spr.width, spr.height);
    }
  }
}

function drawStructures(ctx, world, props, camX) {
  const frame = Math.floor(world.time * 6) % 2 === 0 ? props.fireA : props.fireB;
  for (const f of world.fires) {
    const sx = Math.round(f.x - camX - frame.width / 2);
    if (sx < -40 || sx > CONFIG.viewWidth + 40) continue;
    drawSprite(ctx, frame, sx, CONFIG.groundY - frame.height + 2);
  }
  for (const w of world.walls) {
    const spr = props.wall;
    const sx = Math.round(w.x - camX - spr.width / 2);
    if (sx < -40 || sx > CONFIG.viewWidth + 40) continue;
    drawSprite(ctx, spr, sx, CONFIG.groundY - spr.height + 2);
  }
  for (const t of world.traps) {
    if (!t.armed) continue;
    const spr = props.trap;
    const sx = Math.round(t.x - camX - spr.width / 2);
    if (sx < -40 || sx > CONFIG.viewWidth + 40) continue;
    drawSprite(ctx, spr, sx, CONFIG.groundY - spr.height + 2);
  }
  for (const s of world.shelters) {
    const spr = props.shelter;
    const sx = Math.round(s.x - camX - spr.width / 2);
    if (sx < -60 || sx > CONFIG.viewWidth + 60) continue;
    drawSprite(ctx, spr, sx, CONFIG.groundY - spr.height + 2);
  }
}

function drawPlayer(ctx, world, chars, camX) {
  const p = world.player;
  let spr;
  if (p.flashT > 0 || p.hurtT > 0.15) spr = chars.survivor.flash;
  else if (p.hurtT > 0) spr = chars.survivor.hurt;
  else if (p.swingT > 0) spr = chars.survivor.attack;
  else if (p.moving) spr = Math.floor(p.walkPhase) % 2 === 0 ? chars.survivor.walkA : chars.survivor.walkB;
  else spr = chars.survivor.idle;
  const bob = p.moving && Math.floor(p.walkPhase) % 2 === 1 ? -1 : 0;
  const x = Math.round(p.x - camX - spr.width / 2);
  const y = CONFIG.groundY - spr.height + 2 + bob;
  if (p.facing >= 0) drawSprite(ctx, spr, x, y);
  else drawSpriteFlipped(ctx, spr, x, y);
  if (p.torchLeft > 0) {
    ctx.strokeStyle = 'rgba(255,210,62,0.8)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(Math.round(p.x - camX), CONFIG.groundY - 34, 16 + Math.sin(world.time * 9) * 2, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawWolf(ctx, world, w, chars, camX) {
  const set = w.kind === 'alpha' ? chars.alpha : w.kind === 'prowler' ? chars.prowler : chars.timber;
  const spr = w.flashT > 0 ? set.flash : set.run;
  const bob = Math.floor(w.walkPhase) % 2 === 0 ? 0 : -1;
  const x = Math.round(w.x - camX - spr.width / 2);
  const y = CONFIG.groundY - spr.height + 2 + bob;
  if (x < -spr.width || x > CONFIG.viewWidth) return;
  if (w.facing >= 0) drawSpriteFlipped(ctx, spr, x, y);
  else drawSprite(ctx, spr, x, y);
  if (w.state === 'telegraph') {
    const pulse = 1 + Math.sin(world.time * 18) * 0.25;
    const size = Math.round(16 * pulse);
    ctx.fillStyle = '#ff3b30';
    ctx.font = `bold ${size}px monospace`;
    ctx.textAlign = 'center';
    ctx.fillText('!', Math.round(w.x - camX), y - 8);
  }
  if (w.kind === 'alpha' && w.hp < w.maxHp) {
    ctx.fillStyle = '#241a12';
    ctx.fillRect(Math.round(w.x - camX) - 16, y - 6, 32, 4);
    ctx.fillStyle = '#ff3b30';
    ctx.fillRect(Math.round(w.x - camX) - 16, y - 6, Math.round(32 * (w.hp / w.maxHp)), 4);
  }
}

function drawBear(ctx, world, chars, camX) {
  const b = world.bear;
  if (!b.active) return;
  const spr = b.flashT > 0 ? chars.bear.flash : b.swipeT > 0 ? chars.bear.swipe : chars.bear.idle;
  const x = Math.round(b.x - camX - spr.width / 2);
  const y = CONFIG.groundY - spr.height + 2;
  if (x < -spr.width || x > CONFIG.viewWidth) return;
  if (b.facing >= 0) drawSpriteFlipped(ctx, spr, x, y);
  else drawSprite(ctx, spr, x, y);
  ctx.fillStyle = '#241a12';
  ctx.fillRect(Math.round(b.x - camX) - 24, y - 10, 48, 5);
  ctx.fillStyle = '#ff3b30';
  ctx.fillRect(Math.round(b.x - camX) - 24, y - 10, Math.round(48 * (b.hp / b.maxHp)), 5);
}

function drawEffects(ctx, world, props, camX) {
  for (const s of world.fx.spears) {
    if (!s.active) continue;
    const spr = props.icons.spear;
    ctx.drawImage(spr, Math.round(s.x - camX) - 12, Math.round(s.y) - 12, 24, 24);
  }
  for (const s of world.fx.swings) {
    if (!s.active) continue;
    const t = s.t / s.maxT;
    ctx.strokeStyle = `rgba(255,255,255,${1 - t})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(Math.round(s.x - camX), Math.round(s.y), 18 + t * 14, s.dir >= 0 ? -1.2 : Math.PI - 1.2, s.dir >= 0 ? 1.2 : Math.PI + 1.2);
    ctx.stroke();
  }
  for (const p of world.fx.particles) {
    if (!p.active) continue;
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.fillRect(Math.round(p.x - camX), Math.round(p.y), p.size, p.size);
  }
  ctx.globalAlpha = 1;
  for (const f of world.fx.floaters) {
    if (!f.active) continue;
    ctx.globalAlpha = Math.max(0, Math.min(1, f.life / (f.maxLife * 0.5)));
    ctx.font = `bold ${f.size}px monospace`;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#241a12';
    ctx.fillText(f.text, Math.round(f.x - camX) + 1, Math.round(f.y) + 1);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, Math.round(f.x - camX), Math.round(f.y));
  }
  ctx.globalAlpha = 1;
  for (const l of world.fx.leaves) {
    if (!l.active) continue;
    ctx.fillStyle = l.color;
    ctx.fillRect(Math.round(l.x - camX), Math.round(l.y), 3, 2);
  }
  for (const f of world.fx.fireflies) {
    if (!f.active) continue;
    const a = 0.4 + 0.6 * Math.abs(Math.sin(f.phase * 2));
    ctx.globalAlpha = a;
    ctx.fillStyle = '#d8f79a';
    ctx.fillRect(Math.round(f.x - camX), Math.round(f.y), 2, 2);
  }
  ctx.globalAlpha = 1;
}

function drawGatherBar(ctx, world, camX) {
  // THE RING FIX (v5.1): the gather indicator is a small bar pinned to the
  // base of the node being gathered, at ground level — never floating in the
  // sky above the tree.
  const p = world.player;
  const n = p.gatherNode;
  if (!n || !p.gatherNeedT) return;
  const frac = Math.min(1, p.gatherT / p.gatherNeedT);
  const w = 26;
  const x = Math.round(n.x - camX - w / 2);
  const y = CONFIG.groundY + 4;
  ctx.fillStyle = '#241a12';
  ctx.fillRect(x - 1, y - 1, w + 2, 5);
  ctx.fillStyle = '#3e3a34';
  ctx.fillRect(x, y, w, 3);
  ctx.fillStyle = '#ffd23e';
  ctx.fillRect(x, y, Math.round(w * frac), 3);
}

function drawThreatArrows(ctx, world, camX) {
  const counts = { left: 0, right: 0 };
  const threats = [];
  for (const w of world.wolves) if (w.active) threats.push(w);
  if (world.bear.active) threats.push(world.bear);
  for (const t of threats) {
    if (t.x < camX - 10) counts.left++;
    else if (t.x > camX + CONFIG.viewWidth + 10) counts.right++;
  }
  ctx.fillStyle = '#ff3b30';
  ctx.font = 'bold 11px monospace';
  ctx.textAlign = 'center';
  if (counts.left > 0) {
    ctx.beginPath();
    ctx.moveTo(10, 150); ctx.lineTo(22, 142); ctx.lineTo(22, 158); ctx.closePath();
    ctx.fill();
    ctx.fillText(counts.left > 1 ? `x${counts.left}` : 'WOLF', 16, 172);
  }
  if (counts.right > 0) {
    ctx.beginPath();
    ctx.moveTo(630, 150); ctx.lineTo(618, 142); ctx.lineTo(618, 158); ctx.closePath();
    ctx.fill();
    ctx.fillText(counts.right > 1 ? `x${counts.right}` : 'WOLF', 624, 172);
  }
}

function drawNightAndWeather(ctx, world, camX, props) {
  const dark = darkness(world);
  if (dark > 0) {
    // 1) Darkness on its own canvas, holes punched out of IT only — the
    // world underneath (flame, player, ground) is never erased.
    darkCtx.clearRect(0, 0, CONFIG.viewWidth, CONFIG.viewHeight);
    darkCtx.globalCompositeOperation = 'source-over';
    darkCtx.fillStyle = `rgba(6,8,26,${dark})`;
    darkCtx.fillRect(0, 0, CONFIG.viewWidth, CONFIG.viewHeight);
    darkCtx.globalCompositeOperation = 'destination-out';
    for (const f of world.fires) {
      const r = fireFlicker(world, f.seed || 0) * 0.62;
      const cx = f.x - camX;
      const cy = CONFIG.groundY - 12;
      const g = darkCtx.createRadialGradient(cx, cy, 4, cx, cy, r);
      g.addColorStop(0, 'rgba(0,0,0,1)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      darkCtx.fillStyle = g;
      darkCtx.fillRect(cx - r, cy - r, r * 2, r * 2);
    }
    const p = world.player;
    if (p.torchLeft > 0) {
      const cx = p.x - camX;
      const cy = CONFIG.groundY - 34;
      const g = darkCtx.createRadialGradient(cx, cy, 4, cx, cy, 70);
      g.addColorStop(0, 'rgba(0,0,0,0.9)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      darkCtx.fillStyle = g;
      darkCtx.fillRect(cx - 70, cy - 70, 140, 140);
    }
    ctx.drawImage(darkCanvas, 0, 0);
    // 2) Warm additive glow, wider and stronger than before.
    ctx.globalCompositeOperation = 'lighter';
    for (const f of world.fires) {
      const r = fireFlicker(world, f.seed || 0) * 0.7;
      const cx = f.x - camX;
      const cy = CONFIG.groundY - 12;
      const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, r);
      g.addColorStop(0, 'rgba(255,154,26,0.45)');
      g.addColorStop(1, 'rgba(255,154,26,0)');
      ctx.fillStyle = g;
      ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    }
    ctx.globalCompositeOperation = 'source-over';
    // 3) Re-draw the flames bright on top: the dark overlay dimmed them,
    // and the hole alone only shows the ground behind — the flame itself
    // must be painted after the dark.
    if (props) {
      const frame = Math.floor(world.time * 6) % 2 === 0 ? props.fireA : props.fireB;
      for (const f of world.fires) {
        const sx = Math.round(f.x - camX - frame.width / 2);
        if (sx < -40 || sx > CONFIG.viewWidth + 40) continue;
        drawSprite(ctx, frame, sx, CONFIG.groundY - frame.height + 2);
      }
    }
    for (const w of world.wolves) {
      if (!w.active) continue;
      const ex = Math.round(w.x - camX) + (w.facing >= 0 ? 10 : -10);
      ctx.fillStyle = w.kind === 'prowler' ? '#ff3b30' : '#ffd23e';
      ctx.fillRect(ex - 3, CONFIG.groundY - 22, 2, 2);
      ctx.fillRect(ex + 1, CONFIG.groundY - 22, 2, 2);
    }
    if (world.bear.active) {
      // Bear matrix faces right; flipped when facing right, so the head is
      // on the facing side: +26 when facing left, -26 when facing right.
      const ex = Math.round(world.bear.x - camX) + (world.bear.facing >= 0 ? -26 : 26);
      ctx.fillStyle = '#ff9a1a';
      ctx.fillRect(ex - 4, CONFIG.groundY - 34, 3, 3);
      ctx.fillRect(ex + 2, CONFIG.groundY - 34, 3, 3);
    }
  }
  if (isRaining(world)) {
    ctx.strokeStyle = 'rgba(174,194,224,0.75)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (const r of world.fx.rain) {
      if (!r.active) continue;
      const x = r.x - camX;
      const len = r.layer === 0 ? 10 : 16;
      ctx.moveTo(x, r.y);
      ctx.lineTo(x - 3, r.y + len);
    }
    ctx.stroke();
    ctx.fillStyle = 'rgba(174,194,224,0.55)';
    for (const s of world.fx.splashes) {
      if (!s.active) continue;
      const x = s.x - camX;
      ctx.fillRect(Math.round(x) - 3, CONFIG.groundY + 26, 6, 1);
    }
    ctx.fillStyle = 'rgba(200,210,230,0.10)';
    ctx.fillRect(0, 180, CONFIG.viewWidth, 26);
    ctx.fillRect(0, 240, CONFIG.viewWidth, 18);
  }
  if (world.lightningT > 0) {
    ctx.fillStyle = `rgba(255,255,240,${Math.min(0.55, world.lightningT * 4)})`;
    ctx.fillRect(0, 0, CONFIG.viewWidth, CONFIG.viewHeight);
  }
  const p = world.player;
  if (p.hp < 30 && world.state === 'playing') {
    const pulse = 0.22 + 0.12 * Math.sin(world.time * 5);
    const g = ctx.createRadialGradient(320, 180, 120, 320, 180, 340);
    g.addColorStop(0, 'rgba(120,0,0,0)');
    g.addColorStop(1, `rgba(120,0,0,${pulse})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, CONFIG.viewWidth, CONFIG.viewHeight);
  }
}

// Main entry: draw the whole world, then upscale to the display canvas.
export function renderFrame(displayCtx, world, cam, art, hud, dpr) {
  const ctx = worldCtx;
  const shake = shakeOffset(cam);
  const camX = cam.x + shake.x;
  drawSky(ctx, world);
  drawSunMoon(ctx, world);
  drawParallax(ctx, camX, world);
  drawGround(ctx, camX);
  drawNodes(ctx, world, art.props, camX);
  drawStructures(ctx, world, art.props, camX);
  drawPlayer(ctx, world, art.chars, camX);
  for (const w of world.wolves) if (w.active) drawWolf(ctx, world, w, art.chars, camX);
  drawBear(ctx, world, art.chars, camX);
  drawEffects(ctx, world, art.props, camX);
  drawGatherBar(ctx, world, camX);
  drawThreatArrows(ctx, world, camX);
  drawNightAndWeather(ctx, world, camX, art.props);

  // Upscale 2x (integer) to the display canvas; DPR multiplies the backing.
  const dw = CONFIG.displayWidth * dpr;
  const dh = CONFIG.displayHeight * dpr;
  displayCtx.imageSmoothingEnabled = false;
  displayCtx.clearRect(0, 0, dw, dh);
  displayCtx.drawImage(worldCanvas, 0, 0, dw, dh);

  // Pickup popups fly to the HUD inventory slot (screen space).
  if (hud) {
    for (const pk of world.fx.pickups) {
      if (!pk.active) continue;
      const target = hud.slotScreenPos(pk.key, dpr);
      if (!target) continue;
      const sx = (pk.sx - camX) * CONFIG.zoom * dpr;
      const sy = pk.sy * CONFIG.zoom * dpr;
      const t = pk.t;
      const x = sx + (target.x - sx) * t;
      const y = sy + (target.y - sy) * t - Math.sin(t * Math.PI) * 30 * dpr;
      const icon = art.props.iconSprites[pk.key];
      if (icon) displayCtx.drawImage(icon, Math.round(x) - 12 * dpr, Math.round(y) - 12 * dpr, 24 * dpr, 24 * dpr);
    }
  }
}

export function getWorldCanvas() {
  return worldCanvas;
}
