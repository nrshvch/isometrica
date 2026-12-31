---
name: worldmap
description: The map of the world (packages/isometrica-view/src/worldmap) - its tiles of numbers (height, ground, wood, snow), the levels made ahead for a seed's world and the ones worked out on the device, how they are kept, the shader that colours them (satellite, heights with contours), what players built and shaped laid over them. Load before changing src/worldmap or tools/worldmap.mjs, or after the terrain generator changed.
---

# The world's map

A game's screen (city-sim `src/ui/world/WorldMap.jsx`) holds a `MapView`
(`gl.js`) and tells it where to look. Imports nothing of `view3d`.

## How it goes

- **Tiles are numbers, not pictures** (`sample.js` texel): r the height (sea
  under 40, land `40 + 14 * sqrt(h)`), g the ground's kind, whether the water
  there is ice, how wooded, b the snow. The GPU colours them, so both looks,
  the light, the contours, the shore's line cost no data of their own.
- **Levels** (`levels.js`), tiles of the world a texel: 128, 32, 16 made
  ahead; 8, 4, 2, 1 worked out as looked at. Every ready level is drawn,
  coarse to fine: where the fine one is not there the coarser shows, so the
  map has no holes. The coarsest is a file of 100-odd KB.
- **A world is its seed and a print** of its heights (`printOf`): another
  seed, or a generator changed, is another world. `made.js` finds the files
  of the world the page has (`src/worldmap/worlds/<seed>/`, `world.json` its
  print); with none, a map is never shown of another world: all levels are
  worked out, 256 first.
- **Where a tile comes from** (`tiles.js`): the page's memory, the world's
  file or the browser's Cache Storage (`worldmap <print>`; `sw.js` drops it
  at a new release), a maker - workers with an Earth of their own, seconds to
  make, begun as the map opens. Till then the page works tiles out, 6 ms a
  frame. A minute after the map is closed the workers go.
- **What players did** (`changes.js`), read again each second: shaped and
  cleared tiles as texels patched into the textures, what is built as
  instanced rectangles, 1.5 px at least.

## A world's files

`npm run map:world -w isometrica-view` (`-- --seed=<n>` another seed's) writes
them: a few minutes on four cores, about 5 MB. `-- --check` says whether
they are of the world as it is. **Run it when Terragen or the climate
changed** (CI asks `--check`; what else goes with it:
`packages/terragen/CLAUDE.md`): until then the map still shows the right world, only slower. The
print does not see the climate, the woods or a texel's meaning change: raise
`FORMAT`. Nothing else depends on the files being in the repository: a
pipeline could make them, or a bucket serve them, by the same names.

## Rules

- Satellite is what the ground is in the world: its colours by kind, never
  by height; its water shallow or deep, as in the world, never its bed;
  woods a soft shade. Heights has no snow, ice nor white: only height.
- `sample.js` gives the same bytes on a worker, the page and in node; a
  tile's apron is its neighbours' texels (tested).
- The rock's rule and the bare earth's are the 3D view's (`chunkmesh.js`):
  changed there, change them here.
