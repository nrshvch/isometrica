---
name: modelling
description: Checklists for making or converting anything the 3D view draws - buildings, cars, animals, trees and stones, ground, light, overlays - learnt from the go3d reviews and the owner's looks (what failed, why, how to see it before they do). Load before modelling a new building, vehicle, animal or plant, adding a level of detail, or reviewing one.
---

# Modelling for the 3D view - what we learnt

Each rule here was paid for with a failed review or a remark of the
owner's. How the code works is in isometrica's `generators` skill
(`packages/isometrica/.claude/skills/generators/models.md`); this one is
what to check.

- [buildings.md](buildings.md) - farms, houses, lots, sites, ruins
- [vehicles-animals.md](vehicles-animals.md) - cars, buses, cows, bears
- [nature.md](nature.md) - trees, cacti, stones, snow on them, dust
- [world.md](world.md) - ground, grid, light, shadows, fog, overlays,
  streaming, memory

## The order of work

1. Read the owner's words (`.claude/skills/go3d/CONSTRAINTS.md`, newest
   last): they win over 2D and over this file.
2. Read 2D's generator and its code (`git show 8032b30^:<path>`): the
   boxes are the specification of what is there - sizes, colours, places,
   variants - not of how it is built.
3. Decide for every part: shape, paint, or gone (below).
4. Model, then levels, then the shadow's shape, then snow.
5. Look at it: the lab's models page, a turntable, then in the game beside
   its neighbours. Go through the checklist. Only then the reviewer.

## Shape, paint or gone

- **One body.** What is one mass in life is one closed skin: no boxes on
  boxes, no step where the real thing has a smooth line. In 2D the pixels
  hid the joints; in 3D every one shows.
- **Geometry only for depth or outline**: a porch, a chimney, wheels, a
  taxi's sign, a roof's pitch.
- **Paint (colour, bump) for the rest**: glass, doors, beams, trim, a
  panel's seam, fur, a roof's rim. The owner says so each time: "simple
  textures and bump maps rather than separate polygons".
- **Gone** for what was a line of pixels and has no size in life (a ridge
  drawn as a row of boxes becomes a low cap on both slopes).
- What repeats finer than a pixel at some distance (crop rows, tiles,
  ribs) is never geometry there: the shader draws it and fades it to its
  mean by `fwidth`.
- Soft things are a few big primitives, faceted.

## Checklist: every model

Shape

- [ ] Says what it is at a glance, from eight sides, from above, and at
      the opening zoom. If a bear is taken for a wolf, it fails.
- [ ] No part sticks out that would be flush in life; nothing floats,
      sinks, or leaves a gap; no hairline where parts meet (share the
      corners, or overlap well inside).
- [ ] Slopes where life slopes. Proportions against a tile, a door, a lane
      and the rest of the set.
- [ ] The way round is right: emblems read forwards, the door is on the
      side the core says (`space.js`: the world hangs under one mirror).
- [ ] Faces wound outward, tested on the finished model turned, leaned and
      placed on a slope - against each part's own centroid, not a point
      guessed for it (leaning trunks were inside out three reviews long).
- [ ] No crease on one flat pane made of two faces lit apart.

Light and weather

- [ ] Casts and takes shadows **in the game**, not only in the lab (cars
      had none; the lab page turned them on by itself).
- [ ] Looked at by day, low sun, night, under a cloud, in the fog, in snow.
- [ ] Goes darker with the ground round it: its material goes through
      `sky.js` `lit`.

Variety and states

- [ ] Every look, colour, layout and state 2D had (site, burnt, rubble,
      parked and leaving), or a line in the report naming what is missing.
- [ ] Its picture in the catalogue is the model.

Price

- [ ] Triangles a level counted and held by a test; near, in-between and
      furthest views inside play3d's bounds on seeds 9, 1 and 14, eight
      ways round. The worst view is often a diagonal of seed 1.
- [ ] Culled when out of sight, shadow pass too; repeated things
      instanced; a pool grown by `InstancePool#grown`, never by hand.

## Checklist: levels of detail

- [ ] The outline, the colours and the amount of light hold across every
      switch, for every state: green, light snow, deep snow, desert.
- [ ] Compared at the distance where it switches, at the game's own
      levels, zooming **both** ways: coming out from near, a chunk keeps
      its finer level (hysteresis), so counts are higher that way.
- [ ] The check counts **the kind's own pixels** (how many, mean colour,
      sunlit ones). A mean over the whole picture passed trees that lost
      a third of themselves: the picture is mostly grass.
- [ ] A new check is run on the old, bad model first, and fails there.
- [ ] Drop parts by the pixels they cover, never by rank ("the n
      biggest"): farms lost their lawn and roofs that way. What is dropped
      tints what it lay on.
- [ ] A thing's base stays to the last level: lawn, trunk, roof.
- [ ] The far shape stands upright, is as wide and as light as the near
      one, not a splinter that leans.
- [ ] Look at the border between two levels while zoomed out: the eye
      finds a line across a wood at once.
- [ ] The last level can keep its detail in the shader (the far spruce: 3
      triangles, its tiers and snow found per pixel).

## How the look is judged

- Give the pictures to a fresh eye (`go3d-model-verifier`,
  `go3d-reviewer`), with the code and not your conclusions. The builder's
  own "passes" was wrong in the first round of every step.
- Pictures are of the final build. Those shot before the last trims are
  marked so or shot again.
- A bound is never raised to pass without saying so; first look for what
  can be trimmed. A measure is taken the worst way, not the handy way.
- The container's GL is software: counts, bytes and pictures are evidence,
  frame rates are not. What needs a real card is said to the owner.
- Bytes are measured while panning (`test:pan3d`), not standing still: a
  still view read 90 MB where a pan held 108.
