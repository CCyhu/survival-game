// Crisp pixel-art world renderer: offscreen parallax strips, zoomed integer sprite pass, shadows, threats and HUD dispatch.
import { CONFIG, FONT } from './config.js';
import { heroFrames, wolfFrames, bearFrames } from './sprites-characters.js';
import { propFrames, iconFrames } from './sprites-props.js';
import { drawSprite } from './pixelart.js';
import { isVisibleX, worldToScreenX, worldToScreenY } from './camera.js';
import {
  drawSkyAndAtmosphere,
  computeFireRim,
  drawRimLight,
  drawDarknessAndFirelight,
  drawNightEmissives,
  drawWeather,
} from './lighting.js';
import { drawWorldEffects, drawScreenEffects } from './effects.js';
import { initHud, updateHud, getInventorySlotCenters } from './hud.js';

const VIEW_W = CONFIG.viewW;
const GROUND = CONFIG.groundY;

let S = null;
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

// Pre-render tiled parallax treelines and detailed autumn ground floor once at startup.
function buildBackgrounds(props) {
  const drawWrapped = (cx, img, x, y, w, h, stripW) => {
    cx.drawImage(img, x, y, w, h);
    if (x < 0) cx.drawImage(img, x + stripW, y, w, h);
    if (x + w > stripW) cx.drawImage(img, x - stripW, y, w, h);
  };

  // Far treeline (world-space units, seamlessly wrapped across 960 world px).
  const [fc, fctx] = makeOffscreen(960, 128);
  farStrip = fc;
  for (let x = 0; x < 960; x += 64) {
    const spr = props.pines[(x / 64) % props.pines.length | 0];
    const h = 76 + ((x * 29) % 34);
    const w = Math.round((spr.w / spr.h) * h);
    drawWrapped(fctx, spr.img, x, 128 - h, w, h, 960);
  }
  fctx.globalCompositeOperation = 'source-atop';
  fctx.fillStyle = 'rgba(28, 48, 72, 0.56)';
  fctx.fillRect(0, 0, 960, 128);
  fctx.globalCompositeOperation = 'source-over';

  // Near treeline: alternating deep pines and muted autumn oaks, seamlessly wrapped.
  const [nc, nctx] = makeOffscreen(960, 148);
  nearStrip = nc;
  for (let x = 0; x < 960; x += 80) {
    const isOak = ((x / 80) | 0) % 4 === 2;
    const spr = isOak
      ? props.oaks[Math.abs((x * 3) | 0) % props.oaks.length]
      : props.pines[Math.abs((x * 5) | 0) % props.pines.length];
    const scale = isOak ? 0.85 : 0.92;
    const w = Math.round(spr.w * scale);
    const h = Math.round(spr.h * scale);
    drawWrapped(nctx, spr.img, x - 12, 148 - h, w, h, 960);
  }
  nctx.globalCompositeOperation = 'source-atop';
  nctx.fillStyle = 'rgba(18, 30, 26, 0.44)';
  nctx.fillRect(0, 0, 960, 148);
  nctx.globalCompositeOperation = 'source-over';

  // Ground strip: crisp 32x32 world tiles (no stretching!).
  const [gc, gctx] = makeOffscreen(640, 96);
  groundStrip = gc;
  const tops = props.groundTop;
  const subs = props.groundSub;
  for (let x = 0; x < 640; x += 32) {
    const ti = ((x / 32) * 7) % tops.length;
    gctx.drawImage(tops[ti].img, x, 0);
    gctx.drawImage(subs[(x / 32) % subs.length].img, x, 32);
    gctx.drawImage(subs[((x / 32) + 1) % subs.length].img, x, 64);
  }
  // Crisp dark rim on the top grass edge so ground clearly separates from silhouettes.
  gctx.fillStyle = 'rgba(20, 12, 8, 0.42)';
  gctx.fillRect(0, 0, 640, 2);
}

export function initRenderer(onCraftClick) {
  if (S) return S;
  const props = propFrames();
  const icons = iconFrames();
  S = {
    ...heroFrames(),
    ...wolfFrames(),
    ...bearFrames(),
    ...props,
    icons,
  };
  buildBackgrounds(props);
  initHud(icons, onCraftClick);
  return S;
}

function getWolfSprite(w, spr) {
  if (w.state === 'lunge') {
    if (w.kind === 'alpha') return spr.alphaLunge;
    if (w.kind === 'prowler') return spr.prowlerLunge;
    return spr.timberLunge;
  }
  const f = Math.floor(w.walkPhase) % 2 === 0;
  if (w.kind === 'alpha') return f ? spr.alphaRunA : spr.alphaRunB;
  if (w.kind === 'prowler') return f ? spr.prowlerRunA : spr.prowlerRunB;
  return f ? spr.timberRunA : spr.timberRunB;
}

function getBearSprite(b, spr) {
  if (b.state === 'lunge' || b.state === 'telegraph') return spr.bearAttack;
  return Math.floor(b.walkPhase) % 2 === 0 ? spr.bearWalkA : spr.bearWalkB;
}

function drawGroundShadow(ctx, cx, w, h = 6, alpha = 0.44) {
  ctx.fillStyle = `rgba(12, 8, 6, ${alpha})`;
  const rx = Math.round(w / 2);
  const ry = Math.round(h / 2);
  const x = Math.round(cx);
  const y = Math.round(GROUND + 2);
  // Crisp pixel-stepped shadow oval.
  ctx.fillRect(x - rx + 4, y - ry, w - 8, h);
  ctx.fillRect(x - rx, y - ry + 1, w, Math.max(2, h - 2));
}

function drawMiniHpBar(ctx, cx, topY, w, hp, maxHp, isBoss = false) {
  const bw = Math.round(w);
  const bh = isBoss ? 6 : 4;
  const bx = Math.round(cx - bw / 2);
  const by = Math.round(topY);
  ctx.fillStyle = '#140c08';
  ctx.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
  ctx.fillStyle = '#3a1a18';
  ctx.fillRect(bx, by, bw, bh);
  const fill = Math.max(0, Math.round(bw * (hp / maxHp)));
  ctx.fillStyle = isBoss ? '#ff7a1a' : '#ff4e42';
  ctx.fillRect(bx, by, fill, bh);
  ctx.fillStyle = 'rgba(255, 240, 210, 0.35)';
  ctx.fillRect(bx, by, fill, 1);
}

// Draw the zoomed crisp world layer (everything integer-snapped at cam.zoom).
function drawWorldLayer(ctx, world, cam) {
  const spr = S;
  const camX = Math.round(cam.x);
  const vw = cam.viewWorldW;
  const p = world.player;

  ctx.save();
  ctx.translate(cam.shakeX, cam.shakeY);
  ctx.scale(cam.zoom, cam.zoom);
  ctx.imageSmoothingEnabled = false;

  // Parallax treelines (integer positions).
  const farOff = -Math.round((camX * 0.22) % 960);
  const nearOff = -Math.round((camX * 0.46) % 960);
  ctx.globalAlpha = world.phase === 'night' ? 0.6 : 0.92;
  for (let x = farOff - 960; x < vw + 960; x += 960) {
    ctx.drawImage(farStrip, Math.round(x), GROUND - 124);
  }
  ctx.globalAlpha = world.phase === 'night' ? 0.78 : 1;
  for (let x = nearOff - 960; x < vw + 960; x += 960) {
    ctx.drawImage(nearStrip, Math.round(x), GROUND - 144);
  }
  ctx.globalAlpha = 1;

  // Ground strip (integer tiled).
  const gOff = -Math.round(camX % 640);
  for (let x = gOff - 640; x < vw + 640; x += 640) {
    ctx.drawImage(groundStrip, Math.round(x), GROUND);
  }

  // Gather nodes (trees, rocks, berry bushes, mushrooms, herbs).
  for (const n of world.nodes) {
    if (n.hp <= 0 || !isVisibleX(cam, n.x, 90)) continue;
    const jx = n.shakeT > 0 ? Math.round(Math.sin(n.shakeT * 90) * 2) : 0;
    const sx = Math.round(n.x - camX) + jx;
    let img;
    if (n.kind === 'oak') img = spr.oaks[n.variant % spr.oaks.length];
    else if (n.kind === 'pine') img = spr.pines[n.variant % spr.pines.length];
    else if (n.kind === 'rock') img = spr.rock;
    else if (n.kind === 'bush') img = spr.bush;
    else if (n.kind === 'mushroom') img = spr.mushroom;
    else img = spr.herb;

    const bob = (n.kind === 'mushroom' || n.kind === 'herb') ? Math.round(Math.sin(world.time * 2.4 + n.x) * 1) : 0;
    drawGroundShadow(ctx, sx, Math.min(54, Math.round(img.w * 0.65)), 5, 0.34);
    drawSprite(ctx, img, sx - Math.round(img.w / 2), GROUND - img.h + bob);

    // Active gather progress ring above the node.
    if (p.gatherNode === n && p.gatherT > 0) {
      const isTree = n.kind === 'oak' || n.kind === 'pine';
      const needT = (isTree && p.axe2) ? CONFIG.gatherTime * 0.6 : CONFIG.gatherTime;
      const frac = Math.min(1, p.gatherT / needT);
      const ry = Math.max(46, GROUND - img.h - 14);
      ctx.strokeStyle = '#140c08';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(sx, ry, 10, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#ffc94a';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(sx, ry, 10, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2);
      ctx.stroke();
    }
  }

  // Shelters (drawn behind hero so hero stands snugly under the roof).
  for (const s of world.shelters) {
    if (!isVisibleX(cam, s.x, 100)) continue;
    const sx = Math.round(s.x - camX);
    drawGroundShadow(ctx, sx, spr.shelter.w - 14, 6, 0.36);
    drawSprite(ctx, spr.shelter, sx - Math.round(spr.shelter.w / 2), GROUND - spr.shelter.h + 2);
  }

  // Campfires (logs/stones + animated 3-frame flame).
  const flameIdx = Math.floor(world.time * 8) % spr.flames.length;
  const flameSpr = spr.flames[flameIdx];
  for (const f of world.fires) {
    if (!isVisibleX(cam, f.x, 80)) continue;
    const sx = Math.round(f.x - camX);
    drawGroundShadow(ctx, sx, 46, 6, 0.42);
    drawSprite(ctx, spr.fireBase, sx - Math.round(spr.fireBase.w / 2), GROUND - spr.fireBase.h + 2);
    drawSprite(ctx, flameSpr, sx - Math.round(flameSpr.w / 2), GROUND - flameSpr.h - 4);
  }

  // Wooden defensive palisade walls.
  for (const w of world.walls) {
    if (!isVisibleX(cam, w.x, 80)) continue;
    const sx = Math.round(w.x - camX);
    drawGroundShadow(ctx, sx, spr.wall.w, 6, 0.42);
    ctx.globalAlpha = 0.45 + 0.55 * (w.hp / 3);
    drawSprite(ctx, spr.wall, sx - Math.round(spr.wall.w / 2), GROUND - spr.wall.h + 2);
    ctx.globalAlpha = 1;
    if (w.hp < 3) drawMiniHpBar(ctx, sx, GROUND - spr.wall.h - 6, 30, w.hp, 3);
  }

  // Spike traps.
  for (const t of world.traps) {
    if (!t.armed || !isVisibleX(cam, t.x, 60)) continue;
    const sx = Math.round(t.x - camX);
    drawGroundShadow(ctx, sx, spr.trap.w, 4, 0.35);
    drawSprite(ctx, spr.trap, sx - Math.round(spr.trap.w / 2), GROUND - spr.trap.h + 2);
  }

  // Ambient falling autumn leaves (day/dusk) & drifting fireflies (night).
  if (world.phase !== 'night') {
    for (const l of world.leaves) {
      if (!isVisibleX(cam, l.x, 20)) continue;
      ctx.fillStyle = l.color;
      ctx.fillRect(Math.round(l.x - camX), Math.round(l.y), 3, 2);
    }
  } else {
    for (const f of world.fireflies) {
      if (!isVisibleX(cam, f.x, 20)) continue;
      const a = 0.35 + 0.55 * Math.abs(Math.sin(f.phase * 2.2));
      ctx.fillStyle = `rgba(210, 245, 110, ${a})`;
      ctx.fillRect(Math.round(f.x - camX), Math.round(f.y), 2, 2);
    }
  }

  // Wolves (timber, prowler, alpha) — with ground shadow, fire rim-light & hit flash.
  for (const w of world.wolves) {
    if (!w.active || !isVisibleX(cam, w.x, 100)) continue;
    const img = getWolfSprite(w, spr);
    const sx = Math.round(w.x - camX);
    const flip = w.facing < 0;
    const lungeLift = w.state === 'lunge' ? -6 : 0;
    const dx = sx - Math.round(img.w / 2);
    const dy = GROUND - img.h + 2 + lungeLift;
    drawGroundShadow(ctx, sx, Math.round(img.w * 0.78), 7, 0.48);
    drawSprite(ctx, img, dx, dy, flip);
    drawRimLight(ctx, img, dx, dy, flip, computeFireRim(world, w.x));
    if (w.flashT > 0) drawSprite(ctx, img, dx, dy, flip, 'flash', Math.min(0.92, w.flashT * 6));
    if (w.hp < w.maxHp) drawMiniHpBar(ctx, sx, dy - 7, w.kind === 'alpha' ? 46 : 32, w.hp, w.maxHp);
  }

  // Day 3 Boss Bear — chunky silhouette, shadow, rim-light, hit flash & boss health bar.
  const b = world.bear;
  if (b.active && isVisibleX(cam, b.x, 120)) {
    const img = getBearSprite(b, spr);
    const sx = Math.round(b.x - camX);
    const flip = b.facing < 0;
    const dx = sx - Math.round(img.w / 2);
    const dy = GROUND - img.h + 2;
    drawGroundShadow(ctx, sx, Math.round(img.w * 0.84), 8, 0.54);
    drawSprite(ctx, img, dx, dy, flip);
    drawRimLight(ctx, img, dx, dy, flip, computeFireRim(world, b.x));
    if (b.flashT > 0) drawSprite(ctx, img, dx, dy, flip, 'flash', Math.min(0.92, b.flashT * 6));
    drawMiniHpBar(ctx, sx, dy - 10, 62, b.hp, b.maxHp, true);
  }

  // Hero: crisp 132px survivor with animated walk/swing/hurt frames, Axe / Axe II / Spear & Torch.
  {
    const flip = p.facing < 0;
    const isHurt = p.hurtT > 0.32 || p.hp <= 0;
    const isSwing = p.swingT > 0 && p.hp > 0;
    let body = spr.idle;
    if (isHurt) body = spr.hurt;
    else if (isSwing) body = spr.swing;
    else if (p.moving) body = Math.floor(p.walkPhase) % 2 === 0 ? spr.walkA : spr.walkB;

    const bob = p.hp <= 0 ? 0 : p.moving
      ? -Math.round(Math.abs(Math.sin(p.walkPhase)) * 2)
      : Math.round(Math.sin(world.time * 2.4) * 0.8);
    const px = Math.round(p.x - camX);
    const dx = px - Math.round(body.w / 2);
    const dy = GROUND - body.h + 2 + bob;

    drawGroundShadow(ctx, px, 38, 7, 0.5);
    drawSprite(ctx, body, dx, dy, flip);
    drawRimLight(ctx, body, dx, dy, flip, computeFireRim(world, p.x));

    // Weapon / tool in hand (drawn at exact integer offset relative to hero).
    const useAxe2 = p.axe2;
    if (p.hp > 0) {
      if (isSwing) {
        if (p.spears > 0) {
          const sp = spr.spearHeld;
          const sx = flip ? dx - sp.w + 18 : dx + body.w - 18;
          drawSprite(ctx, sp, sx, dy + 28, flip);
        } else if (p.swingT > 0.14) {
          const up = useAxe2 ? spr.armAxe2Up : spr.armAxeUp;
          const ax = flip ? dx + 2 : dx + body.w - up.w - 2;
          drawSprite(ctx, up, ax, dy + 8, flip);
        } else {
          const st = useAxe2 ? spr.armAxe2Strike : spr.armAxeStrike;
          const ax = flip ? dx - st.w + 22 : dx + body.w - 22;
          drawSprite(ctx, st, ax, dy + 26, flip);
        }
      } else if (p.spears > 0) {
        const sp = spr.spearHeld;
        const sx = flip ? dx - 6 : dx + body.w - sp.w + 6;
        drawSprite(ctx, sp, sx, dy + 32, flip);
      } else {
        const axSpr = useAxe2 ? spr.axe2Idle : spr.axeIdle;
        const ax = flip ? dx + 4 : dx + body.w - axSpr.w - 4;
        drawSprite(ctx, axSpr, ax, dy + 32, flip);
      }
      // Lit torch held forward when active.
      if (p.torchLeft > 0) {
        const tx = flip ? dx - 2 : dx + body.w - spr.torchHeld.w + 2;
        drawSprite(ctx, spr.torchHeld, tx, dy + 22, flip);
      }
    }

    if (p.flashT > 0) drawSprite(ctx, body, dx, dy, flip, 'flash', Math.min(0.88, p.flashT * 6));
  }

  // Flying spear projectiles.
  for (const pr of world.projectiles) {
    if (!pr.active || !isVisibleX(cam, pr.x, 60)) continue;
    const flip = pr.vx < 0;
    const sx = Math.round(pr.x - camX - spr.spearFly.w / 2);
    const sy = Math.round(pr.y - spr.spearFly.h / 2);
    // Motion streak behind spear.
    ctx.fillStyle = 'rgba(255, 240, 180, 0.55)';
    ctx.fillRect(flip ? sx + spr.spearFly.w : sx - 16, sy + 4, 16, 2);
    drawSprite(ctx, spr.spearFly, sx, sy, flip);
  }

  // World-space particles, fire embers and slash arcs.
  drawWorldEffects(ctx, world, cam);
  ctx.restore();
}

// Big pulsing pixel-outlined "!" parry telegraph warning (drawn AFTER darkness so always crystal clear).
function drawTelegraphs(ctx, world, cam) {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const pulse = 1 + 0.18 * Math.sin(world.time * 20);
  const drawWarn = (wx, topWorldY, isBoss) => {
    const sx = worldToScreenX(cam, wx);
    const sy = worldToScreenY(cam, topWorldY) - 24;
    if (sx < 24 || sx > VIEW_W - 24) return;
    const box = Math.round((isBoss ? 44 : 38) * pulse);
    const bx = Math.round(sx - box / 2);
    const by = Math.round(sy - box / 2);
    // Chunky diamond/square warning badge with ember border.
    ctx.fillStyle = '#140c08';
    ctx.fillRect(bx - 3, by - 3, box + 6, box + 6);
    ctx.fillStyle = '#ff3a2a';
    ctx.fillRect(bx, by, box, box);
    ctx.fillStyle = '#ffc94a';
    ctx.fillRect(bx, by, box, 4);
    ctx.font = `900 ${Math.round((isBoss ? 34 : 30) * pulse)}px ${FONT}`;
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#140c08';
    ctx.strokeText('!', sx, sy + 2);
    ctx.fillStyle = '#fff8dc';
    ctx.fillText('!', sx, sy + 2);
  };

  for (const w of world.wolves) {
    if (!w.active || w.state !== 'telegraph') continue;
    const h = getWolfSprite(w, S).h;
    drawWarn(w.x, GROUND - h, w.kind === 'alpha');
  }
  if (world.bear.active && world.bear.state === 'telegraph') {
    const h = getBearSprite(world.bear, S).h;
    drawWarn(world.bear.x, GROUND - h, true);
  }
  ctx.restore();
}

// Chunky pixel-styled off-screen threat arrows on screen edges.
function drawOffscreenArrows(ctx, world, cam) {
  const drawArrow = (x, y, dir, color, label) => {
    ctx.save();
    ctx.fillStyle = '#140c08';
    ctx.beginPath();
    if (dir > 0) { ctx.moveTo(x - 4, y - 16); ctx.lineTo(x + 22, y); ctx.lineTo(x - 4, y + 16); }
    else { ctx.moveTo(x + 4, y - 16); ctx.lineTo(x - 22, y); ctx.lineTo(x + 4, y + 16); }
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = color;
    ctx.beginPath();
    if (dir > 0) { ctx.moveTo(x, y - 11); ctx.lineTo(x + 17, y); ctx.lineTo(x, y + 11); }
    else { ctx.moveTo(x, y - 11); ctx.lineTo(x - 17, y); ctx.lineTo(x, y + 11); }
    ctx.closePath();
    ctx.fill();
    if (label) {
      ctx.font = `900 13px ${FONT}`;
      ctx.textAlign = dir > 0 ? 'right' : 'left';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#140c08';
      const lx = dir > 0 ? x - 8 : x + 8;
      ctx.strokeText(label, lx, y + 1);
      ctx.fillStyle = '#fff4dc';
      ctx.fillText(label, lx, y + 1);
    }
    ctx.restore();
  };

  let leftWolves = 0;
  let rightWolves = 0;
  for (const w of world.wolves) {
    if (!w.active) continue;
    const sx = worldToScreenX(cam, w.x);
    if (sx < -36) leftWolves++;
    else if (sx > VIEW_W + 36) rightWolves++;
  }
  if (leftWolves > 0) drawArrow(30, 440, -1, '#ff4e42', leftWolves > 1 ? `×${leftWolves}` : 'WOLF');
  if (rightWolves > 0) drawArrow(VIEW_W - 30, 440, 1, '#ff4e42', rightWolves > 1 ? `×${rightWolves}` : 'WOLF');

  if (world.bear.active) {
    const sx = worldToScreenX(cam, world.bear.x);
    if (sx < -46) drawArrow(30, 392, -1, '#ff9a1a', 'BEAR');
    else if (sx > VIEW_W + 46) drawArrow(VIEW_W - 30, 392, 1, '#ff9a1a', 'BEAR');
  }
}

export function renderFrame(ctx, world, cam) {
  ctx.imageSmoothingEnabled = false;
  drawSkyAndAtmosphere(ctx, world, cam);
  drawWorldLayer(ctx, world, cam);
  drawDarknessAndFirelight(ctx, world, cam);
  drawNightEmissives(ctx, world, cam, S, getWolfSprite, getBearSprite);
  drawWeather(ctx, world, cam);
  drawTelegraphs(ctx, world, cam);
  drawOffscreenArrows(ctx, world, cam);
  drawScreenEffects(ctx, world, cam, S.icons, getInventorySlotCenters());
  updateHud(world, cam);
}
