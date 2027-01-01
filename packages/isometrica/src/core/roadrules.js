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

//the heights along each side of a surface, -x, -y, +x, +y, each from its
//end nearer A
function edge(surface, side) {
  switch (side) {
    case 0:
      return [surface[0], surface[2]];
    case 1:
      return [surface[0], surface[1]];
    case 2:
      return [surface[1], surface[3]];
    default:
      return [surface[2], surface[3]];
  }
}

/**
 * Whether a road with surface a joins one with surface b next to it at side
 * - 0..3: -x, -y, +x, +y: where they meet level, at the same height all
 * along the edge between them. So never over a step, and never onto the
 * side of a ramp.
 *
 * @param b {number[]|null} null for no road there
 */
export function meets(a, side, b) {
  if (b === null) return false;

  var ours = edge(a, side),
    theirs = edge(b, (side + 2) % 4);

  return ours[0] === ours[1] && ours[0] === theirs[0] && ours[1] === theirs[1];
}

/**
 * The way a one-way road's traffic goes, from its core model - 0..3 for -x,
 * -y, +x, +y - or -1 for a road driven both ways.
 */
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
//(core/city/citybuildings) is laid in one after the other's
export var MATERIALS = ["gravel", "cobble", "asphalt"];

/**
 * What a road is laid in, from its core model - asphalt for one laid before
 * there was any choice.
 */
export function materialOf(data) {
  var material = data && data.look ? data.look.material : undefined;

  return MATERIALS.indexOf(material) === -1 ? "asphalt" : material;
}

//what a road of each kind costs to lay, a share of asphalt's (data/buildings
//road): gravel the least, then cobbles - none of them anything to keep
var COST = { gravel: 0.5, cobble: 0.7, asphalt: 1 };

/**
 * What a road costs to lay, a share of what asphalt does - for one laid in
 * look's material, or asphalt for one with none. Asked by the rules alone
 * (core/rules costOf).
 *
 * @param [look] {Object} what it is laid in, {material}
 */
export function costShare(look) {
  return COST[materialOf({ look: look })];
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

//which side of a tile, -x, -y, +x, +y, each way out of it goes through
export var SIDE_OF = { "-1,0": 0, "0,-1": 1, "1,0": 2, "0,1": 3 };

/**
 * Which ways a road on this tile can be driven: along x, along y or both. A
 * ramp only runs up and down its slope.
 */
export function roadAxes(roadman, tile) {
  var road = roadman.getRoad(tile),
    shape = road !== null ? road.typeCode % PAVED : 90000;

  if (shape === 1 || shape === 3)
    return 2; //along y
  else if (shape === 2 || shape === 4) return 1; //along x

  return 3;
}

/**
 * The road tile next to one, going dir: the one on its floor, or whichever
 * floor its own leads onto (core/terrain beside) - -1 for rock. A roadman
 * with no floors has no beside.
 */
export function nextTo(roadman, from, dir) {
  return roadman.beside === undefined
    ? from + dir[2]
    : roadman.beside(from, SIDE_OF[dir[0] + "," + dir[1]]);
}

/**
 * The road tile at x, y (whole at a tile's middle) for something near it on
 * `from`: the floor that is gone over to there (nextTo), a tile or a few off.
 */
export function cellAt(roadman, from, x, y) {
  var ground = Terrain.convertToIndex(Math.round(x), Math.round(y));

  if (!roadman.floors || !roadman.floors() || from === -1) return ground;
  if (Terrain.tileOf(from) === ground) return from;

  var dx = Terrain.extractX(ground) - Terrain.extractX(from),
    dy = Terrain.extractY(ground) - Terrain.extractY(from);

  if (Math.abs(dx) + Math.abs(dy) > 8) return ground;

  var to = over(roadman, over(roadman, from, dx, 0), 0, dy);

  if (to === -1) to = over(roadman, over(roadman, from, 0, dy), dx, 0);

  return to === -1 ? Terrain.off(from, dx, dy) : to;
}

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

export function canDrive(roadman, from, dir) {
  var to = nextTo(roadman, from, dir),
    axis = dir[0] !== 0 ? 1 : 2,
    a = roadman.getRoad(from),
    b = roadman.getRoad(to);

  return (
    a !== null &&
    b !== null &&
    (roadAxes(roadman, from) & axis) !== 0 &&
    (roadAxes(roadman, to) & axis) !== 0 &&
    //only where the two roads meet level - never over a step, nor off the
    //side of a ramp (client/road)
    meets(a.surface(), SIDE_OF[dir[0] + "," + dir[1]], b.surface()) &&
    //and never against the way a one-way road goes
    goes(a, SIDE_OF[dir[0] + "," + dir[1]]) &&
    goes(b, SIDE_OF[dir[0] + "," + dir[1]])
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
      canDrive(roadman, nextTo(roadman, tile, d), back(d))
    )
      n++;
  }

  return n;
}
