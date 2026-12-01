# Credits & Open-Source Attributions

Emberwood Survival v6.1 is an original HTML5 Canvas survival game built with zero external runtime dependencies and zero network requests. It incorporates one MIT-licensed micro-synth library and adapts concepts from several open-source game development projects and talks:

## Embedded Open-Source Code
- **ZzFX v1.4.0** by Frank Force — [https://github.com/KilledByAPixel/ZzFX](https://github.com/KilledByAPixel/ZzFX)
  - License: **MIT License** (copyright & license header preserved intact in `game/src/zzfx.js`)
  - Usage: Procedural WebAudio sound-effect synthesis (`game/src/zzfx.js`, adapted for lazy shared `AudioContext` binding and master-bus routing in `game/src/audio.js`).

## Open-Source Concept References (Re-implemented from Scratch)
- **skinview3d** by bs-community — [https://github.com/bs-community/skinview3d](https://github.com/bs-community/skinview3d) (MIT License)
  - Ideas adapted: Blocky cubic character part layout (square head, rectangular torso, articulated arm/leg blocks, clear pixel skin zones) and pseudo-3D top/front/side face shading concepts (ideas only, zero copied code or textures).
- **LittleJS** by Frank Force — [https://github.com/KilledByAPixel/LittleJS](https://github.com/KilledByAPixel/LittleJS) (MIT License)
  - Ideas adapted: Fixed-timestep game loop tuning, pooled additive/normal particle emitters, camera shake patterns.
- **kontra** by Steven Lambert — [https://github.com/straker/kontra](https://github.com/straker/kontra) (MIT License)
  - Ideas adapted: Pre-allocated object pools, clean single-responsibility scene/UI easing structure.
- **pixel-sprite-generator** by zfedoran — [https://github.com/zfedoran/pixel-sprite-generator](https://github.com/zfedoran/pixel-sprite-generator) (MIT License)
  - Ideas adapted: Seeded symmetric procedural sprite mask generation with automatic shading & 1-cell outlines (`generateProceduralMask` in `game/src/pixelart.js`).
- **GDC Talks (Design Concepts Only)**:
  - *"Juice it or lose it"* (Martin Jonasson & Petri Purho, GDC Europe 2012) — hit-stop, anticipation telegraphs, eased UI pops, pickup feedback.
  - *"Math for Game Programmers: Juicing Your Cameras with Math"* (Squirrel Eiserloh, GDC 2016) — trauma-squared deterministic camera shake (`game/src/camera.js`).
