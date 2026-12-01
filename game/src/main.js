// Game entry & fixed-timestep loop: DPR crisp canvas, zoomed camera, state transitions, pause on blur and shot staging.
import { CONFIG } from './config.js';
import { createWorld, updateWorld } from './world.js';
import { InputManager } from './input.js';
import { SoundBank } from './audio.js';
import { createCamera, snapCamera, updateCamera } from './camera.js';
import { initRenderer, renderFrame } from './render.js';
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
  // On normal title screen, place an inviting starting camp preview (cleared cleanly when Start is pressed).
  world.fires.push({ x: 1265 });
  world.shelters.push({ x: 1185 });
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
  snapCamera(cam, world.player, CONFIG, null);
}

function showOverlay(id, show) {
  const el = document.getElementById(id);
  if (el) el.classList.toggle('show', show);
}

function syncOverlays() {
  showOverlay('overlay-title', world.state === 'title');
  showOverlay('overlay-pause', world.state === 'paused');
  showOverlay('overlay-end', world.state === 'over');
  if (world.state === 'over') {
    const cause = document.getElementById('endCause');
    if (cause) cause.textContent = (world.cause || 'Taken by the night').toUpperCase();
    const stats = document.getElementById('endStats');
    if (stats) {
      const days = Math.max(0, world.day - 1);
      stats.textContent = `${days} day${days === 1 ? '' : 's'} survived · Score ${world.score} · ${world.repelled} repelled${world.bearsRepelled ? ` (${world.bearsRepelled} bear)` : ''} · ${world.gathered} gathered`;
    }
  }
  if (world.state === 'paused') {
    const obj = document.getElementById('pauseObjective');
    if (obj) {
      const need = world.player.hunger < 40 ? 'Eat: roast meat (C) or cook mushrooms (K).'
        : world.player.warmth < 40 ? 'Warm up: build a fire (B) or light a torch (T).'
        : world.phase === 'night' ? 'Survive the night: keep the fire lit, parry "!" lunges with Space.'
        : 'Gather wood & stone (hold E) before dark, then build a fire (B).';
      obj.textContent = `Objective: ${need}`;
    }
  }
}

function bindButton(id, fn) {
  const el = document.getElementById(id);
  if (el) el.addEventListener('click', () => { audio.ensure(); fn(); });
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
  if (el) el.textContent = muted ? 'MUTE: OFF (M)' : 'SFX: ON (M)';
});
bindButton('btn-help', () => {
  if (world.state === 'playing') transition(world, 'paused');
  else if (world.state === 'paused') transition(world, 'playing');
});

// Sync overlays synchronously before the first paint, then enable smooth fade/slide transitions.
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
    // Unfreeze a ?shot= preview immediately if the player presses any gameplay key.
    if (shotFreeze && (input.pressed.size > 0 || input.held.size > 0)) {
      shotFreeze = false;
      cam.lockedX = null;
    }
    if (input.wasPressed('mute')) {
      audio.ensure();
      const muted = audio.toggleMute();
      const el = document.getElementById('btn-mute');
      if (el) el.textContent = muted ? 'MUTE: OFF (M)' : 'SFX: ON (M)';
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
    }
    if (!shotFreeze) updateCamera(cam, world.player, world, CONFIG, dt);
    input.endFrame();
  }
  syncOverlays();
  renderFrame(ctx, world, cam);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
