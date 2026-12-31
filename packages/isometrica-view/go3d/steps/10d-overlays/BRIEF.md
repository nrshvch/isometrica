# 10d-overlays - what 2D drew over the world, as it was

`2D.md` here is the specification: what 2D drew, with paths (at
`8032b30^`) and numbers, and what 3D has today. Read it, the last
section of CONSTRAINTS.md (the owner's words) and the skill's rule "2D's
code is the specification"; read 2D's own code where 2D.md is short.
Replicate; do not redesign. Pixels of 2D's frame at zoom 1 become the
same size on screen at the matching 3D zoom and scale with the ground
as the grid does (`view/grid.js` is the model for a width as numbers).

## Build

1. The tap that hides (2D.md 1-2): a tap on nothing, no tool up, hides
   the words over buildings, the cities' names, the grid and the city
   border; it comes back as 2D's did. State in `src/view/`, not the game.
2. `view3d/marks.js`: lines with a width in screen pixels by zoom and a
   dash, lying on the relief, drawn as 2D layered them (the border under
   roads and buildings; selections over everything).
3. The city border as 2D's: width, dash, colour, inset, on the relief;
   its other lines (amber for what stands apart, the faint detached
   parts, the border as it would be while placing).
4. The tools' marks as 2D's: selection tiles' border and fill, handles,
   the ground tool's picked tiles and dashed rings, the looked-at
   building's outline, buildings fading round a selection.
5. The ghost: the building being placed drawn as its model at 2D's two
   opacities; the road preview as the real road pieces joined to their
   neighbours.
6. Words: a price tag over every footprint and the floating words as
   2D's (font, colours, stroke, rise); the words over buildings ("no
   water", a site's percent, an upgrade's); a water tower's reach.
7. Keys Q/E, T, N as 2D's.

The grid stays as the owner set it in 10b (3 px, blackish, a switch);
the owner's later words win over 2D wherever he has spoken. Every other
difference left goes in REPORT.md as a list for the owner.

## Verify

Unit tests for the numbers (widths by zoom, dashes on relief, the hide
state's transitions). play3d: the tap hides and each way back; the
border dashed and its width in pixels at two zooms; a ghost while
placing; price tags. Shots (jpg) of each item beside 2D.md's numbers.
All checks of the house; docs and skills made wrong fixed.

## Added 2026-12-23 (from 10e's review, round 2)

- 2D's save held the quarter turn and the tile looked at, and the game
  reopened there (`client/cityman.js`: keepTurns, keepView,
  openWhereLeft at `8032b30^`). 3D does not: a city reopens at its start.
  Replicate: the place and the yaw (3D's free yaw, not a quarter) kept
  with the city the way 2D kept them, and reopened there; the tilt stays
  as 10e keeps it (the owner: "should simply preserve last tilt").
- A twist at the lowest tilt nudges the tilt up (30 to 31.3 on a 30
  degree twist: the fingers' midpoint wobbles against the cap). The
  opening tilt is that cap, so it drifts: a twist must not tilt.
- The tilt is saved 300 ms after the camera rests; save it on the page
  being hidden too.
- The owner, 2026-12-22: no time on placeholder buildings.
