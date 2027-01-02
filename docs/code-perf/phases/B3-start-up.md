# B3 - the start

**Why here, not last.** The longest freeze measured anywhere is the start
(REVIEW.md, 1; `tools/code-perf/review/load.mjs`): `makeEarth()` one task of
3.85 s on the page's thread (`apps/city-sim/src/ui/session.js` ->
`isometrica/land`), and again on the worker (3.9 s); then 0.97 s (`attach`:
the ground's skins 335 ms, the cars' textures) and 0.82 s (the first frame,
B2). Four times slower that is about 15 s of a page that does not answer.

**To do.** The Earth made once, on the worker, its fields handed to the
page (transferred or shared) or kept by seed between visits; `attach`'s
textures made off the thread or over frames. Held: terragen's pins, the
map's check (`map:world -- --check`), `test:same3d`.

**Done when.** No task over 200 ms on the page's thread from the address
to the first frame, here; the time to the first frame in the ledger.

## The brief as first written (2027-01-01)

**Why last.** A city generated, a world's map made, a sound made on its
worker, the game loading: once a session or at a click. The standard asks
only rules 9 and 12 of it. It is here to be measured for long single calls
on the page's thread (loading to the first frame; a city generated with the
page waiting), not to be rewritten.

**Whose.** `packages/isometrica/src/citygen`, `packages/terragen` (a world
made), `packages/isometrica-view/src/{worldmap,audio}`, the game's start-up
(`apps/city-sim/src`).

**Done when.** The time to the first frame and to a generated city is in
the ledger, with what was worth doing about it done.
