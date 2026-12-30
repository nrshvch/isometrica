/**
 * The town's own buildings in the catalogue: church, town hall, fire
 * station, square.
 * See packages/isometrica/.claude/skills/generators/buildings.md (The town's own).
 */
import BuildingClassCode from "./classcode";

//over the flats' new layouts (data/flats)
var BASE = 9000;

//kind: which of them - a hundred each, its footprint within that
var CIVIC = [
  {
    kind: 0,
    footprint: "square",
    size: [1, 1],
    name: "town square",
    cost: 1200,
    upkeep: 3,
    time: 20000,
  },
  {
    kind: 1,
    footprint: "church",
    size: [1, 2],
    name: "church",
    cost: 15000,
    upkeep: 25,
    jobs: 2,
    time: 120000,
  },
  {
    kind: 2,
    footprint: "townhall",
    size: [1, 2],
    name: "town hall",
    cost: 30000,
    upkeep: 60,
    jobs: 14,
    time: 150000,
    requires: { road: "cobble", water: true },
    townHall: true,
  },
  {
    kind: 2,
    footprint: "townhall-wide",
    size: [2, 1],
    name: "town hall along the street",
    cost: 30000,
    upkeep: 60,
    jobs: 14,
    time: 150000,
    requires: { road: "cobble", water: true },
    townHall: true,
  },
  //its engines out onto the street, its hydrants on the water
  {
    kind: 3,
    footprint: "firehouse",
    size: [2, 2],
    name: "firehouse",
    cost: 20000,
    upkeep: 50,
    jobs: 10,
    time: 140000,
    requires: { road: "cobble", water: true },
    //its fire engines and how far off a fire it sends one to, tiles
    //(core/responders); where each stands at home on its apron, in pixels
    //of its picture as painted (shared/gen/civic firehouse), facing its
    //front: before its bays, clear of the house, each wholly on a tile -
    //drawn with that tile's piece of it (client/responders seat); an
    //engine is 24 by 7.5 (shared/gen/vehicles)
    station: {
      engines: 2,
      reach: 32,
      bays: [
        [13.5, 14],
        [36.5, 14],
      ],
    },
  },
];

function code(civic) {
  return BASE + civic.kind * 100 + civic.size[0] * 10 + civic.size[1];
}

/**
 * Every one there is, as data/buildings has its buildings, by code.
 */
function buildings() {
  var out = {};

  CIVIC.forEach(function (civic) {
    var data = {
      sizeX: civic.size[0],
      sizeY: civic.size[1],
      buildingCode: code(civic),
      classCode: BuildingClassCode.municipal,
      producing: {},
      demanding: {
        money: civic.upkeep,
      },
      requires: civic.requires,
      constructionTime: civic.time,
      constructionCost: {
        money: civic.cost,
      },
      name: civic.name,
      //drawn out of parts, see client/compoundbuilding
      compound: {
        gen: "civic",
        footprint: civic.footprint,
        sizeX: civic.size[0],
        sizeY: civic.size[1],
      },
    };

    if (civic.jobs) data.jobs = civic.jobs;
    //where the city is: its part of the roads, and its middle (core/city/
    //cityroads)
    if (civic.townHall) data.townHall = true;
    //a fire station: what it sends out to a fire (core/responders)
    if (civic.station) data.station = civic.station;

    out[data.buildingCode] = data;
  });

  return out;
}

export default { code: code, buildings: buildings };
