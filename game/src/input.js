// Emberwood Survival — unified input manager.
// One job: turn raw keyboard and pointer events into semantic game actions, so
// the world never reads a key code. Held actions stay true while the key is
// down; pressed actions fire once per keydown and are consumed each step.

// Key table: physical key -> semantic action. One action may have many keys.
const KEYMAP = {
  KeyA: 'MOVE_LEFT',
  ArrowLeft: 'MOVE_LEFT',
  KeyD: 'MOVE_RIGHT',
  ArrowRight: 'MOVE_RIGHT',
  KeyE: 'GATHER',
  Space: 'SWING',
  KeyB: 'BUILD_FIRE',
  KeyQ: 'BUILD_WALL',
  KeyR: 'BUILD_TRAP',
  KeyT: 'TORCH',
  KeyC: 'ROAST',
  KeyU: 'AXE2',
  Enter: 'USE',
  Digit1: 'SLOT_1',
  Digit2: 'SLOT_2',
  Digit3: 'SLOT_3',
  Digit4: 'SLOT_4',
  Digit5: 'SLOT_5',
  KeyP: 'PAUSE',
  Escape: 'PAUSE',
  KeyM: 'MUTE',
};

// Game keys only: prevent the browser's defaults (scrolling on Space/arrows)
// while the canvas holds focus, and nowhere else.
const GAME_KEYS = new Set(Object.keys(KEYMAP));

export class InputManager {
  constructor(canvas) {
    this.canvas = canvas;
    this.held = new Set();
    this.pressed = new Set();
    // Pointer intent the world reads: a world-x the player walks toward, or
    // null when the player steers with keys. A click also selects HUD slots.
    this.walkTarget = null;
    this.click = null; // { x, y } in canvas CSS pixels, consumed each step
    this.onFirstGesture = null; // set by main.js: unlocks the AudioContext
    this._gestureSeen = false;

    window.addEventListener('keydown', (e) => {
      if (GAME_KEYS.has(e.code)) e.preventDefault();
      if (e.repeat) return;
      const action = KEYMAP[e.code];
      if (!action) return;
      this.held.add(action);
      this.pressed.add(action);
      this._gesture();
    });
    window.addEventListener('keyup', (e) => {
      const action = KEYMAP[e.code];
      if (action) this.held.delete(action);
    });
    window.addEventListener('blur', () => {
      this.held.clear();
      this.walkTarget = null;
    });
    canvas.addEventListener('pointerdown', (e) => {
      const rect = canvas.getBoundingClientRect();
      this.click = { x: e.clientX - rect.left, y: e.clientY - rect.top };
      this._gesture();
    });
  }

  _gesture() {
    if (this._gestureSeen) return;
    this._gestureSeen = true;
    if (this.onFirstGesture) this.onFirstGesture();
  }

  isHeld(action) {
    return this.held.has(action);
  }

  // True once per keydown. Call at the end of each fixed step to clear.
  wasPressed(action) {
    return this.pressed.has(action);
  }

  endStep() {
    this.pressed.clear();
    this.click = null;
  }

  // Movement axis from keys, -1 / 0 / 1. Pointer walking overrides it.
  axis() {
    const left = this.isHeld('MOVE_LEFT') ? 1 : 0;
    const right = this.isHeld('MOVE_RIGHT') ? 1 : 0;
    return right - left;
  }
}
