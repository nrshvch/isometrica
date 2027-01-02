# B8 - the tools and the overlays

**Not measured.** Nothing yet says what a drag costs: measure first (T1's
tool with a drag's phases), then decide whether this is worth a phase.

## The brief as first written (2027-01-01)

**Why.** A drag of a selection, a road's run previewed, the ground pulled:
a frame's work for as long as a finger is down. `view/tools.js` alone has
112 functions made in functions.

**Whose.** `packages/isometrica-view/src/view/{tools,selection,handles,
relief,outline,roadplan,shaping,plane,labels,fade,pick,level,solids}.js`,
`packages/isometrica-view/src/view3d/{marks,ghost,words,input}.js`,
`packages/shared/{tileray,raybox,strokes}`.

**First: measure.** A phase in `test:alloc3d` for each: a selection dragged,
a road's run dragged, the ground tool dragged - frames of a held pointer
moved a step a frame.

**What to do.** What runs a pointer's move is hot; what runs at its down
and up is cold. Marks re-made only for what changed.

**Held by.** `npm test -w isometrica-view`, `test:contract`,
`test:play3d -- --tools`, `-- --shaping`, `test:same3d`.

**Done when.** A drag's frame allocates no more than a frame at rest plus
what is named in the ledger.
