import Terrain from "./terrain";

/**
 * The rules the roads are driven by, and nothing else - no pictures, no
 * world - so the traffic (traffic/traffic) can be run on its own, in the
 * traffic testbed (apps/lab/traffic.html, tools/traffictest.js) as much as in
 * the game: where two roads join, which way a one-way road goes, how fast it
 * is driven, and the number a paved piece of road adds to its picture's.
 */

//how much more a paved road's piece number is than the plain one's, and
//gravel's twice that... (client/roadview)
export var PAVED = 100000;

//the corners at the ends of each side of a surface, -x, -y, +x, +y, the one
//nearer A first: what the heights along a side are read by
// @hot every tick, a car: a side's first corner
function nearOf(side) {
  return side === 0 || side === 1 ? 0 : side === 2 ? 1 : 2;
}

// @hot every tick, a car: a side's other corner
function farOf(side) {
  return side === 0 ? 2 : side === 1 ? 1 : 3;
}

/**
 * Whether a road with surface a joins one with surface b next to it at side
 * - 0..3: -x, -y, +x, +y: where they meet level, at the same height all
 * along the edge between them. So never over a step, and never onto the
 * side of a ramp.
 *
 * @param b {number[]|null} null for no road there
 */
// @hot every tick, a car: every road tile it looks along
export function meets(a, side, b) {
  if (b === null) return false;

  var other = (side + 2) % 4,
    near = a[nearOf(side)],
    far = a[farOf(side)];

  return near === far && near === b[nearOf(other)] && far === b[farOf(other)];
}

/**
 * The way a one-way road's traffic goes, from its core model - 0..3 for -x,
 * -y, +x, +y - or -1 for a road driven both ways.
 */
// @hot every tick, a car: which way a one-way road goes
export function wayOf(data) {
  var way = data && data.look ? data.look.way : undefined;

  return way === 0 || way === 1 || way === 2 || way === 3 ? way : -1;
}

/**
 * Whether a car can go out of a road, or into it, going towards side - 0..3
 * for -x, -y, +x, +y: always on a road driven both ways, and on a one-way
 * road anything but against the way it goes.
 *
 * @param road {{data: Object}}
 */
// @hot every tick, a car: not against a one-way road
export function goes(road, side) {
  var way = wayOf(road.data);

  return way < 0 || way === side || way % 2 !== side % 2;
}

//how fast a road of each kind is driven, a share of asphalt's: cobbles a
//tenth slower, gravel a tenth slower again
var PACE = { cobble: 0.9, gravel: 0.81 };

/**
 * How fast a road is driven, from its core model: 1 for asphalt, less for
 * cobbles and gravel (PACE).
 */
export function paceOf(data) {
  var material = data && data.look ? data.look.material : undefined;

  return PACE[material] || 1;
}

//what a road can be laid in, from the least of a road to the most: a
//building that wants a road of one of them (data/buildings requires) is
//served by that or anything after it - and a road an upgrade of another
//(core/sites lesserRoad) is laid in one after the other's
export var MATERIALS = ["gravel", "cobble", "asphalt"];

/**
 * What a road is laid in, from its core model - asphalt for one laid before
 * there was any choice.
 */
export function materialOf(data) {
  var material = data && data.look ? data.look.material : undefined;

  return MATERIALS.indexOf(material) === -1 ? "asphalt" : material;
}

/**
 * Whether a road laid in material is at least the road `least` asks for -
 * any road at all for true or nothing.
 */
export function serves(material, least) {
  if (typeof least !== "string") return true;

  return MATERIALS.indexOf(material) >= MATERIALS.indexOf(least);
}

/*
 * Where a car can drive from one road tile to the next - for the traffic
 * (traffic/traffic) and the core's own cars (core/responders) alike. A
 * roadman is anything with getRoad(tile): {data, typeCode, surface()}, or
 * null (core/roadgraph, client/roadman).
 */

//the four ways out of a tile: [dx, dy, tile offset]
export var DIRECTIONS = [
  [1, 0, 1],
  [-1, 0, -1],
  [0, 1, Terrain.dy],
  [0, -1, -Terrain.dy],
];

//going the other way along each: BACK[i] of DIRECTIONS[i]
export var BACK = [DIRECTIONS[1], DIRECTIONS[0], DIRECTIONS[3], DIRECTIONS[2]];

//which side of a tile, -x, -y, +x, +y, each way out of it goes through
export var SIDE_OF = { "-1,0": 0, "0,-1": 1, "1,0": 2, "0,1": 3 };

// @hot every tick, a car: SIDE_OF of a way out, with no key made
function sideOf(dir) {
  var dx = dir[0],
    dy = dir[1];

  if (dy === 0) return dx === -1 ? 0 : dx === 1 ? 2 : undefined;
  if (dx === 0) return dy === -1 ? 1 : dy === 1 ? 3 : undefined;

  return undefined;
}

//a road's axes from the road itself (roadAxes), null for none
// @hot every tick, a car: along x, along y or both
function axesOf(road) {
  var shape = road !== null ? road.typeCode % PAVED : 90000;

  if (shape === 1 || shape === 3) return 2;
  else if (shape === 2 || shape === 4) return 1;

  return 3;
}

/**
 * Which ways a road on this tile can be driven: along x, along y or both. A
 * ramp only runs up and down its slope.
 */
export function roadAxes(roadman, tile) {
  return axesOf(roadman.getRoad(tile));
}

/**
 * The road tile next to one, going dir: the one on its floor, or whichever
 * floor its own leads onto (core/terrain beside) - -1 for rock. A roadman
 * with no floors has no beside.
 */
// @hot every tick, a car: the tile a way out of one leads onto
export function nextTo(roadman, from, dir) {
  return roadman.beside === undefined
    ? from + dir[2]
    : roadman.beside(from, sideOf(dir));
}

/**
 * The road tile at x, y (whole at a tile's middle) for something near it on
 * `from`: the floor that is gone over to there (nextTo), a tile or a few off.
 */
export function cellAt(roadman, from, x, y) {
  return cellOn(roadman, from, Math.round(x), Math.round(y));
}

/**
 * The same for a tile's own x, y, whole: what asks every tick rounds them
 * itself and asks this, as a fraction handed to a function is boxed.
 */
// @hot every tick, a car, a few times: the road tile it is on
export function cellOn(roadman, from, x, y) {
  var ground = Terrain.convertToIndex(x, y);

  if (!roadman.floors || !roadman.floors() || from === -1) return ground;
  if (Terrain.tileOf(from) === ground) return from;

  var dx = Terrain.extractX(ground) - Terrain.extractX(from),
    dy = Terrain.extractY(ground) - Terrain.extractY(from);

  if (Math.abs(dx) + Math.abs(dy) > 8) return ground;

  var to = over(roadman, over(roadman, from, dx, 0), 0, dy);

  if (to === -1) to = over(roadman, over(roadman, from, 0, dy), dx, 0);

  return to === -1 ? Terrain.off(from, dx, dy) : to;
}

// @hot every tick, a car on a world with floors: some tiles off, by the roads
function over(roadman, tile, dx, dy) {
  var side = dx < 0 ? 0 : dy < 0 ? 1 : dx > 0 ? 2 : 3;

  for (var n = Math.abs(dx + dy); n > 0 && tile !== -1; n--)
    tile = roadman.beside(tile, side);

  return tile;
}

//going the other way along each
export function back(dir) {
  return [-dir[0], -dir[1], -dir[2]];
}

// @hot every tick, a car: whether it can drive from a tile out a way
export function canDrive(roadman, from, dir) {
  var side = sideOf(dir),
    to =
      roadman.beside === undefined ? from + dir[2] : roadman.beside(from, side),
    axis = dir[0] !== 0 ? 1 : 2,
    a = roadman.getRoad(from),
    b = roadman.getRoad(to);

  return (
    a !== null &&
    b !== null &&
    (axesOf(a) & axis) !== 0 &&
    (axesOf(b) & axis) !== 0 &&
    //only where the two roads meet level - never over a step, nor off the
    //side of a ramp (client/road)
    meets(a.surface(), side, b.surface()) &&
    //and never against the way a one-way road goes
    goes(a, side) &&
    goes(b, side)
  );
}

export function neighbours(roadman, tile, out) {
  for (var i = 0; i < DIRECTIONS.length; i++)
    if (canDrive(roadman, tile, DIRECTIONS[i]))
      out.push(nextTo(roadman, tile, DIRECTIONS[i]));

  return out;
}

/**
 * How many roads a tile is joined up with, whichever way they are driven: 1
 * the end of a road, 2 a road going on, 3 or 4 a junction.
 */
export function joins(roadman, tile) {
  var n = 0;

  for (var i = 0; i < DIRECTIONS.length; i++) {
    var d = DIRECTIONS[i];

    if (
      canDrive(roadman, tile, d) ||
      canDrive(roadman, nextTo(roadman, tile, d), BACK[i])
    )
      n++;
  }

  return n;
}
