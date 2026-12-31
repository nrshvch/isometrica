# 10e-handed - report

## The facts (2D.md has the paths, lines and measurements)

2D: +y is a quarter turn anticlockwise of +x from above; at the opening
view (yaw 225, the eye to the south-west) +x goes up and right, +y up and
left; traffic keeps right; a building unturned faces -y; north is +y.
3D before: the same numbers everywhere, drawn the other way round - at
yaw 225 +x up-left and +y up-right, 18 of 18 cars on the left as seen -
and it opened at yaw 45, from the opposite side (+x down-right).

## The cause

The verifier's, confirmed: 2D's engine space (x, up, y) was left-handed,
three's is right-handed, and `view3d` wrote the world's (x, h, y) straight
into three's (x, y, z). Nothing else was wrong: tiles, headings, turns,
the sun, the wind and the models' own frames are 2D's numbers.

## The fix

One mapping, `isometrica/src/view3d/space.js`: the world stays written as
(x, h * STEP, y) and hangs under one mirror (z = -y) at the scene's root.
The generic part is engine-three's `left.js` (`Left`, `MIRROR`, `mirror`,
GLSL `ORIGIN_GLSL`, `FLIP_GLSL`), `Stage({left})` with `stage.world`, and
`Orbit({left})` (its numbers the scene's, the camera at their mirror; pan
and `swing` the same on the screen in either hand).

Weighed against rewriting every writer to (x, h, -y): that touches the
ground's meshers on the page and the worker, stand-ins, skirts, water,
trees, models, roads, cars, marks and three shared libraries, each with
its winding turned by hand - the flip per part the brief warns of. Under
a root mirror three turns the winding itself for a negative determinant
(meshes, instanced meshes, the shadow pass) and the normal matrix is
right; lights and their targets hang under the root too, so the shadow
box needs no change; words are DOM through `toScreen`; flat shading and
the detail's bump use screen derivatives. What does meet three outside
the graph was changed, each through `space.js`: `toScreen`, `ray`, the
eye for levels, the streaming frustum (`ground.js`), the shaders'
`modelMatrix[3]` (ground kinds, shore, snow, clouds, the relief's field)
and the trees' snow noise. The rule it leaves: nothing of the world is
added to `stage.scene`, only under `stage.world`.

Also: the view opens at yaw 225 (`OPENING_YAW`); a drag turns the
ground with the finger as before (the twist did not: wrong here, see
Review round 1 fixes); thumbnails
are taken from 2D's unturned side; the lab's models page, the 3d page's
city, detail and asset scenes are under the mirror.

## Else found the wrong way round

- the opening side (yaw 45: the town seen from the north-east);
- thumbnails (mirrored, and from the north-east);
- the lab's spike city and detail scenes (the plan's x, y mirrored);
- every picture in `steps/11-models` is of the mirrored models.

## Checks (final code, this machine, 4 cores, software GL)

| check                                                     | result                                                                                                                                                                                               |
| --------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run lint`, `format:check`                            | clean                                                                                                                                                                                                |
| `npm test`                                                | shared 23 files / 241, engine 4 / 41 (5 new: `Left`), isometrica 14 / 220 (5 new: `space.test.js`); run beside a browser suite once, two shared tests timed out (tileray, interest), alone they pass |
| `npm run bench`                                           | 23 files, 30 passed                                                                                                                                                                                  |
| `npm run build`, `build:lab`                              | built                                                                                                                                                                                                |
| `npm run test:3d`                                         | box, city, detail, detail-near against the new goldens; emblem: off the emblem 9541, off its flip 15239, both sides                                                                                  |
| `npm run test:contract`                                   | all passed (117 s)                                                                                                                                                                                   |
| `test:core`, `test:cities`, `test:traffic`, `test:shares` | all pass, unchanged                                                                                                                                                                                  |
| `npm run test:play3d -- --prod --jobs=4`                  | all parts passed, 106 checks, 698 s; the five 10e checks on seeds 9, 1, 14; golden 0.000%                                                                                                            |
| `npm run test:pan3d`                                      | all passed (622 s)                                                                                                                                                                                   |

## Goldens rewritten (all looked at)

- `city.png`, `detail.png`, `detail-near.png`: the old pictures' mirror
  images, counts unchanged (69 / 27 / 27 calls); `box.png` unchanged.
- `play3d-ground.png`: now from the opening side (yaw 225, was 45): the
  town with its road running from the lower left to the upper right, as
  2D's layout of the same tiles (`opening-3d-beside-2d-layout.jpg`).

## Differences from 2D left, for the owner

- From above 2D was north up; 3D reaches straight down by gesture at
  whatever yaw it has, and north is up at yaw 180 (2D called its top view
  yaw 0). No top-view toggle (ledger: missing).
- The opening tilt is 45 where 2D's was 30 (ledger: differs).
- 2D's two fingers did not turn the world at all (see Review round 1
  fixes): the twist is 3D's own.
- The lab's art round 1 scene (`lab/3d/round1`) is left as it was.

## Not verified

Frame rates and a real GPU; snow, night and rain pictures after the
change (the play checks of hours, shadows and clouds pass); thumbnails
but the croft's; the lab pages by hand (only their still pictures);
step 11's sheets not redrawn.

## Shots

`opening-before-after.jpg`, `opening-3d-beside-2d-layout.jpg`,
`near-road.jpg`, `emblem-left-right.jpg`, `thumbnail-4013.jpg`.

## Review round 1 fixes

1. The twist. `input.js` handed `pinch` the fingers' turn negated and
   `Orbit#swing` negated it again for the left hand: the ground went
   against the fingers (before this step too, the reviewer found). Now
   the fingers' turn goes through as it is, and `swing` says what it
   means: the ground round by so much, clockwise on the screen. Measured
   on seeds 9, 1 and 14 alike (640x400, scale 24, yaw 0, fingers at
   (280,200) and (360,200) turned 45 clockwise to (292,172) and
   (348,228)): at tilt 50 the ground that was under them is drawn at
   (292.9,179.2) and (348.9,222.2), 7.3 and 5.9 px from the fingers (the
   tilt squashes the ground's circle; at tilt 80 it is (292.2,172.7) and
   (348.2,227.8), under 1 px); yaw 0 -> 315. play3d's check now asserts
   that distance (under 10 px; turned against it is about 50), not a
   yaw's sign.
2. Doors. `buildings.js` `building()` takes the core's turns and the
   stand-in's door is on the side `FACES` says (-y, -x, +y, +x;
   `standin.js` `front`). Doors drawn on the core's side at the opening
   view, read from the meshes: seed 9 44 of 44 (was 15 of 61 by the
   review), seed 1 69 of 69, seed 14 11 of 11 (the buildings standing
   but the crofts are 61, 69 and 51: the rest had no door in the meshes
   drawn then - a square or a park has none, nor a chunk at a further
   level; which of the two each was is not looked into). play3d checks it
   on every seed. The lab's detail scene has no core and keeps a door by
   its seed (its goldens did not move).
3. Thumbnails. 2D's (`compoundbuilding.js` preview) drew the building's
   sampled look unturned, as the game painted it, with its yard and
   parked cars. 3D's now draws the model where the code has one (the
   croft: its first look, its lot and field) and the stand-in unturned
   otherwise, the door towards the eye; `round1-thumbnails.jpg` (4013,
   4113, 5013, 10), `thumbnail-4013.jpg` redone.
4. The mapping held once: `Orbit#apply` mirrors the eye, its up and the
   point looked at with `left.js`'s `mirror`; the thumbnail's sun hangs
   under the mirror and its eye goes through `mirror`. `Orbit`'s `hand`
   is left as the sign of "as seen" in `pan` and `swing`.
5. Ledger: the pinch row is `differs` (2D carried the map along and
   zoomed about the spot between the fingers; 3D zooms about the
   screen's middle and tilts), a row for the twist (2D's fingers did not
   turn the world; 3D's own), the opening tilt 45 and the thumbnails'
   row corrected. The pinch itself is not changed.

## The owner's decisions, 2026-12-22

"no q/e, no top view, no turning by drag from screen edge - all of this
ok! current pinch zoom is also good. views can open at 30deg tilt as it
was by default, but also should simply preserve last tilt".

- The view opens at tilt 30 (`view3d.js` `OPENING_TILT`), 2D's.
- The tilt a player leaves is kept and opened at next time. Neither 2D
  nor the game kept anything of the camera (2D's zoom and side were not
  saved; read at `8032b30^` - corrected by 10d: 2D kept its quarter turns
  and the tile looked at in the city's save, `client/cityman.js`
  keepView, and reopened there; 10d keeps them so again), so it is kept the way the grid's and the
  day and night's switches are: in the browser (`store.js`
  `isometrica.tilt`), written by `session.js` 300 ms after the camera
  rests. Yaw and zoom are not kept (they were not, and were not asked).
- play3d: a fresh start opens at tilt 30 (the opening check); the tilt
  set to 55, the page reloaded, opens at 55. The checks of crofts, doors
  and cars, made at 45, set 45 themselves (at 30 houses hid more cars
  than were seen: 7 of 18 on seed 9). The golden's pose names its tilt,
  so it did not move with this (it moved with the doors, 0.125%: looked
  at, the same town).
- The pinch is left as it is. Ledger: the Q/E, top view, edge drag and
  pinch rows carry the decision; the tilt row what is done.

Left for the owner: the twist as a gesture 2D did not have; thumbnails
without parked cars, on a square of sky, stand-ins for all but the
croft; the lab's detail scene's doors by seed; yaw and zoom not kept
between visits. The moon's side is with the other builder.

Checks after all of this: lint and format:check clean; `npm test`
241, 41 and 220 pass; test:3d box, city, detail, detail-near and emblem
ok (no golden moved); test:contract all passed (125 s); `test:play3d --
--prod --jobs=2` all parts passed (948 s; golden 0.000% against the one
rewritten for the doors). pan3d not run (the machine is shared): its
poses name their tilt.
