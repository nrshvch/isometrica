# The rules: the economy, as the world asks for it

What things cost, who lives and works where and the treasury are the game's.
The world asks them of one object, `Logic` options `rules` (`world.rules`,
`city.rules`), by the calls below and no others: `fixtures/freerules.js` is
the least a world goes on, everything free, and `core/rules.test.js` plays one
on it. Without the option `Logic` throws, in the page and on a worker alike. The
city builder's are `core/rules.js`, the only file of the world that may import what they are made of (the same test):
`core/city/{citypopulation,cityjobs,cityresources,citystats,laboratory}`,
`worth`, `gatherreq`, `research*` - on their way to `city-sim-rules`
(`docs/restructure/ECONOMY.md`). What is made of them is the world's still:
`City` reads its services by the names it always had, so a save, a digest and
a screen read the same.

| call                                                           | what it gives                                                                                                                                 | who asks                                                                                                                          |
| -------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `start`                                                        | what a city is founded with, resources                                                                                                        | `City.quoteFounding`                                                                                                              |
| `prices` `{clearTile, digTile, terraformTile, terraformWater}` | money a tile; `terraformWater` times more                                                                                                     | `City` (clear, demolish, dig, fill, terraform), `citybuildings` (a site's trees), `commands` clear                                |
| `costOf(code, look)`                                           | resources to put it up; a variant's by its own code, a road's by `look.material`                                                              | `citybuildings` (test, quote, build, pave), `City` replace; the view, what floats up over one with no `expense` (`view/tools.js`) |
| `upgradeCost(code, level)`                                     | money to the next level, -1 for none                                                                                                          | `City#quoteUpgrade`                                                                                                               |
| `open(city)`                                                   | the services below, made, listening to nothing: `City` calls `init`, stats first, then its own water and roads, population, its own buildings | `City`                                                                                                                            |
| `tick(building)`                                               | nothing: pays and charges for a tick of it, `producing` and `demanding` on it written. Every building every tick: hot                         | `building.js` onTick, once burnt, fallen and the like are seen to                                                                 |
| `income(city, building)`, `budget(city)`                       | the last tick's money, of a building and of all                                                                                               | `City#getBuildingIncome`, `#getBudget`, for the screens                                                                           |
| `want(city, building)`                                         | what it goes without, a word of the game's, or null                                                                                           | the view, over the building (`view/labels.js`); the cities' check (`fixtures/cities/check.js`)                                    |
| `wordFor(want)`                                                | that in words                                                                                                                                 | the view (`view/labels.js`)                                                                                                       |

What `open` gives, and what of each the world calls:

| service      | the world calls                                                                                        | who                                                                                                                                                                                                                         |
| ------------ | ------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `resources`  | `hasEnough(cost)`, `hasEnoughResource(name, n)`, `sub(cost)`, `subResource(name, n)`, `getResources()` | `City`, `citybuildings`; `getResources()` whole `citybuildings` quoteSelection, which reads any resource of a cost in it, and `toJSON`; its `.money` the digest (`server.js`), what was made while away (`citypersistence`) |
|              | `save()`, `load(data)`                                                                                 | `City` save, load                                                                                                                                                                                                           |
| `stats`      | `init()`; `getCityResourceProduce()`, `getCityResourceDemand()`, `getCityBuildingMaintenanceCost()`    | `City`; its deprecated `toJSON`                                                                                                                                                                                             |
| `population` | `init()`, `getPopulation()`, `getCapacity()`                                                           | `City`; the digest, `congestion`; `toJSON`                                                                                                                                                                                  |
|              | `getResidents(building)`                                                                               | `cityroads` (which part is the city), a region's save (`regions.js`)                                                                                                                                                        |
|              | `save()`, `getJoining()`, `load(data)`                                                                 | `City` save, saveHead, load                                                                                                                                                                                                 |
| `jobs`       | nothing                                                                                                | the rules and the screens                                                                                                                                                                                                   |
| `lab`        | `due()`, `getAvailableBuildings()`, `save()`, `load(data)`                                             | `City`, `citybuildings`                                                                                                                                                                                                     |

## Must hold

- The order `City` calls `init` in is who is told of a tick, and of a building
  gone, first: `city-sim-rules`' `order.test.js` holds it.
- `resources.sub` and `subResource` of nothing are not the same where a city
  has no money written down (a save without it): each is asked where it was.
- Functions are not posted: a worker's world is given its rules by whoever
  starts it (`core/serve` third argument; the game's `server.worker.js`);
  `view/host.js` leaves them out of the options it sends; a worker given none
  opens no world, and the page's console says so.
- A page, its worker and its server each have them from
  `city-sim-rules/economy`; the view asks `world.rules`, the screens with no
  world yet `city-sim-rules/prices` and `/worth` (`npm run lint`: no import of
  the files above outside this package and that).
- How many a building holds (`citizenCapacity`, `jobs`, `needsJobs` of its
  data, `bedsAtLevel`, `jobsAtLevel`, `City#missing`) is the world's: citygen
  balances by it, the traffic goes by it.
- What the city builder's come to is held by value in `city-sim-rules`.
