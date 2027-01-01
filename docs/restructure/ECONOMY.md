# The economy into city-sim-rules: the plan

Design B, by the owner's word of 2027-01-01, done: how it goes now is in
`packages/city-sim-rules/.claude/skills/economy`, what the world asks of it in
isometrica's skill `buildings`, rules.md. The paths here are as they were before,
under `packages/isometrica/src/`. Must hold: saves, digests, frames, generated cities
and every pin the same; old faults stay; isometrica never imports the rules.

## Whose is what

- The game's, whole files: `core/city/{citypopulation,cityjobs,cityresources,citystats,laboratory}.js`,
  `core/worth.js`, `core/research*.js`, `core/gatherreq.js`.
- The game's, gathered in `core/rules.js` by step 2: what a building makes and
  costs a tick, income, budget, `costOf`.
- The game's, its numbers inside the world's files still, read by the rules
  alone (`core/rules.test.js`): the prices in `core/config.js`; `costOf` in
  `core/levels.js`; `costShare` in `core/roadrules.js`; in the class data
  `constructionCost`, `producing`, `demanding`, `taxPerResident`.
- The world's: buildings, roads, area, water, construction, saves, shares, and
  how many a building holds (`citizenCapacity`, `jobs`, `needsJobs`): citygen
  balances by it, traffic goes by it. Who lives and works there is the game's.

## Three designs

- A. Numbers and formulas alone (400 lines): people, jobs, taxes stay. Half of it.
- B, recommended. The economy an object given to `Logic` (`options.rules`:
  prices, costs, `open(city)` for treasury, population, jobs, lab, stats,
  `tick`, `want`); 1,400 lines moved, 300 rewritten. `City` reads `city.rules`
  and keeps its property names. A city throws without rules.
- C. The whole City out (6,000 lines): waits for the multiplayer program, whose
  open questions (R9, R10) say where City is cut.
  The owner's direction since (2027-01-01): the world knows no rules, it is
  there, and games are built in it - a city uses the world, the world is handed
  nothing of a city. B's `options.rules` is a step on the way, not the end.

What B needs: a worker entry of the app's own (functions are not posted to a
worker); `city-sim-rules/economy` apart from `index.js`, which stays without
imports; the view's price tags and wants asked of the world's rules; the lab
allowed to import `city-sim-rules`; the played headless tests given the rules.
The order of listeners is behaviour (tick: stats, population, buildings, city,
then each building as it went up; `buildingRemoved`: water, roads, population,
buildings): `open` does no `init`.

## Steps, each green by itself

1. [x] Pins, no code moved: costs, income, upkeep, tax, upgrades of every code;
       two Earth towns tick by tick; hashes of the frames, on the worker and in
       shares; the listeners' order. In `city-sim-rules` (its `CLAUDE.md`), asked of
       a city, so that they stand while the code moves; the frames in `test:earth` too.
2. [x] The seam, the code of today behind it as the default: `core/rules.js`,
       each call and who asks it in isometrica's skill `buildings`, rules.md. Of the
       world nothing else takes in the files above; outside it there are left
       the view (`view/labels.js`: `worth`; `view/tools.js`: `constructionCost`), the
       game (`ui/catalogue/buildings.js`, `ui/world/WorldHud.jsx`) and
       `city-sim-rules/replacing`.
3. [x] `city-sim-rules/economy` handed to every world of the game: the page's,
       its worker's (the app's own entry, `src/server.worker.js`; one with no rules
       refuses a page that has some), the server's. The view asks `world.rules`
       (`wordFor` added to them, a want in words). The screens up before any world
       is ask `city-sim-rules/prices` and `/worth`, so that a page's first load
       still has no core in it. Lint keeps the economy's files from everybody else.
4. [x] The test tools take the rules, each world made in a test or a tool given
       them by name: nothing but `core/rules.test.js` is on the default any more.
       `test:core`, `test:cities` and `test:shares` are `city-sim-rules`' now
       (`tools/`): what they hold by value (treasuries, people, wants, saves, frames)
       is a town's on the game's economy, which isometrica may not import, and one
       named to them by a flag would have been the same import unseen. Their
       checks of the world alone went with them, whole, rather than be cut in two.
       Their places and pins stay (`isometrica/fixtures/earth.js`), and so does
       `test:traffic`, on an economy that asks nothing: of a city it drives the roads
       alone, and its pins held. The lab may import `city-sim-rules`.
       What isometrica plays by itself: `core/rules.test.js`, a town on free rules
       played, mirrored, saved, on a worker and in shares.
5. [x] The numbers move: `city-sim-rules/src/numbers.js`, a row a code, written out
       of what the running code said and the same of all 159 (a variant goes by
       its type's). Gone from the class data, `core/config`, `levels`, `roadrules`.
6. [x] The services, `worth.js` (`card.js`), `produce` and `demand` (`books.js`),
       `core/resources.js` and the market, which nothing asks. `needsJobs` stays the
       world's (`data/houses`): citygen asks it too.
7. [x] The default goes: a city throws without rules (a world with none in it
       goes on: the owner, 2027-01-01), in the page and on a worker
       alike, so that the page need not tell its worker to have some. Done first,
       then 6, then 5: while isometrica had a default it could not be without the code,
       nor the code, there, without the numbers. Lint keeps the economy's files out of
       isometrica, `core/rules.test.js` its numbers; what it is made of is asked for
       by city-sim-rules' entries alone. Before any of it, the pins a verifier of step
       4 found missing; `test:earth` holds a tick of each of its cities too
       (`townpins.js` BOOKS): till then a price could change and leave it green.

A verifier compares: `BASELINE.md`'s hashes, every Earth pin unedited,
`test:core`'s save hashes, old saves in new code and back, play3d by check
name, `test:server`, the bundles.
