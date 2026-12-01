// Emberwood Survival — unified input manager.
// One job: translate raw keyboard and pointer events into semantic game actions
// so simulation logic never couples to key codes or DOM coordinates directly.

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
  KeyS: 'BUILD_SHELTER',
  KeyT: 'TORCH',
  KeyC: 'ROAST',
  KeyK: 'COOK_SHROOM',
  KeyF: 'BANDAGE',
  KeyH: 'USE_HERB',
  KeyV: 'CRAFT_SPEAR',
  KeyU: 'AXE2',
  Enter: 'USE',
  Digit1: 'SLOT_1',
  Digit2: 'SLOT_2',
  Digit3: 'SLOT_3',
  Digit4: 'SLOT_4',
  Digit5: 'SLOT_5',
  Digit6: 'SLOT_6',
  Digit7: 'SLOT_7',
  KeyP: 'PAUSE',
  Escape: 'PAUSE',
  KeyM: 'MUTE',
};

const GAME_KEYS = new Set(Object.keys(KEYMAP));

export class InputManager {
  constructor(canvas) {
    this.canvas = canvas;
    this.held = new Set();
    this.pressed = new Set();
    this.walkTarget = null;
    this.click = null; // { x, y, worldX? } in canvas logical CSS pixels (1280x720)
    this.onFirstGesture = null;
    this._gestureSeen = false;

    window.addEventListener('keydown', (e) => {
      const target = e.target;
      const inControl = target instanceof HTMLElement
        && Boolean(target.closest('button, a, input, select, textarea'));
      // Allow native keyboard activation on focused overlay buttons (Space/Enter).
      if (GAME_KEYS.has(e.code) && !(inControl && (e.code === 'Space' || e.code === 'Enter'))) {
        e.preventDefault();
      }
      if (e.repeat) return;
      if (inControl && (e.code === 'Space' || e.code === 'Enter')) return;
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
      // Map pointer coordinates into the logical 1280x720 canvas space even when scaled.
      const scaleX = rect.width > 0 ? 1280 / rect.width : 1;
      const scaleY = rect.height > 0 ? 720 / rect.height : 1;
      this.click = {
        x: (e.clientX - rect.left) * scaleX,
        y: (e.clientY - rect.top) * scaleY,
      };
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

  wasPressed(action) {
    return this.pressed.has(action);
  }

  /** Inject a semantic action (e.g. clicking a HUD crafting chip). */
  triggerAction(action) {
    this.pressed.add(action);
  }

  endStep() {
    this.pressed.clear();
    this.click = null;
  }

  axis() {
    const left = this.isHeld('MOVE_LEFT') ? 1 : 0;
    const right = this.isHeld('MOVE_RIGHT') ? 1 : 0;
    return right - left;
  }
}
