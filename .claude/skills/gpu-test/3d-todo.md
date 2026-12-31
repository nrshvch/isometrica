# The 3D view on the X230: numbers and what to do

For the sessions on the 3D branch (`claude/beautiful-pasteur-4f8cho`, the
`go3d` program). Measured 2026-12-25 on its commit `e2a27a9`, 1280x800, not
smoothed, `--shots=3d`. The goal is 50 ms a frame everywhere.

| Scene                        | draw, ms | pan, fps | turn, fps |
| ---------------------------- | -------- | -------- | --------- |
| town, as it opens            | 37       | 26       | 23        |
| wood, near                   | 31       | 29       | 26        |
| wood, furthest               | 79       | 11       | 10        |
| wood, furthest, evening, low | 131      | 8        | -         |
| Peepsopolis (13,000), near   | 61       | 17       | -         |
| Peepsopolis, middle          | 69       | 17       | 14        |
| Peepsopolis, furthest        | 61       | 15       | -         |

The page's thread takes 1-2 ms of a still frame: it is the GPU's time.

## 1. Far spruces

The last level's spruce is a pyramid whose tiers the fragment shader cuts
out (`packages/isometrica-view/src/view3d/trees.js`, `this.far`, `ALPHA_TO_COVERAGE`).
Drawn with the plain material instead, the same triangles (smoothed):
furthest wood 95 -> 44 ms, evening 172 -> 60 ms. Plain pyramids alone are not
the answer: the tiers go.

The owner's ideas: a few pyramids a tree, but flat ones, not solid; or cheap
sprites. That far trees are crude is hardly seen; that they are missing, or
that the land takes long to fill in, is seen very much.

## 2. Hitches as the camera turns or moves

The owner sees them on a modern computer too: turning the map, now and then
a delay, they think from far chunks being made as the view changes. The
owner's rule: all of that happens in workers and never holds up the page's
thread.

Measured: panning over the furthest wood, one frame of the page's own thread
took 610 and 508 ms (two runs); over Peepsopolis 196 and 194 ms. Turning,
the worst frames were 67-250 ms with 23-59 ms of it in the view's frame.
What the long frame does is not known yet: profile it first.

## 3. Buildings of a big city

Half of a frame of Peepsopolis: 80 -> 39 ms without them (middle zoom,
smoothed), 1.7 of its 1.9 million triangles. Without the shadow pass, 69.

## 4. A new town opens slowly

37-45 s on the X230 till the ground is there, against 18-23 s for a
generated Peepsopolis given its place. Perhaps the search for where to put
it (`startSpot`, `START_SPREAD` in `packages/city-sim-rules/src/start.js`): not checked.
