// One input manager for every device the game listens to. Raw events (keydown, keyup,
// pointerdown, blur) become semantic actions here and nowhere else: held keys steer
// and gather, one-shot presses queue as bit flags and are taken once by the loop, so a
// press between two frames is never lost and never counted twice. Clicking the canvas
// sets a walk target; clicking an inventory slot selects it (the renderer owns the slot
// geometry, so the click is reported in logical field coordinates and the loop decides
// what it hit).
import { FIELD } from './config.js';

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_SWING = 4;
export const ACTION_USE = 8;
export const ACTION_BUILD_FIRE = 16;
export const ACTION_BUILD_WALL = 32;
export const ACTION_CRAFT_TORCH = 64;

/**
 * The whole keymap in one table: physical code -> what it means. Held actions steer
 * for as long as the key is down; pulse actions fire once per press (key repeat is
 * ignored, so holding Space never queues a dozen swings).
 */
const KEYMAP = [
  { codes: ['ArrowLeft', 'KeyA'], kind: 'left' },
  { codes: ['ArrowRight', 'KeyD'], kind: 'right' },
  { codes: ['KeyE'], kind: 'gather' },
  { codes: ['Enter'], kind: 'pulse', action: ACTION_CONFIRM | ACTION_USE },
  { codes: ['Space'], kind: 'pulse', action: ACTION_SWING },
  { codes: ['KeyP', 'Escape'], kind: 'pulse', action: ACTION_PAUSE },
  { codes: ['KeyB'], kind: 'pulse', action: ACTION_BUILD_FIRE },
  { codes: ['KeyQ'], kind: 'pulse', action: ACTION_BUILD_WALL },
  { codes: ['KeyT'], kind: 'pulse', action: ACTION_CRAFT_TORCH },
  { codes: ['Digit1', 'Digit2', 'Digit3', 'Digit4'], kind: 'select' },
];

const CODE_TO_KEY = new Map();
for (const key of KEYMAP) {
  for (const code of key.codes) CODE_TO_KEY.set(code, key);
}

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
    const key = CODE_TO_KEY.get(event.code);
    if (!key) return;
    if (key.kind === 'left') left = true;
    else if (key.kind === 'right') right = true;
    else if (key.kind === 'gather') gather = true;
    else if (key.kind === 'pulse') {
      if (!event.repeat) actions |= key.action;
    } else if (key.kind === 'select') {
      select = Number(event.code.slice(-1)) - 1;
    }
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    const key = CODE_TO_KEY.get(event.code);
    if (!key) return;
    if (key.kind === 'left') left = false;
    else if (key.kind === 'right') right = false;
    else if (key.kind === 'gather') gather = false;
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
