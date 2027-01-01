# city-sim-rules - the city builder's rules

What the game decides and its server has to decide the same, or a screen has
to tell the same as the world does: numbers and ids, headless. Its `src` may
import `isometrica` and `shared` alone, and takes no global of a browser or of
node, by `globalThis` neither (`npm run lint` fails otherwise). No words, no screens, no saving to a place.
Small on purpose: the economy (prices, taxes, people, jobs) is isometrica's
until a phase of its own (`docs/restructure/PLAN.md`).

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
the economy's code can move and the tests stand (`docs/restructure/ECONOMY.md`).
The worlds they play are in `fixtures/` (`play.js`, `towns.js`, `player.js`), the values in
`fixtures/prices.js` and `townpins.js`: changed and meant to be, the failed test
says what to write there.

- `prices.test.js` - what every code costs, clears, makes, holds, is upgraded
  for; roads by material, the ground, what a city starts with, maintenance.
- `towns.test.js` - two towns on the Earth, a tick at a time, cut off, short of
  jobs, water and money, away; the frames one goes out in, from the page's
  server, a worker's and its shares'. (More of them: `test:earth`.)
- `bills.test.js` - what is charged and refused round those: nothing counted
  twice, exactly enough money and a dollar less, trees in the way, ground
  pulled and hollows, a treasury out of a save of any age.
- `people.test.js` - people out of a save of any age, leaving a town nobody
  likes (none is, in the game), marked for the next save; the laboratory.
- `player.test.js` - a player who does whatever comes to hand, 40 minutes of it
  hashed: what none of the others thought of.
- `order.test.js` - who of a city is told of a tick, or of a building gone,
  before whom: that is how the game goes, and nothing else holds it.

## Commands (here, or `-w city-sim-rules`)

- `npm test`.
