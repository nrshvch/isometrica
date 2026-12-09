/**
 * How warm the world is where: hot in the middle, frozen at the rim, five
 * zones (ZONES) by TEMPERATURE, LAPSE and BLEND. Never saved.
 * See isometrica/.claude/skills/generators/ground.md (Climate).
 */
import Simplex from "simplex-noise";

//the middle of the world, in tiles: a tile's x and y are 16 bits each
//(core/terrain convertToIndex)
var CENTER = [32768, 32768];

//how warm it is in the middle of the world, °C - the one setting. Every
//degree warmer moves every zone 1 / LAPSE tiles further out. As warm as this,
//the city a new player of the city builder starts on, 5,600 tiles out
//(city-sim initialcity), is in the green, and so is the delivery game's,
//15,100 tiles out - the desert and the savannah no more than the heart of
//the world; warmer, they spread out over them
var TEMPERATURE = 33;

//how much colder it is for every tile further out, °C
var LAPSE = 1 / 400;

//how far, °C, either side of where one zone gives way to the next their tiles
//are mixed - under half of the narrowest zone, the savannah's, for every
//zone to have the middle of it all to itself
var BLEND = 2;

/**
 * The zones, the hottest first - each from the temperature it starts at
 * (from) to where the one before it does: what the ground there is (a tileset
 * of shared/gen/terrain), and what water is, where it is not water - frozen
 * over. What grows in each, and the stones lying about, are core/woods FLORA
 * and core/ambient ROCKS. Another zone is another row.
 *
 * With TEMPERATURE 33, out from the middle of the world: the desert to 2,000
 * tiles, the savannah to 4,400, the green to 18,400, the arctic to 24,800,
 * and the north from there; the middle of the world's edges are -49°.
 */
var ZONES = [
  { id: "desert", name: "Desert", ground: "sand_dunes", water: null, from: 28 },
  {
    id: "savannah",
    name: "Savannah",
    ground: "savannah",
    water: null,
    from: 22,
  },
  { id: "temperate", name: "Green", ground: "grass", water: null, from: -13 },
  { id: "arctic", name: "Arctic", ground: "snow", water: "ice", from: -29 },
  {
    id: "polar",
    name: "North",
    ground: "snow",
    water: "ice",
    from: -Infinity,
  },
];

var BY_ID = {};

ZONES.forEach(function (zone, i) {
  zone.index = i;
  BY_ID[zone.id] = zone;
});

//how far either way the patch noise mostly goes - 9 tiles in 10 are within
//it - for it to cover BLEND degrees either way
var PATCH_SPREAD = 0.5;

//how many tiles' zones are kept at the most before they are forgotten - the
//same few are asked about over and over, a tile and the ones round it
var KEPT = 65536;

var simplex = new Simplex("climate"),
  temperature = TEMPERATURE,
  //how warm a tile is worked out some other way than by how far it is from
  //the middle of the world, for a page of the lab (setHeat) - or null
  heatOf = null,
  kept = new Map();

//0 to 1, as good as random and always the same for the same numbers
function hash(x, y, salt) {
  var h =
    Math.imul(x, 0x27d4eb2d) ^
    Math.imul(y, 0x165667b1) ^
    Math.imul(salt, 0x9e3779b1);

  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);

  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/**
 * How warm it is at tile x, y, °C: the further out from the middle the
 * colder, and a couple of degrees either way over a few thousand tiles, and a
 * little over a few hundred - smooth, the same for tiles next to each other.
 *
 * @param x {number}
 * @param y {number}
 * @returns {number}
 */
function heat(x, y) {
  if (heatOf !== null) return heatOf(x, y);

  var dx = x + 0.5 - CENTER[0],
    dy = y + 0.5 - CENTER[1];

  return (
    temperature -
    Math.sqrt(dx * dx + dy * dy) * LAPSE +
    3 * simplex.noise2D(x / 3000 + 71.3, y / 3000 - 19.7) +
    0.8 * simplex.noise2D(x / 300 - 402.1, y / 300 + 88.6)
  );
}

/**
 * Where tile x, y is in the patches the zones are mixed in, about -1 to 1:
 * big ones a couple of hundred tiles across, smaller ones round their edges,
 * ragged a few tiles at a time, and the odd tile on its own.
 */
function patch(x, y) {
  return (
    (0.55 * simplex.noise2D(x / 200 + 17.3, y / 200 - 41.9) +
      0.3 * simplex.noise2D(x / 40 - 233.7, y / 40 + 90.1) +
      0.15 * simplex.noise2D(x / 9 + 511.3, y / 9 + 7.7) +
      0.12 * (hash(x, y, 31) * 2 - 1)) /
    PATCH_SPREAD
  );
}

/**
 * The zone tile x, y is in - one of ZONES. Where two meet, now one and now the
 * other, in patches.
 *
 * @param x {number}
 * @param y {number}
 * @returns {Object}
 */
function zoneAt(x, y) {
  var key = y * 65536 + x,
    zone = kept.get(key);

  if (zone !== undefined) return zone;

  var t = heat(x, y) + BLEND * patch(x, y);

  for (var i = 0; i < ZONES.length - 1; i++) if (t >= ZONES[i].from) break;

  zone = ZONES[i];

  if (kept.size >= KEPT) kept.clear();
  kept.set(key, zone);

  return zone;
}

/**
 * What the ground of tile x, y is where it is land - a tileset of
 * shared/gen/terrain: "sand_dunes", "grass", "snow".
 *
 * @returns {string}
 */
function groundAt(x, y) {
  return zoneAt(x, y).ground;
}

/**
 * Whether the water at tile x, y is frozen over.
 *
 * @returns {boolean}
 */
function frozenAt(x, y) {
  return zoneAt(x, y).water === "ice";
}

//how many degrees colder than where the snow starts on the ground it is
//before snow lies on every roof and road there (snowAt), and from how many
//warmer than it a little does: roofs white a way into the green's edge
var SNOW_DEEP = 6,
  SNOW_EDGE = 2;

/**
 * How much snow lies on what is built at tile x, y, 0..1 (the lit pass's
 * snow, engine rendering lit.md): none in the warm, from the edge of the
 * first zone whose ground is snow, all of it SNOW_DEEP colder.
 *
 * @returns {number}
 */
function snowAt(x, y) {
  var line = SNOW_LINE.from,
    t = (line + SNOW_EDGE - heat(x, y)) / (SNOW_DEEP + SNOW_EDGE);

  return t <= 0 ? 0 : t >= 1 ? 1 : t;
}

//how far north it is (northAt) runs from where the arctic starts to where
//the north is at its hardest, °C - the far north's storm full there
//(shared/gen/whistle POLAR), and the polar night
var NORTH_HARDEST = -45;

/**
 * How cold tile x, y is between two temperatures, °C: 0 where it is as warm
 * as warm or warmer, 1 as cold as cold or colder, in a straight line between
 * - for what grows with the cold over its own stretch of it.
 *
 * @returns {number}
 */
function coldAt(x, y, warm, cold) {
  var t = (warm - heat(x, y)) / (warm - cold);

  return t <= 0 ? 0 : t >= 1 ? 1 : t;
}

/**
 * How far north tile x, y is, 0..1: 0 in the warm, up to where the arctic
 * starts, 1 where the north is at its hardest (NORTH_HARDEST) and out from
 * there - the one measure the north's light, weather and sound go by
 * (isometrica/.claude/skills/rendering/weather.md, The north).
 *
 * @returns {number}
 */
function northAt(x, y) {
  return coldAt(x, y, SNOW_LINE.from, NORTH_HARDEST);
}

//the zone the cold zones with snow on the ground give way to
var SNOW_LINE =
  ZONES[
    ZONES.findIndex(function (zone) {
      return zone.ground === "snow";
    }) - 1
  ];

/**
 * How far out from the middle of the world a zone starts - the hotter one
 * giving way to it - as the rings would be were they round, tiles: where it
 * is as warm as it starts at, the wander of heat left out. 0 for the one in
 * the middle.
 *
 * @param id {string}
 * @returns {number}
 */
function radius(id) {
  var zone = BY_ID[id];

  if (zone.index === 0) return 0;

  return Math.max(0, (temperature - ZONES[zone.index - 1].from) / LAPSE);
}

/**
 * Has it that much warmer in the middle of the world, °C, from now on - for a
 * tool, or a page of the lab, to see where the zones would be. The game goes
 * by TEMPERATURE.
 *
 * @param [t] {number} TEMPERATURE unless given
 */
function setTemperature(t) {
  temperature = t === undefined ? TEMPERATURE : t;
  kept.clear();
}

function getTemperature() {
  return temperature;
}

/**
 * Has how warm tile x, y is, °C, worked out by fn from now on, in place of
 * how far it is from the middle of the world - for a page of the lab to lay
 * the climate out over a patch of its own (lab/climate), or to keep its
 * ground green (lab/bench); the world's own way again, given nothing. Where
 * the zones change, their tiles are mixed all the same (BLEND). The game
 * never calls it.
 *
 * @param [fn] {function(number, number): number}
 */
function setHeat(fn) {
  heatOf = fn || null;
  kept.clear();
}

export default {
  CENTER: CENTER,
  TEMPERATURE: TEMPERATURE,
  LAPSE: LAPSE,
  BLEND: BLEND,
  ZONES: ZONES,
  heat: heat,
  zoneAt: zoneAt,
  groundAt: groundAt,
  frozenAt: frozenAt,
  snowAt: snowAt,
  coldAt: coldAt,
  northAt: northAt,
  NORTH_HARDEST: NORTH_HARDEST,
  radius: radius,
  setTemperature: setTemperature,
  getTemperature: getTemperature,
  setHeat: setHeat,
};
