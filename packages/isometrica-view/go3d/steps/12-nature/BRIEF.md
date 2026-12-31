# 12-nature: brief

The owner (CONSTRAINTS.md): all the tree kinds, cactus, stumps, fallen
trunks, rocks, snowy tops, wild creatures; "we don't have pine trees".
`2D.md` beside this is the audit of what 2D had, with files and lines:
it is the task. 2D's code (`git show 8032b30^:<path>`) is the
specification; the placement rules are already shared and unchanged
(`core/woods.js`, `core/ambient.js`, `data/trees.js`, `data/rocks.js`,
the generators): the work is models and the view.

## Build

1. Every kind the world grows, as its own model from its generator
   (shared/gen/trees.js): oak, beech, ash, alder, birch each its own
   crown; the pine as 2D's (tall bare red trunk, tufts on a spiral of
   branches); spruce; snag, stump, log, crossed logs; dead tree, dry
   stump, dry log, dry logs; cactus (both forms), prickly pear (both).
   Both seeds a kind. Three levels to the fog, instanced, one draw a
   kind and level at most (fewer if kinds share a pool); the far level
   keeps silhouette and colour (step 11's lesson: nothing changes in
   front of the player at a switch; nothing finer than a pixel drawn as
   geometry).
2. Stones: the four used pictures and their mirrors, where `getRock`
   puts them, same pattern.
3. Snow on them by `Climate.snowAt` as 2D's pass did (leaves at most
   0.7, none on trunks), on stones and dead wood as 2D did.
4. The two bears (`bear`, `polar`) from shared/gen/animals.js, placed
   and moving by 2D's rules (ranges, chances, never leaving a region),
   in `view/herds.js`'s pattern (typed columns, a pool a kind, drawn by
   what is in sight).
5. Felling: a tree taken by a bulldozer falls as 2D's (shudder, over,
   lie, fade, dust), a blast's knocked-over trees lie and are kept as
   2D kept them; bare earth after, grass back as 2D's clock says.
6. Planted trees (the catalogue's codes): drawn where planted.
7. Everything lit by the light step's one model (sky.js hooks), casting
   and taking shadows as trees do now; picking and the tools treat them
   as 2D did (a tap on a tree picks what is behind).

## As 2D, unless the owner says otherwise (listed for him)

Only the two bears; bears take no heed of roads or buildings; no stump
left after felling; trees do not sway in the wind.

## Counts and tests

- Measure draw calls and triangles near and far on seeds 9, 1, 14
  before and after; play3d's and pan3d's bounds hold or are raised with
  the reason written (a savannah and a stony shore now have things on
  them).
- Unit tests: each model builds at each level within a budget, levels
  keep height and mean colour; the bears' rules against 2D's numbers.
- play3d: every grown kind found drawn where the core says on a seed
  that has it (a savannah seed for cacti, a north for polar bears),
  stones likewise, a level switch on a wood and on a savannah within a
  bound, a tree felled by a bulldozer and by a blast.
- The lab's models page: every kind, turntable sheets in this folder.
- `REPORT.md`: built against each item, numbers, pictures beside what
  2D's generator paints, every difference from 2D for the owner.
- LEDGER rows in the same commit.
