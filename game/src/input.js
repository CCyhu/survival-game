// Emberwood Survival — unified input manager. One clear job: keys and mouse.
// Raw events become semantic actions; game keys never scroll the page.
export const KEYMAP = {
  KeyA: 'left', ArrowLeft: 'left',
  KeyD: 'right', ArrowRight: 'right',
  KeyE: 'gather',
  Space: 'swing',
  KeyB: 'fire', KeyQ: 'wall', KeyR: 'trap', KeyT: 'torch',
  KeyC: 'roast', KeyK: 'cook', KeyU: 'axe2', KeyS: 'shelter',
  KeyF: 'bandage', KeyV: 'spear', KeyH: 'herb',
  KeyP: 'pause', Escape: 'pause',
  KeyM: 'mute', Enter: 'start',
};

export class InputManager {
  constructor() {
    this.held = new Set();
    this.pressed = new Set();
    this.mouse = { x: 0, y: 0, clicked: false, clickX: 0, clickY: 0 };
    this._onKeyDown = (e) => {
      const action = KEYMAP[e.code];
      if (action) {
        e.preventDefault();
        if (!e.repeat) this.pressed.add(action);
        this.held.add(action);
      }
    };
    this._onKeyUp = (e) => {
      const action = KEYMAP[e.code];
      if (action) this.held.delete(action);
    };
    this._onMouseMove = (e) => {
      const r = e.target.getBoundingClientRect ? e.target.getBoundingClientRect() : { left: 0, top: 0 };
      this.mouse.x = e.clientX - r.left;
      this.mouse.y = e.clientY - r.top;
    };
    this._onClick = (e) => {
      this.mouse.clicked = true;
      this.mouse.clickX = e.clientX;
      this.mouse.clickY = e.clientY;
    };
    this._onBlur = () => { this.held.clear(); };
  }

  attach(canvas) {
    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    window.addEventListener('blur', this._onBlur);
    canvas.addEventListener('mousemove', this._onMouseMove);
    canvas.addEventListener('click', this._onClick);
  }

  isHeld(action) { return this.held.has(action); }
  wasPressed(action) { return this.pressed.has(action); }
  // Call once per frame, after the update, so "pressed" lasts exactly one frame.
  endFrame() {
    this.pressed.clear();
    this.mouse.clicked = false;
  }
}
