// 2D Canvas renderer for Emberwood Survival: pre-renders static sky/mountain
// and parallax forest layers onto offscreen canvases, applies DPR scaling (max 2x),
// renders the scrolling 2400px clearing with articulated characters, wolves,
// structures and atmospheric lighting, and paints the non-overlapping HUD.

import {
  BUILD, DAY, DAY_LENGTH, FIELD, FONT, NODES, PLAYER, TOKENS, TORCH, TYPE, WOLF, WORLD,
} from './config.js';
import { SLOT_LABELS, SLOT_NAMES } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

/** Shared HUD hitboxes so pointer clicks in main.js match the painted slots and craft bar. */
export const INVENTORY_GEOMETRY = { x: 16, y: 632, size: 64, gap: 10, count: 5 };
export const CRAFT_GEOMETRY = {
  x: 398,
  y: 632,
  w: 88,
  h: 64,
  gap: 8,
  items: [
    { key: 'B', label: 'Fire', cost: '4W 2S', action: 'buildFire' },
    { key: 'Q', label: 'Wall', cost: '4W', action: 'buildWall' },
    { key: 'R', label: 'Trap', cost: '2W 2S', action: 'buildTrap' },
    { key: 'T', label: 'Torch', cost: '1W', action: 'craftTorch' },
    { key: 'C', label: 'Roast', cost: '1M @Fire', action: 'cookMeat' },
    { key: 'U', label: 'Axe II', cost: '4W 4S', action: 'upgradeAxe' },
  ],
};

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function hexRgb(hex) {
  return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
}

function mixHex(a, b, t) {
  const ca = hexRgb(a);
  const cb = hexRgb(b);
  return `rgb(${Math.round(lerp(ca[0], cb[0], t))}, ${Math.round(lerp(ca[1], cb[1], t))}, ${Math.round(lerp(ca[2], cb[2], t))})`;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const fonts = new Map();
  const layers = { day: null, dusk: null, night: null };
  const forestStrips = { day: null, dusk: null, night: null };

  function resize() {
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  function text(value, x, y, size, color, align, weight, outline, tabular) {
    const key = `${weight || ''}:${size}:${tabular ? 't' : 'p'}`;
    if (!fonts.has(key)) fonts.set(key, `${weight ? weight + ' ' : ''}${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align || 'left';
    context.textBaseline = 'alphabetic';
    if (outline) {
      context.strokeStyle = outline;
      context.lineWidth = Math.max(3, size / 4.5);
      context.lineJoin = 'round';
      context.strokeText(value, x, y);
    }
    context.fillText(value, x, y);
  }

  function skyColors(dark) {
    if (dark < 0.5) {
      const t = dark * 2;
      return {
        top: mixHex(TOKENS.sky.day.top, TOKENS.sky.dusk.top, t),
        bottom: mixHex(TOKENS.sky.day.bottom, TOKENS.sky.dusk.bottom, t),
      };
    }
    const t = (dark - 0.5) * 2;
    return {
      top: mixHex(TOKENS.sky.dusk.top, TOKENS.sky.night.top, t),
      bottom: mixHex(TOKENS.sky.dusk.bottom, TOKENS.sky.night.bottom, t),
    };
  }

  function paintStaticSky(layer, dark) {
    const ctx = layer.getContext('2d');
    const colors = skyColors(dark);
    const grad = ctx.createLinearGradient(0, 0, 0, FIELD.groundY);
    grad.addColorStop(0, colors.top);
    grad.addColorStop(1, colors.bottom);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, FIELD.width, FIELD.groundY);

    // Distant jagged alpine ridge.
    ctx.fillStyle = mixHex(TOKENS.mountainFar, TOKENS.nightShade, dark * 0.72);
    ctx.beginPath();
    ctx.moveTo(0, FIELD.groundY);
    const peaks = [0, 140, 290, 440, 610, 790, 960, 1140, 1280];
    const heights = [125, 195, 150, 230, 165, 215, 145, 200, 130];
    for (let i = 0; i < peaks.length; i += 1) {
      ctx.lineTo(peaks[i], FIELD.groundY - heights[i]);
    }
    ctx.lineTo(FIELD.width, FIELD.groundY);
    ctx.closePath();
    ctx.fill();

    // Soft atmospheric valley mist over mountain bases.
    const mist = ctx.createLinearGradient(0, FIELD.groundY - 130, 0, FIELD.groundY);
    mist.addColorStop(0, 'rgba(255, 255, 255, 0)');
    mist.addColorStop(1, dark > 0.6 ? 'rgba(28, 46, 72, 0.34)' : 'rgba(235, 240, 224, 0.28)');
    ctx.fillStyle = mist;
    ctx.fillRect(0, FIELD.groundY - 130, FIELD.width, 130);
  }

  function paintForestStrip(strip, dark) {
    const ctx = strip.getContext('2d');
    const w = strip.width;
    const gy = FIELD.groundY;

    // Far rolling hill silhouette.
    ctx.fillStyle = mixHex(TOKENS.hillFar, TOKENS.nightShade, dark * 0.7);
    ctx.beginPath();
    ctx.moveTo(0, gy);
    for (let x = 0; x <= w; x += 64) {
      const a = (x / w) * Math.PI * 2;
      ctx.lineTo(x, gy - 84 - Math.sin(a * 2 + 1.0) * 32 - Math.cos(a * 3) * 14);
    }
    ctx.lineTo(w, gy);
    ctx.closePath();
    ctx.fill();

    // Background pine silhouettes along the ridge.
    const pineSpots = [70, 175, 310, 445, 590, 735, 880, 1020, 1165, 1315, 1465, 1595, 1730];
    ctx.fillStyle = mixHex(TOKENS.pine, TOKENS.nightShade, dark * 0.72);
    for (let i = 0; i < pineSpots.length; i += 1) {
      const px = pineSpots[i];
      const ph = 115 + ((i * 53) % 75);
      const base = gy - 36;
      for (let tier = 0; tier < 3; tier += 1) {
        const ty = base - tier * (ph * 0.25);
        const tw = 34 - tier * 7;
        const th = ph * 0.45;
        ctx.beginPath();
        ctx.moveTo(px - tw, ty);
        ctx.lineTo(px, ty - th);
        ctx.lineTo(px + tw, ty);
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillRect(px - 4, base - 10, 8, 14);
    }

    // Near wooded hill.
    ctx.fillStyle = mixHex(TOKENS.hillNear, TOKENS.nightShade, dark * 0.7);
    ctx.beginPath();
    ctx.moveTo(0, gy);
    for (let x = 0; x <= w; x += 64) {
      const a = (x / w) * Math.PI * 2;
      ctx.lineTo(x, gy - 38 - Math.sin(a * 3 + 3.2) * 18);
    }
    ctx.lineTo(w, gy);
    ctx.closePath();
    ctx.fill();
  }

  function buildLayers() {
    for (const [name, dark] of [['day', 0], ['dusk', 0.5], ['night', 1]]) {
      const sky = document.createElement('canvas');
      sky.width = FIELD.width;
      sky.height = FIELD.groundY;
      paintStaticSky(sky, dark);
      layers[name] = sky;

      const strip = document.createElement('canvas');
      strip.width = 1800;
      strip.height = FIELD.groundY;
      paintForestStrip(strip, dark);
      forestStrips[name] = strip;
    }
  }

  function drawBackground(state, dark) {
    const drawCrossFade = (map, sx, sy, sw, sh, dx, dy, dw, dh) => {
      if (dark <= 0.5) {
        context.drawImage(map.day, sx, sy, sw, sh, dx, dy, dw, dh);
        if (dark > 0) {
          context.globalAlpha = dark * 2;
          context.drawImage(map.dusk, sx, sy, sw, sh, dx, dy, dw, dh);
          context.globalAlpha = 1;
        }
      } else {
        context.drawImage(map.dusk, sx, sy, sw, sh, dx, dy, dw, dh);
        context.globalAlpha = (dark - 0.5) * 2;
        context.drawImage(map.night, sx, sy, sw, sh, dx, dy, dw, dh);
        context.globalAlpha = 1;
      }
    };

    drawCrossFade(layers, 0, 0, FIELD.width, FIELD.groundY, 0, 0, FIELD.width, FIELD.groundY);
    drawCelestials(state, dark);

    // Parallax mid-forest strip scrolled at 0.45x camera speed.
    const offset = Math.round(state.cameraX * 0.45);
    const maxOffset = Math.max(0, 1800 - FIELD.width);
    const clampedOffset = Math.min(maxOffset, Math.max(0, offset));
    drawCrossFade(forestStrips, clampedOffset, 0, FIELD.width, FIELD.groundY, 0, 0, FIELD.width, FIELD.groundY);
  }

  function drawCelestials(state, dark) {
    const t = state.time;
    const dayAndDusk = DAY.daySeconds + DAY.duskSeconds;

    if (dark > 0.25) {
      const starAlpha = Math.min(1, (dark - 0.25) / 0.55);
      for (const star of state.stars) {
        context.globalAlpha = starAlpha * (0.35 + 0.65 * Math.abs(Math.sin(state.elapsed * 0.8 + star.tw)));
        context.fillStyle = '#f4f1de';
        context.beginPath();
        context.arc(star.x, star.y, star.r, 0, Math.PI * 2);
        context.fill();
      }
      context.globalAlpha = 1;
    }

    if (t < dayAndDusk) {
      const arc = t / dayAndDusk;
      const sx = 130 + arc * 1020;
      const sy = 160 - Math.sin(arc * Math.PI) * 85;
      const sunCol = mixHex(TOKENS.sun, '#ff8e53', Math.min(1, dark * 1.4));
      context.fillStyle = `rgba(255, 216, 115, ${0.22 * (1 - dark * 0.5)})`;
      context.beginPath();
      context.arc(sx, sy, 56, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = sunCol;
      context.beginPath();
      context.arc(sx, sy, 32, 0, Math.PI * 2);
      context.fill();
    } else {
      const nightArc = (t - dayAndDusk) / DAY.nightSeconds;
      const mx = 860 + nightArc * 260;
      const my = 152 - Math.sin(nightArc * Math.PI) * 28;
      context.fillStyle = 'rgba(244, 241, 222, 0.16)';
      context.beginPath();
      context.arc(mx, my, 48, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = TOKENS.moon;
      context.beginPath();
      context.arc(mx, my, 26, 0, Math.PI * 2);
      context.fill();
      // Subtle moon craters.
      context.fillStyle = 'rgba(180, 178, 160, 0.35)';
      context.beginPath();
      context.arc(mx - 7, my - 5, 5, 0, Math.PI * 2);
      context.arc(mx + 8, my + 6, 3.5, 0, Math.PI * 2);
      context.arc(mx + 2, my - 9, 2.5, 0, Math.PI * 2);
      context.fill();
    }

    // Soft clouds across the upper sky.
    const cloudCol = dark < 0.5
      ? mixHex('#ffffff', '#f5b384', dark * 2)
      : mixHex('#f5b384', '#223652', (dark - 0.5) * 2);
    context.fillStyle = cloudCol;
    context.globalAlpha = dark > 0.7 ? 0.25 : 0.48;
    for (const c of state.clouds) {
      context.beginPath();
      context.arc(c.x, c.y, c.w * 0.22, 0, Math.PI * 2);
      context.arc(c.x + c.w * 0.22, c.y - 8, c.w * 0.28, 0, Math.PI * 2);
      context.arc(c.x + c.w * 0.48, c.y, c.w * 0.2, 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;
  }

  function drawGround(state, dark) {
    const gy = FIELD.groundY;
    // Deep soil gradient.
    const grad = context.createLinearGradient(0, gy, 0, FIELD.height);
    grad.addColorStop(0, mixHex(TOKENS.ground, '#22170f', dark * 0.6));
    grad.addColorStop(1, mixHex(TOKENS.groundDeep, '#140e09', dark * 0.65));
    context.fillStyle = grad;
    context.fillRect(0, gy, FIELD.width, FIELD.height - gy);

    // Grass verge strip.
    context.fillStyle = mixHex(TOKENS.groundTop, '#24351c', dark * 0.62);
    context.fillRect(0, gy, FIELD.width, 12);

    // World-anchored grass tufts and small pebbles scrolling with camera.
    const startX = Math.floor(state.cameraX / 54) * 54;
    const endX = state.cameraX + FIELD.width + 54;
    context.strokeStyle = mixHex(TOKENS.groundTop, '#283b1f', dark * 0.62);
    context.lineWidth = 2;
    for (let wx = startX; wx <= endX; wx += 54) {
      const sx = wx - state.cameraX;
      const h = 7 + ((wx * 29) % 8);
      context.beginPath();
      context.moveTo(sx, gy + 11);
      context.lineTo(sx - 4, gy + 11 - h);
      context.moveTo(sx + 6, gy + 11);
      context.lineTo(sx + 10, gy + 11 - h * 0.85);
      context.stroke();
      if (wx % 162 === 0) {
        context.fillStyle = mixHex('#6d6258', '#2a2520', dark * 0.6);
        context.beginPath();
        context.ellipse(sx + 24, gy + 24, 7, 3.5, 0, 0, Math.PI * 2);
        context.fill();
      }
    }
  }

  function drawNode(node, dark, time, camX, isTarget) {
    const x = node.x - camX;
    if (x < -120 || x > FIELD.width + 120) return;
    const gy = FIELD.groundY;
    const shakeX = node.hitShake > 0 ? Math.sin(node.hitShake * 28) * 4 * node.hitShake : 0;

    if (!node.alive) {
      context.fillStyle = mixHex(node.kind === 'rock' ? TOKENS.rockDark : TOKENS.treeTrunk, '#1a1a1a', dark * 0.55);
      if (node.kind === 'rock') {
        context.beginPath();
        context.ellipse(x, gy - 5, 20, 7, 0, 0, Math.PI * 2);
        context.fill();
      } else if (node.kind === 'bush') {
        context.beginPath();
        context.ellipse(x, gy - 4, 14, 5, 0, 0, Math.PI * 2);
        context.fill();
      } else {
        context.fillRect(x - 11, gy - 15, 22, 15);
        context.fillStyle = mixHex('#9e744c', '#3c2d1f', dark * 0.55);
        context.beginPath();
        context.ellipse(x, gy - 15, 11, 3.5, 0, 0, Math.PI * 2);
        context.fill();
      }
      return;
    }

    const sway = Math.sin(time * 1.3 + node.sway) * 2.5;
    const sc = node.scale || 1;

    if (node.kind === 'oak') {
      const tx = x + shakeX;
      // Trunk + branches.
      context.fillStyle = mixHex(TOKENS.treeTrunk, '#24170c', dark * 0.55);
      context.beginPath();
      context.moveTo(tx - 13 * sc, gy);
      context.lineTo(tx - 8 * sc + sway * 0.25, gy - 112 * sc);
      context.lineTo(tx + 8 * sc + sway * 0.25, gy - 112 * sc);
      context.lineTo(tx + 13 * sc, gy);
      context.closePath();
      context.fill();
      // Bark shading strip.
      context.fillStyle = mixHex(TOKENS.treeBark, '#180f07', dark * 0.55);
      context.fillRect(tx + 2 * sc, gy - 100 * sc, 5 * sc, 100 * sc);

      // Foliage clusters — drawn as separate filled shapes so arcs never notch!
      const baseHex = TOKENS.treeCanopy[node.canopy % TOKENS.treeCanopy.length];
      const darkFoliage = mixHex(baseHex, '#18120c', 0.24 + dark * 0.45);
      const mainFoliage = mixHex(baseHex, '#1a140e', dark * 0.5);
      const lightFoliage = mixHex(baseHex, '#ffe49e', 0.22 * (1 - dark));

      const puffs = [
        [tx - 28 * sc + sway, gy - 124 * sc, 33 * sc, darkFoliage],
        [tx + 28 * sc + sway, gy - 122 * sc, 32 * sc, darkFoliage],
        [tx + sway, gy - 134 * sc, 38 * sc, mainFoliage],
        [tx - 12 * sc + sway, gy - 156 * sc, 32 * sc, mainFoliage],
        [tx + 14 * sc + sway, gy - 152 * sc, 29 * sc, mainFoliage],
        [tx - 4 * sc + sway, gy - 166 * sc, 24 * sc, lightFoliage],
      ];
      for (const [px, py, pr, col] of puffs) {
        context.fillStyle = col;
        context.beginPath();
        context.arc(px, py, pr, 0, Math.PI * 2);
        context.fill();
      }
    } else if (node.kind === 'pine') {
      const tx = x + shakeX;
      context.fillStyle = mixHex(TOKENS.treeTrunk, '#24170c', dark * 0.55);
      context.fillRect(tx - 8 * sc, gy - 44 * sc, 16 * sc, 44 * sc);
      const colMain = mixHex(TOKENS.pineCanopy, '#101d15', dark * 0.58);
      const colShadow = mixHex('#1d3523', '#0b140e', dark * 0.58);
      for (let tier = 0; tier < 3; tier += 1) {
        const ty = gy - (36 + tier * 38) * sc;
        const tw = (44 - tier * 10) * sc;
        const th = (58 - tier * 6) * sc;
        context.fillStyle = colShadow;
        context.beginPath();
        context.moveTo(tx - tw + sway * 0.4, ty);
        context.lineTo(tx + sway * (0.5 + tier * 0.2), ty - th);
        context.lineTo(tx + tw + sway * 0.4, ty);
        context.closePath();
        context.fill();
        context.fillStyle = colMain;
        context.beginPath();
        context.moveTo(tx - tw + sway * 0.4, ty);
        context.lineTo(tx + sway * (0.5 + tier * 0.2), ty - th);
        context.lineTo(tx + 4 * sc + sway * 0.4, ty);
        context.closePath();
        context.fill();
      }
    } else if (node.kind === 'rock') {
      const rx = x + shakeX;
      context.fillStyle = mixHex(TOKENS.rock, '#2d323b', dark * 0.52);
      context.beginPath();
      context.moveTo(rx - 36, gy);
      context.lineTo(rx - 26, gy - 40);
      context.lineTo(rx + 2, gy - 54);
      context.lineTo(rx + 32, gy - 24);
      context.lineTo(rx + 34, gy);
      context.closePath();
      context.fill();

      context.fillStyle = mixHex(TOKENS.rockDark, '#20242c', dark * 0.52);
      context.beginPath();
      context.moveTo(rx + 2, gy - 54);
      context.lineTo(rx + 32, gy - 24);
      context.lineTo(rx + 34, gy);
      context.lineTo(rx + 6, gy);
      context.closePath();
      context.fill();

      context.fillStyle = mixHex(TOKENS.rockLight, '#4c525c', dark * 0.52);
      context.beginPath();
      context.moveTo(rx - 26, gy - 40);
      context.lineTo(rx + 2, gy - 54);
      context.lineTo(rx - 4, gy - 26);
      context.lineTo(rx - 22, gy - 20);
      context.closePath();
      context.fill();

      // Moss cap.
      context.fillStyle = mixHex(TOKENS.bush, '#1f3319', dark * 0.55);
      context.beginPath();
      context.ellipse(rx - 6, gy - 46, 13, 5, -0.25, 0, Math.PI * 2);
      context.fill();
    } else {
      const bx = x + shakeX;
      const bushDark = mixHex(TOKENS.bush, '#1a2e14', dark * 0.55);
      const bushLight = mixHex(TOKENS.bushLight, '#27421f', dark * 0.55);
      for (const [ox, oy, r, col] of [[-18, -18, 21, bushDark], [18, -18, 21, bushDark], [0, -30, 25, bushLight]]) {
        context.fillStyle = col;
        context.beginPath();
        context.arc(bx + ox, gy + oy, r, 0, Math.PI * 2);
        context.fill();
      }
      for (const [ox, oy] of [[-14, -24], [8, -36], [19, -20], [-2, -13], [-19, -11]]) {
        context.fillStyle = mixHex(TOKENS.berry, '#6e1919', dark * 0.4);
        context.beginPath();
        context.arc(bx + ox, gy + oy, 4.3, 0, Math.PI * 2);
        context.fill();
        context.fillStyle = 'rgba(255, 220, 220, 0.6)';
        context.beginPath();
        context.arc(bx + ox - 1.2, gy + oy - 1.2, 1.3, 0, Math.PI * 2);
        context.fill();
      }
    }

    if (node.hp < node.maxHp) {
      const pipY = node.kind === 'oak' ? gy - 204 * sc : node.kind === 'pine' ? gy - 176 * sc : gy - 70;
      for (let i = 0; i < node.hp; i += 1) {
        context.fillStyle = TOKENS.accent;
        context.beginPath();
        context.arc(x - ((node.hp - 1) * 6) + i * 12, pipY, 4, 0, Math.PI * 2);
        context.fill();
      }
    } else if (isTarget) {
      const badgeY = node.kind === 'oak' ? gy - 208 * sc : node.kind === 'pine' ? gy - 180 * sc : gy - 72;
      roundRect(context, x - 34, badgeY - 14, 68, 22, 11);
      context.fillStyle = TOKENS.surface.panel;
      context.fill();
      text('[E] Gather', x, badgeY + 1, 12, TOKENS.accent, 'center', 700);
    }
  }

  function drawFire(fire, time, camX) {
    const x = fire.x - camX;
    if (x < -120 || x > FIELD.width + 120) return;
    const gy = FIELD.groundY;
    const fuelFrac = Math.max(0.25, fire.fuel / fire.maxFuel);

    // Warm ground glow under fire.
    const g = context.createRadialGradient(x, gy - 6, 4, x, gy - 6, 75 * fuelFrac);
    g.addColorStop(0, 'rgba(255, 160, 50, 0.35)');
    g.addColorStop(1, 'rgba(255, 160, 50, 0)');
    context.fillStyle = g;
    context.beginPath();
    context.ellipse(x, gy + 2, 75 * fuelFrac, 18, 0, 0, Math.PI * 2);
    context.fill();

    // Stone ring.
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2;
      context.fillStyle = i % 2 === 0 ? '#747b85' : '#5e646e';
      context.beginPath();
      context.ellipse(x + Math.cos(a) * 26, gy - 4 + Math.sin(a) * 5, 7.5, 5, 0, 0, Math.PI * 2);
      context.fill();
    }
    // Crossed logs.
    context.strokeStyle = '#4e331e';
    context.lineWidth = 7;
    context.lineCap = 'round';
    context.beginPath();
    context.moveTo(x - 16, gy - 5);
    context.lineTo(x + 15, gy - 17);
    context.moveTo(x + 16, gy - 5);
    context.lineTo(x - 15, gy - 17);
    context.stroke();

    // Multi-layered flickering flames.
    const flick = Math.sin(time * 12) * 3.5 + Math.sin(time * 25) * 2;
    const scale = 0.65 + 0.45 * fuelFrac;
    const flame = (w, h, color) => {
      context.fillStyle = color;
      context.beginPath();
      context.moveTo(x, gy - 15 - h * scale);
      context.quadraticCurveTo(x + w * scale, gy - 28, x, gy - 12);
      context.quadraticCurveTo(x - w * scale, gy - 28, x, gy - 15 - h * scale);
      context.fill();
    };
    flame(17 + flick * 0.4, 42 + flick, TOKENS.fireEdge);
    flame(12 + flick * 0.3, 31 + flick * 0.7, TOKENS.fireMid);
    flame(7, 20 + flick * 0.5, TOKENS.fireCore);

    // Fuel indicator bar if below 75%.
    if (fire.fuel / fire.maxFuel < 0.75) {
      roundRect(context, x - 20, gy + 12, 40, 5, 2.5);
      context.fillStyle = 'rgba(0,0,0,0.5)';
      context.fill();
      roundRect(context, x - 19, gy + 13, 38 * (fire.fuel / fire.maxFuel), 3, 1.5);
      context.fillStyle = TOKENS.accent;
      context.fill();
    }
  }

  function drawWall(wall, camX) {
    const x = wall.x - camX;
    if (x < -80 || x > FIELD.width + 80) return;
    const gy = FIELD.groundY;
    // Sharpened palisade stakes.
    for (let i = 0; i < 4; i += 1) {
      const sx = x - 24 + i * 14;
      context.fillStyle = i % 2 === 0 ? '#7a5230' : '#6b4627';
      context.beginPath();
      context.moveTo(sx, gy);
      context.lineTo(sx, gy - 68);
      context.lineTo(sx + 6, gy - 82);
      context.lineTo(sx + 12, gy - 68);
      context.lineTo(sx + 12, gy);
      context.closePath();
      context.fill();
    }
    // Crossbeams & lashings.
    context.fillStyle = '#50341c';
    context.fillRect(x - 28, gy - 60, 56, 7);
    context.fillRect(x - 28, gy - 30, 56, 7);
    context.fillStyle = '#c4a676';
    context.fillRect(x - 22, gy - 61, 4, 9);
    context.fillRect(x + 18, gy - 61, 4, 9);

    if (wall.hp < wall.maxHp) {
      roundRect(context, x - 22, gy - 94, 44, 6, 3);
      context.fillStyle = 'rgba(0, 0, 0, 0.55)';
      context.fill();
      roundRect(context, x - 21, gy - 93, 42 * (wall.hp / wall.maxHp), 4, 2);
      context.fillStyle = TOKENS.accent;
      context.fill();
    }
  }

  function drawTrap(trap, camX) {
    const x = trap.x - camX;
    if (x < -60 || x > FIELD.width + 60) return;
    const gy = FIELD.groundY;
    const lift = trap.snapAnim > 0 ? Math.sin(trap.snapAnim * Math.PI) * 8 : 0;
    context.fillStyle = '#5a3d24';
    context.fillRect(x - 22, gy - 6, 44, 6);
    // Sharpened timber/stone spikes.
    context.fillStyle = '#adb5bd';
    for (const sx of [-14, 0, 14]) {
      context.beginPath();
      context.moveTo(x + sx - 5, gy - 6);
      context.lineTo(x + sx, gy - 22 - lift);
      context.lineTo(x + sx + 5, gy - 6);
      context.closePath();
      context.fill();
    }
    // Uses pips.
    for (let i = 0; i < trap.uses; i += 1) {
      context.fillStyle = TOKENS.accent;
      context.beginPath();
      context.arc(x - 5 + i * 10, gy + 10, 2.5, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawWolf(state, wolf, dark, camX) {
    const x = wolf.x - camX;
    if (x < -110 || x > FIELD.width + 110) return;
    const gy = FIELD.groundY;
    const sc = wolf.scale || 1;
    // Always orient cleanly with ctx.scale(facing, 1) so tail, snout, ears and legs never invert.
    const facing = wolf.state === 'flee'
      ? (wolf.x < state.player.x ? -1 : 1)
      : (state.player.x >= wolf.x ? 1 : -1);

    const crouch = wolf.state === 'telegraph' ? 8 : 0;
    const bob = wolf.state === 'stun' ? 0 : Math.sin(wolf.anim) * 3;
    const baseColor = wolf.variant === 'alpha'
      ? TOKENS.wolfAlpha
      : wolf.variant === 'prowler'
        ? TOKENS.wolfProwler
        : TOKENS.wolf;
    const bodyCol = wolf.hitFlash > 0 ? '#f7ead0' : mixHex(baseColor, '#1f242c', dark * 0.42);
    const darkCol = wolf.hitFlash > 0 ? '#ffd66b' : mixHex(TOKENS.wolfDark, '#151920', dark * 0.42);

    context.save();
    context.translate(x, gy);
    context.scale(facing * sc, sc);

    // Bushy tail trailing behind (-x).
    context.fillStyle = darkCol;
    context.beginPath();
    context.moveTo(-26, -28 + crouch * 0.4);
    context.quadraticCurveTo(-50, -40, -54, -52 + bob * 0.8);
    context.quadraticCurveTo(-40, -48, -28, -22 + crouch * 0.4);
    context.closePath();
    context.fill();

    // Far legs.
    const legSwing = wolf.state === 'telegraph' ? -4 : Math.sin(wolf.anim) * 8;
    context.strokeStyle = darkCol;
    context.lineWidth = 5;
    context.lineCap = 'round';
    for (const [lx, phase] of [[-18, 0], [16, 1]]) {
      context.beginPath();
      context.moveTo(lx, -22 + crouch);
      context.lineTo(lx + (phase ? legSwing : -legSwing), 0);
      context.stroke();
    }

    // Torso & chest.
    context.fillStyle = bodyCol;
    context.beginPath();
    context.ellipse(0, -30 + crouch + bob * 0.35, 32, 15, -0.06, 0, Math.PI * 2);
    context.fill();

    // Alpha ruff mane.
    if (wolf.variant === 'alpha') {
      context.fillStyle = darkCol;
      context.beginPath();
      context.moveTo(8, -45 + crouch);
      context.lineTo(18, -54 + crouch);
      context.lineTo(25, -42 + crouch);
      context.lineTo(14, -22 + crouch);
      context.closePath();
      context.fill();
    }

    // Near legs.
    context.strokeStyle = bodyCol;
    context.lineWidth = 5.5;
    for (const [lx, phase] of [[-11, 1], [21, 0]]) {
      context.beginPath();
      context.moveTo(lx, -22 + crouch);
      context.lineTo(lx + (phase ? legSwing : -legSwing), 0);
      context.stroke();
    }

    // Head, snout, jaws and pointed ears (+x).
    const hx = 30;
    const hy = -42 + crouch + bob * 0.35;
    context.fillStyle = bodyCol;
    context.beginPath();
    context.arc(hx, hy, 13.5, 0, Math.PI * 2);
    context.fill();

    // Snout.
    context.beginPath();
    context.moveTo(hx + 6, hy - 5);
    context.lineTo(hx + 24, hy + 1);
    context.lineTo(hx + 22, hy + 7);
    context.lineTo(hx + 4, hy + 8);
    context.closePath();
    context.fill();

    // Ears.
    context.fillStyle = darkCol;
    context.beginPath();
    context.moveTo(hx - 7, hy - 10);
    context.lineTo(hx - 2, hy - 25);
    context.lineTo(hx + 4, hy - 10);
    context.closePath();
    context.fill();
    context.beginPath();
    context.moveTo(hx + 1, hy - 10);
    context.lineTo(hx + 7, hy - 22);
    context.lineTo(hx + 11, hy - 8);
    context.closePath();
    context.fill();

    // Glowing eye (flares larger during telegraph).
    context.fillStyle = wolf.state === 'telegraph' ? '#ff9f2e' : TOKENS.wolfEye;
    context.beginPath();
    context.arc(hx + 6, hy - 3, wolf.state === 'telegraph' ? 3.5 : 2.5, 0, Math.PI * 2);
    context.fill();

    context.restore();

    // Telegraph warning indicator or stun stars or HP pips.
    if (wolf.state === 'telegraph') {
      roundRect(context, x - 12, gy - 84 * sc, 24, 22, 8);
      context.fillStyle = TOKENS.need.health;
      context.fill();
      text('!', x, gy - 68 * sc, 15, TOKENS.text.primary, 'center', 700);
    } else if (wolf.state === 'stun') {
      for (let i = 0; i < 3; i += 1) {
        const a = state.elapsed * 6 + (i * Math.PI * 2) / 3;
        context.fillStyle = TOKENS.accent;
        context.beginPath();
        context.arc(x + Math.cos(a) * 16, gy - 68 * sc + Math.sin(a) * 4, 3, 0, Math.PI * 2);
        context.fill();
      }
    } else if (wolf.hp < wolf.maxHp) {
      for (let i = 0; i < wolf.maxHp; i += 1) {
        context.fillStyle = i < wolf.hp ? TOKENS.need.health : 'rgba(255,255,255,0.2)';
        context.fillRect(x - (wolf.maxHp * 5) + i * 10, gy - 72 * sc, 8, 4);
      }
    }
  }

  function drawPlayer(state, dark, camX) {
    const p = state.player;
    const x = p.x - camX;
    const gy = FIELD.groundY;
    const bob = p.moving ? Math.abs(Math.sin(p.walkPhase)) * 3.5 : Math.sin(state.elapsed * 2) * 1.2;
    const blink = state.health > 0 && p.invulnerable > 0 && Math.floor(p.invulnerable * 12) % 2 === 0;
    if (blink) return;

    context.save();
    context.translate(x, gy);
    context.scale(p.facing, 1);

    // Striding boots.
    const stride = p.moving ? Math.sin(p.walkPhase) * 9 : 0;
    context.strokeStyle = '#3a2616';
    context.lineWidth = 6;
    context.lineCap = 'round';
    context.beginPath();
    context.moveTo(-5, -16);
    context.lineTo(-5 - stride, 0);
    context.moveTo(6, -16);
    context.lineTo(6 + stride, 0);
    context.stroke();

    // Flowing cloak.
    context.fillStyle = mixHex(TOKENS.playerCloak, '#4d300f', dark * 0.42);
    context.beginPath();
    context.moveTo(-16, -6);
    context.quadraticCurveTo(-22 - (p.moving ? 5 : 0), -42, -9, -54 - bob * 0.3);
    context.lineTo(10, -54 - bob * 0.3);
    context.quadraticCurveTo(18, -36, 15, -6);
    context.closePath();
    context.fill();

    // Belt and leather satchel.
    context.fillStyle = '#4e331e';
    context.fillRect(-15, -26, 30, 5);
    context.fillStyle = '#8b5c34';
    context.fillRect(-20, -32, 10, 12);

    // Warm autumn scarf.
    context.fillStyle = mixHex(TOKENS.playerScarf, '#5e2214', dark * 0.4);
    context.fillRect(-10, -56 - bob * 0.3, 20, 7);
    context.beginPath();
    context.moveTo(-10, -53 - bob * 0.3);
    context.lineTo(-22 - (p.moving ? 6 : 0), -42);
    context.lineTo(-14, -39);
    context.closePath();
    context.fill();

    // Head and ranger hood.
    context.fillStyle = mixHex(TOKENS.playerSkin, '#9a7048', dark * 0.42);
    context.beginPath();
    context.arc(1, -66 - bob * 0.35, 12.5, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = mixHex(TOKENS.playerHood, '#38210a', dark * 0.42);
    context.beginPath();
    context.arc(0, -68 - bob * 0.35, 14.5, Math.PI * 0.85, Math.PI * 2.1);
    context.quadraticCurveTo(-18, -74, -14, -56);
    context.closePath();
    context.fill();

    // Eye.
    context.fillStyle = '#181410';
    context.beginPath();
    context.arc(6.5, -67 - bob * 0.35, 1.9, 0, Math.PI * 2);
    context.fill();

    // Axe in hand with swing motion and slash trail.
    const swingFrac = p.swingAnim > 0 ? 1 - p.swingAnim / 0.28 : 0;
    const armAngle = p.swingAnim > 0 ? lerp(-2.1, 0.55, swingFrac) : -0.65;
    const hx = 10;
    const hy = -42 - bob * 0.3;
    const tipX = hx + Math.cos(armAngle) * 32;
    const tipY = hy + Math.sin(armAngle) * 32;

    context.strokeStyle = TOKENS.axeHandle;
    context.lineWidth = 4;
    context.beginPath();
    context.moveTo(hx, hy);
    context.lineTo(tipX, tipY);
    context.stroke();

    // Curved steel or Ember Axe blade.
    context.fillStyle = p.axeTier >= 2 ? TOKENS.axeUpgraded : TOKENS.axe;
    context.beginPath();
    context.moveTo(tipX - 3, tipY - 3);
    context.lineTo(tipX + 10, tipY - 8);
    context.quadraticCurveTo(tipX + 14, tipY + 2, tipX + 7, tipY + 10);
    context.lineTo(tipX - 3, tipY + 4);
    context.closePath();
    context.fill();

    if (p.swingAnim > 0) {
      context.strokeStyle = p.axeTier >= 2 ? 'rgba(255, 214, 107, 0.75)' : 'rgba(247, 234, 208, 0.65)';
      context.lineWidth = 4;
      context.beginPath();
      context.arc(hx, hy, 38, -2.0, armAngle);
      context.stroke();
    }

    // Lit torch in off-hand.
    if (p.torchTimer > 0) {
      context.strokeStyle = '#6b4a2f';
      context.lineWidth = 3.5;
      context.beginPath();
      context.moveTo(-12, -36);
      context.lineTo(-22, -52);
      context.stroke();
      const pulse = Math.sin(state.elapsed * 15) * 1.6;
      context.fillStyle = TOKENS.fireEdge;
      context.beginPath();
      context.arc(-23, -55, 7 + pulse * 0.5, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = TOKENS.fireCore;
      context.beginPath();
      context.arc(-23, -55, 4 + pulse * 0.3, 0, Math.PI * 2);
      context.fill();
    }

    context.restore();

    // Gathering progress ring.
    if (p.gathering) {
      const speed = p.axeTier >= 2 ? PLAYER.upgradedGatherTime : PLAYER.gatherTime;
      const frac = 1 - p.gatherTimer / speed;
      context.strokeStyle = 'rgba(0, 0, 0, 0.45)';
      context.lineWidth = 5;
      context.beginPath();
      context.arc(x, gy - 94, 11, 0, Math.PI * 2);
      context.stroke();
      context.strokeStyle = TOKENS.accent;
      context.lineWidth = 4;
      context.beginPath();
      context.arc(x, gy - 94, 11, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2);
      context.stroke();
    }
  }

  function drawParticles(state, camX) {
    for (const p of state.particles) {
      if (!p.active) continue;
      const sx = p.x - camX;
      if (sx < -40 || sx > FIELD.width + 40) continue;
      const alpha = Math.max(0, p.life / p.maxLife);
      if (p.kind === 'ember') {
        context.fillStyle = `rgba(255, 179, 71, ${alpha})`;
        context.beginPath();
        context.arc(sx, p.y, p.size, 0, Math.PI * 2);
        context.fill();
      } else if (p.kind === 'smoke') {
        context.fillStyle = `rgba(180, 172, 162, ${alpha * 0.22})`;
        context.beginPath();
        context.arc(sx, p.y, p.size * (1.4 - alpha * 0.4), 0, Math.PI * 2);
        context.fill();
      } else if (p.kind === 'leaf') {
        context.fillStyle = `rgba(210, 128, 46, ${alpha * 0.9})`;
        context.save();
        context.translate(sx, p.y);
        context.rotate(p.life * 2.2);
        context.fillRect(-4, -2, 8, 4);
        context.restore();
      } else if (p.kind === 'firefly') {
        const glow = 0.35 + 0.65 * Math.abs(Math.sin(state.elapsed * 1.9 + p.seed));
        context.fillStyle = `rgba(215, 255, 130, ${alpha * glow * 0.26})`;
        context.beginPath();
        context.arc(sx, p.y, 10, 0, Math.PI * 2);
        context.fill();
        context.fillStyle = `rgba(235, 255, 160, ${alpha * glow})`;
        context.beginPath();
        context.arc(sx, p.y, 2.3, 0, Math.PI * 2);
        context.fill();
      } else if (p.kind === 'spark') {
        context.fillStyle = `rgba(255, 224, 120, ${alpha})`;
        context.beginPath();
        context.arc(sx, p.y, p.size, 0, Math.PI * 2);
        context.fill();
      } else if (p.kind === 'blood') {
        context.fillStyle = `rgba(232, 74, 61, ${alpha})`;
        context.beginPath();
        context.arc(sx, p.y, p.size, 0, Math.PI * 2);
        context.fill();
      } else {
        context.fillStyle = `rgba(214, 174, 118, ${alpha})`;
        context.fillRect(sx - 2, p.y - 2, 4, 4);
      }
    }

    for (const f of state.floats) {
      if (!f.active) continue;
      const sx = f.x - camX;
      if (sx < -120 || sx > FIELD.width + 120) continue;
      context.globalAlpha = Math.max(0, Math.min(1, f.life));
      text(f.text, sx, f.y, TYPE.float.size, f.color, 'center', TYPE.float.weight, TOKENS.outline);
    }
    context.globalAlpha = 1;
  }

  function drawDarkness(state, dark, camX) {
    if (dark <= 0.02) return;
    context.fillStyle = `rgba(5, 9, 22, ${dark * 0.56})`;
    context.fillRect(0, 0, FIELD.width, FIELD.height);

    context.save();
    context.globalCompositeOperation = 'lighter';
    const glow = (x, y, r, strength) => {
      const g = context.createRadialGradient(x, y, 4, x, y, r);
      g.addColorStop(0, `rgba(255, 179, 71, ${strength})`);
      g.addColorStop(1, 'rgba(255, 179, 71, 0)');
      context.fillStyle = g;
      context.beginPath();
      context.arc(x, y, r, 0, Math.PI * 2);
      context.fill();
    };
    for (const fire of state.fires) {
      if (!fire.active) continue;
      const fuelScale = 0.65 + 0.35 * (fire.fuel / fire.maxFuel);
      glow(fire.x - camX, FIELD.groundY - 30, (BUILD.campfire.lightRadius + 65) * fuelScale, 0.38 * dark);
    }
    const p = state.player;
    if (p.torchTimer > 0) {
      glow(p.x - camX, FIELD.groundY - 46, TORCH.lightRadius + 45, 0.28 * dark);
    }
    context.restore();
  }

  function drawEdgeThreats(state, camX) {
    let leftThreat = false;
    let rightThreat = false;
    for (const wolf of state.wolves) {
      if (!wolf.active || wolf.state === 'flee') continue;
      if (wolf.x < camX + 20) leftThreat = true;
      if (wolf.x > camX + FIELD.width - 20) rightThreat = true;
    }
    const drawChevron = (x, dir) => {
      roundRect(context, x - 34, FIELD.groundY - 96, 68, 28, 14);
      context.fillStyle = 'rgba(232, 74, 61, 0.88)';
      context.fill();
      text(dir < 0 ? '◀ Wolf' : 'Wolf ▶', x, FIELD.groundY - 77, 13, TOKENS.text.primary, 'center', 700);
    };
    if (leftThreat) drawChevron(54, -1);
    if (rightThreat) drawChevron(FIELD.width - 54, 1);
  }

  function meter(label, x, value, max, color) {
    const labelW = 62;
    const barX = x + labelW;
    const barW = 126;
    const barY = 26;
    const barH = 14;
    text(label, x, 38, TYPE.meterLabel.size, TOKENS.text.primary, 'left', TYPE.meterLabel.weight);
    roundRect(context, barX, barY, barW, barH, barH / 2);
    context.fillStyle = 'rgba(0, 0, 0, 0.48)';
    context.fill();
    const frac = Math.max(0, Math.min(1, value / max));
    if (frac > 0) {
      roundRect(context, barX + 2, barY + 2, Math.max(barH - 4, (barW - 4) * frac), barH - 4, (barH - 4) / 2);
      context.fillStyle = color;
      context.fill();
    }
    text(String(Math.ceil(value)), barX + barW + 8, 38, TYPE.meterValue.size, TOKENS.text.primary, 'left', TYPE.meterValue.weight, null, true);
  }

  function slotIcon(slot, x, y) {
    context.save();
    context.translate(x, y);
    if (slot === 'wood') {
      context.fillStyle = '#8d6339';
      context.fillRect(-11, -4, 22, 8);
      context.fillStyle = '#c49660';
      context.beginPath();
      context.arc(11, 0, 5.5, 0, Math.PI * 2);
      context.fill();
    } else if (slot === 'stone') {
      context.fillStyle = '#8d939c';
      context.beginPath();
      context.moveTo(-10, 6);
      context.lineTo(-6, -8);
      context.lineTo(6, -9);
      context.lineTo(11, 4);
      context.lineTo(4, 8);
      context.closePath();
      context.fill();
    } else if (slot === 'berries') {
      context.fillStyle = '#df4848';
      context.beginPath();
      context.arc(-5, 2, 5.5, 0, Math.PI * 2);
      context.arc(6, -2, 5.5, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#4a7a3d';
      context.fillRect(-2, -10, 4, 6);
    } else if (slot === 'meat') {
      context.fillStyle = '#c94c38';
      context.beginPath();
      context.ellipse(-1, 0, 10, 7, -0.3, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#f7ead0';
      context.fillRect(6, -3, 6, 4);
    } else {
      context.fillStyle = '#8d6339';
      context.fillRect(-2, -2, 4, 12);
      context.fillStyle = '#ffd66b';
      context.beginPath();
      context.arc(0, -6, 6, 0, Math.PI * 2);
      context.fill();
    }
    context.restore();
  }

  function banner(state) {
    let message = null;
    let color = TOKENS.accent;
    const activeWolves = state.wolves.filter((w) => w.active && w.state !== 'flee').length;
    if (state.phase === 'night') {
      message = activeWolves > 0
        ? `Night ${state.day} — ${activeWolves} ${activeWolves === 1 ? 'wolf' : 'wolves'} hunting. Hold the firelight!`
        : `Night ${state.day} — stay warm and watch the dark`;
      color = TOKENS.danger;
    } else if (state.phase === 'dusk') {
      const n = state.day === 1 ? 2 : Math.min(WOLF.maxCount, 1 + state.day);
      message = `Dusk — ${n} wolves coming tonight. Build fires & defenses!`;
      color = TOKENS.accent;
    } else if (state.health < 35) {
      message = 'Low Health — eat berries or roast meat at a fire';
      color = TOKENS.danger;
    } else if (state.hunger < 28) {
      message = 'Hungry — eat Berries (3+Enter) or Meat (4+Enter)';
      color = TOKENS.need.hunger;
    } else if (state.warmth < 30) {
      message = 'Chilled — stand near a Campfire or light a Torch';
      color = TOKENS.need.warmth;
    } else if (state.nearFire && state.inv.meat > 0) {
      message = 'Near Campfire — press C to Roast Meat (+54 food, +22 HP)';
      color = TOKENS.good;
    }
    if (!message) return;

    context.font = `${TYPE.hud.weight} ${TYPE.hud.size}px ${FONT}`;
    const w = context.measureText(message).width + 36;
    const x = (FIELD.width - w) / 2;
    const y = 76;
    roundRect(context, x, y, w, 30, 15);
    context.fillStyle = TOKENS.surface.panel;
    context.fill();
    context.strokeStyle = 'rgba(247, 234, 208, 0.18)';
    context.lineWidth = 1;
    context.stroke();
    text(message, FIELD.width / 2, y + 20, TYPE.hud.size, color, 'center', TYPE.hud.weight);
  }

  function canAffordCraft(state, action) {
    if (action === 'buildFire') return state.inv.wood >= BUILD.campfire.wood && state.inv.stone >= BUILD.campfire.stone;
    if (action === 'buildWall') return state.inv.wood >= BUILD.wall.wood;
    if (action === 'buildTrap') return state.inv.wood >= BUILD.trap.wood && state.inv.stone >= BUILD.trap.stone;
    if (action === 'craftTorch') return state.inv.wood >= TORCH.wood;
    if (action === 'cookMeat') return state.nearFire && state.inv.meat > 0;
    if (action === 'upgradeAxe') return state.player.axeTier < 2 && state.inv.wood >= BUILD.upgrade.wood && state.inv.stone >= BUILD.upgrade.stone;
    return false;
  }

  function drawMinimap(state) {
    const mx = 980;
    const my = 632;
    const mw = 284;
    const mh = 64;
    roundRect(context, mx, my, mw, mh, 14);
    context.fillStyle = TOKENS.surface.panel;
    context.fill();
    context.strokeStyle = 'rgba(247, 234, 208, 0.22)';
    context.lineWidth = 1;
    context.stroke();

    text('CLEARING RADAR', mx + 12, my + 16, 10, TOKENS.text.muted, 'left', 700);
    text('P Pause · Space Swing', mx + mw - 12, my + 16, 10, TOKENS.text.muted, 'right', 600);

    const trackX = mx + 12;
    const trackW = mw - 24;
    const trackY = my + 38;
    const toMapX = (wx) => trackX + (wx / WORLD.width) * trackW;

    // Camera viewport window.
    const camLeft = toMapX(state.cameraX);
    const camWidth = (FIELD.width / WORLD.width) * trackW;
    roundRect(context, camLeft, trackY - 12, camWidth, 24, 4);
    context.fillStyle = 'rgba(247, 234, 208, 0.08)';
    context.fill();
    context.strokeStyle = 'rgba(247, 234, 208, 0.25)';
    context.lineWidth = 1;
    context.stroke();

    // Horizon line.
    context.strokeStyle = 'rgba(247, 234, 208, 0.22)';
    context.beginPath();
    context.moveTo(trackX, trackY);
    context.lineTo(trackX + trackW, trackY);
    context.stroke();

    // Nodes.
    for (const n of state.nodes) {
      if (!n.alive) continue;
      context.fillStyle = n.kind === 'bush' ? '#d64545' : n.kind === 'rock' ? '#8d939c' : '#588246';
      context.fillRect(toMapX(n.x) - 1, trackY - 5, 2, 5);
    }
    // Walls & traps.
    for (const w of state.walls) {
      if (!w.active) continue;
      context.fillStyle = '#c49660';
      context.fillRect(toMapX(w.x) - 1.5, trackY - 8, 3, 10);
    }
    for (const tr of state.traps) {
      if (!tr.active) continue;
      context.fillStyle = '#adb5bd';
      context.fillRect(toMapX(tr.x) - 1.5, trackY - 3, 3, 4);
    }
    // Campfires.
    for (const f of state.fires) {
      if (!f.active) continue;
      context.fillStyle = TOKENS.accent;
      context.beginPath();
      context.arc(toMapX(f.x), trackY, 4, 0, Math.PI * 2);
      context.fill();
    }
    // Player.
    context.fillStyle = '#ffffff';
    context.beginPath();
    context.arc(toMapX(state.player.x), trackY, 3.5, 0, Math.PI * 2);
    context.fill();
    // Wolves.
    for (const wolf of state.wolves) {
      if (!wolf.active || wolf.state === 'flee') continue;
      context.fillStyle = TOKENS.need.health;
      context.beginPath();
      context.arc(toMapX(wolf.x), trackY, 3.5, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawHud(state) {
    // Top bar: Day/Phase | Health / Hunger / Warmth | Score + Axe tier.
    roundRect(context, 16, 12, FIELD.width - 32, 54, 16);
    context.fillStyle = TOKENS.surface.panel;
    context.fill();
    context.strokeStyle = 'rgba(247, 234, 208, 0.16)';
    context.lineWidth = 1;
    context.stroke();

    const phaseLabel = state.phase === 'day' ? 'Daytime' : state.phase === 'dusk' ? 'Dusk' : 'Night';
    text(`Day ${state.day} · ${phaseLabel}`, 32, 39, TYPE.hudLarge.size, TOKENS.text.primary, 'left', TYPE.hudLarge.weight, null, true);
    const dayFrac = state.time / DAY_LENGTH;
    context.fillStyle = 'rgba(255, 255, 255, 0.16)';
    roundRect(context, 32, 48, 152, 5, 2.5);
    context.fill();
    context.fillStyle = state.phase === 'night' ? TOKENS.need.warmth : TOKENS.accent;
    roundRect(context, 32, 48, Math.max(5, 152 * dayFrac), 5, 2.5);
    context.fill();

    meter('Health', 238, state.health, PLAYER.maxHealth, TOKENS.need.health);
    meter('Hunger', 494, state.hunger, PLAYER.maxHunger, TOKENS.need.hunger);
    meter('Warmth', 750, state.warmth, PLAYER.maxWarmth, TOKENS.need.warmth);

    const axeTag = state.player.axeTier >= 2 ? 'Ember Axe' : 'Stone Axe';
    text(`Score ${state.score}`, FIELD.width - 32, 36, TYPE.hudLarge.size, TOKENS.text.primary, 'right', TYPE.hudLarge.weight, null, true);
    text(axeTag, FIELD.width - 32, 54, 11, state.player.axeTier >= 2 ? TOKENS.accent : TOKENS.text.muted, 'right', 700);

    banner(state);

    // Bottom-left: 5 named inventory slots.
    const { x: startX, y, size: slotSize, gap, count: slotCount } = INVENTORY_GEOMETRY;
    for (let i = 0; i < slotCount; i += 1) {
      const sx = startX + i * (slotSize + gap);
      roundRect(context, sx, y, slotSize, slotSize, 14);
      context.fillStyle = TOKENS.surface.panel;
      context.fill();
      context.lineWidth = state.selected === i ? 2.5 : 1;
      context.strokeStyle = state.selected === i ? TOKENS.accent : 'rgba(247, 234, 208, 0.22)';
      context.stroke();
      slotIcon(SLOT_NAMES[i], sx + slotSize / 2, y + 25);
      const val = state.inv[SLOT_NAMES[i]];
      text(String(val), sx + slotSize - 7, y + 17, 14, TOKENS.text.primary, 'right', 700, null, true);
      text(String(i + 1), sx + 7, y + 16, 11, TOKENS.text.muted, 'left', 600);
      text(SLOT_LABELS[i].toUpperCase(), sx + slotSize / 2, y + slotSize - 8, 10, TOKENS.text.muted, 'center', 700);
    }

    if (state.player.torchTimer > 0) {
      roundRect(context, 16, 598, 118, 24, 12);
      context.fillStyle = TOKENS.surface.panel;
      context.fill();
      text(`Torch ${Math.ceil(state.player.torchTimer)}s`, 75, 614, 12, TOKENS.accent, 'center', 700, null, true);
    }

    // Bottom-center: Build & Craft quick-bar.
    const { x: cx, y: cy, w: cw, h: ch, gap: cgap, items } = CRAFT_GEOMETRY;
    for (let i = 0; i < items.length; i += 1) {
      const item = items[i];
      const bx = cx + i * (cw + cgap);
      const upgraded = item.action === 'upgradeAxe' && state.player.axeTier >= 2;
      const ready = canAffordCraft(state, item.action);
      roundRect(context, bx, cy, cw, ch, 14);
      context.fillStyle = ready ? 'rgba(42, 32, 18, 0.92)' : TOKENS.surface.panel;
      context.fill();
      context.lineWidth = ready ? 1.5 : 1;
      context.strokeStyle = upgraded
        ? TOKENS.good
        : ready
          ? TOKENS.accent
          : 'rgba(247, 234, 208, 0.16)';
      context.stroke();

      text(`[${item.key}]`, bx + 8, cy + 16, 11, ready ? TOKENS.accent : TOKENS.text.muted, 'left', 700);
      text(upgraded ? 'Forged' : item.label, bx + cw / 2, cy + 36, 14, upgraded ? TOKENS.good : ready ? TOKENS.text.primary : TOKENS.text.muted, 'center', 700);
      text(upgraded ? '2x Dmg' : item.cost, bx + cw / 2, cy + 53, 11, ready ? TOKENS.accent : TOKENS.text.muted, 'center', 600);
    }

    // Bottom-right: Clearing radar minimap.
    drawMinimap(state);
  }

  function draw(state, screen, dark) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = '#0e1118';
    context.fillRect(0, 0, canvas.width, canvas.height);

    const shakeX = state.shake > 0 ? Math.sin(state.elapsed * 55) * state.shake : 0;
    const shakeY = state.shake > 0 ? Math.cos(state.elapsed * 48) * state.shake * 0.5 : 0;
    context.setTransform(view.scale, 0, 0, view.scale, view.x + shakeX * view.scale, view.y + shakeY * view.scale);

    const camX = state.cameraX;
    drawBackground(state, dark);
    drawGround(state, dark);

    // Highlight closest gatherable node when playing.
    let targetNode = null;
    if (screen === SCREEN_PLAY) {
      let bestDist = PLAYER.gatherRange;
      for (const n of state.nodes) {
        if (!n.alive) continue;
        const d = Math.abs(n.x - state.player.x);
        if (d < bestDist) { bestDist = d; targetNode = n; }
      }
    }

    for (const node of state.nodes) drawNode(node, dark, state.elapsed, camX, node === targetNode);
    for (const trap of state.traps) if (trap.active) drawTrap(trap, camX);
    for (const wall of state.walls) if (wall.active) drawWall(wall, camX);
    for (const fire of state.fires) if (fire.active) drawFire(fire, state.elapsed, camX);
    for (const wolf of state.wolves) if (wolf.active) drawWolf(state, wolf, dark, camX);
    drawPlayer(state, dark, camX);
    drawDarkness(state, dark, camX);
    drawParticles(state, camX);
    if (screen === SCREEN_PLAY) drawEdgeThreats(state, camX);
    if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED) drawHud(state);
  }

  buildLayers();
  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
