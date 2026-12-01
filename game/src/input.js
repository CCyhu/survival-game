// Keyboard and pointer input. Held keys give a steering direction and hold-to-gather;
// one-shot presses (swing, use, build, craft, select, pause, confirm) are queued as bit
// flags and taken once by the loop, so a press between two frames is never lost and never
// counted twice. Clicking the canvas sets a walk target; clicking an inventory slot
// selects it (the renderer owns the slot geometry, so the click is reported in logical
// field coordinates and the loop decides what it hit).
import { FIELD } from './config.js';

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_SWING = 4;
export const ACTION_USE = 8;
export const ACTION_BUILD_FIRE = 16;
export const ACTION_BUILD_WALL = 32;
export const ACTION_CRAFT_TORCH = 64;

const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const GATHER = new Set(['KeyE']);
const CONFIRM = new Set(['Enter']);
const SWING = new Set(['Space']);
const PAUSE = new Set(['KeyP', 'Escape']);
const BUILD_FIRE = new Set(['KeyB']);
const BUILD_WALL = new Set(['KeyQ']);
const CRAFT = new Set(['KeyT']);
const SELECT = new Set(['Digit1', 'Digit2', 'Digit3', 'Digit4']);

export function createInput(canvas) {
  let left = false;
  let right = false;
  let gather = false;
  let actions = 0;
  let select = null;
  let click = null;

  function logicalPoint(event) {
    const rect = canvas.getBoundingClientRect();
    const scale = Math.min(rect.width / FIELD.width, rect.height / FIELD.height);
    const ox = (rect.width - FIELD.width * scale) / 2;
    const oy = (rect.height - FIELD.height * scale) / 2;
    return { x: (event.clientX - rect.left - ox) / scale, y: (event.clientY - rect.top - oy) / scale };
  }

  window.addEventListener('keydown', (event) => {
    if (LEFT.has(event.code)) left = true;
    else if (RIGHT.has(event.code)) right = true;
    else if (GATHER.has(event.code)) gather = true;
    else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM | ACTION_USE;
    } else if (SWING.has(event.code)) {
      if (!event.repeat) actions |= ACTION_SWING;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (BUILD_FIRE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_BUILD_FIRE;
    } else if (BUILD_WALL.has(event.code)) {
      if (!event.repeat) actions |= ACTION_BUILD_WALL;
    } else if (CRAFT.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CRAFT_TORCH;
    } else if (SELECT.has(event.code)) {
      select = Number(event.code.slice(-1)) - 1;
    } else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (LEFT.has(event.code)) left = false;
    else if (RIGHT.has(event.code)) right = false;
    else if (GATHER.has(event.code)) gather = false;
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    left = false;
    right = false;
    gather = false;
  });
  canvas.addEventListener('pointerdown', (event) => {
    click = logicalPoint(event);
    actions |= ACTION_CONFIRM;
  });

  return {
    /** -1 for left, 1 for right, 0 for neither or both. */
    direction() {
      return (right ? 1 : 0) - (left ? 1 : 0);
    },
    gatherHeld() {
      return gather;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    takeSelect() {
      const taken = select;
      select = null;
      return taken;
    },
    /** The last canvas click in logical field coordinates, taken once. */
    takeClick() {
      const taken = click;
      click = null;
      return taken;
    },
  };
}
