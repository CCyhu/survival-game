// Pixel-art HUD & radar controller: smoothly lerped meters, ticking score, fire-fuel indicator, daily objective pill,
// easeOutBack inventory slot pops, dynamic stone-wall upgrade craft prompt, parry combo badge and minimap.
import { CONFIG, ITEMS, RECIPES, TOKENS, VERSION } from './config.js';
import { spriteDataUrl } from './pixelart.js';
import { easeOutBack, lerp } from './easing.js';
import { nearestFire, nearestUpgradeableWall } from './world.js';

const hudCache = {};
const slotElCache = {};
const craftElCache = {};
const iconUrls = {};
let stageEl = null;

// Smoothly lerped display state for meters & score (snaps on first paint so ?shot= renders exact values immediately).
const display = {
  ready: false,
  hp: 100,
  hunger: 100,
  warmth: 100,
  fuel: 100,
  score: 0,
};

function setText(id, value) {
  if (hudCache[id] === value) return;
  hudCache[id] = value;
  const el = document.getElementById(id);
  if (el) el.textContent = value;
}

function setBar(id, pct, color) {
  const v = Math.round(Math.max(0, Math.min(100, pct)) * 10) / 10;
  const key = id + ':' + color;
  if (hudCache[key] === v) return;
  hudCache[key] = v;
  const el = document.getElementById(id);
  if (el) {
    el.style.width = `${v}%`;
    el.style.background = color;
  }
}

function setClass(el, cls, on) {
  if (!el) return;
  const key = (el.id || cls) + ':' + cls;
  if (hudCache[key] === on) return;
  hudCache[key] = on;
  el.classList.toggle(cls, on);
}

export function resetHudDisplay() {
  display.ready = false;
}

export function initHud(icons, onCraftClick) {
  stageEl = document.getElementById('stage');
  for (const [k, spr] of Object.entries(icons)) {
    iconUrls[k] = spriteDataUrl(spr, 3);
  }
  const setImg = (id, key) => {
    const el = document.getElementById(id);
    if (el && iconUrls[key]) el.src = iconUrls[key];
  };
  setImg('icon-hp', 'heart');
  setImg('icon-hunger', 'drumstick');
  setImg('icon-warmth', 'flame');
  setImg('icon-fuel', 'fire');
  setImg('icon-phase', 'sun');
  setImg('icon-weather', 'rain');
  setImg('icon-score', 'star');
  setImg('title-icon', 'fire');

  for (const it of ITEMS) {
    setImg(`inv-ico-${it.key}`, it.key);
    slotElCache[it.key] = document.getElementById(`slot-${it.key}`);
  }
  for (const r of RECIPES) {
    setImg(`craft-ico-${r.action}`, r.icon);
    const btn = document.getElementById(`craft-${r.action}`);
    craftElCache[r.action] = btn;
    if (btn && onCraftClick) {
      btn.addEventListener('click', () => onCraftClick(r.action));
    }
  }
  const verEl = document.getElementById('versionBadge');
  if (verEl) verEl.textContent = VERSION;
  const pauseVer = document.getElementById('pauseVersion');
  if (pauseVer) pauseVer.textContent = `EMBERWOOD SURVIVAL ${VERSION}`;
}

export function getInventorySlotCenters() {
  const out = {};
  const stageRect = stageEl ? stageEl.getBoundingClientRect() : null;
  const scaleX = stageRect && stageRect.width ? CONFIG.viewW / stageRect.width : 1;
  const scaleY = stageRect && stageRect.height ? CONFIG.viewH / stageRect.height : 1;
  for (let i = 0; i < ITEMS.length; i++) {
    const k = ITEMS[i].key;
    const el = slotElCache[k];
    if (el && stageRect && stageRect.width > 0) {
      const r = el.getBoundingClientRect();
      out[k] = {
        x: Math.round((r.left - stageRect.left + r.width * 0.5) * scaleX),
        y: Math.round((r.top - stageRect.top + r.height * 0.5) * scaleY),
      };
    } else {
      out[k] = { x: 46 + i * 68, y: 668 };
    }
  }
  return out;
}

function drawRadar(world, cam) {
  const rc = document.getElementById('radarCanvas');
  if (!rc) return;
  const rctx = rc.getContext('2d');
  rctx.imageSmoothingEnabled = false;
  const W = rc.width;
  const H = rc.height;
  rctx.clearRect(0, 0, W, H);
  rctx.fillStyle = '#18110c';
  rctx.fillRect(0, 0, W, H);
  rctx.fillStyle = '#3c291c';
  rctx.fillRect(0, H - 5, W, 5);

  const mapX = (x) => Math.round((x / CONFIG.worldWidth) * (W - 8)) + 4;

  if (cam) {
    const vx0 = mapX(cam.x);
    const vx1 = mapX(cam.x + cam.viewWorldW);
    rctx.fillStyle = 'rgba(255, 226, 150, 0.14)';
    rctx.fillRect(vx0, 2, Math.max(4, vx1 - vx0), H - 4);
    rctx.strokeStyle = 'rgba(255, 201, 74, 0.58)';
    rctx.lineWidth = 1;
    rctx.strokeRect(vx0 + 0.5, 1.5, Math.max(4, vx1 - vx0) - 1, H - 3);
  }

  for (const s of world.shelters) {
    rctx.fillStyle = '#d8c08a';
    rctx.fillRect(mapX(s.x) - 2, H - 10, 5, 4);
  }
  for (const w of world.walls) {
    rctx.fillStyle = (w.tier || 1) >= 2 ? '#c8d0dc' : '#a8723e';
    rctx.fillRect(mapX(w.x) - 1, H - 11, 3, 6);
  }
  for (const f of world.fires) {
    const fx = mapX(f.x);
    const lit = (f.fuel ?? CONFIG.fireMaxFuel) > 0;
    rctx.fillStyle = lit ? '#ff8c2e' : '#6c6870';
    rctx.fillRect(fx - 3, 11, 6, 6);
    if (lit) {
      rctx.fillStyle = '#ffd23e';
      rctx.fillRect(fx - 1, 12, 2, 3);
    }
  }
  for (const w of world.wolves) {
    if (!w.active) continue;
    const wx = mapX(w.x);
    rctx.fillStyle = w.kind === 'alpha' ? '#ffffff' : '#ff4e42';
    rctx.fillRect(wx - 3, 9, 6, 6);
    rctx.fillStyle = '#ff3a2a';
    rctx.fillRect(wx - 2, 10, 4, 4);
  }
  if (world.bear.active) {
    const bx = mapX(world.bear.x);
    rctx.fillStyle = '#140c08';
    rctx.fillRect(bx - 5, 7, 10, 10);
    rctx.fillStyle = '#ff9a1a';
    rctx.fillRect(bx - 4, 8, 8, 8);
  }
  const px = mapX(world.player.x);
  rctx.fillStyle = '#fff4dc';
  rctx.fillRect(px - 3, 14, 6, 4);
  rctx.fillRect(px - 2, 11, 4, 3);
  rctx.fillRect(px - 1, 8, 2, 3);
}

export function updateHud(world, cam) {
  const p = world.player;
  const phaseName = world.phase === 'day' ? 'DAY' : world.phase === 'dusk' ? 'DUSK' : 'NIGHT';
  setText('dayLabel', `DAY ${world.day} · ${phaseName}`);

  const phaseIcon = document.getElementById('icon-phase');
  const wantPhaseKey = world.phase === 'night' ? 'moon' : 'sun';
  if (phaseIcon && hudCache._phaseKey !== wantPhaseKey && iconUrls[wantPhaseKey]) {
    hudCache._phaseKey = wantPhaseKey;
    phaseIcon.src = iconUrls[wantPhaseKey];
  }

  const rainBadge = document.getElementById('weatherPill');
  if (rainBadge) {
    setClass(rainBadge, 'rain', world.weather === 'rain');
    setText('weatherLabel', world.weather === 'rain' ? 'RAIN' : 'CLEAR');
  }
  const waveEl = document.getElementById('waveLabel');
  const waveText = world.phase === 'night' ? `WAVE ${world.wave.index}/${Math.max(1, world.wave.total)}` : '';
  setText('waveLabel', waveText);
  if (waveEl) waveEl.style.display = waveText ? 'inline-block' : 'none';

  // Nearest campfire fuel readout (new v6.0 survival depth system!).
  const { fire: nearF } = nearestFire(world, p.x, false);
  const fuelVal = nearF ? Math.round(nearF.fuel ?? CONFIG.fireMaxFuel) : -1;

  // Smoothly lerp bar values during live play; snap cleanly on first frame or frozen shots.
  if (!display.ready || world.state !== 'playing') {
    display.hp = p.hp;
    display.hunger = p.hunger;
    display.warmth = p.warmth;
    display.fuel = fuelVal >= 0 ? fuelVal : 0;
    display.score = world.score;
    display.ready = true;
  } else {
    display.hp = lerp(display.hp, p.hp, 0.22);
    display.hunger = lerp(display.hunger, p.hunger, 0.22);
    display.warmth = lerp(display.warmth, p.warmth, 0.22);
    display.fuel = lerp(display.fuel, fuelVal >= 0 ? fuelVal : 0, 0.22);
    const sDiff = world.score - display.score;
    display.score = Math.abs(sDiff) < 1 ? world.score : display.score + sDiff * 0.2;
  }

  setBar('hpBar', display.hp, p.hp < 30 ? '#ff3a2a' : TOKENS.health);
  setText('hpNum', String(Math.ceil(p.hp)));
  setBar('hungerBar', display.hunger, p.hunger < 25 ? '#ff7a2a' : TOKENS.hunger);
  setText('hungerNum', String(Math.ceil(p.hunger)));
  setBar('warmthBar', display.warmth, p.warmth < 30 ? '#68b8ff' : TOKENS.warmth);
  setText('warmthNum', String(Math.ceil(p.warmth)));
  setText('scoreNum', String(Math.round(display.score)));

  // Low-need warning flash class
  setClass(document.getElementById('need-hp'), 'warn', p.hp > 0 && p.hp < 32);
  setClass(document.getElementById('need-hunger'), 'warn', p.hunger < 28);
  setClass(document.getElementById('need-warmth'), 'warn', p.warmth < 30);

  // Fire Fuel HUD indicator
  const fuelBox = document.getElementById('need-fuel');
  if (fuelBox) {
    const fuelColor = fuelVal <= 0 ? '#6a6672' : fuelVal < 28 ? '#ff4e42' : '#ff9e2c';
    setBar('fuelBar', fuelVal >= 0 ? display.fuel : 0, fuelColor);
    setText('fuelNum', fuelVal < 0 ? '--' : `${fuelVal}%`);
    setClass(fuelBox, 'warn', fuelVal >= 0 && fuelVal < 28);
  }

  // Weapon & Parry Combo badges
  const badges = [];
  if (p.axe2) badges.push('AXE II');
  if (p.spears > 0) badges.push(`SPEAR ×${p.spears}`);
  if (p.torchLeft > 0) badges.push(`TORCH ${Math.ceil(p.torchLeft)}s`);
  if (world.parryCombo > 1) badges.push(`PARRY ×${world.parryCombo}`);
  setText('weaponBadge', badges.join(' · '));

  // Daily Objective Pill (shown during playing so title screen stays unobstructed)
  const goalEl = document.getElementById('goalPill');
  if (goalEl) {
    const showGoal = Boolean(world.goal && world.state === 'playing');
    goalEl.style.display = showGoal ? 'flex' : 'none';
    if (showGoal) {
      const g = world.goal;
      setClass(goalEl, 'done', g.done);
      setText('goalText', g.done ? `GOAL COMPLETE · ${g.rewardText}` : `GOAL: ${g.label} (${g.progress}/${g.target})`);
    }
  }

  // 7-slot inventory counts + easeOutBack pop-in bounce on gain!
  for (const it of ITEMS) {
    setText(`inv-${it.key}`, String(world.inv[it.key]));
    const slot = slotElCache[it.key];
    if (slot) {
      const bump = world.uiFx.slotBump[it.key] || 0;
      const on = bump > 0.04;
      slot.classList.toggle('bump', on);
      if (on) {
        const k = easeOutBack(1 - bump);
        const sc = (1 + bump * 0.16 * (0.7 + 0.3 * k)).toFixed(3);
        const ty = -Math.round(bump * 7);
        slot.style.transform = `translateY(${ty}px) scale(${sc})`;
      } else if (slot.style.transform) {
        slot.style.transform = '';
      }
    }
  }

  // Dynamic Stone Wall upgrade label when standing next to a Wood Wall!
  const upgWall = nearestUpgradeableWall(world, p.x);
  const canUpgradeWall = Boolean(upgWall && world.inv.stone >= 3);
  setText('wallBtnName', canUpgradeWall ? 'STONE II' : 'WALL');
  setText('wallBtnCost', canUpgradeWall ? '3S UPG' : '4W/3S');
  const wallIco = document.getElementById('craft-ico-wall');
  const wantWallIco = canUpgradeWall ? 'wallStone' : 'wall';
  if (wallIco && hudCache._wallIco !== wantWallIco && iconUrls[wantWallIco]) {
    hudCache._wallIco = wantWallIco;
    wallIco.src = iconUrls[wantWallIco];
  }

  const { fire: stokeTarget, dist: stokeDist } = nearestFire(world, p.x, false);
  const canStoke = Boolean(stokeTarget && stokeDist < 220 && world.inv.wood >= 2);
  const { fire: cookFire, dist: cookDist } = nearestFire(world, p.x, true);
  const canRoast = Boolean(cookFire && cookDist < 140 && world.inv.meat > 0);

  const afford = {
    fire: world.inv.wood >= 5 && world.inv.stone >= 3,
    wall: canUpgradeWall || world.inv.wood >= 4,
    trap: world.inv.wood >= 3 && world.inv.stone >= 2,
    torch: world.inv.wood >= 1,
    stoke: canStoke,
    axe2: !p.axe2 && world.inv.wood >= 6 && world.inv.stone >= 4,
    shelter: world.inv.wood >= 8 && world.inv.stone >= 4,
    bandage: world.inv.berries >= 2,
    spear: world.inv.wood >= 4 && world.inv.stone >= 2,
    herb: world.inv.herb > 0,
    roast: canRoast,
    cook: world.inv.mushroom > 0,
  };
  for (const [act, ok] of Object.entries(afford)) {
    const el = craftElCache[act];
    setClass(el, 'dim', !ok);
    setClass(el, 'ready', ok);
    const pulse = world.uiFx.craftPulse[act] || 0;
    if (el) el.classList.toggle('pulse', pulse > 0.08);
  }

  // Animated Day / Wave forecast banner
  const banner = document.getElementById('banner');
  if (banner) {
    banner.classList.toggle('show', world.banner.t > 0 && world.state === 'playing');
    if (world.banner.t > 0) {
      setText('bannerTitle', world.banner.title);
      setText('bannerSub', world.banner.sub);
    }
  }

  // Radar minimap + threat count label
  drawRadar(world, cam);
  const threats = world.wolves.filter((w) => w.active).length + (world.bear.active ? 1 : 0);
  const rLabel = threats > 0
    ? `${threats} THREAT${threats > 1 ? 'S' : ''}${world.bear.active ? ' · BEAR' : ''}`
    : 'CLEARING SAFE';
  setText('radarLabel', rLabel);
  const rEl = document.getElementById('radarLabel');
  if (rEl) rEl.classList.toggle('alert', threats > 0);
}
