# 05-switch - report

## Result

Yes. `?view=3d` starts city-sim without the 2D client: the UI is up, the
world's clock runs, Terragen's ground of the start is drawn in chunks of 48
(flat colours by type, closed by fog), the camera pans, turns, zooms and
tilts by mouse and touch, a click picks the right tile. Without it the game
is unchanged (fingerprint IDENTICAL, perf hashes equal, same HUD behaviour).

## Files

- `isometrica/src/view3d/`: `view3d.js` (the contract on one Stage + Orbit,
  own rAF loop, renders only on camera/Feed/chunk/mark change), `ground.js`
  (chunk table: one byte a chunk, wanted list in typed arrays, nearest
  first, <=6 meshes or 12 ms a frame, re-mesh from Feed GROUND rows + the
  neighbour across an edge), `marks.js`, `input.js` (gestures).
- city-sim: `ui/session.js` (picks the view, `getView`/`getHold`/`onCamera`,
  each view and its client dynamically imported), `ui/hold2d.js` (2D's
  zoom steps/label, top view, splash painting, home: moved verbatim),
  `ui/hold3d.js` (the 3D start + the same for 3D), Hud/WorldMap/Splash/
  Preview through `getView`/`getHold`, bridge/session guards for the 2D
  tools; `tools/play3d.mjs` (`npm run test:play3d`, in CI).
- `lab/contract/main.js` + `tools/go3d/contract.mjs` (3d: bench's 2D client
  drawn out of sight; "build: the view shows it" a note on 3D until P4).
- Docs: `docs/view.md`, root/isometrica/city-sim CLAUDE.md, ui skill,
  ROADMAP P1 (marked built, the gate the orchestrator's), VERIFY L6, CI.

## Evidence

- `test:contract --view=3d` all passed (7 s): camera read back, mid-screen,
  every yaw, scale and tilt caps, picks from 5 sides on flat/slope/cliff/
  edge (0 wrong), highlights; `--view=2d` all passed (47-57 s).
- `test:play3d` all passed (~50 s): town + camera over it, clock 2000 ms in
  2 s, golden 0.000% (`goldens/play3d-ground.png`), 3/3 clicks the tile,
  pan 158 tiles (93 chunks meshed, 8 let go), 420° turn, tilt 30/90 and
  zoom 4.58..54.95 px/tile by mouse, pinch x2, twist -45°, two-finger
  tilt, one-finger pan; fog check (below); no console errors.
- 2D: fingerprint of this build vs HEAD's build before the change (same
  tree, built and taken at the start): IDENTICAL, 4 views. `npm run perf`:
  33/33 "counts and hashes equal". Built games played side by side
  (Playwright, seeded): zoom label 3x->4x->3x, top on/off, camera position
  identical; catalogue reaches 72 pictures in both (timing differs).
- lint, format:check, npm test, test:3d, test:core, cities, traffic,
  shares, `npm run build`: pass. servertest: see Surprises.

## Fog (the owner's addition)

Radial fog from the eye in the sky's colour: clear to 1.25 orbit distances,
opaque at 2.6 (far plane x1.02 past it); only chunks within 2.6 d of the eye
(along the ground) and in the frustum are asked for, so nothing loaded ends
inside the visible, unfogged range at any tilt or height. At the lowest tilt
(30) on the highest ground within 160 tiles of the start (h 42), 4 yaws, both
zoom caps: the top row is sky, the bottom row ground. One sees 312 tiles at
the furthest zoom (d 120): 36-38 chunks, 34-35 calls, 157-161k triangles
(ground only, 640x400); 26 tiles, 1-4 chunks, at the nearest.

## Bundles (JS fetched, workers excluded, vite build)

- Initial entry: 1,043 KB -> 659 KB (Hud no longer pulls client modules).
- Default (2D) game: 1,379 KB -> 1,387 KB. `?view=3d`: 1,496 KB, of which
  `hold3d` chunk 550 KB (three + view3d); no vkaria/carman/clearworks/
  view2d. The 2D engine is still in the entry (Hud/DebugPanel import
  `engine` for Stats, DebugPanel `client/engineflags`): avoidable later.

## Left out of the 3D start

Sound, cars and responders, buildings/roads drawn, the 2D tools (build,
road, terrain, inspect: buttons are no-ops), city labels and floating
income, the camera where it was left (saves' view), pace/debug rows.

## Surprises / contract

- Bug caught before it shipped: assigning to an ES module namespace broke
  the 2D start in the production build only (dev was fine) - fixed.
- `progress()` read 1 right after a move (old wanted set): now under 1
  until the new camera's chunks are asked for (view.md says so).
- `setInput` has one camera callback: the game fans it out (`onCamera`).
- The contract leaves zoom steps, top view and painting progress per view,
  so city-sim needed a per-view "hold"; contract code itself unchanged.
- Kept `client/host.js` lives in `client/`: view3d may not import it, so
  the 3D start is in city-sim; host should move out before the cutover.
- Hud/WorldMap camera tile on 2D now from `getCamera` (x - 0.5): equal up
  to float rounding.

## For the owner

- The ground reads pale and low-contrast (flat colours, one sun): fine
  for P1? The look is P3's.
