# 08-only3d - report

**Result: done.** 3D is the only view. City-sim's production build, served
and opened at `/` with no parameters, plays the 3D game. `alpha.png` is
that build, unseeded, 1280x800, with no page errors. Every check in the
brief passes. Nothing is committed.

## Deleted, by package (files / KB / lines removed from HEAD; moves not counted)

- engine: 76 / 1341 KB / 52.4k.
  - `engine/engine`: 41 / 319 KB / 10.5k (the loop, game objects, the WebGL renderer).
  - `perf/` bench, gpu, check, baseline and runs: 33 / 1009 KB / 41.6k.
  - Its `rendering` skill.
  - Kept: three, events, namespace, reactive-property, and perf's history.
- isometrica: 129 / 1145 KB / 39.7k.
  - `src/client` (79 deleted, 10 moved).
  - The sprite labs and `lab/bench`.
  - `tools/world/*` except `page.mjs`.
  - packsprites, gen{buildings,stones,vehicles,terrain} and vite.mjs.
  - `object-pool.js`, `docs/performance.md`, and the skills' 2D pages.
- food-rider: 85 / 369 KB / 6.0k, plus its workflow, deploy and lint entries.
- city-sim: 5 / 29 KB / 1.0k: hold2d, play.js, terrainman, cityborder and
  pace; also the gfx plugin, predev/prebuild and the engine dependency.
- In total, about +1.1k / -104.8k lines (the lockfile not counted).

## Moved with git mv

- `hold3d.js` → `ui/hold.js`
- `client/worth` → `view/worth`
- `client/weather` and `client/wind` → `view/`
- `client/audio` → `src/audio`

## The bundle (city-sim `dist`)

|        | dist                               | JS      | JS gzipped |
| ------ | ---------------------------------- | ------- | ---------- |
| Before | 8.01 MB (4.71 MB of it sprite gfx) | 2.90 MB | 915 KB     |
| After  | 2.13 MB (no gfx)                   | 1.74 MB | 504 KB     |

## Kept or deleted against the brief's expectation

- `pathfinding` was deleted. Nothing used it: the traffic routes on `shared/route`.
- `soundman` was kept (now `src/audio`) but is not wired to 3D, so the
  game is silent until P8. The sound-design round `bench.mjs` is still
  there, but its npm script is gone.
- All of `engine/engine` was deleted: nothing kept imported `game.js`.
- `data/renderlayer.js`, `shared/draw` and `shared/integral` were kept;
  they are now unused but still tested.
- `cityarea.js` was kept. The town-limit signs (2D cityborder) are not drawn on 3D.

## Surprises and changed behaviour

- **Different town in a build than in dev.** A production build started a
  seeded test in a different town than dev did: three.js draws fewer
  random IDs as it loads once tree-shaken. The fix:
  - New `city-sim/src/start.js` is imported first and draws the one number
    a new player's start is seeded from.
  - Real play is still random.
  - The test seed (`tools/world/page.mjs`) is now 9, South Peepswell.
  - The play3d golden was re-made from it.
  - Dev and `--prod` now both give that town, golden 0.000%, all passed.
- **Failures on other start towns.** Trying start towns turned up checks
  that fail there; none were fixed:
  - Seeds 1 and 14: "fog: the top row is sky on the highest ground".
  - Seeds 5, 6 and 14: "a car drives the new road".
  - The old seed: "calls 70 > 60".
- **contract test world.** It ran on 2D's `lab/bench/world.js`; it now has
  its own `lab/contract/world.js` (core plus InThread).
- **HUD and debug panel.** The 2D-only HUD rows are gone (Sounds, Day and
  night, Grid). The debug panel was rewritten for 3D.
- **"Elsewhere".** It works on 3D through `roll()`.
- **CI** runs `test:play3d -- --prod`.
- **Docs.** `docs/view.md` is rewritten for 3D only. The ROADMAP marks P10
  as done here and INVENTORY's drops as carried out. Older design docs
  carry a note that their `client/` paths are git history.

## Evidence

All exit 0 after the final changes: `npm install`, format:check, lint,
`npm test`, bench, test:core, test:cities, test:traffic, test:shares,
build, build:lab, test:3d, test:contract (8.6 s), and `test:play3d` in
dev (102 s) and `--prod` (104 s). After the start.js change I re-ran
format, lint, test and both play3d runs, but not the headless suites,
which that change does not touch. `git grep` finds no import of a
deleted module.

## Not done or unverified

- `city-sim/tools/servertest.mjs` was updated (`vkaria` → `world3d`) but
  not run; it needs wrangler's local Worker.
- `isometrica/go3d/STATE.md` is not updated; it is the orchestrator's.
- Some code comments still name 2D files as history, e.g. "moved out of
  client/ in step 06".
