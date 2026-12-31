# The 3D program - style

What the rounds settled. Steps build to this, not to taste. The owner will
fine-tune it later: what is not written here is still open.

## Round 01 (2026-12-20): faceted low poly

- Low poly: flat-shaded facets, few, large, readable shapes.
- Textures are allowed and wanted where they save geometry (the owner,
  later the same day): colour, bump and normal maps - "rather than
  detailing the mesh, we can create a texture detail". Far away, decals or
  flat pictures may stand for models (trees).
- The assets are the game's own, converted: the generators' box models
  (`shared/gen/isobox.js` boxes, cuts, materials) become 3D models; what
  was painted (trees, ground, water) is made anew to the notes below.
- Trees, in the owner's words:
  - a pine, "more like a fir": two or three three-sided pyramids stacked,
    "a bit pulled over onto each other", on "one tall three-side pyramid as
    a trunk underneath the most bottom leaf pyramid";
  - a regular tree like an oak: "some kind of bubble stacked" - a few
    low-poly blobs on a trunk;
  - by the same rule anything soft is a few primitives: a cloud is "2 or 3
    spheres".
- Reference: option B of `rounds/01-block` (`contact.png`, `closeup.png`,
  the lab's `3d.html?scene=round1&opt=b`).

## Budgets (from `knowledge/threejs.md`)

A building about 830 triangles at the full level, 40 simplified, 10 as a
box. A tree: 17 at the full level in a wood (a three-pyramid fir is 9-13
with its trunk), fewer further out, then nothing but the wood's colour on
the ground.

## Proposed by step 09 (for the owner to fine-tune, not settled)

- A converted building keeps its generator's boxes as solids, faces hidden
  inside dropped, the rest whole; its materials (thatch, tiles, boards,
  plaster) a painted detail and a light bump in one R8 atlas, faded out
  from 18 to 45 units off. The croft: about 1,300 triangles full, 370
  simplified, 40 a box (over the 830 / 40 / 10 above: to cut next).
- Roads (09c): 2D's own pieces (shared/gen/roads) laid flat on the road's
  surface - asphalt 20 of a tile's 32 units wide with a gravel edge out
  of town; kerbed pavements and zebra crossings where buildings stand by
  a city's road; dashes on straights and ramps, none in junctions.
- Trees and stones since step 12: every kind its own model from 2D's plan,
  19 to 220 triangles near, 3 to 60 far (steps/12-nature/REPORT.md). Before:
- Trees (09c): sized and coloured by 2D's kinds. A fir (spruce 3 tiers,
  pine 2) 15 or 11 triangles, every tier turned the same; a broadleaf one
  five-sided crown on a trunk, 23; one pyramid (4) or a plain crown (10)
  from 30 units off, from 80 a darker wood's floor on the ground's tile.
  Snow by the climate's snowAt in the shader, on what is open to the sky.
- Cars (09c): each body type its generator's boxes, one scale.
- One sun from the south-west casting shadows within 40 units of the point
  looked at; a soft sky-and-ground ambient. Water lies 0.05 over its bed.

## The owner's look, 2026-12-25

The references for new things: the cars, the trees, the cacti, the dust,
the city border's thickness. The rules that came of it and of the reviews
are checklists in the skill `modelling`; what is to change, `TODO.md`.

## Open

Palette, light (round 02), ground by climate, water, snow, night - and the
owner's fine-tuning of all of the above.
