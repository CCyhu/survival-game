---
name: webaudio-sfx-zzfx
description: >-
  How to add procedural sound effects and ambient music with WebAudio and zero network requests,
  optionally using the ZzFX micro synth (MIT). Use this skill when adding, tuning or refactoring game audio.
---

# WebAudio SFX (zero network)

- All sound is synthesised at runtime: no audio files, no fetch. Create/resume the AudioContext only after the
  first user gesture (click/keydown); never throw if audio is unavailable (wrap in try/catch, no console errors).
- A master GainNode with a mute toggle (e.g. key M) and gentle compression (DynamicsCompressorNode).
- ZzFX (Frank Force, MIT, https://github.com/KilledByAPixel/ZzFX) source is bundled offline at
  [resources/ZzFX-1.4.0.js](./resources/ZzFX-1.4.0.js). If you use it, copy it into `game/src/zzfx.js`
  **keeping its MIT license header intact**, adapt it to use the game's shared AudioContext, and list it in CREDITS.md.
  ZzFX params: `zzfx(volume, randomness, frequency, attack, sustain, release, shape, shapeCurve, slide, deltaSlide,
  pitchJump, pitchJumpTime, repeatTime, noise, modulation, bitCrush, delay, sustainVolume, decay, tremolo)`.
- Good SFX set for a survival game: chop, mine, pickup (rising blip), eat, craft success (arpeggio), build thud,
  swing whoosh, hit, parry clang, wolf howl/growl, bear roar, player hurt, low-health heartbeat, campfire crackle loop,
  rain/wind noise loops, dawn chime, game-over sting, UI hover/click.
- Simple ambient music: a few sine/triangle pads with slow LFO; day = major, night = minor/lower; crossfade on phase change.
- Avoid Math.random in anything that affects screenshot scenes; audio randomness is fine.
