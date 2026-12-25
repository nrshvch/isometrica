/**
 * Water that runs over the world: rivers from springs, the sea let into
 * what is dug beside it, lakes where it comes to stand (shared/flow over
 * the ground as it is dug: terragen/solid floors). The map's own sea stays
 * as it is and is not in here. Worked out where it is looked at, afresh
 * when a world is opened: saved are the springs alone, with what is dug.
 * See isometrica/docs/view.md (Water).
 */
import Flow from "shared/flow";
import Events from "events";
import Terrain from "../core/terrain";

// a step of the heights, and the sea's level (view3d chunkmesh
// SHORE_WATER), tiles; the sim's step, s; how many a frame may take
var STEP = 0.25,
  SEA = 0.3 * STEP,
  DT = 0.1,
  STEPS = 3,
  // columns at most
  MOST = 12000;

export default function Water(terrain) {
  var self = this;

  this.terrain = terrain;
  this.flow = new Flow({
    ground: function (x, y, from) {
      return self.ground(x, y, from);
    },
    sea: SEA,
    dries: 0.0003,
    film: 0.004,
    most: MOST,
  });
  this.last = 0;
  this.owed = 0;
  // up at every change of it
  this.version = 0;
  this.seen = 0;
  this._sub = Events.on(terrain, Terrain.events.dug, function (s, e) {
    self.dug(e.stroke);
  });
  this.read();
}

/** What a tile's bed is for water at `from` (shared/flow ground), tiles. */
Water.prototype.ground = function (x, y, from) {
  if (x < 0 || y < 0 || x >= 0xffff || y >= 0xffff) return NaN;

  var t = this.terrain,
    c = t.mapCorners(Terrain.convertToIndex(x, y), CORNERS),
    top = ((c[0] + c[1] + c[2] + c[3]) / 4) * STEP;

  if (top < SEA) return null;
  if (t.dug.strokes.length === 0) return top;

  var floors = t.dug.floors(x + 0.5, y + 0.5, top);

  if (floors === null) return top;
  // the highest it can stand on or fall to; none: a wall as high as the
  // lowest
  for (var i = floors.length - 1; i > 0; i--)
    if (floors[i] * STEP < from) return floors[i] * STEP;

  return floors[0] * STEP;
};

var CORNERS = [0, 0, 0, 0];

// every spring, and the sea into every ditch: a world opened
Water.prototype.read = function () {
  var self = this;

  this.terrain.dug.strokes.forEach(function (s) {
    self.dug(s);
  });
  this.seen = this.terrain.dug.strokes.length;
};

/** Stroke s was dug: the water about it finds its way again. */
Water.prototype.dug = function (s) {
  var f = this.flow;

  this.seen = this.terrain.dug.strokes.length;
  if (s.spring) {
    f.spring(Math.floor(s.ax), Math.floor(s.ay), s.spring, s.az + 1);
    this.fill(s);
    return;
  }

  var x0 = Math.floor(Math.min(s.ax, s.bx) - s.r) - 1,
    x1 = Math.ceil(Math.max(s.ax, s.bx) + s.r) + 1,
    y0 = Math.floor(Math.min(s.ay, s.by) - s.r) - 1,
    y1 = Math.ceil(Math.max(s.ay, s.by) + s.r) + 1,
    x,
    y,
    k;

  f.changed(x0, y0, x1, y1);
  // the sea beside it, where it is the higher
  if (Math.min(s.az, s.bz) - s.r > SEA) return;
  for (y = y0; y <= y1; y++)
    for (x = x0; x <= x1; x++) {
      var g = this.ground(x, y, SEA);

      if (g === null || !(g < SEA)) continue;
      for (k = 0; k < 4; k++)
        if (this.ground(x + SIDE[k][0], y + SIDE[k][1], SEA) === null) {
          f.wake(x, y, SEA);
          break;
        }
    }
};

// the bed from spring s on (river) wet from the start: a long river would
// be half an hour filling it. From there down, never up, over what was dug
Water.prototype.fill = function (s) {
  var f = this.flow,
    x = Math.floor(s.ax),
    y = Math.floor(s.ay),
    seen = new Set([y * 65536 + x]),
    list = [[x, y, this.ground(x, y, s.az + 1)]];

  for (var i = 0; i < list.length && i < MOST / 2; i++) {
    var at = list[i],
      c = f.wake(at[0], at[1], at[2] + FULL + 0.3);

    if (c >= 0) f.depth[c] = Math.max(f.depth[c], at[2] + FULL - f.bed[c]);
    for (var k = 0; k < 4; k++) {
      x = at[0] + SIDE[k][0];
      y = at[1] + SIDE[k][1];
      if (seen.has(y * 65536 + x)) continue;

      var g = this.ground(x, y, at[2] + 0.5);

      // under its water there: a bed is not even across
      if (g === null || !(g <= at[2] + FULL - 0.1) || !this.isDug(x, y))
        continue;
      seen.add(y * 65536 + x);
      list.push([x, y, Math.min(g, at[2])]);
    }
  }
};

// whether tile x, y is not as the world made it: a corner of it shaped, or
// a stroke over it
Water.prototype.isDug = function (x, y) {
  for (var k = 0; k < 4; k++)
    if (
      this.terrain.gridPoints[
        Terrain.convertToIndex(x + (k & 1), y + (k >> 1))
      ] !== undefined
    )
      return true;

  return this.terrain.dug.near(x + 0.5, y + 0.5, x + 0.5, y + 0.5).length > 0;
};

// how deep that is, tiles
var FULL = 0.45;

var SIDE = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
];

/** On to `now`, ms: whether any of it moved. */
Water.prototype.update = function (now) {
  var moved = false;

  // a save opened after the view was up
  if (this.terrain.dug.strokes.length > this.seen) {
    for (var i = this.seen; i < this.terrain.dug.strokes.length; i++)
      this.dug(this.terrain.dug.strokes[i]);
  }
  this.owed = Math.min(
    this.owed + Math.min(1000, now - this.last) / 1000,
    STEPS * DT,
  );
  this.last = now;
  while (this.owed >= DT) {
    this.owed -= DT;
    if (this.flow.step(DT)) moved = true;
  }
  if (moved) this.version++;

  return moved;
};

Water.prototype.dispose = function () {
  Events.off(this.terrain, Terrain.events.dug, this._sub);
};

// how far a river is looked for, tiles across; how deep its bed is dug and
// how wide its ball is, at its spring and at its mouth
var REACH = 90000,
  BED = 0.75,
  NARROW = 1.3,
  BROAD = 2.1,
  // tiles between two places of the way looked for, and how deep a gorge
  // its bed may go through what stands in its way
  PACE = 3,
  GORGE = 3;

/**
 * A river from x, y (tiles): the way water would go from there - over the
 * lowest ground, filling what holds it and out over its lip - down to the
 * sea, its bed dug along it and a spring put at its head. How many tiles
 * long, 0 with no way down.
 */
export function river(terrain, x, y) {
  var way = downhill(terrain, Math.floor(x), Math.floor(y)),
    n = way.length,
    pts = [],
    low = Infinity,
    i,
    j;

  if (n < 3) return 0;
  // its bends rounded: each point the middle of those about it
  for (i = 0; i < n; i++) {
    var sx = 0,
      sy = 0,
      c = 0;

    for (j = Math.max(0, i - 2); j <= Math.min(n - 1, i + 2); j++) {
      sx += way[j][0] + 0.5;
      sy += way[j][1] + 0.5;
      c++;
    }

    var r = NARROW + (BROAD - NARROW) * Math.min(1, i / 60),
      // down a hill as steep as it is
      deep = Math.min(way[i][2], high(terrain, sx / c, sy / c)) * STEP - BED;

    // never up again, but where that would be a gorge: a lake before it
    low = low < deep && deep - low < GORGE ? low - 0.004 : deep;
    pts.push([sx / c, sy / c, low + r, r]);
  }
  for (i = 1; i < pts.length; i++)
    terrain.dig(pts[i - 1], pts[i], pts[i][3], false);
  terrain.spring(pts[0], 1.2);

  return n * PACE;
}

// the ground at x, y, steps: as shaped where it is worked out, else near
// enough
function high(terrain, x, y) {
  var ground = Terrain.ground();

  x = Math.floor(x);
  y = Math.floor(y);

  return ground === null || !ground.has || ground.has(x >> 6, y >> 6)
    ? terrain.getGridPointHeight(x, y)
    : terrain.getRoughHeight(x, y);
}

// the way down from x, y: a flood from there, the lowest ground reached
// first, till the sea - [x, y, steps up] each, from the spring on
function downhill(terrain, x, y) {
  var seen = new Map(),
    heap = [],
    best = -1,
    low = Infinity;

  function push(x, y, from, over) {
    var k = y * 65536 + x;

    if (x < 1 || y < 1 || x > 0xfffe || y > 0xfffe || seen.has(k)) return;

    var h = high(terrain, x, y);

    seen.set(k, [from, h]);
    // on the level it wanders
    add(heap, [Math.max(over, h) + bend(x, y) + seen.size * 1e-6, k, h]);
  }

  push(x, y, -1, -Infinity);
  while (heap.length > 0 && seen.size < REACH) {
    var c = take(heap),
      cx = c[1] % 65536,
      cy = Math.floor(c[1] / 65536);

    if (c[2] < low) {
      low = c[2];
      best = c[1];
    }
    if (c[2] <= 0) break;
    for (var k = 0; k < 4; k++)
      push(
        cx + SIDE[k][0] * PACE,
        cy + SIDE[k][1] * PACE,
        c[1],
        Math.floor(c[0]),
      );
  }

  var out = [];

  for (var at = best; at !== -1; at = seen.get(at)[0])
    out.push([at % 65536, Math.floor(at / 65536), seen.get(at)[1]]);

  return out.reverse();
}

function bend(x, y) {
  return (
    0.45 +
    0.4 * Math.sin(x * 0.31 + 1.7 * Math.sin(y * 0.17)) * Math.cos(y * 0.23)
  );
}

// a binary heap of rows by their first number
function add(h, row) {
  var i = h.length;

  h.push(row);
  while (i > 0) {
    var up = (i - 1) >> 1;

    if (h[up][0] <= row[0]) break;
    h[i] = h[up];
    i = up;
  }
  h[i] = row;
}

function take(h) {
  var top = h[0],
    row = h.pop(),
    n = h.length,
    i = 0;

  if (n === 0) return top;
  for (;;) {
    var c = i * 2 + 1;

    if (c >= n) break;
    if (c + 1 < n && h[c + 1][0] < h[c][0]) c++;
    if (h[c][0] >= row[0]) break;
    h[i] = h[c];
    i = c;
  }
  h[i] = row;

  return top;
}

// for a look at it (tools)
Water.river = river;
