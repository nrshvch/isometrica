/**
 * Shaping the ground, the same for every view: what is done to the picked
 * tiles (cleared, pulled up or down), what it is quoted at and the command
 * that does it, why it is turned down, and the rings round the picked
 * tiles that show the ground's shape under water. view/tools draws them
 * through the contract. Skill buildings (core.md, commands).
 */
import Terrain from "../core/terrain";
import ErrorCode from "../core/errorcode";

/** What the player is told when shaping the ground is turned down. */
export var errorText = {};
errorText[ErrorCode.NOT_ENOUGH_RES] = "no money";
errorText[ErrorCode.TILE_TAKEN] = "building in the way";
errorText[ErrorCode.TERRAFORM_TOO_LARGE] = "too much land";
errorText[ErrorCode.NOTHING_TO_CLEAR] = "nothing to clear";
errorText[ErrorCode.BEING_CLEARED] = "being cleared";
errorText[ErrorCode.TOO_THIN] = "too little rock left";
errorText[ErrorCode.NO_HEADROOM] = "ceiling too low";

/** How far round the picked tiles the ground is ringed, tiles. */
export var HALO_RADIUS = 3;

/**
 * The toggles, one to each thing done to the ground (city-sim's icons, by
 * name), in the order they stand between cancel and the tick: cleared; or
 * pulled up and down, the ground round it coming along as steep as a slope
 * may be, or left where it is, a cliff between.
 */
export var TOOLS = [
  { mode: "clear", icon: "clear" },
  { mode: "slope", icon: "slope" },
  { mode: "cliff", icon: "cliff" },
];

/**
 * The ring each tile round the picked ones is in (1..HALO_RADIUS, the
 * nearest picked tile's distance), by tile: {tile: ring}, not the picked.
 */
export function rings(tiles) {
  var picked = Object.create(null),
    ring = Object.create(null),
    i;

  for (i = 0; i < tiles.length; i++) picked[tiles[i]] = true;

  for (i = 0; i < tiles.length; i++) {
    var x = Terrain.extractX(tiles[i]),
      y = Terrain.extractY(tiles[i]);

    for (var dx = -HALO_RADIUS; dx <= HALO_RADIUS; dx++)
      for (var dy = -HALO_RADIUS; dy <= HALO_RADIUS; dy++) {
        var near = Terrain.convertToIndex(x + dx, y + dy),
          r = Math.max(Math.abs(dx), Math.abs(dy));

        if (
          picked[near] !== true &&
          (ring[near] === undefined || r < ring[near])
        )
          ring[near] = r;
      }
  }

  return ring;
}

/** The question of what mode does. */
export function question(mode) {
  return mode === "clear" ? "Clear these tiles" : "Shape this land";
}

// the core's moves (Terrain#planMoves) of what was pulled: {by, corner}
function movesOf(mode, pulled) {
  return pulled.map(function (m) {
    return { by: m.by, corner: m.corner, cliff: mode === "cliff" };
  });
}

/**
 * What was pulled with one more pull: of the same - the cell (corner -1) or
 * one corner - as the last, that one gone on with; back where it was, none.
 */
export function pull(pulled, corner, by) {
  var last = pulled[pulled.length - 1],
    same = last !== undefined && last.corner === corner,
    list = same ? pulled.slice(0, -1) : pulled.slice(),
    all = (same ? last.by : 0) + by;

  if (all !== 0) list.push({ by: all, corner: corner });

  return list;
}

/** The ground as it would be, tiles pulled so; as it is, if it cannot be. */
export function planned(terrain, mode, tiles, pulled) {
  var plan =
    mode === "clear" || pulled.length === 0
      ? null
      : terrain.planMoves(tiles, movesOf(mode, pulled));

  return {
    ground: plan === null ? terrain : terrain.after(plan),
    tiles: plan === null ? [] : plan.tiles,
  };
}

/** What mode would come to on tiles in city: {cost, error, blocked?}. */
export function quote(city, mode, tiles, pulled) {
  return mode === "clear"
    ? city.quoteClear(tiles)
    : city.quoteTerraform(tiles, 1, movesOf(mode, pulled));
}

/** The command that does mode to tiles in city (core/commands). */
export function command(city, mode, tiles, pulled) {
  return mode === "clear"
    ? { type: "clear", city: city.id(), tiles: tiles }
    : {
        type: "terraform",
        city: city.id(),
        tiles: tiles,
        moves: movesOf(mode, pulled),
      };
}

/** The tiles x0, y0, size of tiles' bounding box: {tile, sizeX, sizeY}. */
export function areaOf(bounds) {
  return {
    tile: Terrain.convertToIndex(bounds.x0, bounds.y0),
    sizeX: bounds.x1 - bounds.x0 + 1,
    sizeY: bounds.y1 - bounds.y0 + 1,
  };
}

// more corners than this are not numbered: the words would be a wall
var MOST = 900;

/**
 * The corners of the picked tiles and of the rings round them, with how
 * high the ground is there, as it is drawn: [{x, y, h (steps from the sea),
 * over}], over against the height most of the picked ground's corners have.
 * Where the ground breaks a corner has the heights of both its sides. Too
 * much ground: the picked tiles' alone, or none.
 */
export function heights(terrain, tiles, ring) {
  var picked = cornersOf(tiles),
    all = cornersOf(tiles.concat(Object.keys(ring).map(Number))),
    count = new Map(),
    known = new Map(),
    base = 0,
    most = 0,
    out = [];

  if (all.size > MOST) all = picked;
  if (all.size > MOST) return [];
  picked.forEach(function (c) {
    groundsAt(terrain, c.x, c.y, known).forEach(function (h) {
      var n = (count.get(h) || 0) + 1;

      count.set(h, n);
      if (n > most || (n === most && h < base)) {
        most = n;
        base = h;
      }
    });
  });
  all.forEach(function (c) {
    groundsAt(terrain, c.x, c.y, known).forEach(function (h) {
      out.push({ x: c.x, y: c.y, h: h, over: h - base });
    });
  });

  return out;
}

// the heights grid point x, y has, lowest first: the corners there of the
// four tiles (view3d/solidmesh place)
function groundsAt(terrain, x, y, known) {
  var own = [];

  for (var k = 0; k < 4; k++) {
    var tile = Terrain.convertToIndex(
        Math.max(0, Math.min(0xffff, x - (k & 1))),
        Math.max(0, Math.min(0xffff, y - (k >> 1))),
      ),
      c = known.get(tile);

    if (c === undefined)
      known.set(tile, (c = terrain.tileCorners(tile, [0, 0, 0, 0])));
    if (own.indexOf(c[k]) === -1) own.push(c[k]);
  }

  return own.sort(function (a, b) {
    return a - b;
  });
}

function cornersOf(tiles) {
  var out = new Map();

  tiles.forEach(function (t) {
    for (var i = 0; i < 4; i++) {
      var x = Terrain.extractX(t) + (i & 1),
        y = Terrain.extractY(t) + (i >> 1);

      out.set(x + "," + y, { x: x, y: y });
    }
  });

  return out;
}
