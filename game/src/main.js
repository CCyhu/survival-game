// Main entry and fixed-timestep 1/60s loop: samples input, steps the simulation
// through the state machine in state.js, triggers procedural WebAudio cues, and
// renders the canvas world plus DOM overlays.
//
// Query flags:
//   ?seed=N — deterministic RNG seed
//   ?shot=start|play|night|end — stages a deterministic screenshot frame
//   ?state=title|playing|paused|day|dusk|night|over — stages one isolated state

import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import {
  createWorld, EVENT_BUILD, EVENT_CHOP, EVENT_COOK, EVENT_CRAFT, EVENT_DAWN,
  EVENT_DUSK, EVENT_EAT, EVENT_GATHER, EVENT_HIT, EVENT_HOWL, EVENT_OVER,
  EVENT_TRAP, EVENT_WOLF_DOWN,
} from './world.js';
import {
  ACTION_BUILD_FIRE, ACTION_BUILD_TRAP, ACTION_BUILD_WALL, ACTION_CONFIRM,
  ACTION_COOK_MEAT, ACTION_CRAFT_TORCH, ACTION_PAUSE, ACTION_SWING,
  ACTION_UPGRADE_AXE, ACTION_USE, createInput,
} from './input.js';
import { createAudio } from './audio.js';
import {
  CRAFT_GEOMETRY, INVENTORY_GEOMETRY, SCREEN_OVER, SCREEN_PAUSED,
  SCREEN_PLAY, SCREEN_TITLE, createRenderer,
} from './render.js';
import { STATE_TABLE, debugStateFromSearch, transition } from './state.js';
import { stagePhase, stageShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const debugState = debugStateFromSearch(window.location.search);
if (shot || debugState) document.documentElement.setAttribute('data-shot', '');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

const overlayTitle = document.getElementById('overlay-title');
const overlayPause = document.getElementById('overlay-pause');
const overlayOver = document.getElementById('overlay-over');

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Private browsing or disabled storage.
  }
}

function showOverlay(which, immediate) {
  const list = [
    [overlayTitle, which === 'title'],
    [overlayPause, which === 'pause'],
    [overlayOver, which === 'over'],
  ];
  for (const [el, on] of list) {
    if (on) {
      el.classList.remove('exiting', 'hidden');
    } else if (!el.classList.contains('hidden')) {
      if (immediate || shot || debugState) {
        el.classList.remove('exiting');
        el.classList.add('hidden');
      } else {
        el.classList.add('exiting');
        setTimeout(() => {
          if (el.classList.contains('exiting')) {
            el.classList.remove('exiting');
            el.classList.add('hidden');
          }
        }, 150);
      }
    }
  }
}

function paintStill(scene, screen) {
  let painted = 0;
  function paint() {
    renderer.draw(world.state, screen, world.darkness());
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function fillOverCard(state, best) {
  const days = Math.max(0, state.day - 1);
  const wolvesLabel = state.wolvesDriven === 1 ? 'wolf' : 'wolves';
  document.getElementById('over-days').textContent = `Survived ${days} day${days === 1 ? '' : 's'} in Emberwood`;
  document.getElementById('over-score').textContent = `Score ${state.score} · Best ${best}`;
  document.getElementById('over-summary').textContent = `${state.gathered} gathered · ${state.craftedCount} built · ${state.wolvesDriven} ${wolvesLabel} repelled`;
  const causeText = state.cause === 'starved'
    ? 'Hunger claimed you before dawn.'
    : state.cause === 'cold'
      ? 'The night frost took your warmth.'
      : 'The wolf pack overwhelmed your camp.';
  document.getElementById('over-cause').textContent = causeText;
}

function runShot(name) {
  const scene = stageShot(name, world);
  if (scene.screen === SCREEN_TITLE) {
    showOverlay('title', true);
  } else if (scene.screen === SCREEN_OVER) {
    fillOverCard(world.state, scene.best);
    showOverlay('over', true);
  } else {
    showOverlay(null, true);
  }
  paintStill(scene, scene.screen);
}

function runDebugState(name) {
  if (name === 'title') {
    const scene = stageShot('start', world);
    showOverlay('title', true);
    paintStill(scene, SCREEN_TITLE);
    return;
  }
  if (name === 'over') {
    const scene = stageShot('end', world);
    fillOverCard(world.state, scene.best);
    showOverlay('over', true);
    paintStill(scene, SCREEN_OVER);
    return;
  }
  if (name === 'paused') {
    const scene = stagePhase('day', world);
    showOverlay('pause', true);
    paintStill(scene, SCREEN_PAUSED);
    return;
  }
  const scene = stagePhase(name === 'playing' ? 'day' : name, world);
  showOverlay(null, true);
  paintStill(scene, SCREEN_PLAY);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let bestDays = 0;
  try {
    bestDays = Number.parseInt(window.localStorage.getItem(`${BEST_KEY}.days`) ?? '0', 10) || 0;
  } catch {
    bestDays = 0;
  }
  let accumulator = 0;
  let last = performance.now();
  let moveTarget = null;
  let pendingCraftAction = 0;

  function updateBestLine() {
    document.getElementById('best-line').textContent = best > 0
      ? `Best: ${best} points · ${bestDays} day${bestDays === 1 ? '' : 's'} survived`
      : 'No one has survived Emberwood yet.';
  }
  updateBestLine();

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    audio.unlock();
    world.reset(false);
    accumulator = 0;
    moveTarget = null;
    pendingCraftAction = 0;
  }

  function endGame() {
    const state = world.state;
    const days = Math.max(0, state.day - 1);
    if (state.score > best) {
      best = state.score;
      saveBest(best);
    }
    if (days > bestDays) {
      bestDays = days;
      try {
        window.localStorage.setItem(`${BEST_KEY}.days`, String(bestDays));
      } catch {
        // Ignore disabled storage.
      }
    }
    updateBestLine();
    fillOverCard(state, best);
    announce(`Game over. Survived ${days} days. Score ${state.score}.`);
  }

  function goTo(event) {
    const next = transition(screen, event);
    if (next === screen) return;
    if (next === SCREEN_PLAY && screen !== SCREEN_PAUSED) startGame();
    if (next === SCREEN_TITLE) {
      world.reset(true);
      audio.stopCrackle();
    }
    if (next === SCREEN_OVER) endGame();
    screen = next;
    showOverlay(STATE_TABLE[next].overlay, false);
    if (next === SCREEN_PAUSED) announce('Paused.');
    if (next === SCREEN_PLAY) announce('Playing.');
  }

  function handleActions() {
    let actions = input.takeActions() | pendingCraftAction;
    pendingCraftAction = 0;
    const select = input.takeSelect();
    const click = input.takeClick();

    if (click && screen === SCREEN_PLAY) {
      audio.unlock();
      // Inventory slots hit check.
      const { x: sx, y: sy, size, gap, count } = INVENTORY_GEOMETRY;
      const { x: cx, y: cy, w: cw, h: ch, gap: cgap, items } = CRAFT_GEOMETRY;
      if (click.y >= sy && click.y <= sy + size && click.x >= sx && click.x < sx + count * (size + gap)) {
        const idx = Math.floor((click.x - sx) / (size + gap));
        if (idx >= 0 && idx < count) world.state.selected = idx;
      } else if (click.y >= cy && click.y <= cy + ch && click.x >= cx && click.x < cx + items.length * (cw + cgap)) {
        const idx = Math.floor((click.x - cx) / (cw + cgap));
        const item = items[idx];
        if (item) {
          if (item.action === 'buildFire') actions |= ACTION_BUILD_FIRE;
          else if (item.action === 'buildWall') actions |= ACTION_BUILD_WALL;
          else if (item.action === 'buildTrap') actions |= ACTION_BUILD_TRAP;
          else if (item.action === 'craftTorch') actions |= ACTION_CRAFT_TORCH;
          else if (item.action === 'cookMeat') actions |= ACTION_COOK_MEAT;
          else if (item.action === 'upgradeAxe') actions |= ACTION_UPGRADE_AXE;
        }
      } else if (click.button !== 2) {
        moveTarget = click.x + world.state.cameraX;
      }
    }

    if (select !== null && screen === SCREEN_PLAY) world.state.selected = select;

    if (actions & (ACTION_CONFIRM | ACTION_SWING)) {
      if (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_PAUSED) goTo('confirm');
    }
    if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED) goTo('pause');
    }
    return actions;
  }

  function step(actions) {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, { dir: 0, gather: false }, true);
      return;
    }
    let dir = input.direction();
    if (dir !== 0) moveTarget = null;
    else if (moveTarget !== null) {
      const dx = moveTarget - world.state.player.x;
      if (Math.abs(dx) < 10) moveTarget = null;
      else dir = dx > 0 ? 1 : -1;
    }
    const worldInput = {
      dir,
      gather: input.gatherHeld(),
      swing: Boolean(actions & ACTION_SWING),
      use: Boolean(actions & ACTION_USE),
      buildFire: Boolean(actions & ACTION_BUILD_FIRE),
      buildWall: Boolean(actions & ACTION_BUILD_WALL),
      buildTrap: Boolean(actions & ACTION_BUILD_TRAP),
      craftTorch: Boolean(actions & ACTION_CRAFT_TORCH),
      cookMeat: Boolean(actions & ACTION_COOK_MEAT),
      upgradeAxe: Boolean(actions & ACTION_UPGRADE_AXE),
      select: null,
    };
    const events = world.step(STEP, worldInput, false);
    if (events & EVENT_HIT) {
      audio.hurt();
      announce('A wolf bit you!');
    }
    if (events & EVENT_CHOP) audio.chop();
    if (events & EVENT_GATHER) audio.pickup();
    if (events & EVENT_EAT) audio.eat();
    if (events & EVENT_COOK) audio.cook();
    if (events & EVENT_CRAFT) audio.craft();
    if (events & EVENT_TRAP) audio.trap();
    if (events & EVENT_BUILD) audio.build();
    if (events & EVENT_WOLF_DOWN) audio.growl();
    if (events & EVENT_DAWN) audio.chime();
    if (events & EVENT_DUSK) audio.growl();
    if (events & EVENT_HOWL) audio.howl();

    audio.setWind(world.state.phase);
    const nearFire = world.nearestFireDistance(world.state.player.x);
    audio.crackle(Math.max(0, 1 - nearFire / 520));
    if (events & EVENT_OVER) goTo('over');
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const actions = handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      let firstStep = true;
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step(firstStep ? actions : 0);
        firstStep = false;
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, world.darkness());
  }

  function blurButton(event) {
    event.currentTarget.blur();
  }

  document.getElementById('btn-start').addEventListener('click', (event) => { audio.unlock(); blurButton(event); goTo('clickStart'); });
  document.getElementById('btn-resume').addEventListener('click', (event) => { blurButton(event); goTo('clickResume'); });
  document.getElementById('btn-restart').addEventListener('click', (event) => { blurButton(event); goTo('clickRestart'); });
  document.getElementById('btn-again').addEventListener('click', (event) => { audio.unlock(); blurButton(event); goTo('clickAgain'); });
  document.getElementById('btn-mute').addEventListener('click', (event) => {
    audio.unlock();
    audio.setMuted(!audio.isMuted());
    event.currentTarget.textContent = audio.isMuted() ? 'Sound: Off' : 'Sound: On';
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) goTo('hidden');
  });

  showOverlay('title', true);
  announce('Emberwood Survival. Press Enter or click Start surviving.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else if (debugState) runDebugState(debugState);
else runGame();
