/**
 * The hollows under the ground - caves and tunnels - as cells: names for the
 * air dug under a tile, and the rules of it. The air is the ground's
 * (src/ground store, its spans); kept here are the names alone, a tile's in
 * the order of its air from below, each a cell (Terrain.cellOf) with a floor
 * and a ceiling to read. A change is planned, looked over as a whole (check)
 * and only then done.
 * See isometrica/docs/view.md (Floors).
 */
import { Rows } from "shared/rows";
import { slab } from "../ground/shapes.js";
import { middleOf } from "../ground/spans.js";
import { DIG, FILL } from "../ground/store.js";
import ErrorCode from "./errorcode";

/** Air in a block that is dug, steps; from a floor to the one a storey up. */
export var ROOM = 6,
  STOREY = 8;

// rock left over a hollow in its tile's middle, steps; under ground that leans
// (core/scree) at every corner, for what is built takes that away one by one
var ROOF = 1;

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
 * @param {Ground} store the ground these are in (src/ground)
 */
export default function Hollows(Terrain, store) {
  this.Terrain = Terrain;
  this.store = store;
  this.names = Rows(Int32Array, 1);
  // a tile's as they were last read, till it changes
  this.lists = new Map();
}

var NONE = [],
  names = [];

/** A cell's {cell, floor, ceiling: four corners each, steps}, or undefined. */
Hollows.prototype.get = function (cell) {
  return this.under(this.Terrain.tileOf(cell)).find(function (o) {
    return o.cell === cell;
  });
};

/** The hollows under tile, the lowest first. */
Hollows.prototype.under = function (tile) {
  if (this.names.keys === 0 || this.names.count(tile >>> 0) === 0) return NONE;

  var list = this.lists.get(tile | 0);

  if (list === undefined) this.lists.set(tile | 0, (list = read(this, tile)));

  return list;
};

function read(self, tile) {
  var air = self.store.airOf(tile),
    n = self.names.read(tile >>> 0, names),
    list = [];

  // (as many: what is dug is named as it is, a save looked over - refusal)
  for (var i = 0; i < n && i < air.length; i++)
    list.push({
      cell: self.Terrain.cellOf(tile, names[i]),
      floor: air[i].floor,
      ceiling: air[i].ceiling,
    });

  return list;
}

Hollows.prototype.size = function () {
  return this.names.size;
};

/** Every one there is, by tile and from the lowest. */
Hollows.prototype.all = function () {
  return [].concat.apply([], this.names.list().map(this.under, this));
};

// a plan: what is there from then on (put), what is not (gone), and by that
// the ground's own plan, each tile's names, and its list as it is asked for -
// which check goes by: overlapping, the ground would have two for one
function planOf(self, put, gone) {
  var T = self.Terrain,
    lists = new Map(),
    fills = [],
    digs = [];

  function without(cell) {
    var tile = T.tileOf(cell),
      had = lists.get(tile) || self.under(tile),
      list = had.filter(function (o) {
        return o.cell !== cell;
      });

    lists.set(tile, list);

    return list;
  }

  function edit(op, o) {
    var tile = T.tileOf(o.cell);

    return [op, slab(tile & 0xffff, tile >>> 16, o.floor, o.ceiling)];
  }

  gone.forEach(function (cell) {
    without(cell);
    fills.push(edit(FILL, self.get(cell)));
  });
  put.forEach(function (o) {
    var list = without(o.cell),
      had = self.get(o.cell);

    list.push(o);
    list.sort(function (a, b) {
      return a.floor[0] - b.floor[0];
    });
    if (had !== undefined) fills.push(edit(FILL, had));
    digs.push(edit(DIG, o));
  });

  return {
    put: put,
    gone: gone,
    lists: lists,
    ground: self.store.plan(fills.concat(digs)),
  };
}

/** Does a plan (dig, fill, shift), looked over. */
Hollows.prototype.apply = function (plan) {
  this.store.apply(plan.ground);
  name(this, plan);
};

function name(self, plan) {
  plan.lists.forEach(function (list, tile) {
    self.names.set(
      tile >>> 0,
      list.map(function (o) {
        return self.Terrain.floorOf(o.cell);
      }),
    );
    self.lists.delete(tile);
  });
}

/** These as a plan would leave them, themselves untouched. */
Hollows.prototype.after = function (plan) {
  var out = new Hollows(this.Terrain, this.store.after(plan.ground));

  out.names = Rows(Int32Array, 1, this.names);
  name(out, plan);
  // (as asked for, whatever the ground makes of it)
  plan.lists.forEach(function (list, tile) {
    out.lists.set(tile, list);
  });

  return out;
};

/** The ground moved over them: read anew. */
Hollows.prototype.reread = function () {
  if (this.lists.size > 0) this.lists.clear();
};

/**
 * Blocks to be dug: [tile, the floor's height] each, a tile by a tile by ROOM
 * - or `taller`, cells whose ceiling goes up a storey.
 */
Hollows.prototype.dig = function (blocks, taller) {
  var self = this,
    put = [],
    seen = new Set();

  blocks.forEach(function (b) {
    var h = b[1];

    // (they may come from a player's page)
    if (!Number.isInteger(h) || Math.abs(h) > self.store.most) return;

    var name = nameBeside(self, put, b[0], h),
      there = self.under(b[0]).some(function (o) {
        return o.floor[0] === h;
      });

    // (one dug at that height once and moved since keeps the name)
    while (self.get(self.Terrain.cellOf(b[0], name)) !== undefined)
      name += 4096;

    var cell = self.Terrain.cellOf(b[0], name);

    if (there || seen.has(cell)) return;
    seen.add(cell);
    put.push({
      cell: cell,
      floor: [h, h, h, h],
      ceiling: [h + ROOM, h + ROOM, h + ROOM, h + ROOM],
    });
  });
  (taller || NONE).forEach(function (cell) {
    var o = self.get(cell);

    if (o !== undefined)
      put.push({
        cell: cell,
        floor: o.floor,
        ceiling: o.ceiling.map(function (c) {
          return c + STOREY;
        }),
      });
  });

  return planOf(self, put, []);
};

// the name a block dug at height h goes by: that of the floor beside it at
// that height, however it was named - what stands on both is one's of a name
// (Terrain.off) - else the height's own
function nameBeside(self, put, tile, h) {
  for (var side = 0; side < 4; side++) {
    var next = self.Terrain.step(tile, side),
      there = self.under(next).concat(
        put.filter(function (o) {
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
        self.get(self.Terrain.cellOf(tile, name)) === undefined
      )
        return name;
    }
  }

  return NAMED + h;
}

/** Cells to be filled with rock again. */
Hollows.prototype.fill = function (cells) {
  var self = this;

  return planOf(
    self,
    [],
    cells.filter(function (c) {
      return self.get(c) !== undefined;
    }),
  );
};

/**
 * Cells' floors to go up or down as one, as Terrain#planLevel has the
 * ground: to their highest or lowest corner, level ones a step on; the floors
 * that met them go with them, and slope.
 */
Hollows.prototype.shift = function (cells, direction) {
  // (it may come from a player's page)
  if (!Number.isInteger(direction)) return planOf(this, [], []);

  var self = this,
    T = this.Terrain,
    lo = Infinity,
    hi = -Infinity,
    // where a floor's corner stood and where it goes to, by grid point
    moved = new Map(),
    made = new Map();

  cells.forEach(function (cell) {
    var o = self.get(cell);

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
    var o = self.get(cell);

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

  return planOf(self, Array.from(made.values()), []);
};

/** The tiles a plan has something changed under. */
Hollows.prototype.tilesOf = function (plan) {
  var tiles = plan.put.map(function (o) {
    return o.cell;
  });

  return Array.from(new Set(tiles.concat(plan.gone).map(this.Terrain.tileOf)));
};

/**
 * What is wrong with the hollows under tiles and beside them in terrain (as
 * a plan would leave it): {error, tile}. Every one has rock over it - a step
 * at the least in the tile's middle, and may come to none at its edge -, is no
 * other's as well, stands over the sea, slopes no more than the ground may, and is
 * open or shut to whatever is beside it along the whole of an edge.
 */
Hollows.prototype.check = function (terrain, tiles) {
  var T = this.Terrain,
    seen = new Set(),
    top = [0, 0, 0, 0],
    i,
    k;

  if (this.names.keys === 0) return { error: ErrorCode.NONE, tile: -1 };

  for (i = 0; i < tiles.length; i++) {
    seen.add(tiles[i] | 0);
    for (k = 0; k < 4; k++) seen.add(T.step(tiles[i] | 0, k));
  }

  for (var tile of seen) {
    var list = this.under(tile);

    if (list.length === 0) continue;
    // what a wall leans over it may go any time (Terrain#straighten)
    var plain = terrain.plainCorners(tile, [0, 0, 0, 0]),
      least = terrain.tileCorners(tile, top).some(leans) ? ROOF : 0;

    top.forEach(lower);
    for (i = 0; i < list.length; i++) {
      var o = list[i],
        over = i + 1 < list.length ? list[i + 1].floor : top,
        f = o.floor;

      if (Math.min.apply(null, f) < 1)
        return { error: ErrorCode.CANT_BUILD_ON_WATER, tile: tile };
      for (k = 0; k < 4; k++)
        if (over[k] < o.ceiling[k] + (over === top ? least : 0))
          return { error: ErrorCode.TOO_THIN, tile: tile };
      // (its middle whichever way it is split: that goes with the lean, and
      // the ground has no hollow where no rock is left over its middle)
      if (
        (over === top && least > 0
          ? Math.min(top[0] + top[3], top[1] + top[2]) / 2
          : middleOf(over)) -
          middleOf(o.ceiling) <
        ROOF
      )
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

  function leans(h, q) {
    return h !== plain[q];
  }

  function lower(h, q) {
    top[q] = Math.min(h, plain[q]);
  }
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
    here = this.get(cell),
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

/** The names as rows for a save, by tile and from the lowest: [tile, name];
 * undefined for none. */
Hollows.prototype.save = function (tile) {
  var self = this,
    out = [];

  (tile === undefined ? this.names.list() : [tile >>> 0]).forEach(
    function (key) {
      var n = self.names.read(key, names);

      for (var i = 0; i < n; i++) out.push([key | 0, names[i]]);
    },
  );

  return out.length > 0 ? out : undefined;
};

/** Puts saved names back, the ground's air there already. */
Hollows.prototype.load = function (rows) {
  var by = new Map();

  rows.forEach(function (r) {
    if (!by.has(r[0] >>> 0)) by.set(r[0] >>> 0, []);
    by.get(r[0] >>> 0).push(r[1]);
  });
  by.forEach(function (list, key) {
    this.names.set(key, list);
  }, this);
  this.reread();
};
