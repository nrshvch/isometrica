# 08-only3d - 3D the only view; what only 2D needed, deleted

Phase: P10 brought forward (the owner, 2026-12-20) Model: large - a big
deletion that must leave everything kept working Branch:
claude/beautiful-pasteur-4f8cho

## Question

The owner dropped 2D on this branch: "make the 3D the default ... drop all
the stuff we don't need". Opening city-sim's URL with no parameters must
play the 3D game. What can go, so that no later step carries 2D along -
and what must stay because 3D or the next step still needs it?

## Read first

- `.claude/skills/go3d/CONSTRAINTS.md` (the last entries), `SKILL.md` §2;
  `isometrica/go3d/STATE.md`; `INVENTORY.md`; `knowledge/seam.md` (the
  kept / split / 2D table - check it against the code, files have moved
  since: steps 06 and 07's reports say what moved).
- Root, engine, isometrica, city-sim `CLAUDE.md`; `eslint.config.mjs`;
  `.github/workflows/`.

## Do

1. city-sim: 3D with no `?view`; the switch, `hold2d.js`, the 2D start,
   the 2D-only debug rows and preloading removed; `hold3d` becomes simply
   how the game holds its view. `?worker=on`, `?server=on` keep working.
2. Delete what only the 2D view needed, following imports until lint and
   the builds are clean - not by a list from memory:
   - engine: `render/`, `gl/`, `canvas2drenderer.js`, `viewport.js`,
     `resolution.js`, `spritemanager.js`, `graphics.js`, the sprite, text
     and camera components, and whatever of world/gameobject/component
     nothing kept uses. Keep `game.js` (the loop), `time.js`,
     `coroutine.js`, `stats.js`, `flags.js` only as far as something kept
     imports them; `events`, `namespace`, `reactive-property`, `three/`.
   - isometrica `src/client/`: every 2D view and its machinery (sprite
     cache, painter worker, preloader, ground chunks, lighting plug-in,
     turner, view, camera control, the 2D halves of the hubs, `view2d.js`).
     Kept halves still sitting in `client/` (audio, weather, wind,
     pathfinding, what 07 lists) move to a kept place first.
   - the lab's pages that ran the 2D client (sprites, buildings,
     demolition, replace, explosion, fire, climate, snow, cities bench's
     drawing, lighting, contract's 2D side) and `lab/bench`; keep sounds,
     music, doppler, woods if it is data only, the traffic testbed if it
     runs without the 2D client, `3d`.
   - `food-rider/` whole, its workflow, its scripts and lint rules.
   - the engine-perf bench and GPU script that drive the 2D renderer
     (`engine/perf/bench`, `gpu`, `check.mjs`, `baseline.json`, `runs`);
     keep the program's written history (`STATE.md`, `LEDGER.md`,
     `knowledge/`, `steps/`) with one line at the top of STATE saying the
     renderer it measured is gone on this branch.
   - isometrica's `tools/world/*` that fingerprint the 2D picture; keep
     `page.mjs` if the 3D tools use it.
3. **Keep**, even though 2D used them: all of `src/core`, `citygen`,
   `terragen`, `data/`, `src/view/`, `src/view3d/`, sound; and
   `src/shared/gen/` whole - the generators' box models (`isobox.js`
   boxes, cuts, materials; houses, shops, roads, vehicles...) are what the
   next step converts to 3D models. Their painting-to-sprite tools
   (`tools/gen*`, `packsprites`, manifests) go only if nothing kept needs
   their output; if city-sim's catalogue still shows painted pictures
   anywhere, switch it to `thumbnail()` and then delete.
4. Tests and CI: remove the 2D legs (`test:contract --view=2d`, perf
   scripts); `checks.yml` and the deploy workflows still pass in shape;
   every remaining root script works. `test:play3d` runs against the plain
   URL.
5. Docs in the same change: every `CLAUDE.md` (root, engine, isometrica,
   city-sim, shared), the skills that described deleted things (engine's
   `rendering`, isometrica's `rendering`, `generators`, `lab`; the root
   `engine-perf` skill gets a paused-and-why line, not a rewrite), READMEs
   where the layout changed, `isometrica/docs/view.md`, `go3d/ROADMAP.md`,
   `VERIFY.md`, `INVENTORY.md` (verdicts carried out), lint rules.
6. Report the sizes: lines and KB deleted by package, the game's bundle
   before and after.

## Done means

- A production build of city-sim served and opened at `/` with no
  parameters plays the 3D game: `test:play3d` passes against it; a
  screenshot of it in the report's folder.
- `npm install`, `npm run lint`, `format:check`, `npm test`, `bench`,
  `test:3d`, `test:contract`, `test:play3d`, `test:core`, `test:cities`,
  `test:traffic`, `test:shares`, `npm run build`, `build:lab` pass.
- `git grep` finds no import of a deleted module, and no doc that tells a
  reader to use one.

## Don't

- Delete history files of the programs, anything under `isometrica/go3d`,
  `isometrica/terrain`, `sound-design`, `multiplayer`, or the generators.
- Change a rule of the world or how the traffic drives.
- Commit, push, fetch or merge.

## Report

`isometrica/go3d/steps/08-only3d/REPORT.md`, under 60 lines, kept current
from the start: result, what was deleted (by package, with sizes), what
was kept against expectation and why, what moved, evidence, surprises,
follow-ups. If you run short: the default switch and city-sim first, then
deletions package by package, each left building; say what is left.
