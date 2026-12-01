// Emberwood Survival — main entry point, fixed-timestep loop, and DOM wiring.
// One job: run the 60Hz input -> update -> render pipeline, drive camera look-ahead,
// sync overlays & pause objectives to the state machine, and unlock audio on gesture.

// makefun anchor 509671d38a7fc5e4d20d389ebe556cb704e4fb52 round 34428361

import { WORLD, DAY } from './config.js';
import { InputManager } from './input.js';
import { StateMachine, currentObjective } from './state.js';
import { createWorld, updateWorld } from './world.js';
import { SoundBank } from './audio.js';
import { Renderer, smoothDarkness } from './render.js';
import { setupShot } from './shots.js';

const TIMESTEP = 1000 / 60;
const STEP = TIMESTEP / 1000;

const canvas = document.getElementById('game');
const input = new InputManager(canvas);
const audio = new SoundBank();
input.onFirstGesture = () => audio.unlock();

const sm = new StateMachine();
const renderer = new Renderer(canvas);

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 20261201);
const isShot = Boolean(params.get('shot'));

let world;
if (isShot) {
  const setup = setupShot(params.get('shot'), seed);
  world = setup.world;
  sm.screen = setup.screen;
  sm.setPhase(world.dayT < DAY.day ? 'day' : world.dayT < DAY.day + DAY.dusk ? 'dusk' : 'night');
  if (setup.screen === 'over') world.cause = world.cause || 'Taken by the wolves';
  document.documentElement.classList.add('shot');
} else {
  world = createWorld(seed);
  const debugMode = sm.applyDebugParam(location.search);
  if (debugMode) document.documentElement.classList.add('shot');
  if (debugMode === 'rain') {
    world.day = 3;
    world.weather = 'rain';
    world.dayT = 22;
    world.banner = {
      text: 'Day 3 — Rain Forecast',
      sub: 'Forecast: Heavy Rain · 4 wolves + Bear in 2 waves tonight',
      until: 4.5,
      total: 4.5,
    };
    world.builds.push({ type: 'shelter', x: 1120, hp: 99, maxHp: 99, lit: false, triggers: 0 });
    world.builds.push({ type: 'fire', x: 1120, hp: 99, maxHp: 99, lit: true, triggers: 0 });
  }
  if (sm.screen === 'over' && !world.cause) {
    world.cause = 'Taken by the wolves';
    world.day = 3;
    world.score = 412;
    world.kills = 4;
    world.gathered = 31;
  }
  if (sm.phase === 'dusk') world.dayT = DAY.day + 4;
  if (sm.phase === 'night') world.dayT = DAY.day + DAY.dusk + 12;
  if (sm.phase === 'day' && sm.screen === 'playing' && debugMode !== 'rain') world.dayT = 20;
}

let camX = Math.max(
  0,
  Math.min(
    WORLD.width - WORLD.viewW,
    world.player.x - WORLD.viewW / 2 + (isShot ? world.player.facing * 130 : 0),
  ),
);
function updateCamera(dt) {
  if (isShot) return;
  const target = Math.max(
    0,
    Math.min(WORLD.width - WORLD.viewW, world.player.x - WORLD.viewW / 2 + world.player.facing * 130),
  );
  camX += (target - camX) * Math.min(1, dt * 5);
  if (sm.screen === 'title') camX += 12 * dt;
}

const overlays = {
  title: document.getElementById('title-screen'),
  paused: document.getElementById('pause-screen'),
  over: document.getElementById('end-screen'),
};
const bestEl = document.getElementById('best-score');
const pauseObjectiveEl = document.getElementById('pause-objective');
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
  if (sm.screen === 'paused' && pauseObjectiveEl) {
    pauseObjectiveEl.textContent = currentObjective(world, sm);
  }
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
    const survived = world.day - 1;
    const bearText = world.bearsRepelled > 0 ? ` (${world.bearsRepelled} bear)` : '';
    endStats.textContent = `${survived} ${survived === 1 ? 'day' : 'days'} survived · Score ${world.score} · ${world.kills} repelled${bearText} · ${world.gathered} gathered`;
  }
}

function toggleMute() {
  audio.unlock();
  const muted = audio.toggleMute();
  if (muteBadge) muteBadge.textContent = muted ? 'Muted (M)' : 'Sound on (M)';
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
document.getElementById('resume-btn')?.addEventListener('click', () => {
  sm.transition('RESUME');
  showOverlay();
});
document.getElementById('restart-btn')?.addEventListener('click', () => startRun());
document.getElementById('again-btn')?.addEventListener('click', () => startRun());
document.getElementById('title-btn')?.addEventListener('click', () => {
  sm.screen = 'title';
  showOverlay();
});
muteBadge?.addEventListener('click', () => toggleMute());

showOverlay();
if (sm.screen === 'over') showEnd();

let lastTime = performance.now();
let accumulator = 0;

function step() {
  if (input.wasPressed('PAUSE')) {
    if (sm.screen === 'playing') sm.transition('PAUSE');
    else if (sm.screen === 'paused') sm.transition('RESUME');
    showOverlay();
  }
  if (input.wasPressed('MUTE')) {
    toggleMute();
  }
  if (sm.screen === 'title' && (input.wasPressed('USE') || input.wasPressed('SWING'))) {
    audio.unlock();
    startRun();
  }

  if (sm.screen === 'playing' && !isShot) {
    if (input.click) {
      const hudAction = renderer.hitTestHud(input.click.x, input.click.y);
      if (hudAction) {
        input.triggerAction(hudAction);
        input.click = null;
      } else {
        input.click.worldX = input.click.x + camX;
      }
    }
    const result = updateWorld(world, input, STEP, audio, sm);
    if (result === 'DIE') {
      sm.transition('DIE');
      showEnd();
      showOverlay();
    }
    audio.setWind(smoothDarkness(world.dayT));
    audio.setRain(world.weather === 'rain', world.player.sheltered);
  } else {
    audio.setRain(false, false);
  }
  updateCamera(STEP);
  input.endStep();
}

function frame(now) {
  const frameTime = Math.min(now - lastTime, 250);
  lastTime = now;
  accumulator += frameTime;
  while (accumulator >= TIMESTEP) {
    step();
    accumulator -= TIMESTEP;
  }
  renderer.render(world, sm, camX, now);
  requestAnimationFrame(frame);
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden && sm.screen === 'playing') {
    sm.transition('PAUSE');
    showOverlay();
  }
});

requestAnimationFrame(frame);
