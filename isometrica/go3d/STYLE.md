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

## Open

Palette, light (round 02), ground by climate, water, snow, night - and the
owner's fine-tuning of all of the above.
