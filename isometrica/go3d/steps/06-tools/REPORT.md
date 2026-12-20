# 06-tools - report

**Result: done, with stand-ins.** On `?view=3d` the player can found a city, build from the catalogue, lay roads, demolish and inspect through city-sim's own screens. 2D is unchanged. Ground shaping (Terrain) does nothing on 3D yet.

## Moved vs wrapped

- Moved to `src/view/` (`git mv` or cut out, one copy): `selection.js` (the selection model: footprints, handles, grab/choose/drag, out of `client/areaselector.js`); `host.js` + `server.worker.js` (engine Stats timing taken out, put back by a small `client/host.js` wrapper that re-exports it); `orders.js` (quotes, build/found/clear commands, error words, road flow, highlight colours, out of `client/buildman.js`). `lab/3d/standin.js` moved to `src/view3d/standin.js`.
- Wrapped: `client/areaselector.js` is now 2D picking and handle drawing over `view/selection`. `buildman.js` calls `view/orders` but keeps its own placing flow, previews and sprites. Too tangled to move, so 3D has its own `view/tools.js` over the contract that uses the same orders and selection. `client/terrainman.js` is tied to 2D and is not on 3D.
- New: `view/tools.js` (inspect, demolish, explode, fire, upgrade, replace, build and roads, found); `view3d/buildings.js` (ChunkLod chunks of 48, three levels, rebuilt from Feed rows, sites, rubble, ruins, road strips on tile corners); water surface in `view3d/ground.js`; grid shader while a tool is on; city border; `view3d/thumbnail.js` (offscreen 128px render, cached); `ChunkLod.remove` (slots reused, unit tested).

## Evidence

- 2D: `npm run perf` 33/33 counts and hashes equal. World fingerprint against a build of HEAD: IDENTICAL (4 views, 0 quads and 0 of 16000 picks differ), checked after part 1 and at the end. `test:contract --view=2d` passes.
- `test:contract --view=3d` passes. "build: the view shows it" is now a check (probe 1 → 3).
- `test:play3d` passes (24 ok): scenarios 1-3, plus 4 (Corner shop 1x1 on flat and sloped ground, its site shown), 5 (road dragged across a slope, joined to the road beside it), 6 (demolish clears it), 8 (reload 164=164; a 2D save opened on 3D 163=163).
- L4: core and view counts equal on the generated town (buildings 61, roads 103) and on a second seed (20261220). Zoomed-out bounds are now a test (calls ≤ 60, triangles ≤ 300k). Measured 42-43 calls, 169-175k triangles, all three levels in use.
- test:3d, npm test (engine-three 16 tests), bench, test:core, test:cities, test:traffic, test:shares, npm run build, lint, format:check: all pass.
- Golden `play3d-ground.png` updated with `--update`, because the town now has stand-ins.

## Still does nothing on 3D

Ground shaping (Terrain tool). Words over the city (`tools.words` is collected but not drawn). Blasts, bulldozers, fire and smoke drawn. Cars, sound, light by hour, weather (out of scope). "Elsewhere". Parts are merged per level, not instanced.

## Surprises

- The router dropped `?view=3d` on navigate, so a reload came back on 2D. Fixed in `session.js` (`kept()`; on 2D it returns "", so 2D is unchanged).
- Vite dev returns 404 for `/api/cities`. play3d filters those console errors.
- The catalogue has no 1x1 house, so the tests use "Corner shop".
- Inspecting a building replaces the bottom bar, so play3d calls `inspect(null)` first.
- The terrain colours by height (snow, rock) were already there.

## Follow-ups

1. Shape the ground on 3D: terrainman's logic into `src/view/`.
2. Draw words over the city in 3D.
3. Instanced parts and styling: P2's art gate.
4. Unit tests for `view/selection.js`.
5. `go3d/STATE.md`, multiplayer notes and engine/perf audit still say `client/host`. Left as written history.
6. The 2D tools check was partial: placing, road and demolish signatures are equal on both builds, but pulling a handle in 2D was not driven.

## Questions

- Should 3D shape the ground through `src/view/` (moving terrainman's kept half), or does that wait for the terrain program's 3D ground?
