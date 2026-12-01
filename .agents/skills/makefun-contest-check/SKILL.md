---
name: makefun-contest-check
description: >-
  Hard-rule checklist and verification script for the make.fun "best-survival-game" contest entry.
  Use this skill before finishing ANY change to this repository, and whenever screenshots,
  main.ts, vendor/, LICENSE, network access or browser APIs are involved.
---

# make.fun contest hard-rule check

Any violation = entry invalid (0 points). Judge = pairwise AI comparison of a 4-screenshot composite
(cover = first file by name) + a source outline (file paths, sizes, first declarations).

## Hard rules
1. Pure static files under `game/`; `game/index.html` playable in desktop Chrome; **zero network requests**
   (all scripts/images/audio/fonts are files in `game/` or `data:` URIs). No CDN, no fonts.googleapis, no fetch to http(s).
2. Forbidden: `eval`, `new Function`, string `setTimeout`, service workers, cookies (`document.cookie`), wallets, redirects.
3. `game/` ≤ 993 files, ≤ 48 MiB; `game/index.html` ≤ 1 MiB. No scratch/preview files left in `game/`.
4. Do NOT modify `vendor/makefun-game.ts`, `LICENSE`, `main.ts`, `serve.ts`, `shots.json`.
5. `node main.ts` run twice must produce byte-identical output (game/ must not contain anything generated at build time).
6. Screenshots: 3–4 files in `screenshots/`, PNG/JPEG, each ≤ 256 KiB (aim ≤ 250000 bytes), long side ≤ 1280, short side ≥ 480,
   real renders of the game's own `?shot=<id>&seed=1` scenes (start, play, night, end). Every shot must show: hero in a
   day/night world, health + hunger readouts, small inventory, gathered items, built structures, an on-screen threat.
7. No console errors / uncaught exceptions on any shot scene or during normal play.

## Verify (run all, fix until clean)
1. Re-shoot screenshots (starts its own server, headless Chrome, prints non-local requests + console errors):
   `bash /workspace/agyup/tools/shoot.sh /workspace/agyup/survival-game-v6.0 8097`
   Then LOOK at each `screenshots/*.jpg` image yourself.
2. Static rule check: `bash .agents/skills/makefun-contest-check/scripts/check.sh` (from repo root). Must print `ALL CHECKS PASSED`.
3. Optional play smoke test (keyboard-driven, prints exceptions): run `node serve.ts --port 8098 &` then
   `node /workspace/agyup/tools/cdp-play.mjs 8098`, then kill the server.
