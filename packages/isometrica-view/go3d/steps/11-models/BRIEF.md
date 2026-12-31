# 11-models - models that look like the thing, cars first

The owner on step 09's models (`.claude/skills/go3d/CONSTRAINTS.md`,
2026-12-23, "Models"): the scale and proportions are liked; how they are
drawn is not - glass as another box sticking out of the body, the cabin
narrower than the body with a ridge between, decoration sticking out of
walls. Pixelation hid it in 2D; 3D shows it. Read those words first. A
model verifier (`.claude/agents/go3d-model-verifier.md`) judges every
model before the owner looks: read its questions, they are the bar.

## Design first (short, in REPORT.md, before the code)

How a generator's description becomes a model that is one body. Today
`shared/boxmodel` turns the generators' boxes (`shared/gen/vehicles.js`,
`houses.js`...) into meshes as they are. Decide and say why:

- Cars: a body lofted from a few cross-sections taken from the
  generator's own numbers per type (length, width, bonnet, cabin, boot,
  heights) - sides leaning in to a narrower roof, sloped windscreen and
  rear glass, one closed surface - with glass, lamps, grille, doors'
  lines, liveries as texture on that surface (painted from the
  generator's materials into the atlas), wheels as geometry. Likely a new
  small library in `shared/` (tests and a benchmark) and the types'
  shapes as data beside the generator.
- Buildings: walls and roofs as geometry; windows, doors, signs, bands
  and small trim as texture in the wall's plane (`view3d/detail.js`
  paints already); depth only where it matters (porch, chimney, bay,
  dormer). What rule tells one from the other, from the boxes' sizes.

## Build

1. A model page in the lab (the asset viewer the owner asked for,
   begun): every model of this step on a turntable, by level of detail,
   with its counts; the verifier and the owner use it. Plain address,
   listed in `lab/ui/pages.js`.
2. Every car type the traffic drives (saloon, hatchback, cab, police,
   van, bus, lorry, fire engine... - all of `vehicles.js` TYPES), by the
   design, three levels, one draw call a type as now, colours by
   instance; liveries and looks 2D had where the generator gives them.
   Same scale and place on the road as now (`view3d/cars.js`,
   `cars.test.js` hold).
3. The croft (code 4013, its two looks and site) by the buildings'
   rule, as the proof for buildings; then the farm if time allows. The
   stand-ins stay for the rest.

## Verify

- Unit tests: a lofted body is closed, wound outward, its widths at sill
  and roof as designed; texture coordinates inside the atlas; counts by
  level under a stated budget (a car at level 0 a few hundred triangles).
- test:3d and play3d goldens rewritten where cars and the croft show:
  say which and why. The traffic's checks (every car on its tile, one
  scale, a call a type) hold.
- Every check before handing back: lint, format:check, npm test, bench,
  build, build:lab, test:3d, test:contract, `test:play3d -- --prod`,
  test:core, test:cities, test:traffic, test:shares, test:pan3d.

## Rules

- Low poly stays: few flat-shaded faces, no smooth blobs; the look and
  palette the owner likes do not move.
- Keep `REPORT.md` current; pictures of each model (turntable strip) in
  this folder, small. Docs and skills made wrong are fixed in the same
  change (the `generators` skill gets how a model is made). Do not
  commit. Read-denied files stay unread. No URL switches.
