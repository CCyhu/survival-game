---
name: canvas-game-juice
description: >-
  Game-feel ("juice") patterns for a 2D canvas action/survival game: trauma-based screen shake, hit-stop,
  knockback, easing/tweens, particle pools, UI pop/bounce, telegraphs, transitions and day/night lighting.
  Use this skill when improving combat feel, feedback, HUD motion, effects, lighting or menus.
---

# Canvas game juice

References (ideas only, re-implemented in our own code):
- LittleJS (MIT) https://github.com/KilledByAPixel/LittleJS — particle emitters (emitRate, size/colour start→end,
  fade, gravity, damping, additive blend), camera shake, fixed timestep engine.
- kontra (MIT) https://github.com/straker/kontra — object pools, scene/state structure, tweened UI.
- "Juice it or lose it" (Jonasson & Purho, GDC Europe 2012) and "Math for Game Programmers: Juicing Your Cameras
  with Math" (Squirrel Eiserloh, GDC 2016) — concepts only.

## Patterns
- **Trauma shake**: `trauma = min(1, trauma + hitAmount)`; per frame `trauma -= decay*dt`; offset =
  `maxShake * trauma² * noise(t)` (smooth noise, seeded), rounded to integer pixels. Small hits 0.15–0.25, big 0.5+.
- **Hit-stop**: freeze simulation 40–90 ms on solid hits (bigger for kills/boss), keep rendering + particles.
- **Knockback + white flash** (2–3 frames) + directional spark particles + floating outlined damage numbers.
- **Easing**: use easeOutBack for pop-ins (slots, buttons, banners), easeOutCubic for slides, easeInOutSine for idle bob.
  `easeOutBack(t)=1+2.70158*(t-1)^3+1.70158*(t-1)^2`.
- **Squash & stretch** on landing/attack/pickup via frame swaps or integer offsets (keep pixels crisp).
- **Anticipation/telegraph** before enemy attacks (pulse "!" + tint + sound) so the player can react; reward parries
  with a bigger effect (slow-mo 150 ms, ring burst, bonus popup).
- **Particles**: pre-allocated pool (no per-frame allocations), additive blend for fire/embers/magic, normal blend for
  dust/wood chips/blood; integer-snapped square pixels for the pixel look.
- **Lighting**: night = dark layer on an offscreen canvas, cut light holes with `destination-out` radial gradients
  (quantised into 3–4 hard bands for pixel style), then add warm `lighter` glow; flicker radius with seeded noise.
- **Transitions**: fade/iris wipes between title → play → game-over; banner for each new day/night with weather forecast.
- **UI feedback**: resource counters tick up, slot bump + glow when items arrive, craftable recipes pulse when affordable,
  low-health vignette heartbeat, hunger/cold warnings flash.
- **Determinism**: anything used by `?shot=` scenes must use the seeded rng and fixed timesteps so screenshots are stable.
