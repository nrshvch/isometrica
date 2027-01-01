# 09 - what runs once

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
