// Game entry & fixed-timestep loop: DPR crisp canvas, integer-zoomed camera, state transitions, stats cards & shot staging.
import { CONFIG } from './config.js';
import { createWorld, updateWorld, nearestFire } from './world.js';
import { InputManager } from './input.js';
import { SoundBank } from './audio.js';
import { createCamera, snapCamera, updateCamera } from './camera.js';
import { initRenderer, renderFrame } from './render.js';
import { resetHudDisplay } from './hud.js';
import { applyShot, shotFromUrl } from './shots.js';
import { transition, debugStateFromUrl } from './state.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

function fitCanvas() {
  const dpr = Math.min(Math.round(window.devicePixelRatio || 1), 2);
  canvas.width = CONFIG.viewW * dpr;
  canvas.height = CONFIG.viewH * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  // Resizing resets imageSmoothingEnabled in browsers — always disable right after resize.
  ctx.imageSmoothingEnabled = false;
}
fitCanvas();
window.addEventListener('resize', fitCanvas);

const { shot, seed } = shotFromUrl();
const world = createWorld(seed);
const cam = createCamera(CONFIG);
const input = new InputManager();
input.attach(canvas);
const audio = new SoundBank();

initRenderer((action) => {
  audio.ensure();
  audio.uiClick();
  if (world.state === 'playing') {
    shotFreeze = false;
    cam.lockedX = null;
    input.trigger(action);
  }
});

let shotFreeze = false;
let shotCamX = null;
if (shot) {
  shotCamX = applyShot(shot, world);
  shotFreeze = true;
} else {
  // Inviting starting camp preview behind title card (replaced cleanly when Start is pressed).
  world.dayTime = CONFIG.daySeconds + 3.6;
  world.phase = 'dusk';
  world.fires.push({ x: 1265, fuel: 88, maxFuel: CONFIG.fireMaxFuel });
  world.shelters.push({ x: 1185 });
  world.walls.push({ x: 1098, hp: CONFIG.wallStoneHp, maxHp: CONFIG.wallStoneHp, tier: 2 });
}
const debugState = debugStateFromUrl();
if (debugState) world.state = debugState;
snapCamera(cam, world.player, CONFIG, shotCamX);

function startFreshRun() {
  shotFreeze = false;
  const fresh = createWorld(seed + 7);
  Object.keys(world).forEach((k) => { world[k] = fresh[k]; });
  world.state = 'playing';
  world.started = true;
  world.transitionT = 0.85;
  resetHudDisplay();
  snapCamera(cam, world.player, CONFIG, null);
}

function showOverlay(id, show) {
  const el = document.getElementById(id);
  if (el) el.classList.toggle('show', show);
}

function setStat(id, val) {
  const el = document.getElementById(id);
  if (el && el.textContent !== String(val)) el.textContent = String(val);
}

function syncOverlays() {
  showOverlay('overlay-title', world.state === 'title');
  showOverlay('overlay-pause', world.state === 'paused');
  showOverlay('overlay-end', world.state === 'over');
  if (world.state === 'over') {
    const cause = document.getElementById('endCause');
    if (cause) cause.textContent = (world.cause || 'Taken by the night').toUpperCase();
    const days = Math.max(0, world.day - 1);
    setStat('statDays', days);
    setStat('statScore', world.score);
    setStat('statKills', world.repelled + (world.bearsRepelled ? ` (${world.bearsRepelled}B)` : ''));
    setStat('statParries', world.parries || 0);
    setStat('statCrafted', world.crafted || 0);
    setStat('statGathered', world.gathered || 0);
  }
  if (world.state === 'paused') {
    const obj = document.getElementById('pauseObjective');
    if (obj) {
      const { fire } = nearestFire(world, world.player.x, false);
      const lowFire = fire && (fire.fuel ?? 100) < 35;
      const need = world.player.hunger < 40 ? 'Eat: roast meat (C) or cook mushrooms (K) near fire.'
        : lowFire ? 'Campfire burning low! Stoke it with 2 Wood (G) to keep wolves back.'
        : world.player.warmth < 40 ? 'Warm up: build/stoke a fire (B/G) or light a torch (T).'
        : world.phase === 'night' ? 'Survive the night: keep fire stoked (G), parry "!" lunges with Space.'
        : world.goal && !world.goal.done ? `${world.goal.label} (${world.goal.progress}/${world.goal.target})`
        : 'Gather wood & stone (hold E), fortify walls to Stone II (Q) before dark.';
      obj.textContent = `Objective: ${need}`;
    }
  }
}

function bindButton(id, fn) {
  const el = document.getElementById(id);
  if (el) el.addEventListener('click', () => { audio.ensure(); audio.uiClick(); fn(); });
}
bindButton('btn-start', () => {
  if (shot || !world.started) startFreshRun();
  else transition(world, 'playing');
});
bindButton('btn-resume', () => transition(world, 'playing'));
bindButton('btn-restart', startFreshRun);
bindButton('btn-title', () => transition(world, 'title'));
bindButton('btn-mute', () => {
  const muted = audio.toggleMute();
  const el = document.getElementById('btn-mute');
  if (el) el.textContent = muted ? 'MUTE (M)' : 'SFX (M)';
});
bindButton('btn-help', () => {
  if (world.state === 'playing') transition(world, 'paused');
  else if (world.state === 'paused') transition(world, 'playing');
});

syncOverlays();
renderFrame(ctx, world, cam);
requestAnimationFrame(() => {
  document.querySelectorAll('.overlay').forEach((el) => el.classList.add('anim'));
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden && world.state === 'playing') transition(world, 'paused');
});

let last = performance.now();
let acc = 0;
const STEP = 1000 / 60;

function frame(now) {
  const frameTime = Math.min(now - last, 250);
  last = now;
  acc += frameTime;
  while (acc >= STEP) {
    acc -= STEP;
    const dt = STEP / 1000;
    if (shotFreeze && (input.pressed.size > 0 || input.held.size > 0)) {
      shotFreeze = false;
      cam.lockedX = null;
    }
    if (input.wasPressed('mute')) {
      audio.ensure();
      const muted = audio.toggleMute();
      const el = document.getElementById('btn-mute');
      if (el) el.textContent = muted ? 'MUTE (M)' : 'SFX (M)';
    }
    if (world.state === 'title' && (input.wasPressed('start') || input.wasPressed('swing'))) {
      audio.ensure();
      startFreshRun();
    } else if (world.state === 'playing' && input.wasPressed('pause')) {
      transition(world, 'paused');
    } else if (world.state === 'paused' && input.wasPressed('pause')) {
      transition(world, 'playing');
    } else if (world.state === 'over' && input.wasPressed('start')) {
      audio.ensure();
      startFreshRun();
    }
    if (world.state === 'playing' && !shotFreeze) {
      updateWorld(world, input, audio, dt);
    } else if (!shotFreeze && world.transitionT > 0) {
      world.transitionT = Math.max(0, world.transitionT - dt * 2.4);
    }
    if (!shotFreeze) updateCamera(cam, world.player, world, CONFIG, dt);
    input.endFrame();
  }
  syncOverlays();
  renderFrame(ctx, world, cam);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
