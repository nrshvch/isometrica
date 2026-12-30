# 17-ground - the ground in one store of three axes

The owner, 2026-12-29. The ground is stored truly in three axes and every
edit of it lives in that store; the mesher, the look and the game stay. The
decisions are in `docs/decisions.md` (The ground); `AUDIT.md` here is what a
fresh pair of eyes found in the code before anything was written. The
prototype: branch `claude/ground-3d-prototype`, `isometrica/lab/ground-3d`.

Nothing new for the player. Old saves may fail to open. The ground as it was
stays behind `?ground=old` until the owner has compared the two.

## The store (`src/ground/`)

A library of isometrica's, no view and no core in it, to be a package later.

- **The base** is the generator's height at a grid point. Nothing is kept for
  ground nobody touched.
- **A tile's column** is its surfaces from below: rock ends or rock begins,
  each with four corner heights, whole steps, and a height in the middle
  where the tile's split does not give it (a ball's). Rock and air samples are
  worked out of it, never kept: a sample cannot say where a corner is.
- The top surface is said by grid points where all four tiles agree, by the
  tile's own corners where they do not: `gridPoints` and `own` as they are
  now, moved in here with `lean` (kept apart: plans go by the ground without
  it). Under and over it: the spans dug and heaped, sparse, by tile.
- **Sideways** offsets of a wall's points, quarters of a tile, by grid point and
  height, for walls steeper than 45 degrees. The point owns them, not a tile.
- **One form for one ground**: spans that touch are joined, and what comes to
  be as the generator has it is dropped, so what is dug and filled again leaves
  nothing in a save.
- `after(plan)` lays a plan over it without copying. Whole numbers only; a
  brush's roots are rounded before they are stored.
- **Cells** (names, floors to build on) are a layer over it: a name points at
  the air over a floor. `core/hollows.js` keeps the names and the rules.

## The rules the tests hold

1. Untouched ground: today's triangles, every one.
2. A layer of rock has its lower bound in it, not its upper one; in the tile's
   middle the lower bound is **rounded down** to a step. (Without that a flat top
   over a ceiling from 6 to 7 has no sample and is a hole: AUDIT B2.) Lost is
   only rock with nothing over the tile's middle.
3. A roof a step thick holds and comes to nothing at a mouth. A wedge with
   two corners a step thick holds, but where those two are across the split
   from each other: it is nothing thick in the middle.
4. A ball's corners and steep side: the angles, at 3, 5, 8, into flat ground,
   a wall, a ceiling. Digging raises no corner.
5. No open edge, no triangle through another, in any scene.
6. Noise on dug walls; none where something stands in that cell.
7. The prototype's meshes, scene by scene, are fixtures. Where the library
   differs on purpose the test says so and the owner is told.

## What the audit changed

- **Tiles on corners of their own are still drawn by a second pass** over the same
  store (`ledge.js`): Surface Nets has one vertex there and loses a single
  pulled corner, 32 of 32 tried. It is as today; it must be told which surface
  it draws, for now it drops the triangles of a tunnel under it as well.
- `CRUST` is also what keeps two hollows from overlapping and the ground from
  being lowered into a cave. In its place: a step of rock at the least in the
  tile's middle, and no overlap. `STOREY` stays 8 by itself.
- The tiles' mesh stays where a chunk has no cliff, no dug span near and no tile
  on its own corners: out of the field it takes 13-16 ms instead of 5, on
  the page's thread.
- What stands holds the walls of its own cell, not of its tile's column.
- Daylight, floor or wall, and dryness need a place of their own in the vertex,
  or a tunnel's floor grows grass.
- Skirts stay, and stop over a hollow, for both kinds of chunk.
- Saves: new record kinds and a version, an old one refused in words; the
  server's digest gets a hash of the edits, not their number alone.

## Parts, in order; each committed and pushed by itself

1. [x] The audit, this plan, the decisions written down.
2. [x] The library: store, field, skin, ball; fixtures, tests, a bench. The game
       does not use it yet.
3. [x] Checked by the prototype's own session against its scenes.
4. [x] Goldens and counts of today's cliffs, shaped and dug ground in `test:3d`,
       taken before the move.
5. [x] The core on it: Terrain, Hollows as names, saves, the digest, `CRUST` out.
6. [x] The view on it: chunks, skirts, colours, picking, castmap, the cutaway;
       `?ground=old`. Done by `view3d/fieldmesh.js` and one material that reads the
       marks; the lab's scenes the same but the tunnel, whose goldens of before are
       in `go3d/goldens/old/` (`test:3d -- --ground=old`).
7. [x] All checks, an independent review, the prototype's session again (done:
       two faults found and fixed, a cave opened by a lean, a tunnel notching the
       ground over it). On the GPU runner (`ground3d-skol`, `ground3d-dvsp`):
       the same pictures but the tunnel, 2 to 4 draw calls fewer, triangles
       within 0.2%; frame times old and new within the runs' own spread (pan 4.5
       to 6.1 fps new, 3.1 to 6.9 old), both runs disturbed by other work there.
8. [x] The owner decided on 2026-12-30, for the restructuring into packages
       (`docs/restructure/PLAN.md`): `?ground=old` goes, uncompared. Deleted with
       its goldens; what the tests compared to it is kept as hashes
       (`src/ground/fixtures/frozen.json`).

After his word only: packages (the generator, the ground, isometrica).

## Not in it

Tools, brushes in the UI, tunnels for the player, moving old saves over, shares
on a server digging (`core/share.js` refuses, as now).
