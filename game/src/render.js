// Emberwood Survival — 2D canvas renderer.
// One job: paint the world and HUD from read-only simulation state using DPR scaling,
// pre-rendered phase backdrops, pooled particle/rain effects, and semantic tokens.

import { WORLD, DAY, TOKENS, TYPE, COSTS, WOLF_TYPES, PLAYER } from './config.js';
import { SLOT_NAMES, SLOT_KEYS, isSheltered, effectiveFireRadius, nearestFireInfo } from './world.js';

/** Smoothly transition darkness across day -> dusk -> night -> dawn. */
export function smoothDarkness(dayT) {
  if (dayT < DAY.day) return 0;
  if (dayT < DAY.day + DAY.dusk) return ((dayT - DAY.day) / DAY.dusk) * 0.55;
  if (dayT < DAY.day + DAY.dusk + 5) return 0.55 + ((dayT - DAY.day - DAY.dusk) / 5) * 0.45;
  if (dayT < DAY.total - 5) return 1;
  return Math.max(0, 1 - (dayT - (DAY.total - 5)) / 5);
}

function roundRect(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function fontFor(role, overrideSize) {
  const t = TYPE[role];
  const sz = overrideSize || t.size;
  return `${t.weight} ${sz}px system-ui, -apple-system, "Segoe UI", sans-serif`;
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
    this.reducedMotion = typeof window !== 'undefined'
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.hitBoxes = []; // clickable HUD regions populated each frame
    this.layers = {
      day: this._paintLayer('day'),
      dusk: this._paintLayer('dusk'),
      night: this._paintLayer('night'),
    };
  }

  /** Pre-render one static backdrop canvas per time-of-day phase. */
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
      for (let i = 0; i < 95; i++) {
        const x = (i * 263) % WORLD.width;
        const y = (i * 97) % 310;
        c.fillRect(x, y, i % 4 === 0 ? 2.5 : 1.8, i % 4 === 0 ? 2.5 : 1.8);
      }
    }

    // Layered pine ridges for parallax-style depth.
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
    c.fillStyle = phase === 'night' ? 'rgba(247,241,227,0.08)' : 'rgba(247,241,227,0.16)';
    c.fillRect(0, WORLD.groundY, WORLD.width, 3);
    // Subtle grass tuft marks along the ground line.
    c.fillStyle = phase === 'night' ? '#243627' : phase === 'dusk' ? '#5c4c37' : '#8a9c58';
    for (let x = 18; x < WORLD.width; x += 42) {
      c.fillRect(x, WORLD.groundY - 3, 3, 3);
      c.fillRect(x + 6, WORLD.groundY - 4, 2, 4);
    }
    return layer;
  }

  /** Find if a canvas-space click landed on an interactive HUD slot or craft chip. */
  hitTestHud(x, y) {
    for (const box of this.hitBoxes) {
      if (x >= box.x && x <= box.x + box.w && y >= box.y && y <= box.y + box.h) {
        return box.action;
      }
    }
    return null;
  }

  render(world, sm, camX, now) {
    const ctx = this.ctx;
    this._camX = camX;
    this.hitBoxes.length = 0;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    // Camera shake on hurt/lunge/bear slam (honoring reduced-motion preference).
    let shakeX = 0;
    let shakeY = 0;
    if (!this.reducedMotion && world.shakeT > 0) {
      const mag = world.shakeMag * Math.min(1, world.shakeT * 4);
      shakeX = Math.sin(now * 0.08) * mag;
      shakeY = Math.cos(now * 0.063) * mag * 0.55;
    }

    const darkness = smoothDarkness(world.dayT);
    const clampedCam = Math.max(0, Math.min(WORLD.width - WORLD.viewW, camX + shakeX));
    this._drawSky(ctx, clampedCam, darkness);

    // Rainstorm overcast clouds & atmospheric fog behind sprites.
    if (world.weather === 'rain') {
      ctx.fillStyle = 'rgba(72, 92, 114, 0.32)';
      ctx.fillRect(0, 0, WORLD.viewW, WORLD.groundY);
    }

    ctx.save();
    ctx.translate(-camX + shakeX, shakeY);
    this._drawNodes(ctx, world, now);
    this._drawBuilds(ctx, world, now);
    this._drawThreats(ctx, world, now);
    this._drawPlayer(ctx, world, now);
    this._drawParticles(ctx, world);
    if (world.weather === 'rain') this._drawRain(ctx, world);
    this._drawFloats(ctx, world);
    ctx.restore();

    if (darkness > 0.05) {
      ctx.fillStyle = `rgba(8, 16, 32, ${(darkness * 0.34).toFixed(3)})`;
      ctx.fillRect(0, 0, WORLD.viewW, WORLD.viewH);
    }

    // Rain fog cuts distance visibility, cleared around fires/torch.
    if (world.weather === 'rain') {
      this._drawRainFog(ctx, world, camX);
    }

    this._drawLight(ctx, world, camX, darkness);

    // Low-health pulsing crimson vignette around viewport edges.
    if (world.needs.health > 0 && world.needs.health <= 35) {
      this._drawLowHealthVignette(ctx, world.needs.health, now);
    }

    this._drawHud(ctx, world, sm, camX, darkness);
    if (sm.screen === 'playing') this._drawBanner(ctx, world);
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

  _drawRain(ctx, world) {
    ctx.strokeStyle = 'rgba(176, 214, 244, 0.52)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (const r of world.rainPool) {
      if (!r.active) continue;
      // Keep the dry zone underneath shelter roofs free of rain streaks.
      if (isSheltered(world, r.x) && r.y > WORLD.groundY - 102) continue;
      ctx.moveTo(r.x, r.y);
      ctx.lineTo(r.x - r.len * 0.22, r.y + r.len);
    }
    ctx.stroke();
  }

  _drawRainFog(ctx, world, camX) {
    const vw = WORLD.viewW;
    const vh = WORLD.viewH;
    const playerSx = world.player.x - camX;
    // Fog thickens away from the player and campfires to cut distant visibility.
    const fog = ctx.createRadialGradient(playerSx, WORLD.groundY - 80, 120, playerSx, WORLD.groundY - 80, 620);
    fog.addColorStop(0, 'rgba(128, 150, 170, 0.06)');
    fog.addColorStop(0.55, 'rgba(116, 138, 160, 0.24)');
    fog.addColorStop(1, 'rgba(92, 114, 136, 0.46)');
    ctx.fillStyle = fog;
    ctx.fillRect(0, 0, vw, vh);
  }

  _drawLowHealthVignette(ctx, health, now) {
    const severity = (35 - health) / 35;
    const pulse = this.reducedMotion ? 0.8 : 0.65 + 0.35 * Math.sin(now / 180);
    const alpha = Math.min(0.5, (0.18 + severity * 0.3) * pulse);
    const g = ctx.createRadialGradient(
      WORLD.viewW / 2, WORLD.viewH / 2, WORLD.viewH * 0.35,
      WORLD.viewW / 2, WORLD.viewH / 2, WORLD.viewW * 0.65,
    );
    g.addColorStop(0, 'rgba(210, 40, 38, 0)');
    g.addColorStop(1, `rgba(210, 40, 38, ${alpha.toFixed(3)})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, WORLD.viewW, WORLD.viewH);
  }

  _drawNodes(ctx, world, now) {
    for (const n of world.nodes) {
      if (n.hits <= 0) {
        ctx.fillStyle = TOKENS.oakTrunk;
        ctx.fillRect(n.x - 9, WORLD.groundY - 14, 18, 14);
        continue;
      }
      const sway = Math.sin(now / 900 + n.sway) * 2;
      let barY = WORLD.groundY - 168;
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
        barY = WORLD.groundY - 56;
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
      } else if (n.kind === 'berry') {
        barY = WORLD.groundY - 48;
        ctx.fillStyle = '#3f6b35';
        ctx.beginPath(); ctx.arc(n.x - 14, WORLD.groundY - 16, 20, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(n.x + 14, WORLD.groundY - 14, 18, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#d63a2f';
        for (let i = 0; i < 5; i++) {
          ctx.beginPath();
          ctx.arc(n.x - 18 + i * 9, WORLD.groundY - 24 + (i % 2) * 10, 3.4, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (n.kind === 'mushroom') {
        barY = WORLD.groundY - 44;
        // Cluster of three spotted forest mushrooms.
        const caps = [
          { dx: -11, h: 17, r: 9 },
          { dx: 11, h: 14, r: 7.5 },
          { dx: 0, h: 24, r: 12 },
        ];
        for (const m of caps) {
          ctx.fillStyle = TOKENS.mushroomSpot;
          ctx.fillRect(n.x + m.dx - 3, WORLD.groundY - m.h, 6, m.h);
          ctx.fillStyle = TOKENS.mushroomCap;
          ctx.beginPath();
          ctx.arc(n.x + m.dx, WORLD.groundY - m.h, m.r, Math.PI, 0);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = TOKENS.mushroomSpot;
          ctx.beginPath();
          ctx.arc(n.x + m.dx - m.r * 0.35, WORLD.groundY - m.h - m.r * 0.42, 2, 0, Math.PI * 2);
          ctx.arc(n.x + m.dx + m.r * 0.28, WORLD.groundY - m.h - m.r * 0.55, 1.8, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        barY = WORLD.groundY - 44;
        // Medicinal herb tuft: layered emerald blades with golden blossoms.
        ctx.fillStyle = TOKENS.herbLeaf;
        for (let i = -2; i <= 2; i++) {
          ctx.beginPath();
          ctx.moveTo(n.x + i * 5, WORLD.groundY);
          ctx.quadraticCurveTo(n.x + i * 8 + sway * 0.5, WORLD.groundY - 24, n.x + i * 10 + sway, WORLD.groundY - (28 - Math.abs(i) * 4));
          ctx.quadraticCurveTo(n.x + i * 5, WORLD.groundY - 12, n.x + i * 5 + 4, WORLD.groundY);
          ctx.fill();
        }
        ctx.fillStyle = TOKENS.herbBloom;
        ctx.beginPath();
        ctx.arc(n.x - 8 + sway, WORLD.groundY - 25, 2.8, 0, Math.PI * 2);
        ctx.arc(n.x + sway, WORLD.groundY - 30, 3.2, 0, Math.PI * 2);
        ctx.arc(n.x + 9 + sway, WORLD.groundY - 24, 2.8, 0, Math.PI * 2);
        ctx.fill();
      }

      if (n.hits < n.maxHits) {
        ctx.fillStyle = 'rgba(20,26,22,0.65)';
        roundRect(ctx, n.x - 16, barY, 32, 5, 2.5);
        ctx.fill();
        ctx.fillStyle = TOKENS.accent;
        roundRect(ctx, n.x - 16, barY, 32 * (n.hits / n.maxHits), 5, 2.5);
        ctx.fill();
      }
    }
  }

  _drawBuilds(ctx, world, now) {
    // Draw Shelters first so campfires and players sit cleanly inside them.
    for (const b of world.builds) {
      if (b.type !== 'shelter') continue;
      const r = PLAYER.shelterRadius;
      // Soft dry interior backdrop.
      ctx.fillStyle = 'rgba(30, 24, 18, 0.24)';
      ctx.fillRect(b.x - r + 8, WORLD.groundY - 102, (r - 8) * 2, 102);
      // Timber posts & diagonal braces.
      ctx.fillStyle = TOKENS.shelterWood;
      ctx.fillRect(b.x - r + 10, WORLD.groundY - 102, 10, 102);
      ctx.fillRect(b.x + r - 20, WORLD.groundY - 102, 10, 102);
      ctx.strokeStyle = '#5c3f25';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(b.x - r + 18, WORLD.groundY - 76);
      ctx.lineTo(b.x - r + 38, WORLD.groundY - 100);
      ctx.moveTo(b.x + r - 18, WORLD.groundY - 76);
      ctx.lineTo(b.x + r - 38, WORLD.groundY - 100);
      ctx.stroke();
      // Pitched shingle roof.
      ctx.fillStyle = '#4e3722';
      ctx.beginPath();
      ctx.moveTo(b.x - r - 8, WORLD.groundY - 96);
      ctx.lineTo(b.x, WORLD.groundY - 134);
      ctx.lineTo(b.x + r + 8, WORLD.groundY - 96);
      ctx.lineTo(b.x + r + 4, WORLD.groundY - 105);
      ctx.lineTo(b.x, WORLD.groundY - 142);
      ctx.lineTo(b.x - r - 4, WORLD.groundY - 105);
      ctx.closePath();
      ctx.fill();
      // Roof ridge highlight.
      ctx.strokeStyle = '#9c7853';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(b.x - r - 6, WORLD.groundY - 102);
      ctx.lineTo(b.x, WORLD.groundY - 139);
      ctx.lineTo(b.x + r + 6, WORLD.groundY - 102);
      ctx.stroke();
    }

    for (const b of world.builds) {
      if (b.type === 'fire') {
        const wet = world.weather === 'rain' && !isSheltered(world, b.x);
        const flameScale = wet ? 0.58 : 1.0;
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
        const flick = (Math.sin(now / 90) * 4 + Math.sin(now / 47) * 3) * flameScale;
        ctx.fillStyle = '#ff7a3d';
        ctx.beginPath();
        ctx.moveTo(b.x - 12 * flameScale, WORLD.groundY - 10);
        ctx.quadraticCurveTo(b.x - 16 * flameScale, WORLD.groundY - 10 - 34 * flameScale + flick, b.x, WORLD.groundY - 10 - 42 * flameScale + flick);
        ctx.quadraticCurveTo(b.x + 16 * flameScale, WORLD.groundY - 10 - 34 * flameScale + flick, b.x + 12 * flameScale, WORLD.groundY - 10);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#ffd977';
        ctx.beginPath();
        ctx.moveTo(b.x - 6 * flameScale, WORLD.groundY - 10);
        ctx.quadraticCurveTo(b.x - 8 * flameScale, WORLD.groundY - 10 - 20 * flameScale + flick, b.x, WORLD.groundY - 10 - 24 * flameScale + flick);
        ctx.quadraticCurveTo(b.x + 8 * flameScale, WORLD.groundY - 10 - 20 * flameScale + flick, b.x + 6 * flameScale, WORLD.groundY - 10);
        ctx.closePath();
        ctx.fill();
      } else if (b.type === 'wall') {
        if (b.hp <= 0) continue;
        const maxHp = b.maxHp || PLAYER.wallHp;
        ctx.fillStyle = '#8a6a42';
        for (let i = 0; i < 3; i++) {
          if (b.hp <= 2 && i === 1) continue; // center post breaks open when heavily damaged
          ctx.fillRect(b.x - 20 + i * 14, WORLD.groundY - 74, 11, 74);
        }
        ctx.fillStyle = '#6b4a2f';
        ctx.fillRect(b.x - 24, WORLD.groundY - 60, 48, 5);
        ctx.fillRect(b.x - 24, WORLD.groundY - 26, 48, 5);
        if (b.hp < maxHp) {
          ctx.fillStyle = 'rgba(18,24,20,0.7)';
          roundRect(ctx, b.x - 18, WORLD.groundY - 86, 36, 5, 2.5);
          ctx.fill();
          ctx.fillStyle = TOKENS.accent;
          roundRect(ctx, b.x - 18, WORLD.groundY - 86, 36 * (b.hp / maxHp), 5, 2.5);
          ctx.fill();
        }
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

  _drawThreatSilhouette(ctx, w, type, now, flashColor) {
    const x = w.x;
    const fur = flashColor || type.fur;
    const belly = flashColor || type.belly;
    if (w.isBear) {
      // Massive bear: heavy back hump, rounded ears, thick muzzle, claws, scarred blaze.
      ctx.fillStyle = fur;
      ctx.beginPath();
      ctx.ellipse(-2, -46, 36, 24, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(-10, -60, 22, 14, -0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(28, -54, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(20, -68, 5.5, 0, Math.PI * 2);
      ctx.arc(33, -68, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = belly;
      ctx.beginPath();
      ctx.ellipse(38, -49, 10, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(12, -38, 10, 12, 0.2, 0, Math.PI * 2);
      ctx.fill();
      const step = Math.sin(now / 150 + x) * 5;
      ctx.strokeStyle = fur;
      ctx.lineWidth = 9;
      ctx.beginPath(); ctx.moveTo(-20, -28); ctx.lineTo(-20 + step, 0); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(16, -28); ctx.lineTo(16 - step, 0); ctx.stroke();
      if (!flashColor) {
        ctx.fillStyle = '#ff4b3e';
        ctx.beginPath(); ctx.arc(27, -58, 2.8, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(35, -58, 2.8, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#241a12';
        ctx.beginPath(); ctx.arc(46, -50, 3, 0, Math.PI * 2); ctx.fill();
      }
      return;
    }

    // Wolf silhouette.
    ctx.fillStyle = fur;
    ctx.beginPath();
    ctx.moveTo(-26, -46);
    ctx.quadraticCurveTo(-44, -52, -42, -34);
    ctx.quadraticCurveTo(-30, -38, -26, -40);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath(); ctx.ellipse(0, -44, 30, 17, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(26, -56, 13, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(18, -66); ctx.lineTo(22, -78); ctx.lineTo(28, -66); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(28, -66); ctx.lineTo(34, -78); ctx.lineTo(38, -64); ctx.closePath(); ctx.fill();
    ctx.fillStyle = belly;
    ctx.beginPath(); ctx.ellipse(34, -52, 9, 6, 0, 0, Math.PI * 2); ctx.fill();
    const step = Math.sin(now / 110 + x) * 5;
    ctx.strokeStyle = fur;
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(-16, -32); ctx.lineTo(-16 + step, 0); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(14, -32); ctx.lineTo(14 - step, 0); ctx.stroke();
    if (!flashColor) {
      ctx.fillStyle = '#ff3b30';
      ctx.beginPath(); ctx.arc(24, -60, 2.4, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(31, -60, 2.4, 0, Math.PI * 2); ctx.fill();
      if (w.variant === 'alpha') {
        ctx.strokeStyle = '#c9b18a';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(-8, -58); ctx.lineTo(2, -48); ctx.stroke();
        ctx.fillStyle = '#241f2b';
        ctx.beginPath(); ctx.ellipse(-2, -58, 14, 8, 0, 0, Math.PI * 2); ctx.fill();
      }
    }
  }

  _drawThreats(ctx, world, now) {
    for (const w of world.wolfPool) {
      if (!w.active) continue;
      const type = WOLF_TYPES[w.variant];
      const s = type.scale;
      const x = w.x;
      const y = WORLD.groundY;
      const bob = Math.sin(now / (w.isBear ? 220 : 160) + x) * 2 * (w.state === 'approach' || w.state === 'lunge' ? 1 : 0);
      ctx.save();
      ctx.translate(x, y + bob);
      ctx.scale(w.dir * s, s);
      this._drawThreatSilhouette(ctx, w, type, now, null);
      if (w.hitFlashT > 0) {
        ctx.globalAlpha = Math.min(0.95, w.hitFlashT * 7.5);
        this._drawThreatSilhouette(ctx, w, type, now, '#ffffff');
        ctx.globalAlpha = 1;
      }
      ctx.restore();

      if (w.state === 'telegraph') {
        ctx.font = fontFor('title');
        ctx.textAlign = 'center';
        ctx.fillStyle = TOKENS.danger;
        ctx.fillText(w.isBear ? '! ROAR' : '!', x, y - (w.isBear ? 118 : 96) * s);
      }

      const maxHp = w.maxHp || type.hp;
      if (w.hp < maxHp || w.isBear) {
        const bw = w.isBear ? 54 : 36;
        const by = y - (w.isBear ? 118 : 86 * s);
        ctx.fillStyle = 'rgba(18,24,20,0.72)';
        roundRect(ctx, x - bw / 2, by, bw, 6, 3);
        ctx.fill();
        ctx.fillStyle = TOKENS.danger;
        roundRect(ctx, x - bw / 2, by, bw * Math.max(0, w.hp / maxHp), 6, 3);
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

    if (p.hurtT > 0) {
      ctx.strokeStyle = `rgba(255, 75, 65, ${Math.min(1, p.hurtT * 2)})`;
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(0, -52, 44, 0, Math.PI * 2); ctx.stroke();
    }

    // Survivor cloak, hood, belt, boots.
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

    ctx.strokeStyle = '#4a3421';
    ctx.lineWidth = 6;
    const step = p.moving ? Math.sin(now / 110) * 7 : 0;
    ctx.beginPath(); ctx.moveTo(-5, -8); ctx.lineTo(-5 + step, 0); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(5, -8); ctx.lineTo(5 - step, 0); ctx.stroke();

    if (world.spear && !p.chopTarget) {
      // Spear: long shaft with pointed tip; thrusts forward horizontally on swing.
      const thrust = p.swingAnim > 0 ? Math.sin(p.swingAnim * Math.PI) * 42 : 0;
      ctx.save();
      ctx.translate(4 + thrust, -44);
      ctx.rotate(p.swingAnim > 0 ? 0.04 : -0.2);
      ctx.strokeStyle = '#7b5535';
      ctx.lineWidth = 4.5;
      ctx.beginPath(); ctx.moveTo(-20, 0); ctx.lineTo(58, 0); ctx.stroke();
      ctx.fillStyle = world.axe2 ? '#eef4fa' : '#d2dae3';
      ctx.beginPath();
      ctx.moveTo(58, -5.5); ctx.lineTo(78, 0); ctx.lineTo(58, 5.5);
      ctx.closePath();
      ctx.fill();
      if (p.swingAnim > 0) {
        ctx.strokeStyle = 'rgba(255, 224, 150, 0.78)';
        ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.moveTo(46, -10); ctx.lineTo(86, 0); ctx.lineTo(46, 10); ctx.stroke();
      }
      ctx.restore();
    } else {
      // Axe swing arc.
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
    }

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
      } else if (pt.kind === 'heal') {
        ctx.fillStyle = pt.color || TOKENS.safe;
        ctx.globalAlpha = a;
        ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2); ctx.fill();
      } else if (pt.kind === 'splash') {
        ctx.fillStyle = 'rgba(186, 222, 248, 0.75)';
        ctx.globalAlpha = a;
        ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.fillStyle = pt.color || '#c9b18a';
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
      ctx.globalAlpha = Math.min(1, f.life * 1.4);
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(18, 16, 10, 0.92)';
      ctx.strokeText(f.text, f.x, f.y);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
    }
    ctx.globalAlpha = 1;
  }

  _drawLight(ctx, world, camX, darkness) {
    const glow = (sx, radius, strength) => {
      const g = ctx.createRadialGradient(sx, WORLD.groundY - 30, 8, sx, WORLD.groundY - 30, radius);
      g.addColorStop(0, `rgba(255, 174, 86, ${(0.34 * strength).toFixed(3)})`);
      g.addColorStop(1, 'rgba(255, 174, 86, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(sx - radius, WORLD.groundY - 30 - radius, radius * 2, radius * 2);
    };
    const level = Math.max(darkness, world.weather === 'rain' ? 0.35 : 0);
    if (level < 0.25) return;
    for (const b of world.builds) {
      if (b.type === 'fire') {
        const rad = effectiveFireRadius(world, b);
        glow(b.x - camX, rad * 1.15, level);
      }
    }
    if (world.player.torchT > 0) glow(world.player.x - camX, PLAYER.torchRadius, level * 0.8);
  }

  _drawHud(ctx, world, sm, camX, darkness) {
    const vw = WORLD.viewW;
    // Top bar: Day/Phase/Weather left, three meters center, Score & Status right.
    ctx.fillStyle = TOKENS.panel;
    roundRect(ctx, 12, 12, vw - 24, 68, 20);
    ctx.fill();
    ctx.strokeStyle = TOKENS.panelEdge;
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = fontFor('section', 20);
    ctx.fillStyle = TOKENS.ink;
    ctx.fillText(`Day ${world.day} · ${sm.phaseLabel}`, 28, 34);

    // Day progress rule + weather/wave readout.
    ctx.fillStyle = 'rgba(247,241,227,0.22)';
    roundRect(ctx, 28, 56, 112, 4, 2);
    ctx.fill();
    ctx.fillStyle = TOKENS.accent;
    roundRect(ctx, 28, 56, 112 * (world.dayT / DAY.total), 4, 2);
    ctx.fill();

    ctx.font = fontFor('tiny');
    ctx.fillStyle = world.weather === 'rain' ? TOKENS.rain : TOKENS.inkDim;
    const weatherTag = world.weather === 'rain' ? 'RAIN' : 'CLEAR';
    ctx.fillText(weatherTag, 150, 58);
    if (sm.phase === 'night') {
      ctx.fillStyle = TOKENS.accent;
      ctx.fillText(`WAVE ${Math.max(1, world.waveIndex)}/${world.waveCount}`, 202, 58);
    } else if (world.player.sheltered) {
      ctx.fillStyle = TOKENS.safe;
      ctx.fillText('SHELTERED', 202, 58);
    }

    // Three vital meters with numeric values outside the bars (>= 5.2:1 contrast).
    const meter = (x, label, value, color) => {
      ctx.font = fontFor('caption');
      ctx.fillStyle = TOKENS.ink;
      ctx.fillText(label, x, 36);
      const bx = x + 60;
      ctx.fillStyle = 'rgba(247,241,227,0.18)';
      roundRect(ctx, bx, 28, 124, 16, 8);
      ctx.fill();
      ctx.fillStyle = color;
      roundRect(ctx, bx, 28, 124 * Math.max(0, Math.min(1, value / 100)), 16, 8);
      ctx.fill();
      ctx.fillStyle = value < 25 ? TOKENS.danger : TOKENS.ink;
      ctx.fillText(String(Math.round(value)), bx + 132, 36);
    };
    meter(290, 'Health', world.needs.health, TOKENS.health);
    meter(555, 'Hunger', world.needs.hunger, TOKENS.hunger);
    meter(820, 'Warmth', world.needs.warmth, TOKENS.warmth);

    ctx.font = fontFor('section', 20);
    ctx.fillStyle = TOKENS.ink;
    ctx.textAlign = 'right';
    ctx.fillText(`Score ${world.score}`, vw - 28, 34);
    const gear = [];
    if (world.spear) gear.push('SPEAR');
    if (world.axe2) gear.push('AXE II');
    if (gear.length > 0) {
      ctx.font = fontFor('tiny');
      ctx.fillStyle = TOKENS.accent;
      ctx.fillText(gear.join(' · '), vw - 28, 58);
    }
    ctx.textAlign = 'left';

    this._drawRadar(ctx, world, vw);

    // Bottom inventory: 5 core slots + 2 forage slots (2x inner gap separates groups).
    const slotW = 54;
    const slotH = 64;
    const y0 = WORLD.viewH - slotH - 12;
    SLOT_NAMES.forEach((name, i) => {
      const groupGap = i >= 5 ? 12 : 0;
      const x0 = 12 + i * (slotW + 5) + groupGap;
      const selected = world.selected === i;
      ctx.fillStyle = TOKENS.panel;
      roundRect(ctx, x0, y0, slotW, slotH, 12);
      ctx.fill();
      ctx.strokeStyle = selected ? TOKENS.accent : TOKENS.panelEdge;
      ctx.lineWidth = selected ? 2 : 1;
      ctx.stroke();
      this._drawSlotIcon(ctx, name, x0 + slotW / 2, y0 + 25);
      ctx.font = fontFor('tiny', 11);
      ctx.textAlign = 'center';
      ctx.fillStyle = TOKENS.inkDim;
      ctx.fillText(name.toUpperCase(), x0 + slotW / 2, y0 + 50);
      ctx.font = fontFor('caption', 13);
      ctx.fillStyle = TOKENS.ink;
      ctx.textAlign = 'right';
      ctx.fillText(String(world.inv[SLOT_KEYS[i]]), x0 + slotW - 6, y0 + 14);
      ctx.textAlign = 'left';
      ctx.font = fontFor('tiny', 11);
      ctx.fillStyle = TOKENS.inkMuted;
      ctx.fillText(String(i + 1), x0 + 6, y0 + 13);
      this.hitBoxes.push({ x: x0, y: y0, w: slotW, h: slotH, action: `SLOT_${i + 1}` });
    });

    // Two clean rows of clickable crafting & action chips to the right of inventory.
    const fireInfo = nearestFireInfo(world, world.player.x);
    const nearFire = fireInfo.dist <= fireInfo.radius + 45;
    const row1 = [
      { action: 'BUILD_FIRE', key: 'B', label: 'Fire', cost: '5W 3S', ok: world.inv.wood >= 5 && world.inv.stone >= 3 },
      { action: 'BUILD_WALL', key: 'Q', label: 'Wall', cost: '4W', ok: world.inv.wood >= 4 },
      { action: 'BUILD_TRAP', key: 'R', label: 'Trap', cost: '3W 2S', ok: world.inv.wood >= 3 && world.inv.stone >= 2 },
      { action: 'BUILD_SHELTER', key: 'S', label: 'Shelter', cost: '8W 4S', ok: world.inv.wood >= 8 && world.inv.stone >= 4 },
      { action: 'CRAFT_SPEAR', key: 'V', label: 'Spear', cost: world.spear ? 'ready' : '4W 2S', ok: world.spear || (world.inv.wood >= 4 && world.inv.stone >= 2), active: world.spear },
      { action: 'AXE2', key: 'U', label: 'Axe II', cost: world.axe2 ? 'forged' : '6W 4S', ok: world.axe2 || (world.inv.wood >= 6 && world.inv.stone >= 4), active: world.axe2 },
    ];
    const row2 = [
      { action: 'TORCH', key: 'T', label: 'Torch', cost: '1W', ok: world.inv.wood >= 1 || world.inv.torch > 0 || world.player.torchT > 0 },
      { action: 'BANDAGE', key: 'F', label: 'Bandage', cost: '2B', ok: world.inv.berries >= 2 && world.needs.health < 100 },
      { action: 'USE_HERB', key: 'H', label: 'Herb', cost: '+10HP', ok: world.inv.herbs > 0 && world.needs.health < 100 },
      { action: 'ROAST', key: 'C', label: 'Roast', cost: '1M', ok: world.inv.meat > 0 && nearFire },
      { action: 'COOK_SHROOM', key: 'K', label: 'Cook', cost: '1Sh', ok: world.inv.mushrooms > 0 && nearFire },
    ];

    const drawRow = (chips, ry) => {
      let cx = 442;
      ctx.font = fontFor('caption', 13);
      for (const chip of chips) {
        const text = `${chip.key} · ${chip.label} · ${chip.cost}`;
        const w = Math.ceil(ctx.measureText(text).width) + 16;
        ctx.fillStyle = TOKENS.panel;
        roundRect(ctx, cx, ry, w, 28, 12);
        ctx.fill();
        ctx.strokeStyle = chip.active ? TOKENS.accent : chip.ok ? 'rgba(247, 241, 227, 0.28)' : TOKENS.panelEdge;
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = chip.active ? TOKENS.accent : chip.ok ? TOKENS.ink : TOKENS.inkMuted;
        ctx.textAlign = 'left';
        ctx.fillText(text, cx + 8, ry + 14);
        this.hitBoxes.push({ x: cx, y: ry, w, h: 28, action: chip.action });
        cx += w + 6;
      }
    };
    drawRow(row1, y0 + 2);
    drawRow(row2, y0 + 36);

    if (world.player.torchT > 0) {
      ctx.font = fontFor('caption', 13);
      const tText = `Torch ${Math.ceil(world.player.torchT)}s`;
      const tw = Math.ceil(ctx.measureText(tText).width) + 18;
      ctx.fillStyle = TOKENS.panel;
      roundRect(ctx, vw - 12 - tw, y0 + 2, tw, 28, 12);
      ctx.fill();
      ctx.strokeStyle = TOKENS.accent;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = TOKENS.accent;
      ctx.textAlign = 'right';
      ctx.fillText(tText, vw - 21, y0 + 16);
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
    } else if (name === 'Torch') {
      ctx.fillStyle = '#ffb454';
      ctx.beginPath(); ctx.arc(0, -6, 6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#6b4a2f';
      ctx.fillRect(-2, -2, 4, 10);
    } else if (name === 'Shroom') {
      ctx.fillStyle = TOKENS.mushroomSpot;
      ctx.fillRect(-2.5, -1, 5, 9);
      ctx.fillStyle = TOKENS.mushroomCap;
      ctx.beginPath(); ctx.arc(0, -1, 9, Math.PI, 0); ctx.closePath(); ctx.fill();
      ctx.fillStyle = TOKENS.mushroomSpot;
      ctx.beginPath(); ctx.arc(-3, -5, 1.6, 0, Math.PI * 2); ctx.arc(3, -6, 1.4, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.fillStyle = TOKENS.herbLeaf;
      ctx.beginPath(); ctx.ellipse(-4, 1, 4, 8, -0.4, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(4, 1, 4, 8, 0.4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = TOKENS.herbBloom;
      ctx.beginPath(); ctx.arc(0, -6, 3, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  _drawRadar(ctx, world, vw) {
    const rw = 236;
    const rh = 48;
    const rx = vw - rw - 12;
    const ry = 88;
    ctx.fillStyle = TOKENS.panel;
    roundRect(ctx, rx, ry, rw, rh, 14);
    ctx.fill();
    ctx.strokeStyle = TOKENS.panelEdge;
    ctx.lineWidth = 1;
    ctx.stroke();

    // Header inside radar pill so CLEARING always sits on the high-contrast dark surface.
    ctx.font = fontFor('tiny', 11);
    ctx.textBaseline = 'middle';
    ctx.fillStyle = TOKENS.inkDim;
    ctx.textAlign = 'left';
    ctx.fillText('CLEARING', rx + 10, ry + 13);

    const activeCount = world.wolfPool.filter((w) => w.active).length;
    const hasBear = world.wolfPool.some((w) => w.active && w.isBear);
    if (activeCount > 0) {
      ctx.textAlign = 'right';
      ctx.fillStyle = TOKENS.danger;
      const word = activeCount === 1 ? 'THREAT' : 'THREATS';
      ctx.fillText(hasBear ? `${activeCount} ${word} · BEAR` : `${activeCount} ACTIVE`, rx + rw - 10, ry + 13);
      ctx.textAlign = 'left';
    }

    const trackY = ry + 32;
    const scale = (rw - 16) / WORLD.width;
    const tx = rx + 8;
    ctx.strokeStyle = 'rgba(247, 241, 227, 0.16)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(tx, trackY);
    ctx.lineTo(tx + rw - 16, trackY);
    ctx.stroke();

    for (const b of world.builds) {
      if (b.type === 'shelter') {
        ctx.fillStyle = TOKENS.safe;
        ctx.fillRect(tx + b.x * scale - 4, trackY - 6, 8, 3);
      } else if (b.type === 'fire') {
        ctx.fillStyle = TOKENS.accent;
        ctx.beginPath(); ctx.arc(tx + b.x * scale, trackY, 3, 0, Math.PI * 2); ctx.fill();
      }
    }
    for (const w of world.wolfPool) {
      if (!w.active) continue;
      ctx.fillStyle = w.isBear ? '#ff4b3e' : w.variant === 'alpha' ? '#ff3b30' : TOKENS.danger;
      const rad = w.isBear ? 4.8 : w.variant === 'alpha' ? 3.8 : 2.8;
      ctx.beginPath(); ctx.arc(tx + w.x * scale, trackY, rad, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = TOKENS.ink;
    ctx.beginPath();
    ctx.moveTo(tx + world.player.x * scale, trackY - 7);
    ctx.lineTo(tx + world.player.x * scale - 4, trackY + 1);
    ctx.lineTo(tx + world.player.x * scale + 4, trackY + 1);
    ctx.closePath();
    ctx.fill();

    // Off-screen threat arrows at left/right edges so threats never ambush unseen.
    for (const w of world.wolfPool) {
      if (!w.active) continue;
      const sx = w.x - this._camX;
      if (sx > -20 && sx < WORLD.viewW + 20) continue;
      const left = sx < 0;
      const ex = left ? 20 : WORLD.viewW - 20;
      const ey = WORLD.viewH / 2 + (w.isBear ? -26 : 0);
      const sz = w.isBear ? 11 : 8;
      ctx.fillStyle = TOKENS.danger;
      ctx.strokeStyle = 'rgba(18, 24, 20, 0.9)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      if (left) {
        ctx.moveTo(ex - sz, ey - sz); ctx.lineTo(ex + sz, ey); ctx.lineTo(ex - sz, ey + sz);
      } else {
        ctx.moveTo(ex + sz, ey - sz); ctx.lineTo(ex - sz, ey); ctx.lineTo(ex + sz, ey + sz);
      }
      ctx.closePath();
      ctx.stroke();
      ctx.fill();
      if (w.isBear) {
        ctx.font = fontFor('tiny', 11);
        ctx.textAlign = left ? 'left' : 'right';
        ctx.fillText('BEAR', left ? ex + 14 : ex - 14, ey);
        ctx.textAlign = 'left';
      }
    }
  }

  _drawBanner(ctx, world) {
    if (!world.banner) return;
    const left = Math.max(0, world.banner.until - world.time);
    const total = world.banner.total || 3.2;
    const alpha = Math.min(1, left / 0.55, (total - left) / 0.45 + 0.45);
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    ctx.font = fontFor('section', 20);
    const tw = ctx.measureText(world.banner.text).width;
    ctx.font = fontFor('caption');
    const sw = world.banner.sub ? ctx.measureText(world.banner.sub).width : 0;
    const w = Math.max(tw, sw) + 52;
    const h = world.banner.sub ? 62 : 42;
    const x = (WORLD.viewW - w) / 2;
    ctx.fillStyle = TOKENS.panel;
    roundRect(ctx, x, 92, w, h, 18);
    ctx.fill();
    ctx.strokeStyle = TOKENS.panelEdge;
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = fontFor('section', 20);
    ctx.fillStyle = TOKENS.ink;
    ctx.fillText(world.banner.text, WORLD.viewW / 2, world.banner.sub ? 112 : 113);
    if (world.banner.sub) {
      ctx.font = fontFor('caption');
      ctx.fillStyle = TOKENS.inkDim;
      ctx.fillText(world.banner.sub, WORLD.viewW / 2, 136);
    }
    ctx.restore();
  }
}
