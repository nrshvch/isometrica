# Round 01 - the block: which way should the 3D world look?

Phase: P3 Model: large - the directions set every asset after them
Branch: claude/beautiful-pasteur-4f8cho

## Question

The owner chose a new art direction: low-poly, the screen-pixel look gone,
textures may be pixelated "in voxels like, e.g. as minecraft did". Show the
same small scene in four clearly different directions so the owner can pick
one, or a mix. Options, not a finished style.

## Read first

- `.claude/skills/go3d/SKILL.md` §2 (performance designed in), §6 (rounds);
  `CONSTRAINTS.md`; `brief.md` (OPTIONS.md's form).
- `isometrica/go3d/knowledge/threejs.md` - the budgets: a building about
  830 triangles at the full level (290-1,970), 40 simplified, 10 as a box;
  levels by chunk; windows and trees instanced up close.
- `isometrica/lab/3d/standin.js`, `detail.js`, `city.js`; `shared/mesh`.
- For what exists in the world (reference for content, not for look):
  `isometrica/.claude/skills/generators/` (houses, shops, trees), and the
  catalogue rows of two or three houses and a shop in `isometrica/src/data/`.
- Web research, briefly: how current low-poly city builders and voxel-
  texel games get their look (texel density, palette size, light, outline
  or none, roof language). Notes with sources to
  `isometrica/go3d/knowledge/artref.md` (as-of header, external).

## Do

1. The scene, the same in every option: a short street on a gentle slope
   with a small cliff behind - three houses of different catalogue
   footprints, one shop, a road with a junction, two tree kinds, a lamp,
   a parked car, ground of two kinds meeting, a strip of water. Built from
   fixed data, not a generated city.
2. Four directions, each a module that builds that scene:
   - A: texel - flat geometry, pixelated textures at one texel density
     (say 16 a tile), nearest filtering, a small palette; made by code in
     a first `shared/texel` (with tests and a bench);
   - B: faceted - no textures, flat-shaded facets, vertex colour, more
     shape (bevels, roof overhangs, chunky trees);
   - C: soft toy - smooth gradients in vertex colour, rounded or chamfered
     forms, warm ambient, soft shadow;
   - D: your own best proposal, different from A-C (say why).
     Each with its full level and its simplified level (the round shows both:
     the look must survive the switch), inside the budgets; day and night
     (windows and the lamp lit at night, without a light per lamp).
3. Lab: `3d.html?scene=round1&opt=a|b|c|d&time=day|night&level=0|1`,
   orbitable, keys to flip option, time and level without reloading.
4. Stills for the owner in `isometrica/go3d/rounds/01-block/`: one contact
   sheet PNG (4 options × day and night, the same camera, about 1600 px
   wide) and one close-up sheet; made by a script in the round's folder so
   they can be remade. Look at them yourself and fix what reads badly
   before finishing: an option must be a fair best effort.
5. `OPTIONS.md` there: each option in a sentence, its counts in this scene
   (triangles full and simplified, texture bytes, draw calls), what it
   costs per building family to produce by code, what it rules out, how it
   takes snow, night and weather later; the program's pick and why.
6. Goldens are not added for options (they will change); `test:3d` stays
   as it is.

## Done means

- The page shows all four, both times, both levels, no console errors;
  the sheets exist and each option is recognisably its own direction.
- `npm run lint`, `format:check`, `npm test`, `npm run bench`,
  `npm run test:3d`, `npm run build:lab` pass.

## Don't

- Touch `src/view3d`, `src/client`, city-sim, the engine's 2D parts or any
  kept code. Commit, push, fetch or merge.

## Report

`rounds/01-block/REPORT.md`, under 50 lines: what each option is, the
counts table, what you would pick, what surprised you, what the owner
should look at first.
