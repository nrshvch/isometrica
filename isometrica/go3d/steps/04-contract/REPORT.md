# 04-contract - report

`docs/view.md`; `src/view/`, `client/view2d.js`, `shared/tileray`, tests.

## The contract in ten lines

1. Units: tiles x, y (tile i spans i..i+1), heights in steps, degrees, CSS px.
2. `attach(el)`, `detach()`, `progress() 0..1`, `kind`.
3. `getCamera(out) {x, y, h, yaw, tilt, scale}`, `setCamera` to `caps()`.
4. `toScreen(x, y, h, out)`; `ray(sx, sy, out)`: the view owns the ray.
5. Kept `pick(view, core.terrain, sx, sy)`: shared/tileray over `tileCorners`.
6. `highlight(tiles, style) -> token` (per tile or `outline`), `unhighlight`.
7. `setInput({click, drag, ..., camera})`: plain functions, no emitter.
8. Kept `Feed(core)`: changed tiles as Int32/Uint8 rows read once a frame.
9. `footprint(out)`: the tile box to stream; levels of detail the view's.
10. `thumbnail(code) -> url`; `probe(tile)` flags, for tests only.

## The ten questions

1. Pick: the view gives the ray, kept code casts it; one answer for both.
2. Camera in tiles/steps + yaw, tilt, scale; tileSize leaves the contract.
3. `turns` dropped (2D = yaws 45+90k, tilt 30); top = tilt 90; 3D caps 70.
4. Rows per tile (`Feed`), folded into chunks by each view (its chunk size).
5. tick/advance/update/cityNew/rename stay on the emitter (all <= 1/s).
6. Same token API (`highlight`); AreaSelector's kept half to src/view in P2.
7. Thumbnails: offscreen render, cached; ready = the footprint meshed.
8. The view hands a tile box (3D: frustum to the fog); rings stay kept.
9. tileSize, tileZStep, chunkSize stay inside 2D.
10. Views pull the records' typed arrays a frame; kept halves move P5/P6.

## Evidence

- `test:contract` (in CI): 48 ok, 24.9 s: camera read back, target
  mid-screen; every tile's middle picks itself or a nearer tile on its ray
  (flat, slope, cliff, edge, 5 sides); highlights; a build fed and shown.
- 2D's sprite pick vs kept: flat 100% (asserted); yaw 45 slope 154/176,
  cliff 111/132, edge 0/22; yaw 135 slope 175/176: 2D gives the tile behind
  a nearer cliff, likely its draw order (unchecked on a picture).
- tileray: 9 tests, 0.13 ms a pick. Docs: ROADMAP P1-P2 (P2 gate now the
  kept pick on view3d), VERIFY, SKILL §2 §7, CLAUDE.mds, lab skill, eslint.
- `npm run perf`: 33 scenes, counts and hashes equal. `perf:check`: all ok
  but world:compare FAIL against its merge-base-with-main baseline (pre
  Terragen: every quad differs). Instead: HEAD's city-sim build (worktree)
  and this tree's byte-identical (52 files); fingerprints IDENTICAL.
- lint, format:check, test, test:3d/core/cities/traffic/shares, build: ok.

## 05-switch in city-sim

session.js:342-356,411 (attach), :372 (prepare 2D only); Hud.jsx:11,13,
40-55, 117-118, 159, 167, 170-172, 180, 185-187 (camera reads and
listeners), :279 (zoom), :357-363, :791 (top); WorldMap.jsx:489-493,
944-952; Splash.jsx:40,49; Preview.jsx:8,18-24; DebugPanel.jsx:255, 288,
650-653 (2D only). terrainman.js, cityborder.js: P2, with the selectors.

## For the owner

- 3D's "view from above" would be its highest tilt (70), not a map: OK?
- Found, not fixed (2D frozen): 2D's screen matrix has no depth row, so
  `areaselector.js` outlineAt's "the one in front" is the first it finds.
