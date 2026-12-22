# 10-world - the big world: fast, cached, off the main thread

The owner: "the big world, scalability, all this stuff, cache performance
when you generate the terrain meshes ... the trees". Read first:
`.claude/skills/go3d/SKILL.md` §2, `CONSTRAINTS.md`,
`isometrica/go3d/knowledge/world-costs.md` (what costs what today),
`steps/09d-ground/REPORT.md` (the ground as it is now: smooth mesh, the
map texture, the shader). Work in this tree on branch
`claude/beautiful-pasteur-4f8cho`; do not commit.

## Measure first

A scripted long pan and a zoom out and in (a tool under
`isometrica/tools/go3d/` or in `measure.mjs`): per frame the main
thread's longest task, chunks meshed, Terragen blocks computed, bytes
held, draw calls and triangles. Software GL here: frame times are not
evidence, main-thread task lengths and counts are. Report before/after.

## Build, in this order (stop cleanly where time runs out)

1. Terragen blocks and ground meshing off the main thread: the existing
   `terragen/ground.worker.js` (unused by view3d) or a mesher worker;
   typed arrays transferred, never copied; no main-thread task over ~8 ms
   from the ground while panning. The view shows what it has and fills in.
2. A mesh cache: chunks left behind are kept by a byte budget (LRU) and
   come back without re-meshing; edits invalidate by the Feed.
3. Coarser ground further out: far chunks at lower resolution (every 2nd,
   4th grid point) with no cracks at level borders, the map texture
   keeping the kinds and the waterline right.
4. Trees at scale: far trees cheaper (the owner allows decals/impostors
   as the far level), bounded by budget when zoomed out; no popping line.
5. The climate cache thrash and every car in the fog stepped in full
   (world-costs.md): fix what the measurements show matters.
6. The ground shader's noise from a small noise texture (50-60 integer
   hashes a fragment now; the reviewer flagged phones) - same picture.
7. `test:play3d -- --prod` back under ~300 s (580 s now; CI 17 minutes):
   find what got slow (the painted ground at start? per-seed parts?).
8. A whitish ragged smear along some road kerbs in seed 9's town where no
   snow lies - find and fix.

## Rules

- Data-oriented; generic parts (an LRU by bytes, a worker pool, a mesh
  decimator) go to `shared/` with tests and a bench. No URL switches.
- The picture does not change except far levels: goldens stay, or say
  exactly why one changed. 09c's and 09d's reviewed results must hold.

## Done means

lint, format:check, `npm test`, bench, build, build:lab, test:3d,
test:contract, `test:play3d -- --prod`, test:core, cities, traffic,
shares - all pass, run by you; the pan measurement as a check with bounds.

## Report

`steps/10-world/REPORT.md`, kept current: the measurements before and
after, per item done / not, what you did not verify. A senior reviewer
checks the running game after you. Hand back <30 lines.
