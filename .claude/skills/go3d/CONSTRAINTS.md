# The owner's constraints

The owner's, not the program's. **No run edits this file** except to add
what the owner said, in their words, dated. Don't relitigate.

From the brief, 2026-12-19:

- The goal: "convert to 3d lowpoly graphics". Why: "having this nice world we
  have, we now want to rotate around and look in distance"; 3D "is also more
  acceptable and interesting for player today".
- "for some while it maybe developed in parallel with 2d version."
- "pixely look in screen pixels gets dropped, but textures still can have
  pixelated look, in voxels like, e.g. as minecraft did."
- Approaches specific to the pixel look are "identified and listed, most
  likely to be dropped anyways, or adapted in 3d" (INVENTORY.md).
- "instead of custom engine we use threejs or babylonjs"; the "scene graph
  and related stuff can (if needed) be replaced".
- "ui stays as-is."
- Phases, so that it stretches over many sessions.
- Verification: auto-tests of a few game mechanics ("world, panning,
  rotating, building, roads, etc"), visual ones, and unit tests "for what
  will be kept after migration". Each component - the engine's scene graph,
  its rendering, asset management, isometrica's terrain, its world assets,
  city building - covered by isolated tests, so the job splits into smaller
  jobs.
- "use agentic approach to keep context usage low, and be meaningful about
  token usage (dont sacrifice quality, pick relevant models)."
- "u can drop food-delivery game for this."

Answers, 2026-12-19:

- Camera: free orbit, tilt capped - perspective, the horizon never shows.
  The far view is a later program, not this one.
- Look: a new art direction - the generators are reference, low-poly assets
  designed afresh.
- 2D: frozen (bug fixes only), engine-perf paused, world and rules work goes
  on; food-rider is not migrated; 2D, its engine and food-rider are deleted
  at the cutover.
- Library: three.js, confirmed by a spike with a kill criterion.

2026-12-19, later:

- "migration should happen on latest terragen, so terragen is already part
  of 3d game." (The terrain program, branch `claude/terrain-plains-round08`:
  the 3D work is built on it.)
- The engine's events: "can be fixed, or some readymade npm package can be
  used, only my requirement to it is having it as performant as possible, if
  its needed at all, maybe its better to take different approach instead of
  events."

2026-12-19, on the spike:

- "ive checked on my pc the perf is ok, but you know, we still should
  follow best practices and have LoD and other perf optimizations. most
  likely as building will have all the detail then zooming out will drop
  the fps. so lod, and other perf optimizations should be applied
  (instanced batching etc etc)."

2026-12-20:

- The camera: "straight down is allowed too, tilt limit introduced only to
  hide horizon, other than that is a free rotation cam."
- The horizon: "if mountain affects the view on horizon then we can still
  have a fixed tilt angle, and just always have a fog on the horizon."
- Round 01, the look: "faceted, but will finetune and work on this later
  more". "I'm into low poly usually": a pine (more a fir) is "2 or 3
  three-sided pyramids stacked onto each other and even a bit pulled over
  onto each other", with "one tall three-side pyramid as a trunk underneath
  the most bottom leaf pyramid"; a regular tree like an oak "maybe it's
  some kind of bubble stacked"; a cloud "2 or 3 spheres".
- The order: "For now I want just that we have a world at first, the big
  world, scalability, all this stuff, cache performance when you generate
  the terrain meshes, and so on and so on, the trees, all this stuff."

2026-12-20, later - these replace what they contradict above (the new art
direction, the frozen 2D beside 3D, `?view=3d`):

- Textures are allowed: "the low poly in my case doesn't mean we don't use
  the textures at all ... the bump maps, their normal maps ... Rather than
  detailing the mesh, we can create a texture detail, so it's all allowed
  ... we should kind of leverage this". Far away: "we can draw some decals
  instead of 3D models of trees as a LOD."
- The assets: "All of our assets are already kind of low poly actually ...
  we just have to convert those to actual, maybe 3D models or some kind of
  generator."
- An asset viewer for models and their states replaces the sprite lab -
  "something to focus later on".
- Now, an alpha: "detect the features we have and migrate maybe some few
  buildings, some roads, some tool ... the whole game flow working and
  having the world, but we can skip the variety for now ... Maybe one
  variation of one building ... Some few cars maybe ... I would like to see
  some alpha."
- 2D is dropped on this branch: "we don't need the switches in the URLs,
  because I don't care about the 2D version in this branch anymore. You
  just drop it if you don't need it and make the 3D the default" - the 2D
  game lives on in other branches. "you can drop all the stuff we don't
  need".
- Demos: "you will be providing me some demos, and I'll open the URL and it
  will work right away rather than me adding some query params ... I'm
  verifying the work by simply opening the URL you provide me. That's it."
- "Let's do the migration depth first, and then we go wide ... breadth
  first."

## 2026-12-20, after the first alpha (step 09): "looks like crap actually"

- The gate: "lets proceed in such a way, that we also would have a senior
  model verifying the result before saying its time for me to look at, of
  course only the scope the step actually focuses on. The verification
  should check that 3d variant properly migrates the existing game and its
  features."
- Wrong in step 09, in the owner's words:
  - "the cars for some reason have different scales";
  - "the asphalt roads dont connect properly and have weird slopes, like a
    straight road having a slope across the road";
  - "new fir trees have their pyramids with different rotation, making
    them look weird"; "the oak is made of multiple spheres looking weird";
  - "no snow shader on them similar to what we had in 2d";
  - "shadows are broken for fir trees"; "no cloud shadows";
  - "lighting setup looks not like it was - vibrant, warm";
  - "the tile transition between water-land, snow-nosnow, sand-grass and
    any other transition"; "no ice".
- The ground's look: "would like to drop the 'hard edged terrain' openttd
  terrain look, and I would play with normals a bit, and had the
  lit/shadows on the terrain be a bit smoothed out, making a terrain look
  smooth, yet still the grid shows it as a hard looking grid as it was to
  help players place stuff - I may gave my own solution here, but I did so
  just to describe the idea, proper solution design is up to you."
  (Orchestrator's reading: this replaces "faceted" for the ground; models
  stay low poly.)
