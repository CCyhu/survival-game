// Drawing only: the world's state and the current screen in, pixels out. The 1280x720
// playfield is scaled to fit the window and centred, the margin filled with the backdrop
// colour. Everything is drawn by hand on the canvas: sky, sun and moon, hills, the
// survivor, wolves, campfires, the HUD. The DOM overlays (title, pause, game over) live
// in index.html; this file paints the world behind them.
//
// Performance, per web-gamedev: the canvas buffer is scaled by devicePixelRatio but
// capped at 2, and the static world — sky, hills, pines, ground — is painted once per
// phase of the day onto three offscreen canvases, so a frame is two drawImage calls
// cross-fading between them instead of rebuilding gradients and hill paths sixty times
// a second. Only the moving things (sun, moon, stars, creatures, particles) are drawn
// per frame, and the font strings are cached.
//
// HUD, per better-interface / better-colors / better-layout / better-typography: the
// top bar reads left to right as day, needs, score; health and hunger are labelled
// meters whose text sits *outside* the coloured fill (light text inside the fill
// measured 3.22:1 and 1.72:1 — a fail — while the same text on the dark panel is
// 14.71:1); the phase warning is its own centred banner under the bar instead of
// being squeezed into it; every inventory slot carries its name as well as its count,
// so the inventory reads at a glance when the screenshot is shrunk.
import {
  BUILD, DAY_LENGTH, FIELD, FONT, NODES, PLAYER, TOKENS, TORCH, TYPE, WOLF,
} from './config.js';
import { SLOT_LABELS, SLOT_NAMES } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

/** Inventory slot geometry, shared with main.js so a click lands on the slot it looks at. */
export const INVENTORY_GEOMETRY = { x: 16, y: 640, size: 64, gap: 10, count: 4 };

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

/** Round a rectangle's corners: the HUD's pills and panels share one radius rule. */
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
  // The three static backgrounds: day, dusk and night, painted once and cross-faded.
  const layers = { day: null, dusk: null, night: null };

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

  function text(value, x, y, size, color, align, weight, outline) {
    const key = `${weight || ''}${size}`;
    if (!fonts.has(key)) fonts.set(key, `${weight ? weight + ' ' : ''}${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align || 'left';
    context.textBaseline = 'alphabetic';
    if (outline) {
      // Dark outline so light text stays readable against a bright sky.
      context.strokeStyle = outline;
      context.lineWidth = Math.max(3, size / 5);
      context.lineJoin = 'round';
      context.strokeText(value, x, y);
    }
    context.fillText(value, x, y);
  }

  function skyColors(dark) {
    // day -> dusk -> night, blended by how dark it is.
    if (dark < 0.5) {
      const t = dark * 2;
      return { top: mixHex(TOKENS.sky.day.top, TOKENS.sky.dusk.top, t), bottom: mixHex(TOKENS.sky.day.bottom, TOKENS.sky.dusk.bottom, t) };
    }
    const t = (dark - 0.5) * 2;
    return { top: mixHex(TOKENS.sky.dusk.top, TOKENS.sky.night.top, t), bottom: mixHex(TOKENS.sky.dusk.bottom, TOKENS.sky.night.bottom, t) };
  }

  /** Paint the unmoving world — sky, hills, pines, ground — onto one offscreen layer. */
  function paintStaticLayer(layer, dark) {
    const ctx = layer.getContext('2d');
    const colors = skyColors(dark);
    const grad = ctx.createLinearGradient(0, 0, 0, FIELD.groundY);
    grad.addColorStop(0, colors.top);
    grad.addColorStop(1, colors.bottom);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, FIELD.width, FIELD.groundY);
    // Distant hills, two layers, darker as night falls.
    ctx.fillStyle = mixHex(TOKENS.hillFar, TOKENS.nightShade, dark * 0.7);
    ctx.beginPath();
    ctx.moveTo(0, FIELD.groundY);
    for (let x = 0; x <= FIELD.width; x += 80) {
      ctx.lineTo(x, FIELD.groundY - 90 - Math.sin(x * 0.006 + 1.2) * 46);
    }
    ctx.lineTo(FIELD.width, FIELD.groundY);
    ctx.closePath();
    ctx.fill();
    // Background pines fill the middle of the frame: tall silhouettes behind the play.
    const pines = [[90, 150], [240, 190], [470, 130], [700, 175], [930, 140], [1120, 185], [1240, 130]];
    ctx.fillStyle = mixHex(TOKENS.pine, TOKENS.nightShade, dark * 0.7);
    for (const [px, ph] of pines) {
      const base = FIELD.groundY - 40;
      ctx.beginPath();
      ctx.moveTo(px - 34, base);
      ctx.lineTo(px, base - ph);
      ctx.lineTo(px + 34, base);
      ctx.closePath();
      ctx.fill();
      ctx.fillRect(px - 5, base - 14, 10, 16);
    }
    ctx.fillStyle = mixHex(TOKENS.hillNear, TOKENS.nightShade, dark * 0.7);
    ctx.beginPath();
    ctx.moveTo(0, FIELD.groundY);
    for (let x = 0; x <= FIELD.width; x += 80) {
      ctx.lineTo(x, FIELD.groundY - 44 - Math.sin(x * 0.009 + 4) * 26);
    }
    ctx.lineTo(FIELD.width, FIELD.groundY);
    ctx.closePath();
    ctx.fill();
    // Ground and grass tufts.
    ctx.fillStyle = mixHex(TOKENS.ground, '#241a12', dark * 0.6);
    ctx.fillRect(0, FIELD.groundY, FIELD.width, FIELD.height - FIELD.groundY);
    ctx.fillStyle = mixHex(TOKENS.groundTop, '#2c3d22', dark * 0.6);
    ctx.fillRect(0, FIELD.groundY, FIELD.width, 10);
    ctx.strokeStyle = mixHex(TOKENS.groundTop, '#2c3d22', dark * 0.6);
    ctx.lineWidth = 2;
    for (let x = 30; x < FIELD.width; x += 74) {
      const h = 8 + ((x * 37) % 9);
      ctx.beginPath();
      ctx.moveTo(x, FIELD.groundY + 10);
      ctx.lineTo(x - 4, FIELD.groundY + 10 - h);
      ctx.moveTo(x + 6, FIELD.groundY + 10);
      ctx.lineTo(x + 10, FIELD.groundY + 10 - h);
      ctx.stroke();
    }
  }

  function buildLayers() {
    for (const [name, dark] of [['day', 0], ['dusk', 0.5], ['night', 1]]) {
      const layer = document.createElement('canvas');
      layer.width = FIELD.width;
      layer.height = FIELD.height;
      paintStaticLayer(layer, dark);
      layers[name] = layer;
    }
  }

  function drawBackground(dark) {
    // Cross-fade between the two nearest pre-rendered layers.
    if (dark <= 0.5) {
      context.drawImage(layers.day, 0, 0);
      if (dark > 0) {
        context.globalAlpha = dark * 2;
        context.drawImage(layers.dusk, 0, 0);
        context.globalAlpha = 1;
      }
    } else {
      context.drawImage(layers.dusk, 0, 0);
      context.globalAlpha = (dark - 0.5) * 2;
      context.drawImage(layers.night, 0, 0);
      context.globalAlpha = 1;
    }
  }

  function drawCelestials(state) {
    // Sun by day, moon by night, both riding the same arc; stars twinkle at night.
    const t = state.time;
    if (state.phase !== 'night') {
      const arc = t < 40 ? t / 40 : 1 - (t - 40) / 6;
      const sx = 120 + arc * 1040;
      const sy = 150 - Math.sin(arc * Math.PI) * 70;
      context.fillStyle = TOKENS.sun;
      context.beginPath();
      context.arc(sx, sy, 34, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = 'rgba(255, 214, 107, 0.25)';
      context.beginPath();
      context.arc(sx, sy, 52, 0, Math.PI * 2);
      context.fill();
    } else {
      context.fillStyle = TOKENS.moon;
      context.beginPath();
      context.arc(1040, 120, 28, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = 'rgba(244, 241, 222, 0.18)';
      context.beginPath();
      context.arc(1040, 120, 44, 0, Math.PI * 2);
      context.fill();
      for (const star of state.stars) {
        context.globalAlpha = 0.4 + 0.6 * Math.abs(Math.sin(state.elapsed * 0.7 + star.tw));
        context.fillStyle = '#f4f1de';
        context.beginPath();
        context.arc(star.x, star.y, star.r, 0, Math.PI * 2);
        context.fill();
      }
      context.globalAlpha = 1;
    }
  }

  function drawNode(node, dark, time) {
    const x = node.x;
    const gy = FIELD.groundY;
    if (!node.alive) {
      // A stump or rubble: the node comes back at dawn.
      context.fillStyle = mixHex(node.kind === 'rock' ? TOKENS.rockDark : TOKENS.treeTrunk, '#1a1a1a', dark * 0.5);
      if (node.kind === 'rock') {
        context.beginPath();
        context.ellipse(x, gy - 6, 20, 8, 0, 0, Math.PI * 2);
        context.fill();
      } else {
        context.fillRect(x - 10, gy - 14, 20, 14);
      }
      return;
    }
    const sway = Math.sin(time * 1.2 + node.sway) * 3;
    if (node.kind === 'tree') {
      context.fillStyle = mixHex(TOKENS.treeTrunk, '#2a1a0e', dark * 0.5);
      context.fillRect(x - 9 + sway * 0.3, gy - 110, 18, 110);
      const canopy = TOKENS.treeCanopy[node.canopy];
      context.fillStyle = mixHex(canopy, '#1a1a1a', dark * 0.55);
      context.beginPath();
      context.arc(x - 26 + sway, gy - 128, 34, 0, Math.PI * 2);
      context.arc(x + 26 + sway, gy - 128, 34, 0, Math.PI * 2);
      context.arc(x + sway, gy - 158, 40, 0, Math.PI * 2);
      context.fill();
    } else if (node.kind === 'rock') {
      context.fillStyle = mixHex(TOKENS.rock, '#3a3f47', dark * 0.5);
      context.beginPath();
      context.moveTo(x - 34, gy);
      context.lineTo(x - 24, gy - 42);
      context.lineTo(x + 6, gy - 52);
      context.lineTo(x + 32, gy - 18);
      context.lineTo(x + 30, gy);
      context.closePath();
      context.fill();
      context.fillStyle = mixHex(TOKENS.rockDark, '#2c3038', dark * 0.5);
      context.beginPath();
      context.moveTo(x - 24, gy - 42);
      context.lineTo(x + 6, gy - 52);
      context.lineTo(x + 14, gy - 20);
      context.lineTo(x - 10, gy - 14);
      context.closePath();
      context.fill();
    } else {
      context.fillStyle = mixHex(TOKENS.bush, '#243d1c', dark * 0.55);
      context.beginPath();
      context.arc(x - 18, gy - 18, 22, 0, Math.PI * 2);
      context.arc(x + 18, gy - 18, 22, 0, Math.PI * 2);
      context.arc(x, gy - 32, 26, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = mixHex(TOKENS.berry, '#7a1f1f', dark * 0.4);
      for (const [bx, by] of [[-14, -26], [8, -36], [20, -20], [-2, -14]]) {
        context.beginPath();
        context.arc(x + bx, gy + by, 4, 0, Math.PI * 2);
        context.fill();
      }
    }
    // Hit points: small pips above a worked node.
    if (node.hp < NODES[node.kind].hp) {
      for (let i = 0; i < node.hp; i += 1) {
        context.fillStyle = TOKENS.accent;
        context.beginPath();
        context.arc(x - 12 + i * 12, gy - (node.kind === 'tree' ? 190 : 70), 4, 0, Math.PI * 2);
        context.fill();
      }
    }
  }

  function drawFire(fire, time) {
    const x = fire.x;
    const gy = FIELD.groundY;
    // Stone ring.
    context.fillStyle = '#6b7280';
    for (let i = 0; i < 7; i += 1) {
      const a = (i / 7) * Math.PI * 2;
      context.beginPath();
      context.arc(x + Math.cos(a) * 26, gy - 6 + Math.sin(a) * 5, 7, 0, Math.PI * 2);
      context.fill();
    }
    // Crossed logs.
    context.strokeStyle = '#5a3d24';
    context.lineWidth = 7;
    context.beginPath();
    context.moveTo(x - 16, gy - 4);
    context.lineTo(x + 16, gy - 16);
    context.moveTo(x + 16, gy - 4);
    context.lineTo(x - 16, gy - 16);
    context.stroke();
    // Flame: three flickering teardrops.
    const flick = Math.sin(time * 11) * 3 + Math.sin(time * 23) * 2;
    const flame = (w, h, color) => {
      context.fillStyle = color;
      context.beginPath();
      context.moveTo(x, gy - 16 - h);
      context.quadraticCurveTo(x + w, gy - 30, x, gy - 14);
      context.quadraticCurveTo(x - w, gy - 30, x, gy - 16 - h);
      context.fill();
    };
    flame(15 + flick * 0.4, 34 + flick, TOKENS.fireEdge);
    flame(10 + flick * 0.3, 26 + flick * 0.7, TOKENS.fireMid);
    flame(6, 18 + flick * 0.5, TOKENS.fireCore);
  }

  function drawWall(wall) {
    const x = wall.x;
    const gy = FIELD.groundY;
    context.fillStyle = '#7a5230';
    context.fillRect(x - 26, gy - 74, 52, 74);
    context.fillStyle = '#8d6339';
    for (let i = 0; i < 3; i += 1) context.fillRect(x - 26 + i * 18, gy - 74, 4, 74);
    context.fillStyle = '#5a3d24';
    context.fillRect(x - 30, gy - 78, 60, 8);
    context.fillRect(x - 30, gy - 44, 60, 6);
    // Damage: missing planks as the wall's hp falls.
    if (wall.hp < wall.maxHp) {
      context.fillStyle = 'rgba(20, 16, 10, 0.55)';
      for (let i = wall.hp; i < wall.maxHp; i += 1) context.fillRect(x - 26 + i * 18, gy - 74, 16, 74);
    }
  }

  function drawWolf(state, wolf, dark) {
    const x = wolf.x;
    const gy = FIELD.groundY;
    const bob = Math.sin(wolf.anim) * 3;
    // Face the survivor while hunting, away from the clearing while fleeing.
    const facing = wolf.state === 'flee' ? (wolf.x < FIELD.width / 2 ? -1 : 1) : (state.player.x >= wolf.x ? 1 : -1);
    // Body, head, ears, tail, legs — a grey shape with red eyes at night.
    context.fillStyle = mixHex(TOKENS.wolf, '#2c3038', dark * 0.4);
    context.beginPath();
    context.ellipse(x, gy - 30 + bob * 0.4, 34, 17, 0, 0, Math.PI * 2);
    context.fill();
    const hx = x + facing * 34;
    context.beginPath();
    context.arc(hx, gy - 44 + bob * 0.4, 15, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = mixHex(TOKENS.wolfDark, '#23272e', dark * 0.4);
    context.beginPath();
    context.moveTo(hx - 8, gy - 56);
    context.lineTo(hx - 4, gy - 68);
    context.lineTo(hx + 2, gy - 56);
    context.closePath();
    context.fill();
    context.beginPath();
    context.moveTo(hx + facing * 12, gy - 46);
    context.lineTo(hx + facing * 26, gy - 40);
    context.lineTo(hx + facing * 12, gy - 36);
    context.closePath();
    context.fill();
    context.strokeStyle = mixHex(TOKENS.wolf, '#2c3038', dark * 0.4);
    context.lineWidth = 5;
    context.beginPath();
    context.moveTo(x - 32, gy - 32);
    context.quadraticCurveTo(x - 52, gy - 44, x - 48, gy - 58 + bob);
    context.stroke();
    // Legs, trotting.
    context.lineWidth = 6;
    const legSwing = Math.sin(wolf.anim) * 6;
    for (const [lx, phase] of [[-20, 0], [-8, 1], [10, 0], [22, 1]]) {
      context.beginPath();
      context.moveTo(x + lx, gy - 20);
      context.lineTo(x + lx + (phase ? legSwing : -legSwing), gy);
      context.stroke();
    }
    context.fillStyle = TOKENS.wolfEye;
    context.beginPath();
    context.arc(hx + facing * 6, gy - 48 + bob * 0.4, 2.6, 0, Math.PI * 2);
    context.fill();
  }

  function drawPlayer(state, dark) {
    const p = state.player;
    const gy = FIELD.groundY;
    const x = p.x;
    const bob = p.moving ? Math.abs(Math.sin(p.walkPhase)) * 4 : Math.sin(state.elapsed * 2) * 1.5;
    const blink = p.invulnerable > 0 && Math.floor(p.invulnerable * 10) % 2 === 0;
    if (blink) return;
    const f = p.facing;
    // Cloak body.
    context.fillStyle = mixHex(TOKENS.playerCloak, '#5a3a12', dark * 0.4);
    context.beginPath();
    context.moveTo(x - 16, gy);
    context.quadraticCurveTo(x - 20, gy - 44, x - 8, gy - 52);
    context.lineTo(x + 8, gy - 52);
    context.quadraticCurveTo(x + 20, gy - 44, x + 16, gy);
    context.closePath();
    context.fill();
    // Belt and satchel.
    context.fillStyle = '#5a3d24';
    context.fillRect(x - 16, gy - 24, 32, 5);
    context.fillStyle = '#8d6339';
    context.fillRect(x - 22, gy - 30, 10, 12);
    // Head with hood.
    context.fillStyle = mixHex(TOKENS.playerSkin, '#a67c52', dark * 0.4);
    context.beginPath();
    context.arc(x, gy - 62 + bob * 0.3, 13, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = mixHex(TOKENS.playerHood, '#3d2408', dark * 0.4);
    context.beginPath();
    context.arc(x, gy - 64 + bob * 0.3, 15, Math.PI * 0.95, Math.PI * 2.05);
    context.quadraticCurveTo(x + f * 16, gy - 78, x + f * 8, gy - 58);
    context.closePath();
    context.fill();
    // Eyes.
    context.fillStyle = '#1a1a1a';
    context.beginPath();
    context.arc(x + f * 5, gy - 63 + bob * 0.3, 1.8, 0, Math.PI * 2);
    context.fill();
    // Axe in hand, raised while swinging.
    const armAngle = p.swingAnim > 0 ? -1.9 : -0.5;
    const hx = x + f * 18;
    const hy = gy - 44 + bob * 0.3;
    context.strokeStyle = TOKENS.axeHandle;
    context.lineWidth = 4;
    context.beginPath();
    context.moveTo(hx, hy);
    context.lineTo(hx + Math.cos(armAngle) * 26 * f, hy + Math.sin(armAngle) * 26);
    context.stroke();
    context.fillStyle = TOKENS.axe;
    context.beginPath();
    context.arc(hx + Math.cos(armAngle) * 28 * f, hy + Math.sin(armAngle) * 28, 9, 0, Math.PI * 2);
    context.fill();
    // Torch glow in hand when lit.
    if (p.torchTimer > 0) {
      context.fillStyle = TOKENS.fireCore;
      context.beginPath();
      context.arc(x - f * 20, gy - 40, 5 + Math.sin(state.elapsed * 13) * 1.5, 0, Math.PI * 2);
      context.fill();
    }
    // Gathering: a small progress ring over the head.
    if (p.gathering) {
      const frac = 1 - p.gatherTimer / PLAYER.gatherTime;
      context.strokeStyle = TOKENS.accent;
      context.lineWidth = 4;
      context.beginPath();
      context.arc(x, gy - 88, 10, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2);
      context.stroke();
    }
  }

  function drawParticles(state) {
    for (const p of state.particles) {
      if (!p.active) continue;
      const alpha = Math.max(0, p.life / p.maxLife);
      if (p.kind === 'ember') {
        context.fillStyle = `rgba(255, 179, 71, ${alpha})`;
        context.beginPath();
        context.arc(p.x, p.y, 2.5, 0, Math.PI * 2);
        context.fill();
      } else if (p.kind === 'leaf') {
        context.fillStyle = `rgba(201, 123, 45, ${alpha * 0.9})`;
        context.save();
        context.translate(p.x, p.y);
        context.rotate(p.life * 2);
        context.fillRect(-4, -2, 8, 4);
        context.restore();
      } else if (p.kind === 'firefly') {
        // A pulsing glow, brightest at the peak of its own slow blink.
        const glow = 0.35 + 0.65 * Math.abs(Math.sin(state.elapsed * 1.8 + p.seed));
        context.fillStyle = `rgba(220, 255, 130, ${alpha * glow * 0.25})`;
        context.beginPath();
        context.arc(p.x, p.y, 9, 0, Math.PI * 2);
        context.fill();
        context.fillStyle = `rgba(230, 255, 150, ${alpha * glow})`;
        context.beginPath();
        context.arc(p.x, p.y, 2.2, 0, Math.PI * 2);
        context.fill();
      } else {
        context.fillStyle = `rgba(247, 234, 208, ${alpha})`;
        context.beginPath();
        context.arc(p.x, p.y, 3, 0, Math.PI * 2);
        context.fill();
      }
    }
    // Floating pickup text, always with a dark outline so it reads against the sky.
    context.textAlign = 'center';
    for (const f of state.floats) {
      if (!f.active) continue;
      context.globalAlpha = Math.max(0, Math.min(1, f.life));
      text(f.text, f.x, f.y, TYPE.float.size, f.color, 'center', TYPE.float.weight, TOKENS.outline);
    }
    context.globalAlpha = 1;
  }

  function drawDarkness(state, dark) {
    if (dark <= 0.02) return;
    context.fillStyle = `rgba(6, 10, 24, ${dark * 0.5})`;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    // Punch light back in around fires, the torch and the moon.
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
      if (fire.active) glow(fire.x, FIELD.groundY - 30, BUILD.campfire.lightRadius + 60, 0.34 * dark);
    }
    const p = state.player;
    if (p.torchTimer > 0) glow(p.x, FIELD.groundY - 40, TORCH.lightRadius + 40, 0.26 * dark);
    glow(1040, 120, 180, 0.1 * dark);
    context.restore();
  }

  /** One survival meter: label left, track middle, number right — never text on the fill. */
  function meter(label, x, value, max, color) {
    const barX = x + 72;
    const barW = 168;
    const barY = 27;
    const barH = 18;
    text(label, x, 45, TYPE.meterLabel.size, TOKENS.text.primary, 'left', TYPE.meterLabel.weight);
    roundRect(context, barX, barY, barW, barH, barH / 2);
    context.fillStyle = 'rgba(0, 0, 0, 0.45)';
    context.fill();
    const frac = Math.max(0, Math.min(1, value / max));
    if (frac > 0) {
      roundRect(context, barX + 2, barY + 2, Math.max(barH - 4, (barW - 4) * frac), barH - 4, (barH - 4) / 2);
      context.fillStyle = color;
      context.fill();
    }
    text(String(Math.ceil(value)), barX + barW + 10, 45, TYPE.meterValue.size, TOKENS.text.primary, 'left', TYPE.meterValue.weight);
  }

  function slotIcon(slot, x, y) {
    context.save();
    context.translate(x, y);
    if (slot === 'wood') {
      context.fillStyle = '#8d6339';
      context.fillRect(-11, -4, 22, 8);
      context.fillStyle = '#a87c4a';
      context.beginPath();
      context.arc(11, 0, 6, 0, Math.PI * 2);
      context.fill();
    } else if (slot === 'stone') {
      context.fillStyle = '#8a8f98';
      context.beginPath();
      context.moveTo(-10, 6);
      context.lineTo(-6, -8);
      context.lineTo(6, -9);
      context.lineTo(11, 4);
      context.lineTo(4, 8);
      context.closePath();
      context.fill();
    } else if (slot === 'berries') {
      context.fillStyle = '#d64545';
      context.beginPath();
      context.arc(-5, 2, 6, 0, Math.PI * 2);
      context.arc(6, -2, 6, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#4a7a3d';
      context.fillRect(-2, -10, 4, 6);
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

  /** The phase banner: one centred pill under the top bar, or nothing when all is calm. */
  function banner(state) {
    let message = null;
    let color = TOKENS.accent;
    if (state.phase === 'night') {
      message = 'Night — wolves out. Stay in the light!';
      color = TOKENS.danger;
    } else if (state.phase === 'dusk') {
      const n = Math.min(WOLF.maxCount, 1 + (state.day - 1));
      message = `Dusk — ${n} ${n === 1 ? 'wolf' : 'wolves'} come tonight. Get to the fire!`;
      color = TOKENS.accent;
    } else if (state.hunger < 25) {
      message = 'Hungry — eat berries (Enter)';
      color = TOKENS.need.hunger;
    }
    if (!message) return;
    context.font = `${TYPE.hud.weight} ${TYPE.hud.size}px ${FONT}`;
    const w = context.measureText(message).width + 36;
    const x = (FIELD.width - w) / 2;
    const y = 82;
    roundRect(context, x, y, w, 32, 16);
    context.fillStyle = TOKENS.surface.panel;
    context.fill();
    context.strokeStyle = 'rgba(247, 234, 208, 0.16)';
    context.lineWidth = 1;
    context.stroke();
    text(message, FIELD.width / 2, y + 22, TYPE.hud.size, color, 'center', TYPE.hud.weight);
  }

  function drawHud(state) {
    // Top bar: day and clock, health and hunger, score — reading order left to right.
    roundRect(context, 16, 14, FIELD.width - 32, 56, 16);
    context.fillStyle = TOKENS.surface.panel;
    context.fill();
    context.strokeStyle = 'rgba(247, 234, 208, 0.16)';
    context.lineWidth = 1;
    context.stroke();
    const phaseLabel = state.phase === 'day' ? 'Daytime' : state.phase === 'dusk' ? 'Dusk' : 'Night';
    text(`Day ${state.day} · ${phaseLabel}`, 34, 48, TYPE.hudLarge.size, TOKENS.text.primary, 'left', TYPE.hudLarge.weight);
    // Day progress: a thin arc of the whole day under the label.
    const dayFrac = state.time / DAY_LENGTH;
    context.fillStyle = 'rgba(255, 255, 255, 0.18)';
    roundRect(context, 34, 56, 150, 5, 2.5);
    context.fill();
    context.fillStyle = TOKENS.accent;
    roundRect(context, 34, 56, Math.max(5, 150 * dayFrac), 5, 2.5);
    context.fill();
    meter('Health', 300, state.health, PLAYER.maxHealth, TOKENS.need.health);
    meter('Hunger', 610, state.hunger, PLAYER.maxHunger, TOKENS.need.hunger);
    text(`Score ${state.score}`, FIELD.width - 34, 48, TYPE.hudLarge.size, TOKENS.text.primary, 'right', TYPE.hudLarge.weight);

    banner(state);

    // Inventory: four named slots, bottom left, selected ring in amber.
    const { x: startX, y, size: slotSize, gap } = INVENTORY_GEOMETRY;
    for (let i = 0; i < 4; i += 1) {
      const x = startX + i * (slotSize + gap);
      roundRect(context, x, y, slotSize, slotSize, 14);
      context.fillStyle = TOKENS.surface.panel;
      context.fill();
      context.lineWidth = state.selected === i ? 3 : 1;
      context.strokeStyle = state.selected === i ? TOKENS.accent : 'rgba(247, 234, 208, 0.25)';
      context.stroke();
      slotIcon(SLOT_NAMES[i], x + slotSize / 2, y + 24);
      const count = state.inv[SLOT_NAMES[i]];
      text(String(count), x + slotSize - 7, y + 17, 15, TOKENS.text.primary, 'right', 700);
      text(String(i + 1), x + 7, y + 16, 11, TOKENS.text.muted, 'left');
      text(SLOT_LABELS[i].toUpperCase(), x + slotSize / 2, y + slotSize - 8, 10, TOKENS.text.muted, 'center');
    }
    // Inventory hints sit in the free stretch between the slots and the controls.
    text('1-4 select · Enter use · T craft torch', 318, FIELD.height - 22, TYPE.small.size, TOKENS.text.muted, 'left');
    // Controls, bottom right.
    text('A/D move · E gather · Space swing · B campfire · Q wall · P pause', FIELD.width - 16, FIELD.height - 22, TYPE.small.size, TOKENS.text.muted, 'right');
    if (state.player.torchTimer > 0) {
      text(`Torch ${Math.ceil(state.player.torchTimer)}s`, 318, FIELD.height - 48, 15, TOKENS.accent, 'left', 700);
    }
  }

  /** Paint one frame: background layers, celestials, world, darkness, particles, HUD. */
  function draw(state, screen, dark) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = '#11141b';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawBackground(dark);
    drawCelestials(state);
    for (const node of state.nodes) drawNode(node, dark, state.elapsed);
    for (const wall of state.walls) if (wall.active) drawWall(wall);
    for (const fire of state.fires) if (fire.active) drawFire(fire, state.elapsed);
    for (const wolf of state.wolves) if (wolf.active) drawWolf(state, wolf, dark);
    drawPlayer(state, dark);
    drawDarkness(state, dark);
    drawParticles(state);
    if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED) drawHud(state);
  }

  buildLayers();
  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
