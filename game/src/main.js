// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between four screens: title, play, paused and game over. The
// title, pause and game-over cards are DOM overlays in index.html, styled with the
// better-ui finish; the world and HUD are canvas, so the screenshots show the whole game.
//
// ?seed=N fixes the world. ?shot=start|play|night|end (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import {
  createWorld, EVENT_BUILD, EVENT_CHOP, EVENT_DAWN, EVENT_DUSK, EVENT_EAT,
  EVENT_GATHER, EVENT_HIT, EVENT_HOWL, EVENT_OVER, EVENT_WOLF_DOWN,
} from './world.js';
import {
  ACTION_BUILD_FIRE, ACTION_BUILD_WALL, ACTION_CONFIRM, ACTION_CRAFT_TORCH,
  ACTION_PAUSE, ACTION_SWING, ACTION_USE, createInput,
} from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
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
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function showOverlay(which) {
  for (const [el, on] of [[overlayTitle, which === 'title'], [overlayPause, which === 'pause'], [overlayOver, which === 'over']]) {
    el.classList.toggle('hidden', !on);
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  if (scene.screen === SCREEN_TITLE) {
    showOverlay('title');
  } else if (scene.screen === SCREEN_OVER) {
    const state = world.state;
    document.getElementById('over-days').textContent = `You survived ${state.day - 1} day${state.day - 1 === 1 ? '' : 's'} in Emberwood`;
    document.getElementById('over-score').textContent = `Score ${state.score} · Best ${scene.best}`;
    document.getElementById('over-cause').textContent = state.cause === 'starved'
      ? 'Hunger took you in the dark.'
      : 'The wolves took you in the dark.';
    showOverlay('over');
  } else {
    showOverlay(null);
  }
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, world.darkness());
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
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

  document.getElementById('best-line').textContent = best > 0
    ? `Best: ${best} points · ${bestDays} day${bestDays === 1 ? '' : 's'} survived`
    : 'No one has survived Emberwood yet.';

  // Screen readers (and anyone watching the page's text) hear the screen changes and each hit.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    audio.unlock();
    world.reset();
    accumulator = 0;
    moveTarget = null;
    screen = SCREEN_PLAY;
    showOverlay(null);
    announce('Playing. Gather wood and stone before dark.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    const state = world.state;
    const days = state.day - 1;
    if (state.score > best) {
      best = state.score;
      saveBest(best);
    }
    if (days > bestDays) {
      bestDays = days;
      try {
        window.localStorage.setItem(`${BEST_KEY}.days`, String(bestDays));
      } catch {
        // Storage can be off: the best then lasts this visit only.
      }
    }
    document.getElementById('over-days').textContent = `You survived ${days} day${days === 1 ? '' : 's'} in Emberwood`;
    document.getElementById('over-score').textContent = `Score ${state.score} · Best ${best}`;
    document.getElementById('over-cause').textContent = state.cause === 'starved'
      ? 'Hunger took you in the dark.'
      : 'The wolves took you in the dark.';
    showOverlay('over');
    announce(`Game over. Survived ${days} days. Score ${state.score}.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    const select = input.takeSelect();
    const click = input.takeClick();
    if (click && screen === SCREEN_PLAY) {
      // Clicking an inventory slot selects it; clicking the world walks there.
      const slotY = 720 - 58 - 16;
      if (click.y >= slotY && click.y <= slotY + 58 && click.x >= 16 && click.x < 16 + 4 * 68) {
        world.state.selected = Math.min(3, Math.floor((click.x - 16) / 68));
      } else {
        moveTarget = click.x;
      }
    }
    if (select !== null && screen === SCREEN_PLAY) world.state.selected = select;
    if ((actions & (ACTION_CONFIRM | ACTION_SWING)) && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) startGame();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      showOverlay('pause');
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      showOverlay(null);
      announce('Playing.');
    }
    return actions;
  }

  function step(actions) {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, { dir: 0, gather: false }, true);
      return;
    }
    let dir = input.direction();
    if (dir === 0 && moveTarget !== null) {
      const dx = moveTarget - world.state.player.x;
      if (Math.abs(dx) < 8) moveTarget = null;
      else dir = dx > 0 ? 1 : -1;
    }
    const worldInput = {
      dir,
      gather: input.gatherHeld(),
      swing: Boolean(actions & ACTION_SWING),
      use: Boolean(actions & ACTION_USE),
      buildFire: Boolean(actions & ACTION_BUILD_FIRE),
      buildWall: Boolean(actions & ACTION_BUILD_WALL),
      craftTorch: Boolean(actions & ACTION_CRAFT_TORCH),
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
    if (events & EVENT_BUILD) audio.build();
    if (events & EVENT_WOLF_DOWN) audio.growl();
    if (events & EVENT_DAWN) audio.chime();
    if (events & EVENT_DUSK) audio.growl();
    if (events & EVENT_HOWL) audio.growl();
    if (world.state.fires.length > 0) {
      const near = world.state.fires.reduce((m, f) => Math.min(m, Math.abs(f.x - world.state.player.x)), Infinity);
      audio.crackle(Math.max(0, 1 - near / 500));
    }
    if (events & EVENT_OVER) endGame();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const actions = handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      // One-shot pulses (swing, build, use) fire on the first catch-up step only;
      // later steps in the same frame get none, so one keypress never builds twice.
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

  document.getElementById('btn-start').addEventListener('click', () => { audio.unlock(); startGame(); });
  document.getElementById('btn-resume').addEventListener('click', () => {
    screen = SCREEN_PLAY;
    showOverlay(null);
    announce('Playing.');
  });
  document.getElementById('btn-again').addEventListener('click', () => { audio.unlock(); startGame(); });
  document.getElementById('btn-mute').addEventListener('click', (event) => {
    audio.unlock();
    audio.setMuted(!audio.isMuted());
    event.currentTarget.textContent = audio.isMuted() ? 'Sound: Off' : 'Sound: On';
  });

  // Leaving the tab pauses a running game rather than letting wolves hunt unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      showOverlay('pause');
      announce('Paused.');
    }
  });

  showOverlay('title');
  announce('Emberwood Survival. Press Enter or click Start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
