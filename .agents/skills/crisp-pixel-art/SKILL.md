---
name: crisp-pixel-art
description: >-
  Rules and techniques for crisp, readable code-generated pixel art on an HTML5 canvas
  (integer scaling, no smoothing, outlines, palette ramps, procedural sprite masks, animation frames).
  Use this skill when drawing or redesigning characters, creatures, props, tiles, icons or HUD art.
---

# Crisp pixel art on canvas

## Never blurry
- After EVERY canvas resize: `ctx.imageSmoothingEnabled = false` (resizing resets context state).
- CSS `image-rendering: pixelated` on the canvas; backing store = CSS size × devicePixelRatio, rounded.
- Integer camera zoom (this game: 2×). All `drawImage`/`fillRect` coordinates `Math.round`ed AFTER camera
  transform; never scale sprites by fractional factors; screen shake offsets are integers.
- Bake sprites once to offscreen canvases (already done in `pixelart.js`); never redraw matrices per frame.
- Text: pixel-style fonts drawn at integer sizes, with a 1–2 px dark outline/shadow so it survives the judge's thumbnail.

## Readable at thumbnail size (the judge sees a shrunken composite)
- 1-cell dark (not pure black) outline around every character/creature/prop silhouette.
- Each sprite uses a 3–4 step colour ramp per material (shadow, base, light, highlight) with a single
  light direction (top-left). Hue-shift ramps (shadows cooler, highlights warmer) instead of only darkening.
- Strong value contrast between characters and ground; threats get a unique accent (red/amber glowing eyes).
- Distinct silhouettes per creature type; size communicates danger.
- Animation: at least idle(2) / walk(2–4) / action / hurt frames; squash & stretch by swapping frames or
  1-px offsets, never by non-integer scaling.

## Procedural sprite ideas (pixel-sprite-generator, MIT, github.com/zfedoran/pixel-sprite-generator)
- Define a mask grid with cell kinds: -1 always border, 0 empty, 1 random body/empty, 2 random body/border.
- Mirror horizontally for symmetric creatures, randomise with a SEEDED rng (`rng.js`) so output is deterministic,
  then auto-outline: any empty cell adjacent to a body cell becomes the outline colour; shade by row (top light,
  bottom dark). Good for variety in bushes, rocks, mushrooms, ground decals, particles.

## Verify
Take screenshots (see makefun-contest-check skill) and inspect them zoomed: no soft edges, no half-pixel seams,
characters read clearly at 25% size.
