# B2 - a model's first build

**Why here.** The worst single frames of a pan are a plant's model first
built on the page (`Trees.build` -> `treesOf` -> `plantModel`: 31 ms, 135
at four times slower), and the first frame has `Buildings.build` ->
`lookModels` -> `convert` 470 ms (REVIEW.md, 1). The generators run once a
kind: they are not to be rewritten to the standard, their run is to leave
the page's thread - on the worker, or made ahead at the build and loaded -
or be spread under a budget of ms a frame.

**Done when.** No model's first build is a task over 16 ms on the page's
thread at four times slower; the models the same by value
(`view3d/pins.test.js`).

## The brief as first written (2027-01-01)

**Why.** The generators (`isometrica/src/shared/gen`, 944 KB - the most
allocating code in the repository by count) run when a kind of building,
vehicle or plant is first wanted, and a chunk's buildings and roads are
written when it comes in sight: on the page's thread, in one call. A long
one is a frame lost; the one freeze found so far was here (a cache of six
houses).

**Whose.** `packages/isometrica/src/shared/gen/**`,
`packages/isometrica-view/src/view3d/{models,standin,buildings,roads,
carmodels,plantmodels,animalmodels,detail}.js`, `packages/shared/{boxmodel,
loft,layers,mesh}`.

**First: measure.** In `test:alloc3d`, or a tool of its own: every call of a
generator and of a chunk's build timed (ms, bytes), the longest told, and
how often the same thing is built twice. The caches' sizes against what is
asked of them (`houses.js` KEEP 6, `oldtown.js` KEEP 4).

**What to do.** Rule 12 first: nothing built twice. Then the build itself
as warm code: one writer and one working room a build. Do not rewrite the
generators' lists of boxes to the hot rules - they are data written as code,
run once; count what a build costs, not how it reads.

**Held by.** `view3d/pins.test.js` (the models by value), `npm run test:3d`,
`test:same3d`, the go3d model checks.

**Done when.** No single build is longer than a frame on the measured
scene, or what is named in the ledger with why; nothing is built twice.
