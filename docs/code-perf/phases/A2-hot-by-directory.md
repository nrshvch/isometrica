# A2 - hot by directory

**Why.** Where code is hot by what it is, every function is held to the
standard unless it says why not - so that what a later session writes there
is held without its asking.

**To do.** `hot/no-alloc` given a list of directories in
`eslint.config.mjs` where every function is checked as if marked, a
function let be by `@cold <why>` over it. A directory at a time, its
findings fixed, then on: `shared/{typed,spatial,mesh,detmath,scalar,rows}`,
`world-sync`, `engine/three`, `terragen/src`, `isometrica/src/traffic` -
about 1,200 findings today. Then `ground/src`, `view3d`, `isometrica/src/core`
as B and A3 reach them. Not `shared/gen` (4,395 findings in code that runs
once a kind: B2 moves its run instead) and not the screens.

**Done when.** The list is in `eslint.config.mjs` and lint is clean; each
library touched has its tests and bench run (`packages/shared/CLAUDE.md`).
