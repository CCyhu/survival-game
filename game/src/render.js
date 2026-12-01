// Crisp pixel-art world renderer: orchestrates sky, parallax/environment, dynamic sun/fire shadows, AO,
// high-detail animated sprites, campfire fuel bars, quantized lighting, weather, telegraphs, juice & HUD.
import { CONFIG, FONT } from './config.js';
import { heroFrames, wolfFrames, bearFrames } from './sprites-characters.js';
import { propFrames, iconFrames } from './sprites-props.js';
import { drawSprite } from './pixelart.js';
import { isVisibleX, worldToScreenX, worldToScreenY } from './camera.js';
import {
  initEnvironment,
  drawParallaxLayers,
  drawGroundAndDecals,
  drawAmbientCritters,
} from './environment.js';
import {
  drawSkyAndAtmosphere,
  drawAmbientOcclusion,
  drawDynamicShadow,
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
  initEnvironment(props);
  initHud(icons, onCraftClick);
  return S;
}

function getWolfSprite(w, spr) {
  const pfx = w.kind === 'alpha' ? 'alpha' : w.kind === 'prowler' ? 'prowler' : 'timber';
  if (w.state === 'lunge') return spr[`${pfx}Lunge`];
  if (w.state === 'telegraph') return spr[`${pfx}Crouch`];
  const f = Math.abs(Math.floor(w.walkPhase)) % 4;
  return spr[`${pfx}Run${f}`];
}

function getBearSprite(b, spr) {
  if (b.state === 'lunge' || b.state === 'telegraph') return spr.bearAttack;
  const f = Math.abs(Math.floor(b.walkPhase)) % 4;
  return spr[`bearWalk${f}`];
}

function drawMiniBar(ctx, cx, topY, w, val, maxVal, fillCol, h = 4) {
  const bw = Math.round(w);
  const bx = Math.round(cx - bw / 2);
  const by = Math.round(topY);
  ctx.fillStyle = '#140c08';
  ctx.fillRect(bx - 1, by - 1, bw + 2, h + 2);
  ctx.fillStyle = '#2b1a14';
  ctx.fillRect(bx, by, bw, h);
  const fill = Math.max(0, Math.round(bw * (val / Math.max(1, maxVal))));
  ctx.fillStyle = fillCol;
  ctx.fillRect(bx, by, fill, h);
  ctx.fillStyle = 'rgba(255, 244, 214, 0.35)';
  ctx.fillRect(bx, by, fill, 1);
}

// Draw the zoomed crisp world layer (everything integer-snapped at cam.zoom = 2).
function drawWorldLayer(ctx, world, cam) {
  const spr = S;
  const camX = Math.round(cam.x);
  const p = world.player;

  ctx.save();
  ctx.translate(cam.shakeX, cam.shakeY);
  ctx.scale(cam.zoom, cam.zoom);
  ctx.imageSmoothingEnabled = false;

  // 1. Parallax forest layers & golden sunbeams
  drawParallaxLayers(ctx, world, cam);

  // 2. Detailed ground floor, campfire earth hearth, stumps, pebbles, rain puddles & swaying grass/wildflowers
  drawGroundAndDecals(ctx, world, cam, spr);

  // 3. Gather nodes (trees with subtle breeze sway, 3 rock variants, bushes, mushrooms, herbs)
  for (const n of world.nodes) {
    if (n.hp <= 0 || !isVisibleX(cam, n.x, 100)) continue;
    const jx = n.shakeT > 0 ? Math.round(Math.sin(n.shakeT * 90) * 2) : 0;
    const isTree = n.kind === 'oak' || n.kind === 'pine';
    const breeze = isTree ? Math.round(Math.sin(world.time * (world.weather === 'rain' ? 3.2 : 1.5) + n.x * 0.05) * 0.6) : 0;
    const sx = Math.round(n.x - camX) + jx + breeze;

    let img;
    if (n.kind === 'oak') img = spr.oaks[n.variant % spr.oaks.length];
    else if (n.kind === 'pine') img = spr.pines[n.variant % spr.pines.length];
    else if (n.kind === 'rock') img = spr.rocks[n.variant % spr.rocks.length];
    else if (n.kind === 'bush') img = spr.bush;
    else if (n.kind === 'mushroom') img = spr.mushroom;
    else img = spr.herb;

    const bob = (n.kind === 'mushroom' || n.kind === 'herb') ? Math.round(Math.sin(world.time * 2.4 + n.x) * 0.7) : 0;
    const dx = sx - Math.round(img.w / 2);
    const dy = GROUND - img.h + 2 + bob;

    drawDynamicShadow(ctx, world, img, n.x, GROUND, false, camX);
    drawAmbientOcclusion(ctx, Math.round(n.x - camX), isTree ? 34 : Math.min(48, Math.round(img.w * 0.78)), 5, 0.38);
    drawSprite(ctx, img, dx, dy);
    if (isTree || n.kind === 'rock') drawRimLight(ctx, img, dx, dy, false, computeFireRim(world, n.x));

    // Active gather progress ring above the node
    if (p.gatherNode === n && p.gatherT > 0) {
      const needT = (isTree && p.axe2) ? CONFIG.gatherTime * 0.6 : CONFIG.gatherTime;
      const frac = Math.min(1, p.gatherT / needT);
      const ry = Math.max(46, GROUND - img.h - 12);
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

  // 4. Shelters (behind hero so hero stands snugly beneath the thatched roof + lantern)
  for (const s of world.shelters) {
    if (!isVisibleX(cam, s.x, 110)) continue;
    const sx = Math.round(s.x - camX);
    const dx = sx - Math.round(spr.shelter.w / 2);
    const dy = GROUND - spr.shelter.h + 3;
    drawDynamicShadow(ctx, world, spr.shelter, s.x, GROUND, false, camX);
    drawAmbientOcclusion(ctx, sx, spr.shelter.w - 16, 6, 0.40);
    drawSprite(ctx, spr.shelter, dx, dy);
  }

  // 5. Campfires (stone pit + 6-frame blazing / 3-frame low dying flames + crisp world fuel bar!)
  for (let i = 0; i < world.fires.length; i++) {
    const f = world.fires[i];
    if (!isVisibleX(cam, f.x, 80)) continue;
    const fuel = f.fuel ?? CONFIG.fireMaxFuel;
    const sx = Math.round(f.x - camX);
    drawAmbientOcclusion(ctx, sx, 48, 6, 0.46);
    const baseSpr = fuel > 0 ? spr.fireBase : spr.fireBaseOut;
    drawSprite(ctx, baseSpr, sx - Math.round(baseSpr.w / 2), GROUND - baseSpr.h + 3);
    if (fuel > 0) {
      const low = fuel < 28;
      const arr = low ? spr.flamesLow : spr.flames;
      const flameSpr = arr[(Math.floor(world.time * 10) + i) % arr.length];
      drawSprite(ctx, flameSpr, sx - Math.round(flameSpr.w / 2), GROUND - flameSpr.h - (low ? 4 : 6));
    }
    // Crisp mini fuel gauge tucked cleanly below/above the campfire hearth
    const fCol = fuel <= 0 ? '#74707c' : fuel < 28 ? '#ff4e42' : '#ff9e2c';
    drawMiniBar(ctx, sx, GROUND + 6, 36, fuel, CONFIG.fireMaxFuel, fCol, 3);
  }

  // 6. Defensive Walls (Tier 1 Timber Palisade vs Tier 2 Stone-Reinforced Fort Wall!)
  for (const w of world.walls) {
    if (!isVisibleX(cam, w.x, 80)) continue;
    const sx = Math.round(w.x - camX);
    const isStone = (w.tier || 1) >= 2;
    const img = isStone ? spr.wallStone : spr.wall;
    const maxHp = w.maxHp || (isStone ? CONFIG.wallStoneHp : CONFIG.wallWoodHp);
    const dx = sx - Math.round(img.w / 2);
    const dy = GROUND - img.h + 3;
    drawDynamicShadow(ctx, world, img, w.x, GROUND, false, camX);
    drawAmbientOcclusion(ctx, sx, img.w + 2, 6, 0.44);
    ctx.globalAlpha = 0.52 + 0.48 * (w.hp / maxHp);
    drawSprite(ctx, img, dx, dy);
    ctx.globalAlpha = 1;
    drawRimLight(ctx, img, dx, dy, false, computeFireRim(world, w.x));
    if (w.hp < maxHp) {
      drawMiniBar(ctx, sx, dy - 6, isStone ? 36 : 30, w.hp, maxHp, isStone ? '#9ec6ff' : '#ff6b57', 4);
    }
  }

  // 7. Spike Traps
  for (const t of world.traps) {
    if (!t.armed || !isVisibleX(cam, t.x, 60)) continue;
    const sx = Math.round(t.x - camX);
    drawAmbientOcclusion(ctx, sx, spr.trap.w, 4, 0.36);
    drawSprite(ctx, spr.trap, sx - Math.round(spr.trap.w / 2), GROUND - spr.trap.h + 3);
  }

  // 8. Ambient leaves & glowing fireflies
  drawAmbientCritters(ctx, world, cam);

  // 9. Wolves (Timber, Prowler, Alpha) — dynamic shadow, AO, 4-frame run/crouch/lunge, fire rim & hit flash
  for (const w of world.wolves) {
    if (!w.active || !isVisibleX(cam, w.x, 100)) continue;
    const img = getWolfSprite(w, spr);
    const sx = Math.round(w.x - camX);
    const flip = w.facing < 0;
    const lungeLift = w.state === 'lunge' ? -6 : 0;
    const dx = sx - Math.round(img.w / 2);
    const dy = GROUND - img.h + 3 + lungeLift;
    drawDynamicShadow(ctx, world, img, w.x, GROUND, flip, camX);
    drawAmbientOcclusion(ctx, sx, Math.round(img.w * 0.72), 6, 0.46);
    drawSprite(ctx, img, dx, dy, flip);
    drawRimLight(ctx, img, dx, dy, flip, computeFireRim(world, w.x));
    if (w.flashT > 0) drawSprite(ctx, img, dx, dy, flip, 'flash', Math.min(0.92, w.flashT * 6));
    if (w.hp < w.maxHp) drawMiniBar(ctx, sx, dy - 7, w.kind === 'alpha' ? 48 : 34, w.hp, w.maxHp, '#ff4e42', 4);
  }

  // 10. Day 3 Boss Bear
  const b = world.bear;
  if (b.active && isVisibleX(cam, b.x, 120)) {
    const img = getBearSprite(b, spr);
    const sx = Math.round(b.x - camX);
    const flip = b.facing < 0;
    const dx = sx - Math.round(img.w / 2);
    const dy = GROUND - img.h + 3;
    drawDynamicShadow(ctx, world, img, b.x, GROUND, flip, camX);
    drawAmbientOcclusion(ctx, sx, Math.round(img.w * 0.80), 8, 0.54);
    drawSprite(ctx, img, dx, dy, flip);
    drawRimLight(ctx, img, dx, dy, flip, computeFireRim(world, b.x));
    if (b.flashT > 0) drawSprite(ctx, img, dx, dy, flip, 'flash', Math.min(0.92, b.flashT * 6));
    drawMiniBar(ctx, sx, dy - 10, 64, b.hp, b.maxHp, '#ff7a1a', 6);
  }

  // 11. Hero: breathing idle×2, 4-frame walk, swing brace, hurt, kneeling fallen + Axe/Axe II/Spear/Torch!
  {
    const flip = p.facing < 0;
    const isDead = p.hp <= 0;
    const isHurt = !isDead && p.hurtT > 0.32;
    const isSwing = !isDead && p.swingT > 0;
    let body;
    if (isDead) {
      body = spr.fallen;
    } else if (isHurt) {
      body = spr.hurt;
    } else if (isSwing) {
      body = spr.swing;
    } else if (p.moving) {
      const wf = Math.abs(Math.floor(p.walkPhase * 1.4)) % 4;
      body = spr[`walk${wf}`];
    } else {
      body = Math.floor(world.time * 2.2) % 2 === 0 ? spr.idleA : spr.idleB;
    }

    const px = Math.round(p.x - camX);
    const dx = px - Math.round(body.w / 2);
    const dy = GROUND - body.h + 3;

    drawDynamicShadow(ctx, world, body, p.x, GROUND, flip, camX);
    drawAmbientOcclusion(ctx, px, isDead ? 66 : 42, 6, 0.50);
    drawSprite(ctx, body, dx, dy, flip);
    drawRimLight(ctx, body, dx, dy, flip, computeFireRim(world, p.x));

    // Held weapon / tool at exact integer offsets relative to the 56x74 blocky voxel hero
    if (!isDead) {
      const useAxe2 = p.axe2;
      if (isSwing) {
        if (p.spears > 0) {
          const sp = spr.spearHeld;
          const sx = flip ? dx - sp.w + 26 : dx + body.w - 26;
          drawSprite(ctx, sp, sx, dy + 35, flip);
        } else if (p.swingT > 0.14) {
          const up = useAxe2 ? spr.armAxe2Up : spr.armAxeUp;
          const ax = flip ? dx + 6 : dx + body.w - up.w - 6;
          drawSprite(ctx, up, ax, dy + 10, flip);
        } else {
          const st = useAxe2 ? spr.armAxe2Strike : spr.armAxeStrike;
          const ax = flip ? dx - st.w + 26 : dx + body.w - 26;
          drawSprite(ctx, st, ax, dy + 28, flip);
        }
      } else if (p.spears > 0) {
        const sp = spr.spearHeld;
        const sx = flip ? dx - 10 : dx + body.w - sp.w + 10;
        drawSprite(ctx, sp, sx, dy + 38, flip);
      } else {
        const axSpr = useAxe2 ? spr.axe2Idle : spr.axeIdle;
        const ax = flip ? dx + 3 : dx + body.w - axSpr.w - 3;
        drawSprite(ctx, axSpr, ax, dy + 32, flip);
      }
      // Animated 3-frame lit torch held forward
      if (p.torchLeft > 0) {
        const tSpr = spr.torchHeld[Math.floor(world.time * 10) % spr.torchHeld.length];
        const tx = flip ? dx + 1 : dx + body.w - tSpr.w - 1;
        drawSprite(ctx, tSpr, tx, dy + 25, flip);
      }
    }

    if (p.flashT > 0) drawSprite(ctx, body, dx, dy, flip, 'flash', Math.min(0.88, p.flashT * 6));
  }

  // 12. Flying spear projectiles
  for (const pr of world.projectiles) {
    if (!pr.active || !isVisibleX(cam, pr.x, 60)) continue;
    const flip = pr.vx < 0;
    const sx = Math.round(pr.x - camX - spr.spearFly.w / 2);
    const sy = Math.round(pr.y - spr.spearFly.h / 2);
    ctx.fillStyle = 'rgba(255, 240, 180, 0.58)';
    ctx.fillRect(flip ? sx + spr.spearFly.w : sx - 18, sy + 4, 18, 2);
    drawSprite(ctx, spr.spearFly, sx, sy, flip);
  }

  // 13. World-space particles (smoke, dust, chips, embers, sparks), parry shockwave rings & slash arcs
  drawWorldEffects(ctx, world, cam);
  ctx.restore();
}

// Pulsing pixel-outlined "!" parry telegraph warning (drawn AFTER darkness so always unmistakable).
function drawTelegraphs(ctx, world, cam) {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const pulse = 1 + 0.16 * Math.sin(world.time * 20);
  const drawWarn = (wx, topWorldY, isBoss) => {
    const sx = worldToScreenX(cam, wx);
    const sy = worldToScreenY(cam, topWorldY) - 24;
    if (sx < 24 || sx > VIEW_W - 24) return;
    const box = Math.round((isBoss ? 44 : 38) * pulse);
    const bx = Math.round(sx - box / 2);
    const by = Math.round(sy - box / 2);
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
