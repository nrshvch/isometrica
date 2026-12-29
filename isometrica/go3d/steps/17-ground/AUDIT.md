# Audit: the ground from columns to one store in three axes

At d7614e0. Paths are under `isometrica/src/` unless they start with another package. "Ran" = scripts a-h in this folder: esbuild bundles
of the real code in node (not kept), on a shared 4-core VM, so times are rough (+-30%). `solidP.js` + `solidmeshP.js` are copies of solid/solidmesh with
spans written into `fill`; with no edits the copy gives today's mesh exactly (5,200 triangles, 0 different). LAB = isometrica/lab/ground-3d on branch claude/ground-3d-prototype.
Browser suites (play3d, pan3d, contract) and the repo's unit tests were NOT run; nothing was looked at in pictures by me.

**It works in principle.** A tunnel written into the field, meshed by today's `surface` + `place`, with floor/ceiling corners per crossing:
no open edge with roofs of 14, 2 and 1 step and with a roof tapering to a mouth; floor and ceiling at their exact heights (c.js).

## A. Needs the owner's decision (one)

**A1. Tiles on their own corners cannot come out of the decided mesher alone.** A raised single corner never moves the tile's middle (tiles
split on the diagonal of nearer heights: solid.js `between`), so it crosses in the same cell as its neighbours, and a cell has one vertex.

- One corner +-1..4 on flat ground: 32 of 32 drawn wrong. All tiles with corners -1..+1: 34 of 80 wrong. Whole tiles up/down: 0 of 12 wrong (b.js).
- 120 random pulls by the game's own `planMoves` + `weather`: 15 of 987 own-cornered tiles wrong (d.js). Rare, but it is the game's corner dot.
- 16-shaping/PLAN.md, "How", says the same ("loses a single corner ... 38 scenes probed"); storing the corners does not help, the vertex is missing.
  So "only Surface Nets", "one sample a tile" and "the game as it is" do not all hold. Choices: (1) keep ledge.js as a second pass over the
  same store, for tops with own corners (picture as today); (2) field alone, and a lone pulled corner is not drawn (the core still has it: picks,
  marks and buildings would disagree with the picture). Recommended: (1), with B1. LAB README lists ledge tiles as "not tried".

## B. Must be in the plan (by importance)

**B1. ledge.js as it is makes holes over anything dug.** `Ledges.has` drops every skin triangle on its lines at ANY height
(solidmesh.js `onLedge`; ledge.js:63; solidmesh.js:133,214). Ran (h.js): a tunnel under a tile raised by hand loses its floor, ceiling and wall, 12 open edges; the
same scene without ledge is closed. Ledges must work per surface (drop only triangles of the ground's top and the walls that end on it) and
`line`/`wall` must leave out spans of air (a mouth in such a wall). Today it is hidden because tunnels are separate geometry.

**B2. The boundary rule loses a roof the owner was told holds.** "A wedge with two corners a step thick holds" is true only for a flat ceiling.
Flat top 7 over ceiling corners 6,6,7,7: middle 6.5-7 has no whole step in it. Ran: a hole in the roof (c.js "wedge roof, ceiling slopes": up = nothing).
LAB README names it "not tried"; now tried, it is lost. Rule that keeps decision 4: a layer's lower bound is rounded DOWN to a step at the tile's middle.
Ran: closed again. Of 486 two-corner wedges 225 are lost under the rule as written, 81 rounded down, all 81 with zero thickness at the middle
(e.g. the two corners across the tile's split, b and c). Those fall under "accepted", but say so: it is not only "one corner".
Also: at z = bound, `height - z` is 0 and `f > 0` means air; a ceiling's own sample must be made rock explicitly (LAB: 1e-4).
A slab a whole step thick at all corners always holds (625 of 625).

**B3. What must be stored: samples are not enough.** Per tile, per bound of an edited span: which way it faces, FOUR corner heights (whole steps),
and the middle where it is not the split's own (LAB `band` rounds a ball's middle apart from its corners: 5 numbers a surface). Plus:

- sideways offsets (quarters, x and z) per grid line and height, for steep dug walls. A line is shared by four tiles, maybe in two regions or
  shares: give it one owner (the tile whose first corner it is), as `gridPoints` has. No command of today's game makes any: reserve the format, build nothing.
- lean apart from the shape: plans, prices and building go by the ground without it (`Terrain#plain`, core/city.js `before`, surface.js `ground`).
- cell names (B6). Rock/air samples themselves are derived from the spans; store the spans, not samples.

**B4. `CRUST` is also the only guard against overlapping and broken-into hollows.** hollows.js:317 (`over[k] < ceiling[k] + CRUST`) is the one
place that stops a block dug into another (coretest.mjs:437: floor LOW+4 in a room 4..10) and ground lowered into a cave (city.js:1566).
Delete the rule and those pass; a building's cell would open to the sky under it. Replace by: at least one step left at the tile's middle, no overlap.
`STOREY = ROOM + CRUST` must become a constant 8 or `taller` (hollows.js:144) and level.js:109 change by 2 steps. All uses:

- code: core/hollows.js:13,14,317, 144 (`taller`), view/level.js:9,109; error `TOO_THIN` errorcode.js:39-41, hollows.js:318, 330 (330 is the
  sliver rule `meetsWhole`, not CRUST: keep it); core/scree.js:63 (no lean over a cave, retried by that check); city.js:1364,1367,1566
- text: view/shaping.js:18 "too little rock left" (view/orders.js has no text for it)
- tests: core/hollows.test.js:4,108,119,123-132,143; tools/coretest.mjs:437,452
- docs: docs/view.md:448 (Floors), go3d/steps/15-floors/PLAN.md:26-30, isometrica/CLAUDE.md:22,90-92, buildings skill core.md, going-up.md:196

**B5. `place` / `skin` / `carve` know only tops.** `skin` gives every crossing of a column the top's corners: needs the crossing's own.
`beds` is one bed a column and `stands(x, y)` asks only the ground's cell (solidmesh.js:194): a road or house in a tunnel would not hold its walls,
and one on top would hold the tunnel's. Must be per cell. `browOf`, `lowest`, `undercut` read "the last crossing is the top" and up/down: a wall
that ends at a ceiling is neither brow nor foot. `walled` must be true for a chunk with any span (today a hollow alone keeps the tiles' mesh).
`solidOf` returns null where `rock()` is null (the noise's ground: lab, tests): once hollowmesh is gone, tunnels are not drawn there.

**B6. Names are not in the field.** A cell's name is its floor's height WHEN DUG + 16, taken from a neighbour at that height, bumped by 4096 when taken
(hollows.js `dig`, `nameBeside`), and stays after `shift`. Buildings, roads, works, clearing, saves and commands are keyed by it. The cell layer must store
the names and point at spans; load must check both agree. A cell a building has that is not there reads -1e6 heights (terrain.js `hollowCorners`), silently.

**B7. The plan-check-apply contract** the store must keep: `after(plan)` as a cheap overlay (`Object.create`: points, own, lean), `hollowedBy`, `plain()`;
quote and command give the same answer; plans carry points, own (null = given up), lean, tiles, leaned, put, gone. There is no undo command: the
guarantee is that a thing pulled or filled back leaves NOTHING stored (`settle`; terrain.shape.test.js:142, scree.test.js:117). So spans that come to equal
the generator's ground, or touch each other, must be removed or joined to one canonical form, else saves grow and differ.
Events: `gridUpdate` {points, tiles}, `hollowed` {tiles} -> Feed -> chunks marked stale; `touch(tile)` -> the region saved.

**B8. Saves.** regions.js: OWN 14 and LEAN 15 (5 numbers a row), HOLLOWS 13 (10: tile, name, floor, ceiling), POINT_TILES/HEIGHTS 1, 2. Touch every one
of: encode's emptiness sum (:123-137), encode, `empty`, decode, split, assemble (sort, `undefined` when none), gather, `splittable`, `Terrain#save/load`.
Use NEW kind numbers (12 is burnt already). Unknown kinds are skipped silently, so an old save would open with its houses in cells that no longer
exist: refuse it by version instead. Order rows by unsigned tile, then height. sharetest.mjs:419-450 and coretest compare records to the byte; `-0` and fractions
turn a column to Float64: write whole steps only. `core/lean.save.test.js` pins the old rows.

**B9. Determinism.** Server and mirror replay COMMANDS (core/server.js, mirror.js), not ground, so spans must come from integers alone: any square root or
sine of a brush goes through `shared/detmath` or is rounded before it is stored. The digest has only the NUMBER of hollows (server.js:51) and nothing of
heights: a ground that diverges is not noticed. Put a running hash of the edits there (FIELDS 7 -> 8).
Shares: `dig`/`fill` are refused (share.js:182), `terraform` is cut by share and each levels by itself; keep both. An edit belongs to its tile's region; the
only things two shares both read are grid points and line offsets.

**B10. Cost, on the page's own thread.** Untouched chunks come from the worker; touched ones (`chunkmesh.js touched`: also merely built on, or cleared) are meshed on
the page, one a frame (ground.js `HERE` 1). Median / p95 / worst, ms:

| 48 x 48 chunk                                                | ms            |                                 | ms             |
| ------------------------------------------------------------ | ------------- | ------------------------------- | -------------- |
| tiles' mesh alone                                            | 0.37          | solidOf, cliff chunk            | 15.5 / 22 / 29 |
| chunkOf, no cliff                                            | 4.8 / 14 / 15 | - of it fill / surface          | 1.4 / 2.8      |
| chunkOf, cliff                                               | 22 / 35 / 38  | solidOf + 50 / 500 own tiles    | 22 / 65        |
| chunkOf + 20 / 300 hollow tiles                              | 24 / 49       | - of it hollowsOf               | 0.4 / 31       |
| field mesh of a plain chunk, 0-300 hollow tiles in the field | 12.5-16       | cliff 24 / 200 / 800 steps high | 12 / 63 / 197  |

- 39 of 1,112 random land chunks have a cliff. LAB meshes EVERY chunk from the field (`walled` off, cost not measured): about +12 ms for each touched
  plain chunk, i.e. a whole town, against pan3d's bounds of 12 ms (p99) and 24 ms (worst) for the ground. Keep the tiles' mesh where nothing is broken or dug.
- The time is in `place` and the writer, not in the sampling. Writing spans costs little if found by tile (LAB runs over all edits for each column: do not copy).
- The box is as high as the chunk's whole relief: a deep hollow under a high hill grows `ny` (85 median, 157 worst here).
- No unit bound exists on chunk time; pan3d never shapes or digs. Add both. shared/voxel's bench must run if the library changes.

**B11. Looks of what is dug have no room in the vertex.** Colour is 3 bytes, all in use (snow, wood floor, dry); hollowmesh gives them other meanings (daylight, floor,
dry) read by a second material (ground.js `grounded(.., hollow)`: all rock, x1.25 floor, daylight fade; `GRID_OVER.hollow`; cutaway HOLLOW). One mesh needs a fourth
channel or a mark for it (engine/three/chunkbatch.js:36 sets 3). Without it a tunnel's floor faces up and gets the land's grass, snow, road map, grid rule - and
beach and water when it is low near the sea (`gShore` goes by height alone).
LAB's mark (wood and dry both full) loses the daylight, the lighter floor and the grid on it, and since `rockFace` takes sandstone from dry > 0.5
(ground.js:536), ALL dug rock turns to sandstone. Do not copy it.
Daylight reads 6 tiles off (hollowmesh.js `DEEP`), chunks go stale 2 off (ground.js `read`): already wrong today over a chunk's edge.

**B12. Skirts.** `crownOf` goes with hollowmesh, but solidmesh `skirt` AND chunkmesh `skirted` call it; from the spans instead, both. LAB has none, so slits beside
stand-ins come back. A chunk next to one with a hollow within 2 tiles must become a field chunk too.

**B13. What reads heights in dug ground** (keep these answers and all of it goes on): `tileCorners(cell)`, `ceilingOf`, `beside`, `near`, `hasCell`, `under(tile)`.

- one floor to another: roadgraph.js:97, view/walker.js, view3d.js:212, ghost.js:107,162, buildings.js (view3d) `pieceAt`, traffic/cars.js:2811, view/tools.js:682. `HEAD` 4 is only inside
  hollows.js `shareOf` (`beside`, `openings`, slivers); level.js:19 has its own 4.
- ceilings: core/buildings.js:90-93 and city.js `tooHigh` use the LOWEST corner (safe when it slants), pick.js:71 and view3d.js:384 the highest. Nothing else reads them.
- a roof of one step: fine for picking, walking and driving. Foundations reach 0.05 tile under the lowest ground (view3d/buildings.js `addBox`): seen from below only
  where a roof tapers to nothing.
- raw grid points beside `own`: core/ambient.js:81-89,188-193 (trees, stones: core, so the mirror too), buildings.js `groundRange`, cars.js:575-588, chunkmesh `rocky`, `roughAt`,
  citygen/ground.js:18-32,220 (replaces `getGridPointHeight` and writes `gridPoints`), worldmap/changes.js:51-76 (walks `gridPoints`; never sees own corners),
  core/climate.js (generator only).

**B14. Picking** already goes from air to air: tileray `castFloors` over `columns` (pick.js:58) hits floor, ceiling and wall with side, height and air. It wants a tile's spans, lowest first,
with 4 corners each - B3's shape. It will not see sideways walls: today up to 3/4 tile off for cliffs, now for tunnels too. `castSolids` (solids.js:314) reads `hollows.under`.
Cutaway: `VIEW_CUT` treats SKIN and HOLLOW materials differently (sky.js `lit`, cutaway.js:246-268, `under()` borrows the hollow material); merged, the kind must come per vertex. Off in play (`CAVES` 0), but floors.mjs tests it.

**B15. The flag for today's ground.** Three threads need it (page, server worker, chunk worker) and saves must not be opened by the other ground. Cheapest: keep the old
meshing (ledge, hollowmesh, cut-outs) behind `?ground=` over adapters that give `own`, `lean`, `hollows`, `gridPoints` from the new store. So decision 7's
deletions wait until the flag goes. An address switch exists: city-sim/src/ui/session.js `inAddress`.

## C. Notes

- **Where today's picture changes by the decisions:** (1) shaped tiles, if from the field: same count, but 18-38 triangles differ round one levelled tile (d.js); (2) tunnel walls get
  the noise: 0 to 3/4 tile wider each side, always into the rock, never into the room; (3) mouths are no longer straight: a tile-wide one measured 1.4 to 3.8 tiles
  just inside; (4) LAB: a lip a step high where a cut tile meets a whole one; (5) tunnels' colours (B11). Untouched ground: unchanged (mine and LAB's 47,999 triangles).
- **Noise against buildings is no contradiction**: the rock only recedes, and two tunnels a tile apart keep 0.5 tile between them (f.js). Only B5's per-cell beds are needed.
- **Non-whole heights**: the store has none (own, lean, points are whole); only a middle can be a half. No clash with decision 4 beyond B2.
- **Edges with 4+ triangles**: already 5 of 290,482 edges, in 3 of 39 natural cliff chunks. New ones: rooms corner to corner (4), a floor level with the ceiling beside it (1), a
  roof that is nothing thick along an edge (20). Drawn fine; tests that count exactly two a side would fail.
- **Relief's shadow**: the worker's field is from the generator's heights alone (world.worker.js `heightsOf`, `topsOf`), so shaping and digging were never in it. A place in a tunnel is dark
  by the shadow map (castmap: hollows cast) only inside the map's box; past it, by the daylight colour. Keep `cast` / `walled` true for chunks with hollows (ground.js `apply`).
- `hidden`, ledge's readers: only solidmesh (`meet`, `has`, `own`, `corners`, `draw`). Of the geometry: `tops, walls, walled, skirt, cast, hem` in ground.js, chunkmesh `whole`, tests.
- `Terrain#isCut`: a tile on own corners, or beside one, counts as whole though ledge may cut its corner until built on. Keep.
- docs/view.md and solidmesh.js say the tiles' mesh has "a quarter of the triangles"; measured 4,608 against 5,038 (median cliff chunk). Out of date.

## i. Files a mover could forget

- core: ambient.js, works.js:89-95 (cell keys), scree.js, surface.js, buildings.js, city.js:804,1165-1720, roadgraph.js:102, server.js:51, share.js:182, config.js:13, lean.save.test.js.
- view: feed.js:39-46, outline.js:39,73, labels.js:108, shaping.js, plane.js, handles, tools.js, herds.js:259, solids.js, traffic/cars.js.
- view3d: treemesh.js `groundAt`/`lie`, felling.js, animals.js, ghost.js:37 (reads `terrain.lean`), buildings.js, cutaway.js `topOf`, view3d.js:291-324,649,658,841 (`ground.hollows.meshes`), ground.js.
- elsewhere: citygen/ground.js, worldmap/changes.js + tiles.js, lab/contract/main.js, lab/3d/city.js, terrain/tools/{shape,iso,measure}.mjs, tools/coretest.mjs `floors`,
  city-sim/src/ui/hold.js:235 and WorldMap.jsx:375, city-sim/tools/play3d.mjs `seams` (all of `ground.batch`: ceilings are left out only by normal.y),
  play3d/{floors,shaping,walls,tools,overlays}.mjs, goldens/play3d-ground.png. Audio: no reader found.
- test:3d has no cliff, shaped or dug scene (box, city, detail): add some BEFORE the move, or nothing guards the look.
- docs: view.md (ground, Floors, picking), isometrica/CLAUDE.md map, buildings / rendering skills, the two PLANs.

Not verified: frame times in a browser or on a GPU; shares over an edge with new edits; how much of a real town's chunks are touched.
