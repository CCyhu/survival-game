// Emberwood Survival — everything the eye sees.
// One job: draw. It reads world + state and paints the canvas: three
// pre-rendered phase backgrounds cross-faded by the time of day, hand-drawn
// sprites, the HUD in the same art as the world, a clearing radar, and the
// phase banners. It never mutates the world.

import { WORLD, DAY, TOKENS, TYPE, COSTS, WOLF_TYPES, PLAYER } from './config.js';
import { SLOT_NAMES, nearestFire } from './world.js';

// Smooth darkness from the clock, not the phase table: the light slides from
// day into dusk, into night, and back at dawn, instead of snapping.
export function smoothDarkness(dayT) {
  if (dayT < DAY.day) return 0;
  if (dayT < DAY.day + DAY.dusk) return ((dayT - DAY.day) / DAY.dusk) * 0.55;
  if (dayT < DAY.day + DAY.dusk + 5) return 0.55 + ((dayT - DAY.day - DAY.dusk) / 5) * 0.45;
  if (dayT < DAY.total - 5) return 1;
  return Math.max(0, 1 - (dayT - (DAY.total - 5)) / 5);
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

function fontFor(role) {
  const t = TYPE[role];
  return `${t.weight} ${t.size}px system-ui, -apple-system, "Segoe UI", sans-serif`;
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = WORLD.viewW * this.dpr;
    canvas.height = WORLD.viewH * this.dpr;
    canvas.style.width = `${WORLD.viewW}px`;
    canvas.style.height = `${WORLD.viewH}px`;
    this.layers = {
      day: this._paintLayer('day'),
      dusk: this._paintLayer('dusk'),
      night: this._paintLayer('night'),
    };
  }

  // One static backdrop per phase, painted once to an offscreen canvas.
  // Each frame draws the visible slice of one or two layers: two drawImage
  // calls instead of hundreds of primitives.
  _paintLayer(phase) {
    const layer = document.createElement('canvas');
    layer.width = WORLD.width;
    layer.height = WORLD.viewH;
    const c = layer.getContext('2d');
    const top = phase === 'day' ? TOKENS.skyDayTop : phase === 'dusk' ? TOKENS.skyDuskTop : TOKENS.skyNightTop;
    const bot = phase === 'day' ? TOKENS.skyDayBot : phase === 'dusk' ? TOKENS.skyDuskBot : TOKENS.skyNightBot;
    const sky = c.createLinearGradient(0, 0, 0, WORLD.groundY);
    sky.addColorStop(0, top);
    sky.addColorStop(1, bot);
    c.fillStyle = sky;
    c.fillRect(0, 0, WORLD.width, WORLD.groundY);

    // Sun by day, low sun at dusk, moon and stars at night.
    if (phase === 'day') {
      c.fillStyle = '#ffd977';
      c.beginPath(); c.arc(330, 120, 46, 0, Math.PI * 2); c.fill();
      c.fillStyle = 'rgba(255, 217, 119, 0.25)';
      c.beginPath(); c.arc(330, 120, 78, 0, Math.PI * 2); c.fill();
    } else if (phase === 'dusk') {
      c.fillStyle = '#ff9e57';
      c.beginPath(); c.arc(2070, 300, 54, 0, Math.PI * 2); c.fill();
      c.fillStyle = 'rgba(255, 158, 87, 0.3)';
      c.beginPath(); c.arc(2070, 300, 96, 0, Math.PI * 2); c.fill();
    } else {
      c.fillStyle = '#e8e4d2';
      c.beginPath(); c.arc(1980, 130, 40, 0, Math.PI * 2); c.fill();
      c.fillStyle = 'rgba(232, 228, 210, 0.18)';
      c.beginPath(); c.arc(1980, 130, 68, 0, Math.PI * 2); c.fill();
      c.fillStyle = 'rgba(247, 241, 227, 0.9)';
      for (let i = 0; i < 90; i++) {
        const x = (i * 263) % WORLD.width;
        const y = (i * 97) % 300;
        c.fillRect(x, y, 2, 2);
      }
    }

    // Far pine ridge, then a nearer ridge, then the ground.
    const ridge = (baseY, color, hMin, hMax, step) => {
      c.fillStyle = color;
      for (let x = 0; x < WORLD.width; x += step) {
        const h = hMin + ((x * 37) % 100) / 100 * (hMax - hMin);
        c.beginPath();
        c.moveTo(x, baseY);
        c.lineTo(x + step / 2, baseY - h);
        c.lineTo(x + step, baseY);
        c.closePath();
        c.fill();
      }
    };
    ridge(560, TOKENS.pineFar, 60, 130, 64);
    ridge(600, TOKENS.pine, 40, 90, 46);
    const ground = c.createLinearGradient(0, WORLD.groundY, 0, WORLD.viewH);
    ground.addColorStop(0, phase === 'night' ? '#1d2b1f' : phase === 'dusk' ? '#4a3d2c' : '#7a8a4d');
    ground.addColorStop(1, phase === 'night' ? '#121a13' : phase === 'dusk' ? '#33291d' : '#5d6b3a');
    c.fillStyle = ground;
    c.fillRect(0, WORLD.groundY, WORLD.width, WORLD.viewH - WORLD.groundY);
    c.fillStyle = phase === 'night' ? 'rgba(247,241,227,0.08)' : 'rgba(247,241,227,0.14)';
    c.fillRect(0, WORLD.groundY, WORLD.width, 3);
    return layer;
  }

  // ---- the frame ----

  render(world, sm, camX, now) {
    const ctx = this.ctx;
    this._camX = camX; // radar chevrons read the camera after the world draws
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const darkness = smoothDarkness(world.dayT);
    this._drawSky(ctx, camX, darkness);
    ctx.save();
    ctx.translate(-camX, 0);
    this._drawNodes(ctx, world, now);
    this._drawBuilds(ctx, world, now);
    this._drawWolves(ctx, world, now);
    this._drawPlayer(ctx, world, now);
    this._drawParticles(ctx, world);
    this._drawFloats(ctx, world);
    ctx.restore();
    // Night falls on the world, not just the sky: one translucent wash over
    // the sprites, so trees and wolves darken with the light. Glows draw
    // after it and stay bright.
    if (darkness > 0.05) {
      ctx.fillStyle = `rgba(8, 16, 32, ${(darkness * 0.32).toFixed(3)})`;
      ctx.fillRect(0, 0, WORLD.viewW, WORLD.viewH);
    }
    this._drawLight(ctx, world, camX, darkness);
    this._drawHud(ctx, world, sm, camX, darkness);
    this._drawBanner(ctx, world);
  }

  _drawSky(ctx, camX, darkness) {
    const vw = WORLD.viewW;
    const vh = WORLD.viewH;
    const slice = (layer, alpha) => {
      if (alpha <= 0.01) return;
      ctx.globalAlpha = Math.min(1, alpha);
      ctx.drawImage(layer, camX, 0, vw, vh, 0, 0, vw, vh);
    };
    const dayA = 1 - Math.min(1, darkness / 0.55);
    const duskA = 1 - Math.abs(darkness - 0.55) / 0.55;
    const nightA = Math.max(0, (darkness - 0.55) / 0.45);
    slice(this.layers.day, dayA);
    slice(this.layers.dusk, duskA);
    slice(this.layers.night, nightA);
    ctx.globalAlpha = 1;
  }

  // ---- world sprites, all hand-drawn canvas shapes ----

  _drawNodes(ctx, world, now) {
    for (const n of world.nodes) {
      if (n.hits <= 0) {
        // A stump where a tree stood: it regrows at dawn.
        ctx.fillStyle = TOKENS.oakTrunk;
        ctx.fillRect(n.x - 9, WORLD.groundY - 14, 18, 14);
        continue;
      }
      const sway = Math.sin(now / 900 + n.sway) * 2;
      if (n.kind === 'oak') {
        ctx.fillStyle = TOKENS.oakTrunk;
        ctx.fillRect(n.x - 7, WORLD.groundY - 96, 14, 96);
        ctx.fillStyle = TOKENS.oakCrown;
        ctx.beginPath(); ctx.arc(n.x + sway - 22, WORLD.groundY - 108, 30, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(n.x + sway + 20, WORLD.groundY - 104, 28, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(n.x + sway, WORLD.groundY - 132, 32, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = TOKENS.leafB;
        ctx.beginPath(); ctx.arc(n.x + sway - 8, WORLD.groundY - 118, 14, 0, Math.PI * 2); ctx.fill();
      } else if (n.kind === 'pine') {
        ctx.fillStyle = TOKENS.oakTrunk;
        ctx.fillRect(n.x - 6, WORLD.groundY - 60, 12, 60);
        ctx.fillStyle = TOKENS.pine;
        for (let i = 0; i < 3; i++) {
          const y = WORLD.groundY - 52 - i * 34;
          const w = 58 - i * 14;
          ctx.beginPath();
          ctx.moveTo(n.x + sway, y - 34);
          ctx.lineTo(n.x - w / 2, y);
          ctx.lineTo(n.x + w / 2, y);
          ctx.closePath();
          ctx.fill();
        }
      } else if (n.kind === 'rock') {
        ctx.fillStyle = TOKENS.rock;
        ctx.beginPath();
        ctx.moveTo(n.x - 26, WORLD.groundY);
        ctx.lineTo(n.x - 18, WORLD.groundY - 34);
        ctx.lineTo(n.x + 8, WORLD.groundY - 42);
        ctx.lineTo(n.x + 26, WORLD.groundY);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = 'rgba(247,241,227,0.25)';
        ctx.beginPath();
        ctx.moveTo(n.x - 18, WORLD.groundY - 34);
        ctx.lineTo(n.x + 8, WORLD.groundY - 42);
        ctx.lineTo(n.x + 2, WORLD.groundY - 18);
        ctx.closePath();
        ctx.fill();
      } else {
        // Berry bush: green mound dotted with red berries.
        ctx.fillStyle = '#3f6b35';
        ctx.beginPath(); ctx.arc(n.x - 14, WORLD.groundY - 16, 20, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(n.x + 14, WORLD.groundY - 14, 18, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#d63a2f';
        for (let i = 0; i < 5; i++) {
          ctx.beginPath();
          ctx.arc(n.x - 18 + i * 9, WORLD.groundY - 24 + (i % 2) * 10, 3.4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      // Hits left: a thin ring above a worked node.
      if (n.hits < n.maxHits) {
        ctx.fillStyle = 'rgba(20,26,22,0.55)';
        roundRect(ctx, n.x - 16, WORLD.groundY - 168, 32, 5, 2.5);
        ctx.fill();
        ctx.fillStyle = TOKENS.accent;
        roundRect(ctx, n.x - 16, WORLD.groundY - 168, 32 * (n.hits / n.maxHits), 5, 2.5);
        ctx.fill();
      }
    }
  }

  _drawBuilds(ctx, world, now) {
    for (const b of world.builds) {
      if (b.type === 'fire') {
        // Stone ring, crossed logs, a flickering three-tongue flame.
        ctx.fillStyle = '#7c7c84';
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          ctx.beginPath();
          ctx.arc(b.x + Math.cos(a) * 20, WORLD.groundY - 4 + Math.sin(a) * 4, 5, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.strokeStyle = TOKENS.oakTrunk;
        ctx.lineWidth = 5;
        ctx.beginPath(); ctx.moveTo(b.x - 16, WORLD.groundY - 6); ctx.lineTo(b.x + 16, WORLD.groundY - 14); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(b.x + 16, WORLD.groundY - 6); ctx.lineTo(b.x - 16, WORLD.groundY - 14); ctx.stroke();
        const flick = Math.sin(now / 90) * 4 + Math.sin(now / 47) * 3;
        ctx.fillStyle = '#ff7a3d';
        ctx.beginPath();
        ctx.moveTo(b.x - 12, WORLD.groundY - 10);
        ctx.quadraticCurveTo(b.x - 16, WORLD.groundY - 44 + flick, b.x, WORLD.groundY - 52 + flick);
        ctx.quadraticCurveTo(b.x + 16, WORLD.groundY - 44 + flick, b.x + 12, WORLD.groundY - 10);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#ffd977';
        ctx.beginPath();
        ctx.moveTo(b.x - 6, WORLD.groundY - 10);
        ctx.quadraticCurveTo(b.x - 8, WORLD.groundY - 30 + flick, b.x, WORLD.groundY - 34 + flick);
        ctx.quadraticCurveTo(b.x + 8, WORLD.groundY - 30 + flick, b.x + 6, WORLD.groundY - 10);
        ctx.closePath();
        ctx.fill();
      } else if (b.type === 'wall') {
        if (b.hp <= 0) continue;
        ctx.fillStyle = '#8a6a42';
        for (let i = 0; i < 3; i++) {
          ctx.fillRect(b.x - 20 + i * 14, WORLD.groundY - 74, 11, 74);
        }
        ctx.fillStyle = '#6b4a2f';
        ctx.fillRect(b.x - 24, WORLD.groundY - 60, 48, 5);
        ctx.fillRect(b.x - 24, WORLD.groundY - 26, 48, 5);
      } else if (b.type === 'trap') {
        if (b.hp <= 0) continue;
        ctx.fillStyle = '#c9b18a';
        for (let i = -1; i <= 1; i++) {
          ctx.beginPath();
          ctx.moveTo(b.x + i * 14 - 6, WORLD.groundY);
          ctx.lineTo(b.x + i * 14, WORLD.groundY - 26);
          ctx.lineTo(b.x + i * 14 + 6, WORLD.groundY);
          ctx.closePath();
          ctx.fill();
        }
      }
    }
  }

  _drawWolves(ctx, world, now) {
    for (const w of world.wolfPool) {
      if (!w.active) continue;
      const type = WOLF_TYPES[w.variant];
      const s = type.scale;
      const x = w.x;
      const y = WORLD.groundY;
      const bob = Math.sin(now / 160 + x) * 2 * (w.state === 'approach' || w.state === 'lunge' ? 1 : 0);
      const dir = w.dir;
      ctx.save();
      ctx.translate(x, y + bob);
      ctx.scale(dir * s, s);
      // Tail, body, head, ears, legs — one silhouette per variant.
      ctx.fillStyle = type.fur;
      ctx.beginPath();
      ctx.moveTo(-26, -46);
      ctx.quadraticCurveTo(-44, -52, -42, -34);
      ctx.quadraticCurveTo(-30, -38, -26, -40);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(0, -44, 30, 17, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(26, -56, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(18, -66); ctx.lineTo(22, -78); ctx.lineTo(28, -66); ctx.closePath(); ctx.fill();
      ctx.beginPath();
      ctx.moveTo(28, -66); ctx.lineTo(34, -78); ctx.lineTo(38, -64); ctx.closePath(); ctx.fill();
      // Snout and red eyes: the threat reads at a glance.
      ctx.fillStyle = type.belly;
      ctx.beginPath();
      ctx.ellipse(34, -52, 9, 6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ff3b30';
      ctx.beginPath(); ctx.arc(24, -60, 2.4, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(31, -60, 2.4, 0, Math.PI * 2); ctx.fill();
      // Legs, two-step gait.
      const step = Math.sin(now / 110 + x) * 5;
      ctx.strokeStyle = type.fur;
      ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(-16, -32); ctx.lineTo(-16 + step, 0); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(14, -32); ctx.lineTo(14 - step, 0); ctx.stroke();
      // Alpha wears a scar and a darker mane.
      if (w.variant === 'alpha') {
        ctx.strokeStyle = '#c9b18a';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(-8, -58); ctx.lineTo(2, -48); ctx.stroke();
        ctx.fillStyle = '#241f2b';
        ctx.beginPath(); ctx.ellipse(-2, -58, 14, 8, 0, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
      // Telegraph: a "!" above the wolf is the parry window.
      if (w.state === 'telegraph') {
        ctx.font = fontFor('title');
        ctx.textAlign = 'center';
        ctx.fillStyle = TOKENS.danger;
        ctx.fillText('!', x, y - 96 * s);
      }
      // Hurt wolves show their remaining fight.
      if (w.hp < type.hp) {
        ctx.fillStyle = 'rgba(20,26,22,0.6)';
        roundRect(ctx, x - 18, y - 86 * s, 36, 5, 2.5);
        ctx.fill();
        ctx.fillStyle = TOKENS.danger;
        roundRect(ctx, x - 18, y - 86 * s, 36 * (w.hp / type.hp), 5, 2.5);
        ctx.fill();
      }
    }
  }

  _drawPlayer(ctx, world, now) {
    const p = world.player;
    const x = p.x;
    const y = WORLD.groundY;
    const bob = p.moving ? Math.sin(now / 110) * 3 : Math.sin(now / 700) * 1.5;
    ctx.save();
    ctx.translate(x, y + bob);
    ctx.scale(p.facing, 1);
    // Hurt flash: a red ring, not a full-screen flash.
    if (p.hurtT > 0) {
      ctx.strokeStyle = `rgba(255, 59, 48, ${Math.min(1, p.hurtT * 2)})`;
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(0, -52, 44, 0, Math.PI * 2); ctx.stroke();
    }
    // Cloak, hood, face shadow, belt — the survivor in autumn browns.
    ctx.fillStyle = '#7a5230';
    ctx.beginPath();
    ctx.moveTo(-14, 0);
    ctx.quadraticCurveTo(-18, -52, -8, -72);
    ctx.lineTo(8, -72);
    ctx.quadraticCurveTo(18, -52, 14, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#8a6238';
    ctx.beginPath(); ctx.arc(0, -76, 13, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#241a12';
    ctx.beginPath(); ctx.arc(3, -75, 8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#3d2c1c';
    ctx.fillRect(-13, -30, 26, 5);
    // Legs.
    ctx.strokeStyle = '#4a3421';
    ctx.lineWidth = 6;
    const step = p.moving ? Math.sin(now / 110) * 7 : 0;
    ctx.beginPath(); ctx.moveTo(-5, -8); ctx.lineTo(-5 + step, 0); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(5, -8); ctx.lineTo(5 - step, 0); ctx.stroke();
    // Axe: haft and head, swinging through the arc when the player swings.
    const swing = p.swingAnim > 0 ? (1 - p.swingAnim) * 2.2 : 0.5;
    ctx.save();
    ctx.translate(12, -46);
    ctx.rotate(-0.6 - swing);
    ctx.strokeStyle = '#6b4a2f';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -26); ctx.stroke();
    ctx.fillStyle = world.axe2 ? '#c9d4e0' : '#9aa0a8';
    ctx.beginPath();
    ctx.moveTo(0, -26); ctx.lineTo(14, -22); ctx.lineTo(14, -14); ctx.lineTo(0, -16);
    ctx.closePath(); ctx.fill();
    ctx.restore();
    // Torch glow in hand while it burns.
    if (p.torchT > 0) {
      ctx.fillStyle = '#ffb454';
      ctx.beginPath(); ctx.arc(-16, -50, 5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ff7a3d';
      ctx.beginPath(); ctx.arc(-16, -56, 7, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  _drawParticles(ctx, world) {
    for (const pt of world.particles) {
      if (!pt.active) continue;
      const a = Math.max(0, pt.life / pt.max);
      if (pt.kind === 'leaf') {
        ctx.fillStyle = pt.hue > 0.5 ? TOKENS.leafB : TOKENS.leafA;
        ctx.globalAlpha = a * 0.9;
        ctx.beginPath();
        ctx.ellipse(pt.x, pt.y, pt.size, pt.size * 0.6, pt.life, 0, Math.PI * 2);
        ctx.fill();
      } else if (pt.kind === 'firefly') {
        ctx.fillStyle = '#d8f7a0';
        ctx.globalAlpha = a * (0.5 + 0.5 * Math.sin(pt.life * 8));
        ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2); ctx.fill();
      } else if (pt.kind === 'ember') {
        ctx.fillStyle = '#ffb454';
        ctx.globalAlpha = a;
        ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.fillStyle = '#c9b18a';
        ctx.globalAlpha = a;
        ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
      }
    }
    ctx.globalAlpha = 1;
  }

  _drawFloats(ctx, world) {
    ctx.font = fontFor('body');
    ctx.textAlign = 'center';
    for (const f of world.floats) {
      if (!f.active) continue;
      ctx.globalAlpha = Math.min(1, f.life);
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(24, 16, 6, 0.9)';
      ctx.strokeText(f.text, f.x, f.y);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
    }
    ctx.globalAlpha = 1;
  }

  // Night light: warm glows around fires and the torch, drawn additively
  // over the world but under the HUD.
  _drawLight(ctx, world, camX, darkness) {
    if (darkness < 0.25) return;
    const glow = (sx, radius, strength) => {
      const g = ctx.createRadialGradient(sx, WORLD.groundY - 30, 8, sx, WORLD.groundY - 30, radius);
      g.addColorStop(0, `rgba(255, 170, 80, ${0.34 * strength})`);
      g.addColorStop(1, 'rgba(255, 170, 80, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(sx - radius, WORLD.groundY - 30 - radius, radius * 2, radius * 2);
    };
    for (const b of world.builds) {
      if (b.type === 'fire') glow(b.x - camX, PLAYER.fireRadius * 1.15, darkness);
    }
    if (world.player.torchT > 0) glow(world.player.x - camX, PLAYER.torchRadius, darkness * 0.8);
  }

  // ---- the HUD, in the same art as the world ----

  _drawHud(ctx, world, sm, camX, darkness) {
    const vw = WORLD.viewW;
    // Top bar: day and phase lead, the three needs follow, score trails.
    ctx.fillStyle = TOKENS.panel;
    roundRect(ctx, 12, 12, vw - 24, 64, 20);
    ctx.fill();
    ctx.strokeStyle = TOKENS.panelEdge;
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = fontFor('section');
    ctx.fillStyle = TOKENS.ink;
    ctx.fillText(`Day ${world.day} · ${sm.phaseLabel}`, 28, 36);
    // Day progress: a thin amber rule under the day label.
    ctx.fillStyle = 'rgba(247,241,227,0.25)';
    roundRect(ctx, 28, 56, 120, 4, 2);
    ctx.fill();
    ctx.fillStyle = TOKENS.accent;
    roundRect(ctx, 28, 56, 120 * (world.dayT / DAY.total), 4, 2);
    ctx.fill();

    // Three needs: label, bar, number outside the bar (numbers inside the
    // bar failed contrast at 3.22:1 and 1.72:1 in the last review).
    const meter = (x, label, value, color) => {
      ctx.font = fontFor('caption');
      ctx.fillStyle = TOKENS.ink;
      ctx.fillText(label, x, 36);
      const bx = x + 62;
      ctx.fillStyle = 'rgba(247,241,227,0.18)';
      roundRect(ctx, bx, 28, 130, 16, 8);
      ctx.fill();
      ctx.fillStyle = color;
      roundRect(ctx, bx, 28, 130 * Math.max(0, value / 100), 16, 8);
      ctx.fill();
      ctx.font = fontFor('caption');
      ctx.fillStyle = value < 25 ? TOKENS.danger : TOKENS.ink;
      ctx.fillText(String(Math.round(value)), bx + 138, 36);
    };
    meter(268, 'Health', world.needs.health, TOKENS.health);
    meter(548, 'Hunger', world.needs.hunger, TOKENS.hunger);
    meter(828, 'Warmth', world.needs.warmth, TOKENS.warmth);

    ctx.font = fontFor('section');
    ctx.fillStyle = TOKENS.ink;
    ctx.textAlign = 'right';
    ctx.fillText(`Score ${world.score}`, vw - 28, 36);
    ctx.textAlign = 'left';

    // Clearing radar: the whole 2400px world in a strip, with wolf blips.
    this._drawRadar(ctx, world, vw);

    // Inventory: five slots, name under the icon, count in the corner,
    // the selected slot lifted on an accent edge.
    const slotW = 64;
    const slotH = 62;
    const y0 = WORLD.viewH - slotH - 12;
    SLOT_NAMES.forEach((name, i) => {
      const x0 = 16 + i * (slotW + 8);
      const selected = world.selected === i;
      ctx.fillStyle = TOKENS.panel;
      roundRect(ctx, x0, y0, slotW, slotH, 13);
      ctx.fill();
      ctx.strokeStyle = selected ? TOKENS.accent : TOKENS.panelEdge;
      ctx.lineWidth = selected ? 2 : 1;
      ctx.stroke();
      this._drawSlotIcon(ctx, SLOT_NAMES[i], x0 + slotW / 2, y0 + 22);
      ctx.font = fontFor('tiny');
      ctx.textAlign = 'center';
      ctx.fillStyle = TOKENS.inkDim;
      ctx.fillText(name.toUpperCase(), x0 + slotW / 2, y0 + 46);
      ctx.font = fontFor('caption');
      ctx.fillStyle = TOKENS.ink;
      ctx.textAlign = 'right';
      const key = ['wood', 'stone', 'berries', 'meat', 'torch'][i];
      ctx.fillText(String(world.inv[key]), x0 + slotW - 8, y0 + 16);
      ctx.textAlign = 'left';
      ctx.font = fontFor('tiny');
      ctx.fillStyle = TOKENS.inkDim;
      ctx.fillText(String(i + 1), x0 + 8, y0 + 14);
    });

    // Build bar: one chip per craft, cost beside the key, unaffordable
    // costs in the danger hue so the eye never has to guess.
    const chips = [
      { key: 'B', label: 'Fire', cost: COSTS.fire, ok: world.inv.wood >= COSTS.fire.wood && world.inv.stone >= COSTS.fire.stone },
      { key: 'Q', label: 'Wall', cost: COSTS.wall, ok: world.inv.wood >= COSTS.wall.wood },
      { key: 'R', label: 'Trap', cost: COSTS.trap, ok: world.inv.wood >= COSTS.trap.wood && world.inv.stone >= COSTS.trap.stone },
      { key: 'T', label: 'Torch', cost: COSTS.torch, ok: world.inv.wood >= COSTS.torch.wood || world.inv.torch > 0 || world.player.torchT > 0 },
      { key: 'C', label: 'Roast', cost: { meat: 1 }, ok: world.inv.meat > 0 && nearestFire(world, world.player.x) < PLAYER.fireRadius + 40 },
      { key: 'U', label: 'Axe II', cost: world.axe2 ? null : COSTS.axe2, ok: world.axe2 || (world.inv.wood >= COSTS.axe2.wood && world.inv.stone >= COSTS.axe2.stone) },
    ];
    const costText = (cost) => {
      if (!cost) return 'forged';
      const unit = (k) => (k === 'wood' ? 'W' : k === 'stone' ? 'S' : 'M');
      return Object.entries(cost).map(([k, n]) => `${n}${unit(k)}`).join(' ');
    };
    let cx = WORLD.viewW / 2 - 250;
    const cy = WORLD.viewH - 46;
    ctx.font = fontFor('caption');
    for (const chip of chips) {
      const text = `${chip.key} · ${chip.label} · ${costText(chip.cost)}`;
      const w = ctx.measureText(text).width + 20;
      ctx.fillStyle = TOKENS.panel;
      roundRect(ctx, cx, cy - 14, w, 28, 14);
      ctx.fill();
      ctx.strokeStyle = TOKENS.panelEdge;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = chip.ok ? TOKENS.ink : TOKENS.danger;
      ctx.fillText(text, cx + 10, cy);
      cx += w + 8;
    }

    // Torch countdown, bottom-right where nothing else sits.
    if (world.player.torchT > 0) {
      ctx.font = fontFor('caption');
      ctx.fillStyle = TOKENS.accent;
      ctx.textAlign = 'right';
      ctx.fillText(`Torch ${Math.ceil(world.player.torchT)}s`, vw - 28, y0 + 24);
      ctx.textAlign = 'left';
    }
    // Axe II badge, just under the radar where nothing else sits.
    if (world.axe2) {
      ctx.font = fontFor('tiny');
      ctx.fillStyle = TOKENS.accent;
      ctx.textAlign = 'right';
      ctx.fillText('AXE II', vw - 28, 136);
      ctx.textAlign = 'left';
    }
  }

  _drawSlotIcon(ctx, name, x, y) {
    ctx.save();
    ctx.translate(x, y);
    if (name === 'Wood') {
      ctx.fillStyle = '#8a6a42';
      ctx.fillRect(-10, -4, 20, 8);
      ctx.fillStyle = '#c9b18a';
      ctx.beginPath(); ctx.arc(10, 0, 4, 0, Math.PI * 2); ctx.fill();
    } else if (name === 'Stone') {
      ctx.fillStyle = TOKENS.rock;
      ctx.beginPath();
      ctx.moveTo(-10, 6); ctx.lineTo(-6, -8); ctx.lineTo(6, -8); ctx.lineTo(10, 6);
      ctx.closePath(); ctx.fill();
    } else if (name === 'Berries') {
      ctx.fillStyle = '#d63a2f';
      ctx.beginPath(); ctx.arc(-5, 2, 5, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(5, -2, 5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#3f6b35';
      ctx.beginPath(); ctx.arc(0, -7, 4, 0, Math.PI * 2); ctx.fill();
    } else if (name === 'Meat') {
      ctx.fillStyle = '#b0553f';
      ctx.beginPath(); ctx.ellipse(0, 0, 11, 7, 0.4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#f7f1e3';
      ctx.beginPath(); ctx.arc(11, -6, 3, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.fillStyle = '#ffb454';
      ctx.beginPath(); ctx.arc(0, -6, 6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#6b4a2f';
      ctx.fillRect(-2, -2, 4, 10);
    }
    ctx.restore();
  }

  _drawRadar(ctx, world, vw) {
    const rw = 220;
    const rh = 30;
    const rx = vw - rw - 16;
    const ry = 88;
    ctx.fillStyle = TOKENS.panel;
    roundRect(ctx, rx, ry, rw, rh, 10);
    ctx.fill();
    ctx.strokeStyle = TOKENS.panelEdge;
    ctx.lineWidth = 1;
    ctx.stroke();
    const scale = rw / WORLD.width;
    for (const b of world.builds) {
      if (b.type === 'fire') {
        ctx.fillStyle = TOKENS.accent;
        ctx.beginPath(); ctx.arc(rx + b.x * scale, ry + rh / 2, 3, 0, Math.PI * 2); ctx.fill();
      }
    }
    for (const w of world.wolfPool) {
      if (!w.active) continue;
      ctx.fillStyle = w.variant === 'alpha' ? '#ff3b30' : TOKENS.danger;
      ctx.beginPath(); ctx.arc(rx + w.x * scale, ry + rh / 2, w.variant === 'alpha' ? 4 : 3, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = TOKENS.ink;
    ctx.beginPath();
    ctx.moveTo(rx + world.player.x * scale, ry + 4);
    ctx.lineTo(rx + world.player.x * scale - 4, ry + 12);
    ctx.lineTo(rx + world.player.x * scale + 4, ry + 12);
    ctx.closePath();
    ctx.fill();
    ctx.font = fontFor('tiny');
    ctx.fillStyle = TOKENS.inkDim;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    // Label under the pill: the 12px gap above it (HUD bar ends at y=76,
    // pill starts at y=88) left the label half-clipped by the bar.
    ctx.fillText('CLEARING', rx, ry + rh + 14);

    // Off-screen threat chevrons: a red arrow at the screen edge toward
    // every wolf the camera cannot see, so danger never arrives unannounced.
    for (const w of world.wolfPool) {
      if (!w.active) continue;
      const sx = w.x - this._camX;
      if (sx > -20 && sx < WORLD.viewW + 20) continue;
      const left = sx < 0;
      const ex = left ? 18 : WORLD.viewW - 18;
      const ey = WORLD.viewH / 2;
      ctx.fillStyle = TOKENS.danger;
      ctx.beginPath();
      if (left) {
        ctx.moveTo(ex - 8, ey - 10); ctx.lineTo(ex + 8, ey); ctx.lineTo(ex - 8, ey + 10);
      } else {
        ctx.moveTo(ex + 8, ey - 10); ctx.lineTo(ex - 8, ey); ctx.lineTo(ex + 8, ey + 10);
      }
      ctx.closePath();
      ctx.fill();
    }
  }

  _drawBanner(ctx, world) {
    if (!world.banner) return;
    const left = Math.max(0, world.banner.until - world.time);
    const alpha = Math.min(1, left / 0.6, (3.2 - left) / 0.6 + 0.4);
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    ctx.font = fontFor('section');
    const w = ctx.measureText(world.banner.text).width + 44;
    const x = (WORLD.viewW - w) / 2;
    ctx.fillStyle = TOKENS.panel;
    roundRect(ctx, x, 92, w, 44, 22);
    ctx.fill();
    ctx.strokeStyle = TOKENS.panelEdge;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = TOKENS.ink;
    ctx.textAlign = 'center';
    ctx.fillText(world.banner.text, WORLD.viewW / 2, 114);
    if (world.banner.sub) {
      ctx.font = fontFor('caption');
      ctx.fillStyle = TOKENS.inkDim;
      ctx.fillText(world.banner.sub, WORLD.viewW / 2, 146);
    }
    ctx.restore();
  }
}
