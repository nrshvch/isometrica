//TODO add shack http://en.wikipedia.org/wiki/Shack
//TODO add oldschool trailer house

//TODO !!! BUILDINGDATA HAS CIRCULAR DEPENDENCIES -> Core need BuildingData and vice versa; ATM it works as it is, but be aware

import namespace from "../core/namespace.js";
import BuildingCode from "./buildingcode";
import BuildingClassCode from "./classcode";
import RenderLayer from "./renderlayer";
import Flats from "./flats";
import Offices from "./offices";
import Shops from "./shops";
import Houses from "./houses";
import Parks from "./parks";
import Civic from "./civic";
import Oldtown from "./oldtown";
import Trees from "./trees";

var Core = namespace("Isometrica.Core");

var buildingData = (Core.BuildingData = {});

//one of the trees, picked at random the way a house is (see house) - and
//the same ones the world grows on its own (see core/ambient)
buildingData[BuildingCode.tree] = {
  //not offered: the world grows them by itself
  hidden: true,
  sizeX: 1,
  sizeY: 1,
  buildingCode: BuildingCode.tree,
  classCode: BuildingClassCode.tree,
  constructionTime: 0,
  name: "tree",
  //painted, see data/trees
  variants: Trees.variants(RenderLayer.buildingsLayer),
};

//the heaps of rubble a building blown up leaves on every tile of the
//building itself (core/blast, client/explosion) - of the same debris
//a building coming down leaves for the bulldozers, but running on into the
//heaps on the tiles next to it as one pile, lying on the ground as it
//slopes (shared/gen/stones pile, client/rubble); and, the same kind, the
//wreck of what was only its yard, no heap on it, what it was kept to be
//drawn wrecked (look.wreck, client/buildingview). Of the tree class, as a
//tree planted is: nobody's, nothing it makes or costs, no concrete under it;
//gone as soon as anything is built over it, or cleared away - a bulldozer
//pushing it off (client/buildman hold) - and kept in the save till then
var RUBBLE_BASE = 6900;

buildingData[BuildingCode.rubble] = {
  hidden: true,
  //it lies the way the heaps round it do
  canRotate: false,
  sizeX: 1,
  sizeY: 1,
  buildingCode: BuildingCode.rubble,
  classCode: BuildingClassCode.tree,
  constructionTime: 0,
  name: "rubble",
  //one kind of it, under the four codes there were kinds of it once
  variants: [1, 2, 3, 4].map(function (k) {
    return {
      buildingCode: RUBBLE_BASE + k,
      sprites: [
        {
          x: 0,
          y: 0,
          z: 0,
          //the middle of the tile at its lowest corner's height - a
          //stone's, as much further down the picture as a tile can rise
          //(shared/gen/stones PILE_RISE)
          pivotX: 32,
          pivotY: 40,
          //a heap on its own on the flat; the one drawn is the one as the
          //heaps round it are, on its slope (client/rubble)
          path: "gen/scenery/pile/rubble/00000000/0000",
          pile: "rubble",
          layer: RenderLayer.buildingsLayer,
        },
      ],
    };
  }),
};

buildingData[BuildingCode.road] = {
  hidden: true,
  //a road's piece follows its neighbours, never the way it was put down
  canRotate: false,
  size: 0x11,
  sizeX: 1,
  sizeY: 1,
  buildingCode: BuildingCode.road,
  classCode: BuildingClassCode.road,
  //dug out, then a bed of crushed stone rolled in, then the asphalt
  //(client/roadworks) - nothing drives on it till then
  constructionTime: 40000,
  name: "road",
  //drawn as client/roadview draws it (shared/gen/roads)
  sprites: [],
  roadGates: [
    [1, 0],
    [0, -1],
    [-1, 0],
    [0, 1],
  ],
  waypoints: {},
  tileEffect: {
    eco: -1,
    crime: 1,
  },
  tileEffectRadius: 1,
};

buildingData[BuildingCode.cityHall] = {
  hidden: true,
  sizeX: 1,
  sizeY: 1,
  buildingCode: BuildingCode.cityHall,
  classCode: BuildingClassCode.municipal,
  //a few clerks, so that the first proper house in town has somebody
  //working before there is a shop to work in
  jobs: 4,
  constructionTime: 30000,
  name: "town hall",
  //never drawn: no city has one put up any more - a city is founded with
  //its first house (city-sim-rules), and puts up a town hall of data/civic's -
  //kept for the saves of before that have one
  sprites: [],
};

//What the houses in town need. It waters the ground around it - see
//city-sim-rules citywater - so where it goes matters.
buildingData[BuildingCode.waterTower] = {
  sizeX: 1,
  sizeY: 1,
  buildingCode: BuildingCode.waterTower,
  classCode: BuildingClassCode.municipal,
  //how far it waters, in tiles
  waterRadius: 6,
  constructionTime: 100000,
  name: "water tower",
  //drawn out of parts, see shared/gen/utilities and client/compoundbuilding
  compound: {
    gen: "utilities",
    footprint: "watertower",
    sizeX: 1,
    sizeY: 1,
  },
};

//The pump station: what a town grown past its water towers waters itself
//with - three times as far as a tower.
buildingData[BuildingCode.waterPump] = {
  sizeX: 2,
  sizeY: 2,
  buildingCode: BuildingCode.waterPump,
  classCode: BuildingClassCode.municipal,
  //how far it waters, in tiles
  waterRadius: 3 * buildingData[BuildingCode.waterTower].waterRadius,
  constructionTime: 160000,
  name: "pump station",
  //drawn out of parts, see shared/gen/utilities and client/compoundbuilding
  compound: {
    gen: "utilities",
    footprint: "pumpstation",
    sizeX: 2,
    sizeY: 2,
  },
};

/**
 * Each variant of a type (see house) made a building of its own: everything
 * the type is by the numbers, with the variant's code, name and drawing, and
 * kept out of the catalogue - that is where the type is picked. The type is
 * left with its variants' codes, for whatever puts one down to pick from -
 * all but the wild ones, which only the world puts down.
 */
function expandVariants(data) {
  var type, variant, building, code, key, picked, i;

  for (code in data) {
    type = data[code];

    if (type.variants === undefined) continue;

    picked = [];

    for (i = 0; i < type.variants.length; i++) {
      variant = type.variants[i];
      building = {};

      for (key in type) building[key] = type[key];

      delete building.variants;

      for (key in variant) building[key] = variant[key];

      building.hidden = true;
      building.variantOf = type.buildingCode;
      data[variant.buildingCode] = building;

      if (!variant.wild) picked.push(variant.buildingCode);
    }

    type.variants = picked;
  }
}

expandVariants(buildingData);

//the blocks of flats put together out of painted parts
Object.assign(
  buildingData,
  Flats.buildings(),
  Offices.buildings(),
  Shops.buildings(),
  Houses.buildings(),
  Parks.buildings(),
  Civic.buildings(),
  Oldtown.buildings(),
);

export default buildingData;
