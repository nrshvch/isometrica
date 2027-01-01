# city-sim-rules - the city builder's rules

What the game decides and its server has to decide the same, or a screen has
to tell the same as the world does: numbers and ids, headless. Its `src` may
import `isometrica` and `shared` alone, and takes no global of a browser or of
node, by `globalThis` neither (`npm run lint` fails otherwise). No words, no screens, no saving to a place.
The cities themselves are `src/city/`, in a world of isometrica's that knows
nothing of them (skill `city`). The economy (prices, taxes, people, jobs) is the most of the rest: the skill
`economy` here says how it goes and where each part is. What it is made of is
imported by nobody else: by the entries below alone (lint).

## Entries (by the name only, `src/`)

- `city-sim-rules` (`index.js`) - `worldOptions()`: what the world is started
  with, the tick's length (`TICK`), whether the city goes on while the player
  is away, the key its cities are saved under. Imports nothing. The page
  (`apps/city-sim/src/ui/session.js`) adds the address of its server, the
  server (`apps/server/src/shares.js`) nothing.
- `city-sim-rules/start` - the generated cities offered (`SIZES`, citygen's
  ids), a new player's first town (`firstTown`: its size, `START_SPREAD`).
  Imports nothing: the random it is seeded from is drawn by the page before
  anything else loads (`apps/city-sim/src/start.js`), and citygen is loaded by
  whoever starts one.
- `city-sim-rules/cityarea` - the tiles of the city's area, and of what is
  being put down: the border drawn round it (`ui/hold.js`).
- `city-sim-rules/replacing` - what a replacement costs, as the catalogue tells
  it. The core charges the same (the test asks it for everything in place of
  everything) but where clearing is free: a site called off before its ground
  was cleared, and a building coming down already. There the card tells more
  than is taken.
- `city-sim-rules/world` - `newWorld(options)`: isometrica's world, which knows no
  game, with the city builder's cities in it on its economy (`economy.js`, no
  entry of its own; skill `city`), `citiesOf(world)` and `playOf(cities)`, what the view asks of them). Every
  world of the game is made by it: the page's, its worker's
  (`apps/city-sim/src/server.worker.js`), the server's shares and their copies, the
  lab's. The whole core comes with it.
- `city-sim-rules/prices`, `/worth` (`card.js`) - what of it the screens tell
  with no world loaded yet: a building's numbers by its code, for the
  catalogue; what one is worth, for its card.

An entry each, so that who needs one loads no more: a page's first load has no
core in it, and the server's bundle no citygen.

## Must hold

- `saves` names players' cities in their browsers: another key is every city
  gone.
- `tick` is how fast buildings go up and days go by, on the page and on the
  server alike.

## The economy's pins

What prices, taxes, people and jobs come to, held by value, asked of a city as
the player and the world ask it and never read from where it is kept, so that
the economy's code can change and the tests stand.
The worlds they play are in `fixtures/` (`play.js`, `towns.js`, `player.js`), the values in
`fixtures/prices.js` and its `*pins.js`: changed and meant to be, the failed test
says what to write there.

- `prices.test.js` - what every code costs, clears, makes, holds, is upgraded
  for; roads by material, the ground, what a city starts with, maintenance.
- `towns.test.js` - two towns on the Earth, a tick at a time, cut off, short of
  jobs, water and money, away; the frames one goes out in, from the page's
  server, a worker's and its shares'. (More of them: `test:earth`.)
- `bills.test.js` - what is charged and refused round those: nothing counted
  twice, exactly enough money and a dollar less, trees in the way, ground
  pulled and hollows, a treasury out of a save of any age.
- `test:cities -- --earth` - a tick of each city of `test:earth`'s, what its
  people pay and its trade and keep come to (`townpins.js` BOOKS).
- `people.test.js` - people out of a save of any age, leaving a town nobody
  likes (none is, in the game), marked for the next save; the laboratory.
- `player.test.js` - a player who does whatever comes to hand, 40 minutes of it
  hashed: what none of the others thought of.
- `economy.test.js` - it has all a world asks of its rules, and nothing else.
- `rules.test.js` (`fixtures/freerules.js`) - cities on an economy that asks nothing:
  what they ask of one, on the page, a worker and in shares. `ground.mirror.test.js`:
  the ground a player shapes and digs, the same in a copy. `play.test.js`: what the
  view is told.
- `worth.test.js` - a building's card and the word over it, whatever it goes
  without.
- `deeds.test.js` (`fixtures/deeds.js`, `deedpins.js`) - every command's whole
  answer and every quote's, one thing in the way after another, and who is told
  of what meanwhile, with the money gone by then and the names given: what holds
  the city while it is cut out of the world (`docs/restructure/CITY.md`).
- `kept.test.js` (`keptpins.js`) - a save's rows, an old save's too, what was made
  while away, the roads' pace by the hour, bus stops, two cities in one world.
- `order.test.js` - who of a city is told of a tick, or of a building gone,
  before whom: that is how the game goes, and nothing else holds it.

## Commands (here, or `-w city-sim-rules`)

- `npm test`.
- `npm run test:core`, `test:cities`, `test:shares` (`tools/`) - the world's
  headless tests that play a town as the game does, on its economy: what is
  held by value of them is isometrica's (`fixtures/earth.js`), how each works
  its skill `buildings` (core.md, shares.md) and `citygen`. `-- --earth`, and
  the traffic's: `npm run test:earth` at the root. `tools/world.mjs` loads
  `newWorld` beside the core, for `apps/server`'s test too: for tools and tests
  alone (lint).
