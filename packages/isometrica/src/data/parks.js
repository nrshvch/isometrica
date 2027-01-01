/**
 * Parks in the catalogue, one to a footprint; they need nothing, earn nothing.
 * See packages/isometrica/.claude/skills/generators/buildings.md (Parks).
 */
import BuildingClassCode from "./classcode";

//over the houses' codes (data/houses)
var BASE = 5000;

var PARKS = [
  { footprint: "1x1", name: "pocket park" },
  { footprint: "1x2", name: "park" },
  { footprint: "1x3", name: "long park" },
  { footprint: "2x2", name: "town park" },
  { footprint: "2x3", name: "city park" },
  { footprint: "3x3", name: "central park" },
];

function code(park) {
  var size = park.footprint.split("x").map(Number);

  return BASE + size[0] * 10 + size[1];
}

/**
 * Every park there is, as data/buildings has its buildings, by code.
 */
function buildings() {
  var out = {};

  PARKS.forEach(function (park) {
    var size = park.footprint.split("x").map(Number);

    out[code(park)] = {
      sizeX: size[0],
      sizeY: size[1],
      buildingCode: code(park),
      classCode: BuildingClassCode.municipal,
      constructionTime: 20000 + 10000 * size[0] * size[1],
      name: park.name,
      //drawn out of parts, see client/compoundbuilding
      compound: {
        gen: "parks",
        footprint: park.footprint,
        sizeX: size[0],
        sizeY: size[1],
      },
    };
  });

  return out;
}

export default { code: code, buildings: buildings };
