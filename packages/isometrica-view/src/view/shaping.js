/**
 * Shaping the ground, the same for every view: what is done to the picked
 * tiles (cleared, pulled up or down), what it is quoted at and the command
 * that does it, why it is turned down, and the rings round the picked
 * tiles that show the ground's shape under water. view/tools draws them
 * through the contract. Skill buildings (core.md, commands).
 */
import Terrain from "isometrica/core/terrain";
import ErrorCode from "isometrica/core/errorcode";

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

// the core's moves (Terrain#planMoves) of what was pulled ({by, corner}):
// smooth, the ground round comes along; else the picked tiles alone
function movesOf(smooth, pulled) {
  return pulled.map(function (m) {
    return { by: m.by, corner: m.corner, sharp: !smooth };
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

/**
 * The ground as it would be, tiles pulled so; as it is, if it cannot be. By
 * the city's own quote of it, if there is one: torn round what is in the way.
 */
export function planned(terrain, tiles, pulled, smooth, quote) {
  var plan =
    tiles.length === 0 || pulled.length === 0
      ? null
      : quote
        ? quote.plan || null
        : terrain.planMoves(tiles, movesOf(smooth, pulled));

  return {
    ground: plan === null ? terrain : terrain.after(plan),
    tiles: plan === null ? [] : plan.tiles,
  };
}

/** What mode would come to on tiles in city: {cost, error, blocked?}. */
export function quote(city, mode, tiles, pulled, smooth) {
  return mode === "clear"
    ? city.quoteClear(tiles)
    : city.quoteTerraform(tiles, 1, movesOf(smooth, pulled));
}

// a tile's sides, -x, -y, +x, +y: the way over each, and its two corners
var OVER = [
  [-1, 0, 0, 2],
  [0, -1, 0, 1],
  [1, 0, 1, 3],
  [0, 1, 2, 3],
];

/**
 * The walls between the ground that was and the one there will be over the
 * sides of tiles, each [x, h, y] of four corners, its foot first; none
 * between two that go alike. to: over the sides to these tiles alone (a Set).
 */
export function sides(before, after, tiles, to) {
  var moved = new Set(tiles),
    out = [];

  function corners(terrain, tile) {
    return terrain.tileCorners(tile, [0, 0, 0, 0]);
  }

  tiles.forEach(function (tile) {
    var x = Terrain.extractX(tile),
      y = Terrain.extractY(tile),
      was = corners(before, tile),
      will = corners(after, tile);

    OVER.forEach(function (o, s) {
      var a = o[2],
        b = o[3],
        next = Terrain.step(tile, s),
        rim = OVER[(s + 2) & 3];

      if (was[a] === will[a] && was[b] === will[b]) return;
      if (to && !to.has(next)) return;
      if (moved.has(next)) {
        var w = corners(before, next),
          l = corners(after, next);

        if (
          w[rim[2]] === was[a] &&
          w[rim[3]] === was[b] &&
          l[rim[2]] === will[a] &&
          l[rim[3]] === will[b]
        )
          return;
      }

      var ax = x + (a & 1),
        ay = y + (a >> 1),
        bx = x + (b & 1),
        by = y + (b >> 1);

      out.push(
        [ax, was[a], ay, bx, was[b], by].concat([
          bx,
          will[b],
          by,
          ax,
          will[a],
          ay,
        ]),
      );
    });
  });

  return out;
}

/** Those of held (a Set) that are picked, or beside what moves. */
export function torn(moved, picked, held) {
  var near = new Set(picked);

  moved.forEach(function (tile) {
    for (var s = 0; s < 4; s++) near.add(Terrain.step(tile, s));
  });

  return Array.from(held).filter(function (tile) {
    return near.has(tile);
  });
}

/** The command that does mode to tiles in city (core/commands). */
export function command(city, mode, tiles, pulled, smooth) {
  return mode === "clear"
    ? { type: "clear", city: city.id(), tiles: tiles }
    : {
        type: "terraform",
        city: city.id(),
        tiles: tiles,
        moves: movesOf(smooth, pulled),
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
// four tiles (ground/mesh place)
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
