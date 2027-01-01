# The rules: the economy, as the cities ask for it

What things cost, who lives and works where and the treasury are the game's. The
world knows nothing of it: it is the cities in it that ask, `CityService` of its
second argument (`cities.rules`, `city.rules`), by the calls below and no others.
They have none of their own: without, a city throws - made, opened or its
founding quoted, in the page and on a worker alike. The city builder's are
`packages/city-sim-rules` (`src/economy.js`, its skill `economy`; its worlds are
made with them by `/world` newWorld); `fixtures/freerules.js` is the least cities go
on, everything free, and `core/rules.test.js` plays a world of them. `City` reads
its services by the names it always had, so a save, a digest and a screen read
the same.

| call                                                           | what it gives                                                                                                                                 | who asks                                                                                                                          |
| -------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `start`                                                        | what a city is founded with, resources                                                                                                        | `City.quoteFounding`                                                                                                              |
| `prices` `{clearTile, digTile, terraformTile, terraformWater}` | money a tile; `terraformWater` times more                                                                                                     | `City` (clear, demolish, dig, fill, terraform), `citybuildings` (a site's trees)                                                  |
| `costOf(code, look)`                                           | resources to put it up; a variant's by its own code, a road's by `look.material`                                                              | `citybuildings` (test, quote, build, pave), `City` replace; the view, what floats up over one with no `expense` (`view/tools.js`) |
| `upgradeCost(code, level)`                                     | money to the next level, -1 for none                                                                                                          | `City#quoteUpgrade`                                                                                                               |
| `open(city)`                                                   | the services below, made, listening to nothing: `City` calls `init`, stats first, then its own water and roads, population, its own buildings | `City`                                                                                                                            |
| `tick(building, city)`                                         | nothing: pays and charges for a tick of it, `producing` and `demanding` on it written. Every building of a city every tick: hot               | `Buildings#ticked` (set as the first city comes), once burnt, fallen and the like are seen to                                     |
| `income(city, building)`, `budget(city)`                       | the last tick's money, of a building and of all                                                                                               | `City#getBuildingIncome`, `#getBudget`, for the screens                                                                           |
| `want(city, building)`                                         | what it goes without, a word of the game's, or null                                                                                           | the view, over the building (`view/labels.js`); the cities' check (`fixtures/cities/check.js`)                                    |
| `wordFor(want)`                                                | that in words                                                                                                                                 | the view (`view/labels.js`)                                                                                                       |

What `open` gives, and what of each the cities call:

| service      | the cities call                                                                                        | who                                                                                                                                                                                                      |
| ------------ | ------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `resources`  | `hasEnough(cost)`, `hasEnoughResource(name, n)`, `sub(cost)`, `subResource(name, n)`, `getResources()` | `City`, `citybuildings`; `getResources()` whole `citybuildings` quoteSelection, which reads any resource of a cost in it, and `toJSON`; its `.money` the digest and what was made while away (`citysrv`) |
|              | `save()`, `load(data)`                                                                                 | `City` save, load                                                                                                                                                                                        |
| `stats`      | `init()`; `getCityResourceProduce()`, `getCityResourceDemand()`, `getCityBuildingMaintenanceCost()`    | `City`; its deprecated `toJSON`                                                                                                                                                                          |
| `population` | `init()`, `getPopulation()`, `getCapacity()`                                                           | `City`; the digest (`citysrv`), how busy its roads are (`cityroads` network); `toJSON`                                                                                                                   |
|              | `getResidents(building)`                                                                               | `cityroads` (which part is the city), a region's save (`citysrv`)                                                                                                                                        |
|              | `save()`, `getJoining()`, `load(data)`                                                                 | `City` save, saveHead, load                                                                                                                                                                              |
| `jobs`       | nothing                                                                                                | the rules and the screens                                                                                                                                                                                |
| `lab`        | `due()`, `getAvailableBuildings()`, `save()`, `load(data)`                                             | `City`, `citybuildings`                                                                                                                                                                                  |

## Must hold

- The order `City` calls `init` in is who is told of a tick, and of a building
  gone, first: `city-sim-rules`' `order.test.js` holds it.
- `resources.sub` and `subResource` of nothing are not the same where a city
  has no money written down (a save without it): each is asked where it was.
- Functions are not posted: a page, its worker and its server each make their
  worlds by the same `make` (core.md, A game in it), the rules in it.
- The view asks `cities.rules`, the screens with no
  world yet `city-sim-rules/prices` and `/worth`.
- Nothing here imports them, nor has a price, a tax or a keep of its own
  (`npm run lint`; `core/rules.test.js`).
- How many a building holds (`citizenCapacity`, `jobs`, `needsJobs` of its
  data, `bedsAtLevel`, `jobsAtLevel`) is the world's: citygen balances by it. How
  many it holds as it is, going without nothing, the city's (`City#bedsOf`,
  `#jobsOf`, `#missing`).
- What the city builder's come to is held by value in `city-sim-rules`.
