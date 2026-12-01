// Pure easing & interpolation curves for juicy UI pops, banner slides, lerped HUD bars and smooth transitions.
export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function easeOutQuad(t) {
  const x = clamp(t, 0, 1);
  return 1 - (1 - x) * (1 - x);
}

export function easeInQuad(t) {
  const x = clamp(t, 0, 1);
  return x * x;
}

export function easeOutCubic(t) {
  const x = clamp(t, 0, 1);
  return 1 - (1 - x) * (1 - x) * (1 - x);
}

export function easeInOutSine(t) {
  const x = clamp(t, 0, 1);
  return -(Math.cos(Math.PI * x) - 1) * 0.5;
}

// Overshoot bounce for slot pops, craft highlights, damage numbers and toast entrances.
export function easeOutBack(t) {
  const x = clamp(t, 0, 1);
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}
