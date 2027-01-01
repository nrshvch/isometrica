# ground - the ground in three axes: its store and its mesh

Every edit of a world's ground - grid points moved, tiles on corners of their
own, what is dug and heaped - over heights it is handed, and a chunk of it as
triangles. It knows nothing of what stands on it: what is built where, the
daylight and the colours are handed in. Imports `shared` and `terragen/cliffs`
alone, takes no global of a browser or of node (`npm run lint` fails
otherwise); its tests stand on terragen's Earth too.

How it works: `packages/isometrica-view/docs/view.md` (The ground in three axes).
Its API, rows and numbers: `packages/isometrica-view/go3d/steps/17-ground/LIBRARY.md`.

## Entries (by the name only)

- `ground` - the store: `Ground`, `DIG`/`HEAP`/`FILL`, the shapes `box`, `ball`,
  `slab`, and what a saved row is read by. It loads no mesher
  (`index.test.js`), so the core and a server have none
  (isometrica's `test:core`, the server's `npm test`).
- `ground/mesh` (`drawn.js`) - `meshOf`, `daylight` (a mesh's `day`).
- `ground/shape` - a tile's own corners out of the map's: `shapeLevel`, and
  `shapeLevelInto` (into the caller's array, nothing made) for the core; the
  rest of it for the terrain program's tools.
- `ground/fixtures/<name>` - for isometrica's tests of the same ground.

## Map (`src/`)

- The store: `store.js` (plan, after, apply, saves, a digest), `spans.js` (a
  tile's column as sums on heights), `shapes.js`, `shape.js` (a tile's own
  corners out of the map's).
- The mesh: `field.js` (how solid each place is), `mesh.js` (the skin of it),
  `ledge.js` (tops and walls of tiles on corners of their own), `carve.js` (how
  far a wall goes into the rock), `light.js`, `writer.js`.
- `fixtures/`: `check.js` (open edges, piercings, prints), `scenes.js` +
  `prototype.json` (written by `make.mjs`, which needs the prototype's branch),
  `random.js`, `exact.js`, `frozen.json`.

What uses it: isometrica's `core/{terrain,hollows,persistence/refusal}.js` and
isometrica-view's `view3d/fieldmesh.js`.

## What it promises

- The same ground is the same rows, save and digest, whatever came first:
  players' saves are these rows, pinned by value with the digest
  (`store.test.js`).
- Ground nobody touched is the generator's, and its triangles those it had
  (`frozen.json`, `prototype.json`). The prints round to 1/1024 of a tile: a
  shift under half of that passes them; `exact.test.js` has six small scenes to
  the byte, normals, marks and all.
- A mesh is closed, within a chunk and with the one beside it, and no wall goes
  through another.

The core's use of it is tested in isometrica: `src/core/{shaped,random,dug}.test.js`
(ground pulled by the core's rules: most of the scenes that were ever open),
`src/view3d/cliffs.test.js` in isometrica-view. A change here runs both, and `npm run test:3d`.

## Commands (here, or `-w ground`)

- `npm test`, `npm run bench` (the store, a chunk with a cliff).
