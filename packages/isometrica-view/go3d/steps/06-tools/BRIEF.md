# 06-tools - the game playable on 3D, with stand-ins

Phase: P2 (and the first of P8) Model: large - it splits the hubs' kept
halves from their 2D views Branch: claude/beautiful-pasteur-4f8cho

## Question

On `?view=3d` the tools are no-ops and nothing but ground is drawn. Can a
player found a town, build, lay roads, shape ground and demolish in 3D,
with every building a stand-in and every road a flat strip - so that all
that is left for later phases is how things look?

## Read first

- `isometrica/docs/view.md`; `isometrica/src/view/`, `src/view3d/`;
  `city-sim/src/ui/hold3d.js`, `session.js`, `bridge.js`.
- `isometrica/go3d/steps/05-switch/REPORT.md` (Left out, Surprises);
  `knowledge/seam.md` (the split hubs: `buildman`, `areaselector`,
  `terrainman`, `cityborder`, `serviceman`); `knowledge/threejs.md`
  (levels, budgets, edit costs); the lab's `standin.js`.
- isometrica's skill `buildings` (commands, sites, construction) - what a
  tool asks of the core; city-sim's skill `ui` (the tools' flow).

## Do

1. The kept halves the tools need, moved out of `client/` into `src/view/`
   (or a kept place the design names) without changing 2D's behaviour:
   the area and tile selection logic over the contract's pick and
   highlight, what a tool sends as commands, `host.js` if it is kept as the
   census says. 2D keeps working through the same code or a thin wrapper;
   move, do not fork. Where a hub is too tangled to split in this step,
   wrap it and say so.
2. `view3d`: buildings from the world as stand-in models (the lab's
   stand-in generator moved to where views may use it, three levels,
   through `ChunkLod` in chunks of 48, rewritten in place from the Feed),
   sites under construction and rubble as simple stand-ins, roads as flat
   strips on the ground following its corners, the sea and rivers as a
   flat water surface, ground coloured by terrain type and climate and
   height (snow, rock) as flat colours, the grid when a tool is on, the
   city's border, highlights and the selectors' outlines.
3. city-sim on 3D: found a town, the catalogue and build, roads, the
   ground tools, demolish, inspect - through the same UI code as 2D.
   `thumbnail(code)` an offscreen render of the stand-in, cached.
4. Tests: `test:contract --view=3d` with "build: the view shows it" now a
   check, not a note; `test:play3d` gains VERIFY L6 scenarios 4-6 and 8
   (build on flat and sloped ground through its site, a road across a
   slope joined to the network, demolish, save and reload, and a save made
   in 2D opening in 3D); L4: instance and strip counts equal the core's
   building and road counts on a generated town of two seeds; count
   bounds for the town zoomed out (draw calls, triangles) as a test.
5. Docs as they become wrong: `docs/view.md`, the CLAUDE.md files, city-
   sim's `ui` skill, `ROADMAP.md`, `VERIFY.md`.

## Done means

- The L6 scenarios pass on `?view=3d`; the counts match the core's.
- 2D unchanged: `npm run perf` hashes equal, the world's fingerprint
  identical to a build of HEAD before your change, `test:contract` on 2d.
- `npm run lint`, `format:check`, `npm test`, `bench`, `test:3d`,
  `test:core`, `test:cities`, `test:traffic`, `test:shares`,
  `npm run build` pass.

## Don't

- Style anything (round 01 is with the owner: flat colours, stand-ins);
  add cars, sound, light by the hour or weather (P5, P7); change a rule of
  the world; touch `isometrica/lab/3d/round1` or `go3d/rounds`.
- Commit, push, fetch or merge.

## Report

`isometrica/go3d/steps/06-tools/REPORT.md`, under 60 lines: result, what
moved out of `client/` and what was only wrapped, evidence with counts,
what still does nothing on 3D, surprises, follow-ups, questions.
