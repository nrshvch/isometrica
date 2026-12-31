/**
 * How warm the world is where: hot in the middle, frozen at the rim, colder
 * the higher (setHeight, HEIGHT_LAPSE), five zones (ZONES) by TEMPERATURE,
 * LAPSE and BLEND. Never saved.
 * See packages/isometrica/.claude/skills/generators/ground.md (Climate).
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

//how much colder it is higher up: a step of the ground is ~2 m by the towns
//and worth more higher up, the relief squeezed over the valleys (terrain
//CONCEPT Scale) - STEP_M + STEP_GROW * h metres the step at h steps, the
//highest massifs, ~220 steps, standing for ~7 km - at 6.5 °C a km, as on
//the real Earth: snow on their tops even in the hot middle
var STEP_M = 2,
  STEP_GROW = 0.28,
  HEIGHT_LAPSE = 0.0065;

//the height (setHeight) asked every CELL tiles and kept, a WINDOW of cells
//each way wrapped round (as core/terrain keeps the noise's), bilinear in
//between: smooth, and one ask of the Earth for CELL * CELL tiles
var CELL = 8,
  WINDOW_BITS = 8,
  WINDOW_MASK = (1 << WINDOW_BITS) - 1,
  cellKey = new Int32Array(1 << (2 * WINDOW_BITS)).fill(-1),
  cellHeight = new Float32Array(1 << (2 * WINDOW_BITS)),
  //how high grid point x, y is, steps (setHeight) - or null: flat, as the
  //plain noise's world is taken
  heightOf = null;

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

//the height kept at cell cx, cy, steps
function cell(cx, cy) {
  var slot = ((cy & WINDOW_MASK) << WINDOW_BITS) | (cx & WINDOW_MASK),
    key = (cy << 13) | cx;

  if (cellKey[slot] !== key) {
    cellKey[slot] = key;
    cellHeight[slot] = Math.max(0, heightOf(cx * CELL, cy * CELL));
  }

  return cellHeight[slot];
}

/**
 * How high tile x, y is, as the climate takes it, steps over the sea: the
 * ground's (setHeight) smoothed over CELL tiles, 0 at sea and in a flat
 * world.
 *
 * @returns {number}
 */
function heightAt(x, y) {
  if (heightOf === null) return 0;

  var cx = Math.floor(x / CELL),
    cy = Math.floor(y / CELL),
    fx = (x - cx * CELL) / CELL,
    fy = (y - cy * CELL) / CELL,
    a = cell(cx, cy),
    b = cell(cx + 1, cy),
    c = cell(cx, cy + 1),
    d = cell(cx + 1, cy + 1);

  return (a + (b - a) * fx) * (1 - fy) + (c + (d - c) * fx) * fy;
}

/**
 * How many metres over the sea h steps of ground stand for (STEP_M,
 * STEP_GROW).
 *
 * @returns {number}
 */
function metres(h) {
  return h <= 0 ? 0 : h * (STEP_M + 0.5 * STEP_GROW * h);
}

/**
 * How warm it is at tile x, y, °C: the further out from the middle the
 * colder, and a couple of degrees either way over a few thousand tiles, and a
 * little over a few hundred - smooth, the same for tiles next to each other;
 * and colder by HEIGHT_LAPSE the higher, at h steps or the ground's height
 * there (heightAt).
 *
 * @param x {number}
 * @param y {number}
 * @param [h] {number} steps
 * @returns {number}
 */
function heat(x, y, h) {
  var cool = metres(h === undefined ? heightAt(x, y) : h) * HEIGHT_LAPSE;

  if (heatOf !== null) return heatOf(x, y) - cool;

  var dx = x + 0.5 - CENTER[0],
    dy = y + 0.5 - CENTER[1];

  return (
    temperature -
    Math.sqrt(dx * dx + dy * dy) * LAPSE +
    3 * simplex.noise2D(x / 3000 + 71.3, y / 3000 - 19.7) +
    0.8 * simplex.noise2D(x / 300 - 402.1, y / 300 + 88.6) -
    cool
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
 * The zone of tile x, y were the ground there h steps high: zoneAt's rule
 * with the height given and nothing kept - for a look at ground whose
 * height is known roughly (the 3D view's stand-in chunks).
 */
function zoneFor(x, y, h) {
  var t = heat(x, y, h) + BLEND * patch(x, y);

  for (var i = 0; i < ZONES.length - 1; i++) if (t >= ZONES[i].from) break;

  return ZONES[i];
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
 * first zone whose ground is snow, all of it SNOW_DEEP colder. At h steps,
 * or the ground's height there.
 *
 * @returns {number}
 */
function snowAt(x, y, h) {
  var line = SNOW_LINE.from,
    t = (line + SNOW_EDGE - heat(x, y, h)) / (SNOW_DEEP + SNOW_EDGE);

  return t <= 0 ? 0 : t >= 1 ? 1 : t;
}

//how far north it is (northAt) runs from where the arctic starts to where
//the north is at its hardest, °C - the far north's storm full there
//(shared/gen/whistle POLAR), and the polar night
var NORTH_HARDEST = -45;

/**
 * How cold tile x, y is between two temperatures, °C: 0 where it is as warm
 * as warm or warmer, 1 as cold as cold or colder, in a straight line between
 * - for what grows with the cold over its own stretch of it. At h steps, or
 * the ground's height (heat).
 *
 * @returns {number}
 */
function coldAt(x, y, warm, cold, h) {
  var t = (warm - heat(x, y, h)) / (warm - cold);

  return t <= 0 ? 0 : t >= 1 ? 1 : t;
}

/**
 * How far north tile x, y is, 0..1: 0 in the warm, up to where the arctic
 * starts, 1 where the north is at its hardest (NORTH_HARDEST) and out from
 * there - at the sea, whatever the height: the north's light goes by it
 * (packages/isometrica-view/.claude/skills/rendering/weather.md, The north).
 *
 * @returns {number}
 */
function northAt(x, y) {
  return coldAt(x, y, SNOW_LINE.from, NORTH_HARDEST, 0);
}

/**
 * northAt's measure with the height counted: as cold as that far north - the
 * north's wind goes by it, on a cold mountain as in the north.
 *
 * @returns {number}
 */
function chillAt(x, y) {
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
 * Has how high grid point x, y is, steps, worked out by fn from now on - the
 * world's ground (core/terrain useGround: Terragen's) - for the heights to
 * cool it (heat); flat again, given nothing, as the plain noise's world is
 * taken, its few steps no colder.
 *
 * @param [fn] {function(number, number): number}
 */
function setHeight(fn) {
  heightOf = fn || null;
  cellKey.fill(-1);
  kept.clear();
}

/**
 * Has how warm tile x, y is, °C, worked out by fn from now on, in place of
 * how far it is from the middle of the world - for a page of the lab to lay
 * the climate out over a patch of its own (the 2D lab's climate page), or
 * to keep its ground green (its benches); the world's own way again, given nothing. Where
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
  HEIGHT_LAPSE: HEIGHT_LAPSE,
  heat: heat,
  heightAt: heightAt,
  metres: metres,
  zoneAt: zoneAt,
  zoneFor: zoneFor,
  groundAt: groundAt,
  frozenAt: frozenAt,
  snowAt: snowAt,
  coldAt: coldAt,
  northAt: northAt,
  chillAt: chillAt,
  NORTH_HARDEST: NORTH_HARDEST,
  radius: radius,
  setTemperature: setTemperature,
  getTemperature: getTemperature,
  setHeat: setHeat,
  setHeight: setHeight,
};
