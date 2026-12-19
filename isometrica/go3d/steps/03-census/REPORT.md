# 03-census - report

`isometrica/go3d/knowledge/seam.md` (229 lines, as-of 8e99ebd); no code changed.
Basis: [C] counted by command, [R] read, [N] not verified.

**Totals [C]** - `isometrica/src/client`, 91 files, 1179 KB, 0 tests:
kept 29 files / 246 KB (traffic, soundman, audio, pathfinding, host, tilesman);
split 26 / 594 KB (buildman, carman, lighting, fires, areaselector, ...);
2D 36 / 339 KB (buildingview, roadview, sprite cache and painter, terrain).
Class is a judgment from counted imports plus the function index [R]; split
halves are named by function/line range, not read line by line [N].
`engine/engine` (38 files): kept = GameObject, Component, Transform, Stats,
Time, Coroutine, Flags; split = Game, World, Config; rest (viewport, GL,
render, sprite renderers, ortho camera) 2D.

**Five findings that shape the contract**

1. The hubs are not a clean cut: `buildman`, `carman` (records L196-2092, views
   L2093-2410), `lighting`, `fires`, `herds`, `clearworks`, `areaselector` mix
   kept records with GameObject views - a records-in, views-out split inside them.
2. City-sim's ask is small [C]: ~15 groups, and no world `tileAt` (its `tileAt`
   is the minimap's). Camera read/write in world units (tile = pos / `tileSize`
   45.255), `hiliteMan.hilite/disable(tokens)`, `AreaSelector`, `buildman`
   commands, toggles, pace, `sprites.progress`, `CompoundBuilding.preview`.
3. Core events already fire in the client's own Logic (the mirror replays
   commands), so views listen on core, no bridge needed.
4. Every world event is <= 1/s or per player action; only camera `update` and
   pointer input are per frame. `View.change` (11 listeners) is 2D-only. Ids are
   numeric aliases (`buildingLoad` == `buildingAdded`).
5. The broken `once` is only the prototype one; no caller in src, city-sim,
   engine [C: ran it]; the 16 `Events.once` are static and work, so fixing
   breaks nothing. Terragen is kept whole; only `tilesman.footprint` (a 2D
   frustum) feeds `groundahead`, and the client's sprite-name slope code is 2D.

**Open questions** (full text in seam.md 7): pick-ray owner; camera units;
drop `View.turns` and keep `top`; "building changed" as per-chunk changed-list
or callback; which events stay on the facade; selector/highlight token API in
`view3d`; catalogue thumbnails and splash progress; streaming footprint
(ground-plane frustum or rings with LOD); keep `chunkSize`/`tileSize` as world
unit; records as typed arrays or views pull.
