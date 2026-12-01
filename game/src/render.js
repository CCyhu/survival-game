// Emberwood Survival — renderer. One clear job: pixels on screen.
// Parallax background layers pre-rendered once (web-gamedev offscreen
// pre-rendering); pixel-art sprites stamped per frame; DOM HUD updated here.
// Sky, light and weather are the mood: day, dusk and night each get their own
// gradient, sun/moon, and a night tint the firelight cuts through.
import { CONFIG, TOKENS } from './config.js';
import { survivorFrames, wolfFrames, bearFrames, propFrames, drawSprite } from './sprites.js';

const VIEW_W = CONFIG.viewW;
const VIEW_H = CONFIG.viewH;
const GROUND = CONFIG.groundY;

let S = null; // sprite canvases, baked once
let farStrip = null;
let nearStrip = null;
let groundStrip = null;

function buildBackgrounds() {
  const props = propFrames();
  // Far treeline: small pines in a row, one strip, tiled by drawImage.
  // Partial tint (source-atop at 0.45) keeps the pine's own color variation
  // and only cools/darkens it — a full tint would flatten every tree into
  // one flat slab.
  farStrip = document.createElement('canvas');
  farStrip.width = 1200;
  farStrip.height = 120;
  {
    const c = farStrip.getContext('2d');
    for (let x = 0; x < 1200; x += 110) {
      const h = 70 + ((x * 37) % 40);
      c.drawImage(props.pine, x, 120 - h, 36, h);
    }
    const c2 = farStrip.getContext('2d');
    c2.globalCompositeOperation = 'source-atop';
    c2.fillStyle = 'rgba(34, 54, 74, 0.45)';
    c2.fillRect(0, 0, 1200, 120);
    c2.globalCompositeOperation = 'source-over';
  }
  // Near treeline: bigger pines, warmer dark green, pines only.
  nearStrip = document.createElement('canvas');
  nearStrip.width = 1200;
  nearStrip.height = 170;
  {
    const c = nearStrip.getContext('2d');
    for (let x = -20; x < 1200; x += 160) {
      const h = 110 + ((x * 53) % 50);
      c.drawImage(props.pine, x, 170 - h, 52, h);
    }
    const c2 = nearStrip.getContext('2d');
    c2.globalCompositeOperation = 'source-atop';
    c2.fillStyle = 'rgba(22, 40, 28, 0.4)';
    c2.fillRect(0, 0, 1200, 170);
    c2.globalCompositeOperation = 'source-over';
  }
  // Ground strip: three tile variants tiled across the world floor.
  groundStrip = document.createElement('canvas');
  groundStrip.width = 1200;
  groundStrip.height = 160;
  {
    const c = groundStrip.getContext('2d');
    const tiles = [props.tileA, props.tileB, props.tileC];
    for (let x = 0; x < 1200; x += 48) {
      for (let y = 0; y < 160; y += 48) {
        const t = tiles[((x / 48) * 7 + (y / 48) * 3) % 3];
        c.drawImage(t, x, y);
      }
    }
    // Dirt band at the very bottom for a finished edge.
    c.fillStyle = '#5a4028';
    c.fillRect(0, 144, 1200, 16);
  }
}

export function initRenderer() {
  if (S) return S;
  S = { ...survivorFrames(), ...wolfFrames(), ...bearFrames(), ...propFrames() };
  buildBackgrounds();
  return S;
}

function skyColors(phase) {
  if (phase === 'day') return TOKENS.skyDay;
  if (phase === 'dusk') return TOKENS.skyDusk;
  return TOKENS.skyNight;
}

function drawSky(ctx, world) {
  const [top, bot] = skyColors(world.phase);
  const g = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  g.addColorStop(0, top);
  g.addColorStop(1, bot);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Sun by day, moon and stars by night; dusk keeps a low sun.
  const t = world.dayTime / CONFIG.dayLength;
  if (world.phase === 'day' || world.phase === 'dusk') {
    const sx = 200 + t * 800;
    const sy = world.phase === 'dusk' ? 300 : 120 + Math.sin(t * 3.1) * 60;
    ctx.fillStyle = '#ffd23e';
    ctx.beginPath();
    ctx.arc(sx, sy, 34, 0, 6.283);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 210, 62, 0.25)';
    ctx.beginPath();
    ctx.arc(sx, sy, 52, 0, 6.283);
    ctx.fill();
  }
  if (world.phase === 'night' || world.phase === 'dusk') {
    const a = world.phase === 'night' ? 1 : 0.5;
    ctx.fillStyle = `rgba(245, 240, 230, ${a})`;
    ctx.beginPath();
    ctx.arc(1050, 110, 26, 0, 6.283);
    ctx.fill();
    ctx.fillStyle = `rgba(12, 18, 38, ${0.55 * a})`;
    ctx.beginPath();
    ctx.arc(1062, 102, 22, 0, 6.283);
    ctx.fill();
    ctx.fillStyle = `rgba(255, 255, 255, ${0.85 * a})`;
    for (let i = 0; i < 40; i++) {
      const sx = (i * 173) % VIEW_W;
      const sy = (i * 97) % 260;
      ctx.fillRect(sx, sy, 2, 2);
    }
  }
}

function drawWorld(ctx, world, camX) {
  const sprites = S;
  drawSky(ctx, world);
  // Parallax treelines: far 0.2x, near 0.45x, wrapped across the strip.
  const farOff = -((camX * 0.2) % 1200);
  const nearOff = -((camX * 0.45) % 1200);
  ctx.globalAlpha = world.phase === 'night' ? 0.55 : 0.9;
  for (let x = farOff - 1200; x < VIEW_W; x += 1200) ctx.drawImage(farStrip, x, GROUND - 120);
  ctx.globalAlpha = world.phase === 'night' ? 0.7 : 1;
  for (let x = nearOff - 1200; x < VIEW_W; x += 1200) ctx.drawImage(nearStrip, x, GROUND - 170);
  ctx.globalAlpha = 1;
  // Ground.
  const gOff = -((camX) % 1200);
  for (let x = gOff - 1200; x < VIEW_W; x += 1200) ctx.drawImage(groundStrip, x, GROUND);
  ctx.fillStyle = '#5a4028';
  ctx.fillRect(0, GROUND + 160, VIEW_W, VIEW_H - GROUND - 160);

  const toScreen = (x) => x - camX;
  const p = world.player;

  // Gather nodes.
  for (const n of world.nodes) {
    if (n.hp <= 0) continue;
    const sx = toScreen(n.x);
    if (sx < -80 || sx > VIEW_W + 80) continue;
    const bob = n.kind === 'mushroom' || n.kind === 'herb' ? Math.sin(world.time * 2 + n.x) * 2 : 0;
    if (n.kind === 'oak') drawSprite(ctx, sprites.oak, sx - 24, GROUND - 60 + bob);
    else if (n.kind === 'pine') drawSprite(ctx, sprites.pine, sx - 24, GROUND - 72 + bob);
    else if (n.kind === 'rock') drawSprite(ctx, sprites.rock, sx - 18, GROUND - 24 + bob);
    else if (n.kind === 'bush') drawSprite(ctx, sprites.bush, sx - 18, GROUND - 30 + bob);
    else if (n.kind === 'mushroom') drawSprite(ctx, sprites.mushroom, sx - 12, GROUND - 24 + bob);
    else if (n.kind === 'herb') drawSprite(ctx, sprites.herb, sx - 12, GROUND - 24 + bob);
    // Gather progress ring.
    if (p.gatherNode === n && p.gatherT > 0) {
      const f = p.gatherT / 0.9;
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(sx, GROUND - 84, 16, -1.57, -1.57 + f * 6.283);
      ctx.stroke();
    }
  }

  // Shelters, fires, walls, traps.
  for (const s of world.shelters) {
    const sx = toScreen(s.x);
    if (sx < -100 || sx > VIEW_W + 100) continue;
    drawSprite(ctx, sprites.shelter, sx - 36, GROUND - 48);
  }
  for (const f of world.fires) {
    const sx = toScreen(f.x);
    if (sx < -80 || sx > VIEW_W + 80) continue;
    const flame = Math.floor(world.time * 6) % 2 === 0 ? sprites.fireA : sprites.fireB;
    drawSprite(ctx, flame, sx - 18, GROUND - 36);
  }
  for (const w of world.walls) {
    const sx = toScreen(w.x);
    if (sx < -80 || sx > VIEW_W + 80) continue;
    ctx.globalAlpha = 0.35 + 0.65 * (w.hp / 3);
    drawSprite(ctx, sprites.wall, sx - 24, GROUND - 36);
    ctx.globalAlpha = 1;
  }
  for (const t of world.traps) {
    if (!t.armed) continue;
    const sx = toScreen(t.x);
    if (sx < -80 || sx > VIEW_W + 80) continue;
    drawSprite(ctx, sprites.trap, sx - 18, GROUND - 18);
  }

  // Leaves by day, fireflies by night.
  if (world.phase !== 'night') {
    ctx.fillStyle = '#e8a83e';
    for (const l of world.leaves) {
      const sx = toScreen(l.x);
      if (sx < 0 || sx > VIEW_W) continue;
      ctx.globalAlpha = 0.8;
      ctx.fillRect(sx, l.y, 4, 3);
    }
    ctx.globalAlpha = 1;
  } else {
    for (const f of world.fireflies) {
      const sx = toScreen(f.x);
      if (sx < 0 || sx > VIEW_W) continue;
      ctx.globalAlpha = 0.35 + 0.35 * Math.sin(f.phase * 2);
      ctx.fillStyle = '#cfe86a';
      ctx.beginPath();
      ctx.arc(sx, f.y, 2.5, 0, 6.283);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // Wolves.
  for (const w of world.wolves) {
    if (!w.active) continue;
    const sx = toScreen(w.x);
    if (sx < -120 || sx > VIEW_W + 120) continue;
    const frame = Math.floor(w.walkPhase) % 2 === 0;
    let img;
    if (w.kind === 'alpha') img = frame ? S.alphaA : S.alphaB;
    else if (w.kind === 'prowler') img = frame ? S.prowlerA : S.prowlerB;
    else img = frame ? S.timberA : S.timberB;
    const flip = w.facing < 0;
    const y = GROUND - img.height;
    drawSprite(ctx, img, sx - img.width / 2, y, flip);
    if (w.flashT > 0) {
      const fl = w.kind === 'alpha' ? S.alphaFlash : S.timberFlash;
      drawSprite(ctx, fl, sx - img.width / 2, y, flip);
    }
    // Telegraph "!" and health bar.
    if (w.state === 'telegraph') {
      ctx.fillStyle = '#ff5a4e';
      ctx.font = 'bold 30px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('!', sx, y - 12);
    }
    if (w.hp < w.maxHp) {
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(sx - 24, y - 8, 48, 5);
      ctx.fillStyle = '#e5484d';
      ctx.fillRect(sx - 24, y - 8, 48 * (w.hp / w.maxHp), 5);
    }
  }

  // Bear.
  const b = world.bear;
  if (b.active) {
    const sx = toScreen(b.x);
    if (sx > -140 && sx < VIEW_W + 140) {
      const img = Math.floor(b.walkPhase) % 2 === 0 ? S.a : S.b;
      const y = GROUND - img.height;
      drawSprite(ctx, img, sx - img.width / 2, y, b.facing < 0);
      if (b.flashT > 0) drawSprite(ctx, S.bearFlash, sx - img.width / 2, y, b.facing < 0);
      if (b.state === 'telegraph') {
        ctx.fillStyle = '#ff5a4e';
        ctx.font = 'bold 34px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('!', sx, y - 14);
      }
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(sx - 30, y - 10, 60, 6);
      ctx.fillStyle = '#e5484d';
      ctx.fillRect(sx - 30, y - 10, 60 * (b.hp / b.maxHp), 6);
    }
  }

  // Player: pixel-art survivor with walk frames, axe, backpack, hurt flash.
  {
    const moving = p.moving;
    const frame = moving ? (Math.floor(p.walkPhase) % 2 === 0 ? S.walkA : S.walkB) : S.stand;
    const bob = moving ? Math.abs(Math.sin(p.walkPhase)) * 2 : Math.sin(world.time * 2) * 1;
    const flip = p.facing < 0;
    const px = toScreen(p.x);
    const py = GROUND - 60 + bob;
    // Backpack behind the torso (left side when facing right).
    drawSprite(ctx, S.pack, px + (flip ? 22 : -26), py + 24, flip);
    drawSprite(ctx, frame, px - 24, py, flip);
    if (p.hurtT > 0) drawSprite(ctx, S.survivorFlash, px - 24, py, flip, 0.7);
    // Axe: at the hand while idle/walking, raised overhead while swinging.
    if (p.swingT > 0) {
      const lift = p.swingT > 0.14 ? -1 : 0;
      drawSprite(ctx, S.axe, px + (flip ? -30 : 14), py - 6 + lift * 14, flip);
    } else {
      drawSprite(ctx, S.axe, px + (flip ? -32 : 20), py + 26, flip);
    }
    // Torch glow while lit.
    if (p.torchLeft > 0) {
      const g = ctx.createRadialGradient(px, py + 20, 8, px, py + 20, 150);
      g.addColorStop(0, 'rgba(255, 210, 62, 0.28)');
      g.addColorStop(1, 'rgba(255, 210, 62, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(px - 150, py - 130, 300, 300);
    }
  }

  // Particles and floating text.
  for (const pt of world.particles) {
    if (!pt.active) continue;
    ctx.globalAlpha = Math.max(0, pt.life / pt.max);
    ctx.fillStyle = pt.color;
    ctx.fillRect(toScreen(pt.x), pt.y, pt.size, pt.size);
  }
  ctx.globalAlpha = 1;
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.textAlign = 'center';
  for (const f of world.floaters) {
    if (!f.active) continue;
    ctx.globalAlpha = Math.min(1, f.life);
    ctx.fillStyle = f.color;
    ctx.strokeStyle = 'rgba(0,0,0,0.7)';
    ctx.lineWidth = 3;
    ctx.strokeText(f.text, toScreen(f.x), f.y);
    ctx.fillText(f.text, toScreen(f.x), f.y);
  }
  ctx.globalAlpha = 1;

  // Firelight pools (drawn after the night tint would hide them — tint next).
  // Night tint + rain fog.
  const tint = world.phase === 'night' ? 0.34 : world.phase === 'dusk' ? 0.14 : 0;
  if (tint > 0) {
    ctx.fillStyle = `rgba(10, 16, 40, ${tint})`;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    // Firelight cuts back through the dark.
    for (const f of world.fires) {
      const sx = toScreen(f.x);
      const r = 225;
      const g = ctx.createRadialGradient(sx, GROUND - 18, 10, sx, GROUND - 18, r);
      g.addColorStop(0, 'rgba(255, 170, 60, 0.30)');
      g.addColorStop(1, 'rgba(255, 170, 60, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(sx - r, GROUND - 18 - r, r * 2, r * 2);
    }
  }
  if (world.weather === 'rain') {
    ctx.strokeStyle = 'rgba(200, 220, 255, 0.5)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (const r of world.raindrops) {
      ctx.moveTo(r.x, r.y);
      ctx.lineTo(r.x - 6, r.y + 16);
    }
    ctx.stroke();
    const fg = ctx.createLinearGradient(0, 0, 0, 260);
    fg.addColorStop(0, 'rgba(190, 205, 225, 0.16)');
    fg.addColorStop(1, 'rgba(190, 205, 225, 0)');
    ctx.fillStyle = fg;
    ctx.fillRect(0, 0, VIEW_W, 260);
  }

  // Low-health vignette pulse.
  if (p.hp < 30 && p.hp > 0) {
    const pulse = 0.22 + 0.1 * Math.sin(world.time * 5);
    const vg = ctx.createRadialGradient(640, 360, 260, 640, 360, 720);
    vg.addColorStop(0, 'rgba(180, 20, 20, 0)');
    vg.addColorStop(1, `rgba(180, 20, 20, ${pulse})`);
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }

  // Off-screen threat arrows.
  const arrow = (x, y, dir, color) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    if (dir > 0) { ctx.moveTo(x, y - 10); ctx.lineTo(x + 16, y); ctx.lineTo(x, y + 10); }
    else { ctx.moveTo(x, y - 10); ctx.lineTo(x - 16, y); ctx.lineTo(x, y + 10); }
    ctx.closePath();
    ctx.fill();
  };
  for (const w of world.wolves) {
    if (!w.active) continue;
    const sx = toScreen(w.x);
    if (sx < -40) arrow(16, 360, -1, '#ff5a4e');
    else if (sx > VIEW_W + 40) arrow(VIEW_W - 16, 360, 1, '#ff5a4e');
  }
  if (b.active) {
    const sx = toScreen(b.x);
    if (sx < -40) arrow(16, 330, -1, '#ff8c2e');
    else if (sx > VIEW_W + 40) arrow(VIEW_W - 16, 330, 1, '#ff8c2e');
  }
}

// --- DOM HUD -----------------------------------------------------------------
const hudCache = {};
function setText(id, value) {
  if (hudCache[id] === value) return;
  hudCache[id] = value;
  const el = document.getElementById(id);
  if (el) el.textContent = value;
}
function setBar(id, pct, color) {
  const v = Math.round(pct * 10) / 10;
  if (hudCache[id] === v) return;
  hudCache[id] = v;
  const el = document.getElementById(id);
  if (el) {
    el.style.width = `${Math.max(0, Math.min(100, v))}%`;
    el.style.background = color;
  }
}
function setClass(id, cls, on) {
  const key = id + cls + on;
  if (hudCache[key]) return;
  hudCache[key] = 1;
  const el = document.getElementById(id);
  if (el) el.classList.toggle(cls, on);
}

export function updateHud(world) {
  const p = world.player;
  const phaseName = world.phase === 'day' ? 'Daytime' : world.phase === 'dusk' ? 'Dusk' : 'Night';
  setText('dayLabel', `Day ${world.day} · ${phaseName}`);
  setText('weatherLabel', world.weather === 'rain' ? 'RAIN' : 'CLEAR');
  setText('waveLabel', world.phase === 'night' ? `WAVE ${world.wave.index}/${Math.max(1, world.wave.total)}` : '');
  setBar('hpBar', p.hp, TOKENS.health);
  setText('hpNum', String(Math.ceil(p.hp)));
  setBar('hungerBar', p.hunger, TOKENS.hunger);
  setText('hungerNum', String(Math.ceil(p.hunger)));
  setBar('warmthBar', p.warmth, TOKENS.warmth);
  setText('warmthNum', String(Math.ceil(p.warmth)));
  setText('scoreNum', String(world.score));
  const badges = [];
  if (p.spears > 0) badges.push(`SPEAR ×${p.spears}`);
  if (p.axe2) badges.push('AXE II');
  if (p.torchLeft > 0) badges.push(`TORCH ${Math.ceil(p.torchLeft)}s`);
  setText('weaponBadge', badges.join(' · '));
  for (const item of ['wood', 'stone', 'berries', 'meat', 'torch', 'mushroom', 'herb']) {
    setText(`inv-${item}`, String(world.inv[item]));
  }
  // Craft pill affordability (better-interface: state in colour AND text).
  const afford = {
    'craft-fire': world.inv.wood >= 5 && world.inv.stone >= 3,
    'craft-wall': world.inv.wood >= 4,
    'craft-trap': world.inv.wood >= 3 && world.inv.stone >= 2,
    'craft-torch': world.inv.wood >= 1,
    'craft-axe2': !p.axe2 && world.inv.wood >= 6 && world.inv.stone >= 4,
    'craft-shelter': world.inv.wood >= 8 && world.inv.stone >= 4,
    'craft-bandage': world.inv.berries >= 2,
    'craft-spear': world.inv.wood >= 4 && world.inv.stone >= 2,
    'craft-herb': world.inv.herb > 0,
    'craft-roast': world.inv.meat > 0,
    'craft-cook': world.inv.mushroom > 0,
  };
  for (const [id, ok] of Object.entries(afford)) setClass(id, 'dim', !ok);
  // Day banner.
  const banner = document.getElementById('banner');
  if (banner) {
    banner.classList.toggle('show', world.banner.t > 0 && world.state === 'playing');
    if (world.banner.t > 0) {
      setText('bannerTitle', world.banner.title);
      setText('bannerSub', world.banner.sub);
    }
  }
  // Radar.
  const rc = document.getElementById('radarCanvas');
  if (rc) {
    const rctx = rc.getContext('2d');
    rctx.clearRect(0, 0, rc.width, rc.height);
    rctx.fillStyle = 'rgba(255,255,255,0.08)';
    rctx.fillRect(0, 0, rc.width, rc.height);
    const mapX = (x) => (x / CONFIG.worldWidth) * rc.width;
    for (const f of world.fires) {
      rctx.fillStyle = '#ff8c2e';
      rctx.beginPath();
      rctx.arc(mapX(f.x), 14, 3, 0, 6.283);
      rctx.fill();
    }
    for (const w of world.wolves) {
      if (!w.active) continue;
      rctx.fillStyle = '#ff5a4e';
      rctx.beginPath();
      rctx.arc(mapX(w.x), 14, 3, 0, 6.283);
      rctx.fill();
    }
    if (world.bear.active) {
      rctx.fillStyle = '#ff8c2e';
      rctx.beginPath();
      rctx.arc(mapX(world.bear.x), 14, 4.5, 0, 6.283);
      rctx.fill();
    }
    rctx.fillStyle = '#ffffff';
    const px = mapX(p.x);
    rctx.beginPath();
    rctx.moveTo(px, 6);
    rctx.lineTo(px + 5, 18);
    rctx.lineTo(px - 5, 18);
    rctx.closePath();
    rctx.fill();
  }
  const threats = world.wolves.filter((w) => w.active).length + (world.bear.active ? 1 : 0);
  setText('radarLabel', threats > 0 ? `${threats} THREAT${threats > 1 ? 'S' : ''}${world.bear.active ? ' · BEAR' : ''}` : 'CLEARING');
}

export function renderFrame(ctx, world, camX) {
  ctx.save();
  if (world.shake > 0.3) {
    ctx.translate((Math.random() - 0.5) * world.shake, (Math.random() - 0.5) * world.shake);
  }
  drawWorld(ctx, world, camX);
  ctx.restore();
  updateHud(world);
}
