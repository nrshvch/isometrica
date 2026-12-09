/**
 * The snow bench: a few buildings, roads and trees out in the cold, the
 * snow on them as the lit pass lays it (engine rendering lit.md, Snow) - as
 * the climate has it, or as much as the page asks for.
 * See isometrica/.claude/skills/lab/benches.md.
 */
import Core from "../../src/core/main";
import Climate from "../../src/core/climate";
import Lighting from "../../src/client/lighting";
import Trees from "../../src/data/trees";

var Terrain = Core.Terrain;

//the ground the scene stands on, tiles from the middle of the bench: its
//corner with the least x and y, and how far it goes
var X = -9,
  Y = -6,
  W = 19,
  H = 13;

//how warm it is there, °C, for each ground the page offers: the arctic,
//just past where the snow starts, and the green
export var GROUNDS = [
  { value: -17, label: "arctic, −17°" },
  { value: -12, label: "the snow's edge, −12°" },
  { value: 15, label: "green, 15°" },
];

//what stands on it, each [code, x, y, rotation]: along the back of the
//road an office tower with its plaza, a block of flats with a yard, a town
//house and a pair of semi-detached houses; in front of it a farmstead
var BUILDINGS = [
  [2126, -8, -5, 0],
  [440, -5, -4, 0],
  [4112, -1, -4, 0],
  [4222, 2, -4, 0],
  [4012, 3, 2, 0],
];

//the trees, by kind and where: pines and firs at the end, along the front
var TREES = [
  ["pine", -8, 2],
  ["spruce", -7, 2],
  ["pine", -6, 3],
  ["spruce", -8, 4],
  ["pine", -4, 2],
  ["spruce", -3, 4],
  ["pine", 7, -4],
  ["spruce", 8, -3],
  ["pine", 8, -5],
];

/**
 * @param world {World} the bench's world (lab/bench/world)
 */
export function Scene(world) {
  this.world = world;
  this.heat = GROUNDS[0].value;
  this.lay();
  world.look(0, -1);
}

/**
 * The ground laid as warm as it is now (heat), and everything on it put up
 * again: the trees snowed over where the ground is snow.
 */
Scene.prototype.lay = function () {
  var world = this.world,
    heat = this.heat,
    codes = Trees.codesByKind();

  Climate.setHeat(function () {
    return heat;
  });
  world.ground(X, Y, W, H);

  world.road(-9, -1, 19, false, "asphalt");
  world.road(1, 0, 5, true, "gravel");
  world.road(6, -5, 4, true, "cobble");
  BUILDINGS.forEach(function (b) {
    world.put(b[0], b[1], b[2], b[3]);
  });
  TREES.forEach(function (t) {
    var tile = world.tile(t[1], t[2]),
      cold =
        Climate.groundAt(Terrain.extractX(tile), Terrain.extractY(tile)) ===
        "snow";

    world.put(codes[(cold ? "snow" : "") + t[0]][0], t[1], t[2], 0);
  });
};

/**
 * Warmer or colder there, °C (GROUNDS).
 */
Scene.prototype.warm = function (heat) {
  this.heat = heat;
  this.lay();
};

/**
 * As much snow as k, 0..1, on what is built - or, given null, as much as
 * the climate has there (core/climate snowAt).
 */
Scene.prototype.snow = function (k) {
  Lighting.snow(k);
  this.world.client.game.requestFrame("snow");
};

/**
 * How much snow the climate has on what is built there, 0..1.
 */
Scene.prototype.climateSnow = function () {
  var middle = this.world.tile(0, 0);

  return Climate.snowAt(Terrain.extractX(middle), Terrain.extractY(middle));
};
