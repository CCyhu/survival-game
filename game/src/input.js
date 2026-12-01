// Unified input manager for keyboard and mouse.
// Converts raw DOM events (keydown, keyup, pointerdown, blur) into semantic game
// actions: held keys steer and gather; pulse actions queue as bit flags and are
// consumed once per step so presses between frames are never lost or doubled.

import { FIELD } from './config.js';

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_SWING = 4;
export const ACTION_USE = 8;
export const ACTION_BUILD_FIRE = 16;
export const ACTION_BUILD_WALL = 32;
export const ACTION_BUILD_TRAP = 64;
export const ACTION_CRAFT_TORCH = 128;
export const ACTION_COOK_MEAT = 256;
export const ACTION_UPGRADE_AXE = 512;

const KEYMAP = [
  { codes: ['ArrowLeft', 'KeyA'], kind: 'left' },
  { codes: ['ArrowRight', 'KeyD'], kind: 'right' },
  { codes: ['KeyE'], kind: 'gather' },
  { codes: ['Enter'], kind: 'pulse', action: ACTION_CONFIRM | ACTION_USE },
  { codes: ['Space'], kind: 'pulse', action: ACTION_SWING },
  { codes: ['KeyP', 'Escape'], kind: 'pulse', action: ACTION_PAUSE },
  { codes: ['KeyB'], kind: 'pulse', action: ACTION_BUILD_FIRE },
  { codes: ['KeyQ'], kind: 'pulse', action: ACTION_BUILD_WALL },
  { codes: ['KeyR'], kind: 'pulse', action: ACTION_BUILD_TRAP },
  { codes: ['KeyT'], kind: 'pulse', action: ACTION_CRAFT_TORCH },
  { codes: ['KeyC'], kind: 'pulse', action: ACTION_COOK_MEAT },
  { codes: ['KeyU'], kind: 'pulse', action: ACTION_UPGRADE_AXE },
  { codes: ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5'], kind: 'select' },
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
    return {
      x: (event.clientX - rect.left - ox) / scale,
      y: (event.clientY - rect.top - oy) / scale,
      button: event.button,
    };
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

  window.addEventListener('blur', () => {
    left = false;
    right = false;
    gather = false;
  });

  canvas.addEventListener('pointerdown', (event) => {
    const pt = logicalPoint(event);
    if (event.button === 2) {
      actions |= ACTION_SWING;
      click = pt;
    } else {
      click = pt;
      actions |= ACTION_CONFIRM;
    }
  });

  canvas.addEventListener('contextmenu', (event) => {
    event.preventDefault();
  });

  return {
    direction() {
      return (right ? 1 : 0) - (left ? 1 : 0);
    },
    gatherHeld() {
      return gather;
    },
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
    takeClick() {
      const taken = click;
      click = null;
      return taken;
    },
  };
}
