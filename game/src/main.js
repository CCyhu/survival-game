// Emberwood Survival v5.1 — boot and fixed-timestep loop. One clear job:
// run the game. 1/60s fixed updates (accumulator, 0.25s frame cap), DPR
// canvas scaling, camera with look-ahead, state transitions, pause on tab
// blur, screenshot staging. Start plays the SAME seed the title previewed
// (the v5.0 seed+7 mismatch is gone).
import { CONFIG } from './config.js';
import { createWorld, updateWorld } from './world.js';
import { createCamera, snapCamera, updateCamera } from './camera.js';
import { InputManager } from './input.js';
import { SoundBank } from './audio.js';
import { bakeCharacters } from './sprites-characters.js';
import { bakeProps } from './sprites-props.js';
import { initRenderer, renderFrame } from './render.js';
import { createHud } from './hud.js';
import { applyShot, shotFromUrl } from './shots.js';
import { debugStateFromUrl, transition } from './state.js';

const canvas = document.getElementById('game');
const displayCtx = canvas.getContext('2d');
let dpr = 1;

function fitCanvas() {
  dpr = Math.min(Math.round(window.devicePixelRatio || 1), 2);
  canvas.width = CONFIG.displayWidth * dpr;
  canvas.height = CONFIG.displayHeight * dpr;
  canvas.style.width = `${CONFIG.displayWidth}px`;
  canvas.style.height = `${CONFIG.displayHeight}px`;
  displayCtx.imageSmoothingEnabled = false;
}
fitCanvas();
window.addEventListener('resize', fitCanvas);

const { shot, seed } = shotFromUrl();
const world = createWorld(seed);
const cam = createCamera();
world.cam = cam;
const input = new InputManager();
input.attach(canvas);
const audio = new SoundBank();
const art = { chars: bakeCharacters(), props: bakeProps() };
const hud = createHud(art.props.icons, input, audio);

initRenderer();

let shotFreeze = false;
let shotCamX = null;
if (shot) {
  shotCamX = applyShot(shot, world);
  shotFreeze = true;
} else {
  // On the normal title screen, preview an inviting starting camp (cleared
  // cleanly when Start is pressed).
  world.fires.push({ x: 1265, seed: 0 });
  world.shelters.push({ x: 1185 });
}
const debugState = debugStateFromUrl();
if (debugState) {
  world.state = debugState;
  if (debugState === 'playing') world.started = true;
}
snapCamera(cam, world.player, shotCamX);

// THE SEED FIX (v5.1): Start plays the same seed as the title preview.
// v5.0 rebuilt the world with seed+7 here, so the world you played was
// never the world you previewed (and its rock layout was a different, often
// worse, draw). Now the preview IS the run.
function startFreshRun() {
  shotFreeze = false;
  const fresh = createWorld(seed);
  for (const k of Object.keys(world)) world[k] = fresh[k];
  world.cam = cam;
  world.state = 'playing';
  world.started = true;
  snapCamera(cam, world.player, null);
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
bindButton('btn-title', () => { transition(world, 'title'); world.started = false; });
bindButton('btn-mute', () => {
  const muted = audio.toggleMute();
  const el = document.getElementById('btn-mute');
  if (el) el.textContent = muted ? 'MUTE: OFF (M)' : 'SFX: ON (M)';
});
bindButton('btn-help', () => {
  if (world.state === 'playing') transition(world, 'paused');
  else if (world.state === 'paused') transition(world, 'playing');
});

// Sync overlays synchronously before the first paint, then enable smooth
// fade/slide transitions.
hud.syncOverlays(world);
renderFrame(displayCtx, world, cam, art, hud, dpr);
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
    // Unfreeze a ?shot= preview immediately if the player presses any key.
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
    if (!shotFreeze) updateCamera(cam, world.player, dt);
    input.endFrame();
  }
  hud.update(world, cam);
  hud.syncOverlays(world);
  renderFrame(displayCtx, world, cam, art, hud, dpr);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
