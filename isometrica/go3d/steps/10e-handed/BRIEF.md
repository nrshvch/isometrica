# 10e-handed - the 3D world is 2D's mirror image: put it right

Found by the model verifier (`steps/11-models/REVIEW.md`, finding 1 and
3, `review-emblem-mirrored.jpg`, `review-no-shadow-left-lane.jpg`): the
world's y goes onto three's z as it is, which swaps left and right. In
the running game +x goes up-left on the screen where 2D had it up-right;
traffic that keeps right in 2D drives on the left; firms' emblems read
backwards. 2D's code is the specification (the skill's rule): the same
world must look the same way round.

## First, establish the facts

From 2D's code at `8032b30^` (the projection in the engine and
`isometrica/src/client`, the camera's turns, `core/rotation.js`): which
way +x, +y and up go on the screen at the opening view and at each of
2D's quarter turns; which side traffic keeps; which way a building's
turn faces its door; where north and the sun stand. Write it in `2D.md`
here with paths and lines, and the same facts for 3D today, measured in
the running game. Do not take the verifier's word for the cause.

## Then fix it at the root

One mapping from the world's (x, y, height) to three's space, right
way round, in one place every part reads (`view/contract.js` has the
units; look for every `(x, h, y)`), not a flip patched on per part.
Everything that turns with it must come out as 2D's: the ground and its
normals and winding (page, worker, stand-ins, skirts), water, trees,
buildings and their turns, roads' pieces and joins, cars' headings and
lanes, picking (`shared/tileray`, `view/pick.js`) and the tools' drags,
marks and words, the camera's opening yaw and which way a drag turns it,
north, the sun's and moon's path, the shadow map, the relief's shadow
field, the clouds' slant and drift by the wind, thumbnails, the lab's
pages (3d, models, contract). The models' own sides must not swap either:
an emblem reads forwards, a door is on its 2D side. If one scale of -1
at the scene's root is tempting, weigh it honestly (winding, normals,
lights, text) against changing the mapping.

## Verify

- Unit test of the mapping; play3d checks: at the opening view +x goes
  the way 2D's did on the screen; a car on a straight road is on the
  right of its road by its heading; a firm's emblem is not mirrored (a
  picture compared with its flip); a tap picks the tile under it after
  the change; a building's turn faces as the core says.
- Shots beside 2D's layout for the opening view of seed 9's town.
- Goldens will all move: rewrite them and say so; look at each one.
- All the house's checks; docs (`docs/view.md`, CLAUDE.md lines).
  REPORT.md: the facts, the cause, the fix, what else was found the wrong
  way round, differences from 2D left (for the owner), not verified.
