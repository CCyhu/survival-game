// Emberwood Survival — the entry point: the loop and the wiring.
// One job: run the fixed-timestep loop (input -> update -> render), own the
// camera, and wire the DOM overlays to the state machine. The game itself
// lives in world.js; this file only drives it.

// makefun anchor 509671d38a7fc5e4d20d389ebe556cb704e4fb52 round 34428361

import { WORLD, DAY } from './config.js';
import { InputManager } from './input.js';
import { StateMachine } from './state.js';
import { createWorld, updateWorld } from './world.js';
import { SoundBank } from './audio.js';
import { Renderer, smoothDarkness } from './render.js';
import { setupShot } from './shots.js';

const TIMESTEP = 1000 / 60; // 60 fixed updates a second, never variable dt
const STEP = TIMESTEP / 1000;

const canvas = document.getElementById('game');
const input = new InputManager(canvas);
const audio = new SoundBank();
input.onFirstGesture = () => audio.unlock();

const sm = new StateMachine();
const renderer = new Renderer(canvas);

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 20261201);

// A ?shot= URL stages a fixed scene for screenshots; otherwise a fresh run.
let world;
if (params.get('shot')) {
  const setup = setupShot(params.get('shot'), seed);
  world = setup.world;
  sm.screen = setup.screen;
  // The phase follows the staged clock: the sky and the HUD must agree.
  sm.setPhase(world.dayT < DAY.day ? 'day' : world.dayT < DAY.day + DAY.dusk ? 'dusk' : 'night');
  if (setup.screen === 'over') world.cause = world.cause || 'Taken by the wolves';
  // Screenshots want the settled state, not the entrance stagger mid-flight.
  document.documentElement.classList.add('shot');
} else {
  world = createWorld(seed);
  // The ?state= switcher renders one state alone, for a visual check.
  sm.applyDebugParam(location.search);
  if (sm.screen === 'over' && !world.cause) {
    world.cause = 'Taken by the wolves';
    world.day = 3;
    world.score = 412;
    world.kills = 4;
    world.gathered = 31;
  }
  if (sm.phase === 'dusk') world.dayT = DAY.day + 4;
  if (sm.phase === 'night') world.dayT = DAY.day + DAY.dusk + 12;
  if (sm.phase === 'day' && sm.screen === 'playing') world.dayT = 20;
}

// ---- the camera: smooth, with look-ahead toward where the player faces ----
let camX = Math.max(0, Math.min(WORLD.width - WORLD.viewW, world.player.x - WORLD.viewW / 2));
function updateCamera(dt) {
  const target = Math.max(
    0,
    Math.min(WORLD.width - WORLD.viewW, world.player.x - WORLD.viewW / 2 + world.player.facing * 130),
  );
  camX += (target - camX) * Math.min(1, dt * 5);
  // On the title screen the camera drifts slowly across the clearing.
  if (sm.screen === 'title') camX += 12 * dt;
}

// ---- overlays ----

const overlays = {
  title: document.getElementById('title-screen'),
  paused: document.getElementById('pause-screen'),
  over: document.getElementById('end-screen'),
};
const bestEl = document.getElementById('best-score');
const endStats = document.getElementById('end-stats');
const endCause = document.getElementById('end-cause');
const muteBadge = document.getElementById('mute-badge');

let best = 0;
try {
  best = Number(localStorage.getItem('emberwood-best') || 0);
} catch {
  best = 0;
}
if (bestEl) bestEl.textContent = best > 0 ? `Best score: ${best}` : 'No runs yet — make the first one count.';

function showOverlay() {
  for (const [name, el] of Object.entries(overlays)) {
    if (!el) continue;
    const show = (name === 'title' && sm.screen === 'title')
      || (name === 'paused' && sm.screen === 'paused')
      || (name === 'over' && sm.screen === 'over');
    el.classList.toggle('hidden', !show);
    el.setAttribute('aria-hidden', show ? 'false' : 'true');
  }
}

function showEnd() {
  if (world.score > best) {
    best = world.score;
    try { localStorage.setItem('emberwood-best', String(best)); } catch { /* private mode */ }
    if (bestEl) bestEl.textContent = `Best score: ${best}`;
  }
  if (endCause) endCause.textContent = world.cause || 'The forest kept you.';
  if (endStats) {
    endStats.textContent = `Survived ${world.day - 1} ${world.day - 1 === 1 ? 'day' : 'days'} · Score ${world.score} · ${world.kills} wolves repelled · ${world.gathered} gathered`;
  }
}

function startRun() {
  world = createWorld((seed + Date.now()) % 2147483647);
  sm.screen = 'playing';
  sm.setPhase('day');
  camX = Math.max(0, Math.min(WORLD.width - WORLD.viewW, world.player.x - WORLD.viewW / 2));
  showOverlay();
}

document.getElementById('start-btn')?.addEventListener('click', () => {
  audio.unlock();
  startRun();
});
document.getElementById('resume-btn')?.addEventListener('click', () => sm.transition('RESUME') || showOverlay());
document.getElementById('restart-btn')?.addEventListener('click', () => startRun());
document.getElementById('again-btn')?.addEventListener('click', () => startRun());
document.getElementById('title-btn')?.addEventListener('click', () => {
  sm.screen = 'title';
  showOverlay();
});

showOverlay();
// A staged or debug end screen never dies through updateWorld, so its stats
// are filled here instead of in showEnd()'s death path.
if (sm.screen === 'over') showEnd();

// ---- the loop: fixed steps for simulation, render every frame ----

let lastTime = performance.now();
let accumulator = 0;

function step() {
  // Global keys, whatever the screen: pause toggles, M mutes.
  if (input.wasPressed('PAUSE')) {
    if (sm.screen === 'playing') sm.transition('PAUSE');
    else if (sm.screen === 'paused') sm.transition('RESUME');
    showOverlay();
  }
  if (input.wasPressed('MUTE')) {
    const muted = audio.toggleMute();
    if (muteBadge) muteBadge.textContent = muted ? 'Muted (M)' : 'Sound on (M)';
  }
  if (sm.screen === 'title' && (input.wasPressed('USE') || input.wasPressed('SWING'))) {
    startRun();
  }

  if (sm.screen === 'playing') {
    // Translate a canvas click into a world position before the world reads it.
    if (input.click) input.click.worldX = input.click.x + camX;
    const result = updateWorld(world, input, STEP, audio, sm);
    if (result === 'DIE') {
      sm.transition('DIE');
      showEnd();
      showOverlay();
    }
    audio.setWind(smoothDarkness(world.dayT));
  }
  updateCamera(STEP);
  input.endStep();
}

function frame(now) {
  const frameTime = Math.min(now - lastTime, 250); // cap the spiral of death
  lastTime = now;
  accumulator += frameTime;
  while (accumulator >= TIMESTEP) {
    step();
    accumulator -= TIMESTEP;
  }
  renderer.render(world, sm, camX, now);
  requestAnimationFrame(frame);
}

// Leaving the tab pauses the run instead of letting the wolves eat it.
document.addEventListener('visibilitychange', () => {
  if (document.hidden && sm.screen === 'playing') {
    sm.transition('PAUSE');
    showOverlay();
  }
});

requestAnimationFrame(frame);
