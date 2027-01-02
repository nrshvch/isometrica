# B7 - the view's frame

**Where it stands.** A frame at rest is 3.1 ms of script here (three's
`render` 0.74, the traffic 0.5), and the whole scene and its shadow map are
drawn again every frame - 561,006 triangles, 54 calls - because the cars
and the day's light move every frame. Not drawing what cannot have changed
is the battery's largest saving and is not this program's to decide: it is
the GPU's (`/gpu-test`) and the owner's word, since nothing may be drawn
differently. What is left of the script is below.

## The brief as first written (2027-01-01)

**Why.** What runs every frame whatever is in sight: the view's own 7-20 KB
and whatever it makes three.js do again.

**Whose.** `packages/isometrica-view/src/view3d/{view3d,cars,animals,sky,
words,marks,felling,buildings,castmap,cutaway,ghost,fade}.js` (their
per-frame parts), `packages/engine/three`,
`packages/isometrica-view/src/view/{herds,fells,puffs,walker}.js`,
`apps/city-sim/src/ui/{hold,session}.js`, `apps/city-sim/src/ui/world/Hud.jsx`
(what it reads a tick).

**Done here** (`6a8362d` and the commit after): `View3D.frame` and what it
calls marked `@hot`; the cast map's pass, the buildings' and the felling's
updates without a function made a frame; instance pools with a depth
material of their own by kind (three no longer looks the shadow pass's
program up twice a frame: 9 KB) and one kept upload range; the look from
the eye to the ground (`seenAt`) through a typed scratch (2.4 KB -> 0); the
camera's keep-after-rest timer re-armed, not made a frame.

**Left.**

- `Vehicles.update` (`view3d/cars.js`) about 3 KB a frame of its own:
  suspects `made.has(region[car.slot])`, `NAMES.indexOf`, `kind.keys.indexOf`.
- `view/herds.js`: `clear`, `toSegment`, `step`, `area`, `pointIn` - fractions
  boxed between them (rule 11), `pointIn` a fresh pair.
- `top` in `view3d.js` 3 KB while the camera moves (`heightAt`'s fractions).
- `words.js draw`: a record a label a draw (`drawn`, read by tests), a
  closure; `marks.js update`: closures and a pair a layer (only when dirty);
  `sky.js set`/`step`, `castmap.js fit`, `engine/three` `ChunkLod.update`,
  `Orbit.apply`: not yet marked - `hot/no-alloc` finds only calls to
  unmarked helpers in them.
- `Hud.jsx read()`: every tick an object and three formatted strings to find
  nothing changed.

**Held by.** `npm test -w engine -w isometrica-view`, `npm run test:3d`,
`test:contract`, `test:same3d`, `test:play3d` parts that touch what changed.

**Done when.** Every function `View3D.frame` reaches at rest is marked, and
at rest the view's own (without three's `render`) is under 3 KB a frame.
