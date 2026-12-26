/**
 * The hollows under the ground - caves and tunnels: air over a tile between
 * a floor and a ceiling of its own, with rock over it. Few and sparse: the
 * ground stays a height over a place (core/terrain), these are more floors
 * under it, each a cell (Terrain.cellOf) of its tile. A change is planned,
 * looked over as a whole (check) and only then done.
 * See isometrica/docs/view.md (Floors).
 */
import ErrorCode from "./errorcode";

/** Air in a block that is dug, steps; the least of rock over it; a storey. */
export var ROOM = 6,
  CRUST = 2,
  STOREY = ROOM + CRUST;

/** The least air two cells side by side share for one to be walked into. */
export var HEAD = 4;

// a hollow's name: its floor's height when dug, and this
var NAMED = 16;

// the corners over each side, -x, -y, +x, +y, of ours, and the next tile's
var OURS = [
    [0, 2],
    [0, 1],
    [1, 3],
    [2, 3],
  ],
  THEIRS = [
    [1, 3],
    [2, 3],
    [0, 2],
    [0, 1],
  ],
  SKY = [Infinity, Infinity, Infinity, Infinity];

/**
 * @param Terrain the class (core/terrain), for its cells
 */
export default function Hollows(Terrain) {
  this.Terrain = Terrain;
  // {cell, floor, ceiling: four corners each, steps} by cell, and by tile
  // the lowest first
  this.byCell = new Map();
  this.byTile = new Map();
}

Hollows.prototype.get = function (cell) {
  return this.byCell.get(cell);
};

var NONE = [];

/** The hollows under tile, the lowest first. */
Hollows.prototype.under = function (tile) {
  return this.byCell.size === 0 ? NONE : this.byTile.get(tile | 0) || NONE;
};

Hollows.prototype.size = function () {
  return this.byCell.size;
};

function put(self, h) {
  var tile = self.Terrain.tileOf(h.cell),
    list = (self.byTile.get(tile) || NONE).filter(function (o) {
      return o.cell !== h.cell;
    });

  list.push(h);
  list.sort(function (a, b) {
    return a.floor[0] - b.floor[0];
  });
  self.byTile.set(tile, list);
  self.byCell.set(h.cell, h);
}

function take(self, cell) {
  var tile = self.Terrain.tileOf(cell),
    list = (self.byTile.get(tile) || NONE).filter(function (o) {
      return o.cell !== cell;
    });

  if (list.length === 0) self.byTile.delete(tile);
  else self.byTile.set(tile, list);
  self.byCell.delete(cell);
}

/** Does a plan (dig, fill, shift): {put: rows, gone: cells}. */
Hollows.prototype.apply = function (plan) {
  var i;

  for (i = 0; i < plan.gone.length; i++) take(this, plan.gone[i]);
  for (i = 0; i < plan.put.length; i++) put(this, plan.put[i]);
};

/** These as a plan would leave them, themselves untouched. */
Hollows.prototype.after = function (plan) {
  var out = new Hollows(this.Terrain);

  out.byCell = new Map(this.byCell);
  out.byTile = new Map(this.byTile);
  out.apply(plan);

  return out;
};

/**
 * Blocks to be dug: [tile, the floor's height] each, a tile by a tile by ROOM
 * - or `taller`, cells whose ceiling goes up a storey.
 */
Hollows.prototype.dig = function (blocks, taller) {
  var self = this,
    plan = { put: [], gone: [] },
    names = new Set();

  blocks.forEach(function (b) {
    var h = b[1],
      name = nameBeside(self, plan, b[0], h),
      there = self.under(b[0]).some(function (o) {
        return o.floor[0] === h;
      });

    // (one dug at that height once and moved since keeps the name)
    while (self.byCell.has(self.Terrain.cellOf(b[0], name))) name += 4096;

    var cell = self.Terrain.cellOf(b[0], name);

    if (there || names.has(cell)) return;
    names.add(cell);
    plan.put.push({
      cell: cell,
      floor: [h, h, h, h],
      ceiling: [h + ROOM, h + ROOM, h + ROOM, h + ROOM],
    });
  });
  (taller || NONE).forEach(function (cell) {
    var o = self.byCell.get(cell);

    if (o !== undefined)
      plan.put.push({
        cell: cell,
        floor: o.floor,
        ceiling: o.ceiling.map(function (c) {
          return c + STOREY;
        }),
      });
  });

  return plan;
};

// the name a block dug at height h goes by: that of the floor beside it at
// that height, however it was named - what stands on both is one's of a name
// (Terrain.off) - else the height's own
function nameBeside(self, plan, tile, h) {
  for (var side = 0; side < 4; side++) {
    var next = self.Terrain.step(tile, side),
      there = self.under(next).concat(
        plan.put.filter(function (o) {
          return self.Terrain.tileOf(o.cell) === next;
        }),
      );

    for (var i = 0; i < there.length; i++) {
      var o = there[i],
        name = self.Terrain.floorOf(o.cell);

      if (
        o.floor.every(function (f) {
          return f === h;
        }) &&
        !self.byCell.has(self.Terrain.cellOf(tile, name))
      )
        return name;
    }
  }

  return NAMED + h;
}

/** Cells to be filled with rock again. */
Hollows.prototype.fill = function (cells) {
  var self = this;

  return {
    put: [],
    gone: cells.filter(function (c) {
      return self.byCell.has(c);
    }),
  };
};

/**
 * Cells' floors to go up or down as one, as Terrain#planLevel has the
 * ground: to their highest or lowest corner, level ones a step on; the floors
 * that met them go with them, and slope.
 */
Hollows.prototype.shift = function (cells, direction) {
  var self = this,
    T = this.Terrain,
    lo = Infinity,
    hi = -Infinity,
    // where a floor's corner stood and where it goes to, by grid point
    moved = new Map(),
    made = new Map();

  cells.forEach(function (cell) {
    var o = self.byCell.get(cell);

    if (o === undefined) return;
    lo = Math.min(lo, o.floor[0], o.floor[1], o.floor[2], o.floor[3]);
    hi = Math.max(hi, o.floor[0], o.floor[1], o.floor[2], o.floor[3]);
  });

  var target = lo === hi ? lo + direction : direction > 0 ? hi : lo;

  function at(tile, k) {
    return (T.extractY(tile) + (k >> 1)) * 65537 + T.extractX(tile) + (k & 1);
  }

  function move(o, k, to) {
    var m = made.get(o.cell),
      by = to - o.floor[k];

    if (by === 0) return;
    if (m === undefined)
      made.set(
        o.cell,
        (m = {
          cell: o.cell,
          floor: o.floor.slice(),
          ceiling: o.ceiling.slice(),
        }),
      );
    m.floor[k] = to;
    m.ceiling[k] = o.ceiling[k] + by;
  }

  cells.forEach(function (cell) {
    var o = self.byCell.get(cell);

    if (o === undefined) return;
    for (var k = 0; k < 4; k++) {
      moved.set(at(T.tileOf(cell), k) + ":" + o.floor[k], target);
      move(o, k, target);
    }
  });
  // whoever has a corner there goes along
  cells.forEach(function (cell) {
    var tile = T.tileOf(cell);

    for (var j = -1; j <= 1; j++)
      for (var i = -1; i <= 1; i++) {
        var next = T.convertToIndex(T.extractX(tile) + i, T.extractY(tile) + j);

        self.under(next).forEach(function (o) {
          for (var k = 0; k < 4; k++) {
            var to = moved.get(at(next, k) + ":" + o.floor[k]);

            if (to !== undefined) move(o, k, to);
          }
        });
      }
  });

  return { put: Array.from(made.values()), gone: [] };
};

/** The tiles a plan has something changed under. */
Hollows.prototype.tilesOf = function (plan) {
  var seen = new Set(),
    T = this.Terrain;

  plan.put.forEach(function (o) {
    seen.add(T.tileOf(o.cell));
  });
  plan.gone.forEach(function (c) {
    seen.add(T.tileOf(c));
  });

  return Array.from(seen);
};

/**
 * What is wrong with the hollows under tiles and beside them in terrain (as
 * a plan would leave it): {error, tile}. Every one has its CRUST of rock
 * over it, stands over the sea, slopes no more than the ground may, and is
 * open or shut to whatever is beside it along the whole of an edge.
 */
Hollows.prototype.check = function (terrain, tiles) {
  var T = this.Terrain,
    seen = new Set(),
    top = [0, 0, 0, 0],
    i,
    k;

  if (this.byCell.size === 0) return { error: ErrorCode.NONE, tile: -1 };

  for (i = 0; i < tiles.length; i++) {
    seen.add(tiles[i] | 0);
    for (k = 0; k < 4; k++) seen.add(T.step(tiles[i] | 0, k));
  }

  for (var tile of seen) {
    var list = this.under(tile);

    if (list.length === 0) continue;
    terrain.tileCorners(tile, top);
    for (i = 0; i < list.length; i++) {
      var o = list[i],
        over = i + 1 < list.length ? list[i + 1].floor : top,
        f = o.floor;

      if (Math.min.apply(null, f) < 1)
        return { error: ErrorCode.CANT_BUILD_ON_WATER, tile: tile };
      for (k = 0; k < 4; k++)
        if (over[k] < o.ceiling[k] + CRUST)
          return { error: ErrorCode.TOO_THIN, tile: tile };
      if (
        Math.max(
          Math.abs(f[0] - f[1]),
          Math.abs(f[0] - f[2]),
          Math.abs(f[1] - f[3]),
          Math.abs(f[2] - f[3]),
        ) > T.MAX_SLOPE
      )
        return { error: ErrorCode.LAND_NOT_SUITABLE, tile: tile };
      for (k = 0; k < 4; k++)
        if (!this.meetsWhole(terrain, o, T.step(tile, k), k))
          return { error: ErrorCode.TOO_THIN, tile: tile };
    }
  }

  return { error: ErrorCode.NONE, tile: -1 };
};

var GROUND = [0, 0, 0, 0];

// whether o is open or shut to all there is on tile `next`, over its side k
Hollows.prototype.meetsWhole = function (terrain, o, next, k) {
  if (shareOf(o.floor, o.ceiling, terrain.tileCorners(next, GROUND), SKY, k, 0))
    return false;

  return !this.under(next).some(function (n) {
    return shareOf(o.floor, o.ceiling, n.floor, n.ceiling, k, 0);
  });
};

// the air two floors side by side share at the ends of the edge between
// them, a over its side k: slivers (what 0) - some, but not HEAD of it at
// both - or a way through (what 1)
function shareOf(fa, ca, fb, cb, k, what) {
  var a = OURS[k],
    b = THEIRS[k],
    p = Math.min(ca[a[0]], cb[b[0]]) - Math.max(fa[a[0]], fb[b[0]]),
    q = Math.min(ca[a[1]], cb[b[1]]) - Math.max(fa[a[1]], fb[b[1]]);

  return what === 1
    ? p >= HEAD && q >= HEAD
    : (p > 0 || q > 0) && !(p >= HEAD && q >= HEAD);
}

/**
 * Terrain#beside where there is a hollow on either tile: of the floors on
 * tile `next` whose air meets cell's over its side k, the nearest in height -
 * -1 for none, or none that rises `up` steps at most.
 */
Hollows.prototype.beside = function (terrain, cell, next, k, up) {
  var floor = terrain.tileCorners(cell, [0, 0, 0, 0]),
    here = this.byCell.get(cell),
    ceiling = here === undefined ? SKY : here.ceiling,
    a = OURS[k],
    b = THEIRS[k],
    best = -1,
    least = Infinity,
    rise = 0;

  function look(to, f, c) {
    if (!shareOf(floor, ceiling, f, c, k, 1)) return;

    var by = (f[b[0]] + f[b[1]] - floor[a[0]] - floor[a[1]]) / 2;

    if (Math.abs(by) >= least) return;
    least = Math.abs(by);
    rise = by;
    best = to;
  }

  look(next, terrain.tileCorners(next, GROUND), SKY);
  this.under(next).forEach(function (o) {
    look(o.cell, o.floor, o.ceiling);
  });

  return best !== -1 && rise > up ? -1 : best;
};

/**
 * What o is open to over its side k: {cell, floor, ceiling} each, the two
 * heights at either end of that edge (of a side's two corners the lower
 * index first), the lowest first; the ground's ceiling is Infinity.
 */
Hollows.prototype.openings = function (terrain, o, k) {
  var next = this.Terrain.step(this.Terrain.tileOf(o.cell), k),
    b = THEIRS[k],
    out = [];

  function look(cell, f, c) {
    if (shareOf(o.floor, o.ceiling, f, c, k, 1))
      out.push({
        cell: cell,
        floor: [f[b[0]], f[b[1]]],
        ceiling: [c[b[0]], c[b[1]]],
      });
  }

  this.under(next).forEach(function (n) {
    look(n.cell, n.floor, n.ceiling);
  });
  look(next, terrain.tileCorners(next, [0, 0, 0, 0]), SKY);

  return out.sort(function (p, q) {
    return p.floor[0] - q.floor[0];
  });
};

/** A side's two corners of a tile's four. */
export var SIDES = OURS;

/** As rows for a save, by tile and from the lowest: [tile, name, floor's
 * four, ceiling's four]. */
Hollows.prototype.rows = function (tile) {
  var T = this.Terrain,
    list =
      tile === undefined ? Array.from(this.byCell.values()) : this.under(tile);

  return list
    .map(function (o) {
      return [T.tileOf(o.cell), T.floorOf(o.cell)].concat(o.floor, o.ceiling);
    })
    .sort(byTileAndName);
};

export function byTileAndName(a, b) {
  return (a[0] >>> 0) - (b[0] >>> 0) || a[1] - b[1];
}

Hollows.prototype.load = function (rows) {
  for (var i = 0; i < rows.length; i++) {
    var r = rows[i];

    put(this, {
      cell: this.Terrain.cellOf(r[0], r[1]),
      floor: r.slice(2, 6),
      ceiling: r.slice(6, 10),
    });
  }
};

/** How many numbers a row of a save has. */
export var ROW = 10;
