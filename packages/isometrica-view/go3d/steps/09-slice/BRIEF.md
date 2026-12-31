# 09-slice - one of each, all the way through

Phase: P4-P6, depth first Model: large - the converter is what every asset
after it goes through Branch: claude/beautiful-pasteur-4f8cho

## Question

The game plays on stand-ins. Take exactly one of each thing all the way -
the game's own asset converted to a 3D model, with levels of detail,
placed, built, demolished, saved, tested - so that breadth afterwards is
only "more rows". And make the picture read: ground as ground, water as
water, roads as roads.

## Read first

- `.claude/skills/go3d/SKILL.md` §2 (depth first; performance designed in;
  demos by URL); `CONSTRAINTS.md` (the last entries);
  `isometrica/go3d/STYLE.md`; `STATE.md` (Known wrong).
- `isometrica/go3d/knowledge/threejs.md` (levels, budgets);
  isometrica's skill `generators` (isobox, how a house is made of boxes,
  cuts and materials; vehicles; roads); `src/shared/gen/isobox.js` in
  ranges (`box`, `cut`, `MATERIALS`, the scene a generator returns before
  it is painted).
- `src/view3d/buildings.js`, `standin.js`, `cars.js`, `ground.js`;
  `rounds/01-block` option B (`lab/3d/round1/b.js`, `kit.js`) for the look.

## Do

1. **The converter** (`shared/` where generic, tested, benchmarked): a
   generator's scene - boxes, cut planes, materials - to a model in typed
   arrays: closed faceted geometry, hidden and coincident faces removed,
   colour by vertex from the material; where a material carries detail
   that would cost geometry (brick, slate, windows) a small texture made
   by code (colour, and a normal or bump map where it reads) - the owner
   allows and wants textures for this. Three levels from the one scene:
   full, simplified (fewer boxes, detail in the texture or vertex colour),
   box. Deterministic; unit tests on closedness, bounds inside the
   footprint, budgets.
2. **One house** from the catalogue through it (a common small house the
   generated towns use), **with one variation** (the generator's own:
   another roof or colour by its seed), on the ground by its site and
   foundations on a slope; every other building stays a stand-in. Its
   construction site and its rubble readable (the generators have sites).
3. **One road kind** (asphalt): a real road surface on the ground with
   its markings and kerb, junctions and bends joined, ramps on slopes.
4. **One car** converted from `shared/gen/vehicles.js`' box model, every
   car drawn as it (colours by record), pitched on ramps, instanced, with
   a far level.
5. **Trees** to the owner's notes (STYLE.md): the fir of two or three
   three-sided pyramids on a tall three-sided pyramid trunk; an oak of a
   few low-poly blobs; where `core/ambient` `getTree` says; instanced per
   chunk, a far level (a decal or a flat patch of wood colour on the
   ground), gone from tiles built on (Feed SCENERY).
6. **The picture reads**: ground colours by climate and height that look
   like land, cliffs' walls as rock, a shore; water with a surface that
   does not stripe or fight the sea bed; the city's border as a thin line,
   not a fill; cleared lots as earth. One sun, soft ambient, a shadow map
   that covers what is in view. No day and night yet.
7. **Fix what other start towns broke** (STATE, Known wrong): the fog on
   high ground, the car on the new road, the draw-call bound - and make
   `test:play3d` run its checks on three start seeds.
8. Tests: unit tests for the converter; L4 counts with models in place;
   count bounds zoomed in and out as tests; goldens updated once at the
   end (say so in the report with before and after).
9. The lab's `3d` page gains `?scene=asset&code=<code>&level=` - one
   converted asset alone, orbitable (the seed of the asset viewer).
10. Docs where they become wrong; STYLE.md gains what you settled (as
    proposals for the owner's fine-tuning, marked so).

## Done means

- A production build at its plain address shows a generated town where the
  converted house (both variations), the road, the cars and the trees are
  what one sees first; screenshots near and far in the step's folder; you
  looked at them and fixed what read badly.
- `npm run lint`, `format:check`, `npm test`, `bench`, `test:3d`,
  `test:contract`, `test:play3d` (dev and `-- --prod`), `test:core`,
  `test:cities`, `test:traffic`, `test:shares`, `npm run build`,
  `build:lab` pass.

## Don't

- Add a second house, road kind or car model (breadth is later); sound,
  day and night, weather. Change a rule of the world. Commit, push, fetch
  or merge.

## Report

`isometrica/go3d/steps/09-slice/REPORT.md`, under 60 lines, kept current:
result, the converter's shape and its numbers (triangles and bytes per
level for the house, car, trees), counts for a town near and far,
surprises, what a second asset of each kind will cost, follow-ups. If you
run short: converter and house first, then road, car, trees, picture,
seeds - each finished before the next; say what is left.
