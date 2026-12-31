# 09d-ground - the ground smooth, its transitions, snow, ice, the light

Read first: `.claude/skills/go3d/CONSTRAINTS.md` (last section: the
owner's words), `SKILL.md` §2, `steps/09c-fidelity/REPORT.md`,
`knowledge/world-costs.md`. The reference is 2D: `shared/gen/terrain.js`,
`core/climate.js`, `core/surface.js`, `view/weather.js`, and the deleted 2D
view on `origin/main` (`git show origin/main:isometrica/src/client/<file>`

- its lighting, cloud shadows, snow, ice and tile transitions). Work in this
  tree on branch `claude/beautiful-pasteur-4f8cho`; do not commit.

## Design and build (design is yours; write it in the report first)

1. Smooth ground. Drop the hard-edged, per-face-lit look: light and shade
   on the ground vary smoothly (normals shared/averaged across tiles;
   cliffs' walls and deliberate breaks stay sharp). The tile grid stays
   readable as a crisp grid, as in 2D, so players can place things - e.g.
   drawn in the ground's shader from tile coordinates, not from lighting.
   Must hold at every zoom (fades, no moire) and on slopes.
2. Transitions between ground kinds: water-land (shore), snow-no snow,
   sand-grass and every other pair 2D blended - no hard tile-square
   colour steps where 2D had a transition.
3. Ice where 2D had ice; snow on the ground by the same climate and
   weather numbers as 2D.
4. Light: "vibrant, warm" as 2D was - match 2D's daytime palette and
   contrast (sun colour, ambient, tone mapping, colour space; check no
   double gamma or washed-out output). Shadows stay.
5. Cloud shadows moving over the ground as 2D had, from the same weather
   and wind numbers, in the shader (no extra geometry passes).

6. Roads under snow: 2D's lighting pass gave roads packed snow and
   drifts; 3D's roads get none (09c's review). Carry it by the same
   numbers.
7. Dark squares under woods (the wood's floor tile colour) and the snow
   zone's hard edge - both seen by 09c's reviewer - go with item 2.

## Rules

- Cost counts: ground is chunks of 48 re-meshed from the Feed; normals
  across chunk edges must match without re-meshing neighbours on every
  edit more than needed. Report bytes and vertices per chunk before and
  after, and the mesher's bench (`shared/mesh`: tests and bench updated).
- No URL switches. Goldens change (say which).
- Checks where they can be written: normals continuous across a chunk
  edge; a road/flat tile's shade equal across neighbours; grid line
  present at a tile edge in a rendered frame.

## Done means

lint, format:check, `npm test`, bench, build, build:lab, test:3d,
test:contract, `test:play3d -- --prod`, test:core, cities, traffic,
shares - all pass, run by you. Screenshots beside the report: `smooth.png`,
`grid-near.png`, `grid-far.png`, `shore.png`, `snowline.png`, `ice.png`,
`sand.png`, `light.png`, `clouds.png`.

## Report

`steps/09d-ground/REPORT.md`, kept current: the design, per item done /
not, numbers, what you did not verify. A senior reviewer checks the
running game against 2D after you. Hand back <30 lines.
