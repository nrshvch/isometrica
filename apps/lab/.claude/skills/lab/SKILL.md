---
name: lab
description: isometrica's lab - pages to look at the world without a game (sounds, music, Doppler, woods map, traffic testbed, the 3D lab, the view contract's test page); lab/ui; building and deploying the lab. Load before adding or changing a lab page.
---

# The lab

`apps/lab/`: pages to look at the world without a game. Everything is
made and played in the page, nothing beforehand. The 2D pages and benches
(sprites, buildings, demolition, replace, explosion, fire, climate, snow,
cities, lighting; `bench/stage.js`, `bench/world.js`) were deleted with the
2D view (go3d step 08).

## Pages

`npm run dev -w lab` (or `npm run dev:isometrica` at the root) opens
them all from `/`:

- `/sounds.html`, `/music.html`, `/doppler.html` (a sound dragged round
  an ear through the game's bent Voice) - the sound skill.
- `/woods.html` - the world's trees from straight above, a few pixels a tile:
  the kind on every tile (`core/woods` treeAt) or the wood (woodAt), on the
  sea, shore and land (lighter the higher), coloured by climate zone. Stones
  and cities are left out.
- `/traffic.html` - the traffic testbed (traffic skill).
- `/3d.html` - the 3D program's bench on three.js (`engine-three` Stage),
  plain HTML and JS, no React: `?scene=<name>` (`3d/scenes.js`), and
  `?still=1&t=<sec>` freezes a frame, sets `window.__ready` and `__info`
  (renderer.info counts), `__facts`, `__bench(n)`, `__edit(how, n)`.
  Without `still` it runs on requestAnimationFrame, with a readout (frame
  time over 2 s, calls, triangles). `?scene=city`: the spike's generated
  city (`3d/city.js`; `size`, `seed`, `x` 1, 4 or 16, `layout` merged,
  instanced or chunked, `chunk`, `cars`, `hour`, `cam=corner|near`);
  `?scene=detail` (step 02b): the same city with stand-in buildings of
  detail (isometrica `src/view3d/standin.js`, the 3D view's) and trees, levels by
  chunk (`3d/detail.js`: `parts`, `lod` 0-3 or keys 0-3 and `a`, `px`,
  `lodpx`, `trees`, `budget`; the readout shows the levels drawn);
  `node packages/isometrica/tools/go3d/measure.mjs` prints its table of counts (`--detail`
  step 02b's). `npm run test:3d` draws each scene in
  isometrica's `tools/go3d/scenes.mjs` and compares it to its `go3d/goldens/`. The page's
  Stage is `left` (engine-three `left.js`; isometrica `src/view3d/space.js`): a
  scene of the world adds under `stage.world` with an `Orbit` `left`, so
  it is the way round the game is (the box, three's own, and art round
  1's block stay in `stage.scene`).
- `/models.html` - the 3D models' viewer, plain JS (`models/`): every
  model in `catalogue.js` (the cars, the converted houses with their looks
  and sites) on a turntable over a tile grid (under `stage.world`: its sides as in
  the game), lit as the game lights it,
  by level, with triangles, vertices, bytes and draw calls; `?model=`,
  `level`, `colour`, `yaw`, `tilt`, `d`, `all=1` (the set), `shade=1` (sun
  behind), `still=1`; `window.__show({...})` for
  `node packages/isometrica/tools/go3d/turntable.mjs` (a sheet a model: generators skill,
  models.md).
- `/contract.html` - the view contract's test page (isometrica's `docs/view.md`), plain
  JS: a world of its own (`contract/world.js`: the core and an in-page
  host, out at sea, a city of nobody at ten in the morning) on a patch of
  flat ground, a slope and a cliff, the 3D view over it, and `window.__c`
  for `npm run test:contract` (isometrica's `tools/go3d/contract.mjs`).
- `/ground.html` - places on Terragen's real ground, plain JS
  (`ground/`): `?scene=` cliff, shaped, sea, tunnel (`scenes.js`: where,
  what is done there by the player's commands - `world.js` - and the
  pictures of it, `?shot=`), drawn by the 3D view, trees and animals left out.
  `window.__shoot(name)` settles one still, `__numbers()` the ground's
  triangles near the place and a hash of the cast ones (`numbers.js`), for
  `npm run test:3d` (`GROUNDS` in isometrica's `tools/go3d/scenes.mjs`).

## Building a page

- Each page is an HTML file that mounts a React component (or plain JS);
  its folder holds it and whatever it works with (`woods/` the map...;
  the traffic page's testbed is isometrica's `fixtures/trafficbed`). Styled with Tailwind; shared in
  `ui` - the look in `lab.css`, buttons and fields in `kit.jsx`, the list
  of pages in `pages.js` (the order on the front page and in the top bar).
- A new page: its HTML file, its folder, an entry in `ui/pages.js` and
  in `vite.config.js`'s inputs.

## Build and deploy

`npm run build -w lab` (`npm run build:lab` at the root) builds every page
into `dist` (`vite.config.js`).
`.github/workflows/isometrica.yml` puts it on Cloudflare Workers
(`wrangler.jsonc`): a `lab/vX.Y.Z` tag → the `isometrica-lab` Worker, main →
`isometrica-lab-dev`, any other branch → a preview,
`https://<branch>-isometrica-lab-dev.<subdomain>.workers.dev`.
