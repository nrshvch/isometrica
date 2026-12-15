# Which chunks are drawn (`client/tilesman.js`)

The ground is drawn a chunk at a time (`Config.chunkSize` tiles a side: 24,
12 on a small screen; `groundchunk.js`, camera.md Ground and frames). Which
chunks are drawn is worked out with `shared/interest` (skill `world` in
`shared/`) - not round the camera's chunk, and never while the camera is on
its way somewhere.

- **Regions are the leaves of a quadtree** (`shared/spatial` Quadtree), root
  at the world's 0, 0, as deep as it takes for a leaf to be one chunk: 24
  tiles, 12 levels. The leaf is the chunk because the chunk is what is
  drawn, made and let go of; a bigger leaf (the design's 64 tiles) would draw
  more than is seen, and a server's share is a node further up either way. A
  key gives the chunk: `cellX`, `cellZ` times the chunk size. Tiles below 0
  are outside the root and never drawn.
- **The camera is an observer**, its box what it sees of the ground at sea
  level: from the side, the screen's corners along the tiles' axes (they run
  corner to corner across it), so a square that a quarter turn leaves as it
  is; from above, the screen itself, smaller. Heights are not allowed for.
- **Rings**: view entered at 0 (a chunk the box touches), left beyond a
  chunk; near entered at a chunk, left beyond two. A chunk is drawn
  (`tileLoad`, `terrain.draw`) as it comes into view, and let go of
  (`tileRemove`, `terrain.clear`) only once it falls below near. Down a level
  takes `HOLD` (2 s) each, so a chunk is let go of 4 s at the soonest after
  the camera has gone more than two chunks beyond it. Crossing an edge and
  back, turning and the view from above make and let go of nothing.
- **A coarse ring**, entered three chunks beyond the view and left beyond
  four, draws nothing: it is the traffic's (traffic skill, agents.md).
  `listen(fn)` tells whoever asks of every level change, and `regionOf`,
  `levelOf`, `drawn` and `list` say where a tile's region is and how it
  stands, `seen` what of the ground the camera saw (the smoke's reach is
  taken from it: smoke.md); `version` counts up as a chunk is drawn or let go of.
- **Once a frame**: a camera move only notes that it moved; a ticker
  (`tilesman` in the debug panel) looks again from where the camera ended up
  and settles the levels, which costs what is round the camera. A quarter turn
  takes the camera through the world's origin for a moment
  (`camerascript.js` turn); no frame sees that. `start` works it out once at
  once, so `chunkman.init` finds the chunks round where the camera starts.
- **Terragen's ground ahead** (`client/groundahead.js`): its heights come
  a block of 64 x 64 tiles at a time (`terragen/ground`), and a chunk drawn
  where no block is kept would work it out in the frame. Each look hands
  the box (plus RELIEF_MARGIN, its relief) and two blocks round it (the
  traffic's and the sound's rings ask there too), stretched up to 4 blocks
  along the camera's motion (1.5 s of it), to the ground's workers
  (`terragen/ground.worker.js`; two where there are 4+ cores, each handed
  the page's Earth as data - `earth.data()`, no second 5 s build): the
  nearest to where the camera is going first, two at a time a worker, to
  the worker whose last block was nearest (margins shared), handed in with
  `put`. One needed before it comes is worked out in the page - the same
  to the bit (`world:compare` IDENTICAL, `npm run terrain:blocks`).
  A block: ~97 x 97 Earth heights, ~99% of it `earth.height` - noise,
  gullies' exp/cos/sin, the drainage's channel queries. Made cheaper with
  every number the same: heights kept by point (shared/gridcache: a
  block's margin is its neighbours' ground; the hills' and massifs' slopes
  read their neighbours), the channel segments' curves worked out once a
  cell and the cells with a channel listed once a cell, the gullies' 16
  cells' exp and sin/cos side by side (detmath expMany, sinCosMany), the
  macro maps' last point kept. Node, 160 blocks apart 118 → 70 ms, a 6 x 6
  patch of mountains 241 → 61 ms. A pan in the built game (240 frames,
  SwiftShader): blocks worked out in the page 10 → 0 (31 → 39 from the
  workers), the ground's update 2.0 → 0.6 s, p95 54 → 30 ms, worst 373 →
  54 ms. A point once its block is kept: the last block asked remembered,
  the kept ones reordered only when the asking moves to another (4 ns).
- **Held** (`hold`, while the smooth turn takes its pictures): no update at
  all; the next frame after catches up.
- `chunkman` turns `tileLoad`/`tileRemove` into `chunkLoad`/`chunkRemove` for
  `buildman` (building views) and `envman` (trees and stones), so they come
  and go with the ground.

Measured with `npm run world:streams` (made and let go of, counted until
`Tilesman#settle` has passed) and `world:chunks`; what is drawn at load with
`world:fingerprint`/`world:compare` (docs/world.md, Measuring).
