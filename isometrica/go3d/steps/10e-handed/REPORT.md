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

Also: the view opens at yaw 225 (`OPENING_YAW`); a drag or twist turns
the ground with the finger as before (the contract's yaw now counts 2D's
way, so play3d's twist check expects +45 where it had -45); thumbnails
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
- Which way 2D's two-finger twist turned was not read from its code; 3D
  keeps what it did: the ground goes round with the fingers.
- The lab's art round 1 scene (`lab/3d/round1`) is left as it was.

## Not verified

Frame rates and a real GPU; snow, night and rain pictures after the
change (the play checks of hours, shadows and clouds pass); thumbnails
but the croft's; the lab pages by hand (only their still pictures);
step 11's sheets not redrawn.

## Shots

`opening-before-after.jpg`, `opening-3d-beside-2d-layout.jpg`,
`near-road.jpg`, `emblem-left-right.jpg`, `thumbnail-4013.jpg`.
