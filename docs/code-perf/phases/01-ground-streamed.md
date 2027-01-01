# 01 - the ground read and meshed on the page's thread

**Why first.** Over new ground a frame allocates 250-640 KB and the phase
sees 130-360 young collections in 32-40 frames: it is what is felt while
panning and zooming. At rest the same code allocates nothing.

**Whose.** `packages/isometrica/src/core/{terrain,woods,ambient,climate}.js`,
`packages/isometrica-view/src/view3d/{chunkmesh,fieldmesh,ground,treemesh,
plantmodels,trees,standin,shade,shadefield,remote}.js`, `packages/shared/mesh`,
`packages/shared/detmath`, `packages/ground`, `packages/terragen/src`.

**What was measured** (bytes a frame, pan near / zoom / pan far, by the
function that allocated): `woodAt` and `kindAt` (`core/woods.js`),
`rockField`, `rockAt`, `treeAt` (`core/ambient.js`), `gridCorners`,
`getResource`, `getGridPointHeight` (`core/terrain.js`), `heat`, `zoneAt`,
`patch` (`core/climate.js`), `touched`, `roughOf`, `put`
(`view3d/chunkmesh.js`), `put`, `find` (`view3d/treemesh.js`), `addTurned`,
`addBox` (`shared/mesh`), `apply` (`view3d/ground.js`).

**What to do.** Problem 1 of the audit, a tile at a time: what a tile is
asked (its corners, its tree, its stone, its kind) written into what the
caller hands over, keys whole numbers, the chunk's working room made once and
grown. Mark `@hot` what runs a tile or a vertex.

**Held by.** `terragen`'s pins and `npm run test:earth` (the heights and
what stands on them by value), `npm test`, `npm run test:3d` (the ground's
triangles counted and hashed), `test:same3d`, `test:pan3d -- --brief` (chunks
and triangles at rest the same). A pin, a hash or a golden is never written
again to pass.

**Done when.** pan near, zoom and pan far are measured again and the
functions above are gone from the first screen of `test:alloc3d`; what is
left is named in the ledger with why.

**State.** In hand since 2027-01-01 (this program's first session, an agent
on a worktree): see STATE.md.
