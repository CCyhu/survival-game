// Emberwood Survival — boot and fixed-timestep loop. One clear job: run it.
// 1/60s fixed updates (accumulator, 0.25s cap), DPR canvas scaling, camera
// with look-ahead, state transitions, pause on tab blur, screenshot staging.
import { CONFIG } from './config.js';
import { createWorld, updateWorld } from './world.js';
import { InputManager } from './input.js';
import { SoundBank } from './audio.js';
import { initRenderer, renderFrame } from './render.js';
import { applyShot, shotFromUrl } from './shots.js';
import { transition, debugStateFromUrl } from './state.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

function fitCanvas() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = CONFIG.viewW * dpr;
  canvas.height = CONFIG.viewH * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
fitCanvas();
window.addEventListener('resize', fitCanvas);

initRenderer();
const { shot, seed } = shotFromUrl();
const world = createWorld(seed);
const input = new InputManager();
input.attach(canvas);
const audio = new SoundBank();

if (shot) applyShot(shot, world);
const debugState = debugStateFromUrl();
if (debugState) world.state = debugState;

// Camera with look-ahead, smoothed at 5/s.
let camX = 0;
function updateCamera(dt) {
  const target = Math.max(
    0,
    Math.min(
      CONFIG.worldWidth - CONFIG.viewW,
      world.player.x - CONFIG.viewW / 2 + world.player.facing * CONFIG.lookAhead,
    ),
  );
  const k = 1 - Math.exp(-CONFIG.camFollow * dt);
  camX += (target - camX) * k;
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
      stats.textContent = `${world.day - 1} day${world.day - 1 === 1 ? '' : 's'} survived · Score ${world.score} · ${world.repelled} repelled${world.bearsRepelled ? ` (${world.bearsRepelled} bear)` : ''} · ${world.gathered} gathered`;
    }
  }
  if (world.state === 'paused') {
    const obj = document.getElementById('pauseObjective');
    if (obj) {
      const need = world.player.hunger < 40 ? 'Eat: roast meat (C) or cook mushrooms (K).'
        : world.player.warmth < 40 ? 'Warm up: build a fire (B) or light a torch (T).'
        : world.phase === 'night' ? 'Survive the night: keep the fire lit, parry the "!" lunges.'
        : 'Gather wood and stone before dark, then build a fire (B).';
      obj.textContent = `Objective — ${need}`;
    }
  }
}

function bindButton(id, fn) {
  const el = document.getElementById(id);
  if (el) el.addEventListener('click', () => { audio.ensure(); fn(); });
}
bindButton('btn-start', () => transition(world, 'playing'));
bindButton('btn-resume', () => transition(world, 'playing'));
bindButton('btn-restart', () => {
  const fresh = createWorld(seed + 7);
  Object.keys(world).forEach((k) => { world[k] = fresh[k]; });
  world.state = 'playing';
  world.started = true;
});
bindButton('btn-title', () => transition(world, 'title'));
bindButton('btn-mute', () => {
  audio.ensure();
  const muted = audio.toggleMute();
  const el = document.getElementById('btn-mute');
  if (el) el.textContent = muted ? 'Sound off (M)' : 'Sound on (M)';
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
    audio.ensure();
    if (input.wasPressed('mute')) {
      const muted = audio.toggleMute();
      const el = document.getElementById('btn-mute');
      if (el) el.textContent = muted ? 'Sound off (M)' : 'Sound on (M)';
    }
    if (world.state === 'title' && (input.wasPressed('start') || input.wasPressed('swing'))) {
      transition(world, 'playing');
    } else if (world.state === 'playing' && input.wasPressed('pause')) {
      transition(world, 'paused');
    } else if (world.state === 'paused' && input.wasPressed('pause')) {
      transition(world, 'playing');
    } else if (world.state === 'over' && input.wasPressed('start')) {
      const fresh = createWorld(seed + 7);
      Object.keys(world).forEach((k) => { world[k] = fresh[k]; });
      world.state = 'playing';
      world.started = true;
    }
    if (world.state === 'playing') updateWorld(world, input, audio, dt);
    updateCamera(dt);
    input.endFrame();
  }
  syncOverlays();
  renderFrame(ctx, world, camX);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
