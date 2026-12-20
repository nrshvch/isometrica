/**
 * A selection of tiles made of whole footprints, the same for every view:
 * where it is, its shape, its handles and how a drag moves or pulls it -
 * the kept half of client/areaselector (moved out of it in go3d step 06).
 * No picking, drawing or input here: a view's selector turns the pointer
 * into tiles and draws the handles (2D: client/areaselector; 3D:
 * view/tools). See isometrica/docs/view.md (Marks) and the buildings skill.
 */
import Terrain from "../core/terrain";

export var MOVE = 1,
  RESIZE = 2;

// how far, in tiles, the finger goes before a handle that could pull more
// than one way is taken to pull the way it went
var CHOOSE_DISTANCE = 0.3;

function key(i, j) {
  return i + "," + j;
}

function has(cells, i, j) {
  return cells[key(i, j)] !== undefined;
}

function add(cells, i, j) {
  cells[key(i, j)] = [i, j];
}

function copy(cells) {
  var r = {},
    k;

  for (k in cells) r[k] = cells[k];

  return r;
}

// every footprint as its column and row, row after row: the order a build
// of it goes through them
function cellList(cells) {
  var r = [],
    k;

  for (k in cells) r.push(cells[k]);

  return r.sort(function (a, b) {
    return a[1] - b[1] || a[0] - b[0];
  });
}

// the least and greatest column and row there are footprints in
function cellBounds(cells) {
  var r = { i0: Infinity, j0: Infinity, i1: -Infinity, j1: -Infinity },
    k,
    cell;

  for (k in cells) {
    cell = cells[k];
    r.i0 = Math.min(r.i0, cell[0]);
    r.i1 = Math.max(r.i1, cell[0]);
    r.j0 = Math.min(r.j0, cell[1]);
    r.j1 = Math.max(r.j1, cell[1]);
  }

  return r;
}

// whether the footprints fill the whole rectangle they span
function isRect(cells) {
  var b = cellBounds(cells);

  return Object.keys(cells).length === (b.i1 - b.i0 + 1) * (b.j1 - b.j0 + 1);
}

/**
 * The handles, by the tile each is on, each with every way it pulls: off the
 * end of every row and column the ones on that side, and - a whole rectangle
 * only - off each of its four corners the one tile there.
 */
function findHandles(me) {
  var cells = me.cells,
    list = cellList(cells),
    sx = me.stepX,
    sy = me.stepY,
    r = {},
    cell,
    i,
    j,
    x0,
    y0,
    x1,
    y1,
    n,
    d,
    dx,
    dy,
    b;

  if (!me.resizable) return r;

  function claim(x, y, dx, dy) {
    var tile = Terrain.convertToIndex(x, y);

    if (r[tile] === undefined) r[tile] = { tile: tile, options: [] };

    r[tile].options.push({ i: i, j: j, dx: dx, dy: dy });
  }

  for (n = 0; n < list.length; n++) {
    i = list[n][0];
    j = list[n][1];
    x0 = me.ox + i * sx;
    y0 = me.oy + j * sy;
    x1 = x0 + sx - 1;
    y1 = y0 + sy - 1;

    for (d = 0; d < 4; d++) {
      dx = [1, -1, 0, 0][d];
      dy = [0, 0, 1, -1][d];

      if (has(cells, i + dx, j + dy)) continue;

      //the tiles of the footprint over the way that touch this one
      if (dx !== 0) {
        for (cell = y0; cell <= y1; cell++)
          claim(dx > 0 ? x1 + 1 : x0 - 1, cell, dx, 0);
      } else {
        for (cell = x0; cell <= x1; cell++)
          claim(cell, dy > 0 ? y1 + 1 : y0 - 1, 0, dy);
      }
    }
  }

  if (!me.corners || !isRect(cells)) return r;

  b = cellBounds(cells);
  x0 = me.ox + b.i0 * sx;
  y0 = me.oy + b.j0 * sy;
  x1 = me.ox + (b.i1 + 1) * sx - 1;
  y1 = me.oy + (b.j1 + 1) * sy - 1;

  for (d = 0; d < 4; d++) {
    dx = [1, 1, -1, -1][d];
    dy = [1, -1, 1, -1][d];
    i = dx > 0 ? b.i1 : b.i0;
    j = dy > 0 ? b.j1 : b.j0;
    claim(dx > 0 ? x1 + 1 : x0 - 1, dy > 0 ? y1 + 1 : y0 - 1, dx, dy);
  }

  return r;
}

// how many steps by tiles comes to, rounded the same way both ways
function steps(by, step) {
  return by < 0 ? -Math.round(-by / step) : Math.round(by / step);
}

/**
 * The selection with the row - or the column - handle is at the end of
 * pulled by footprints; with side as well, run to where the finger is along
 * it and turned the corner there, side footprints off to one side.
 */
function pullRun(cells, handle, by, side) {
  var r = copy(cells),
    row = handle.dx !== 0,
    way = row ? handle.dx : handle.dy,
    n = row ? handle.i : handle.j,
    lo,
    hi,
    run,
    fixed,
    tip,
    k;

  function at(n, m) {
    m = m || 0;
    return row ? [n, handle.j + m] : [handle.i + m, n];
  }

  function on(n) {
    var c = at(n);
    return has(cells, c[0], c[1]);
  }

  for (lo = n; on(lo - 1); lo--);
  for (hi = n; on(hi + 1); hi++);

  if (side) {
    tip = (way > 0 ? hi + 1 : lo - 1) + by;
    fixed = way > 0 ? lo : hi;
    run = [Math.min(fixed, tip), Math.max(fixed, tip)];
  } else {
    run = pull(lo, hi, way, by);
  }

  for (n = lo; n <= hi; n++) delete r[key.apply(null, at(n))];

  for (n = run[0]; n <= run[1]; n++) add(r, at(n)[0], at(n)[1]);

  for (k = 1; k < Math.abs(side || 0); k++)
    add(r, at(tip, side < 0 ? -k : k)[0], at(tip, side < 0 ? -k : k)[1]);

  return r;
}

// whether every footprint can be got to from every other one
function connected(cells) {
  var keys = Object.keys(cells),
    seen = {},
    queue = [cells[keys[0]]],
    count = 0,
    cell,
    d,
    i,
    j;

  seen[keys[0]] = true;

  while (queue.length > 0) {
    cell = queue.pop();
    count++;

    for (d = 0; d < 4; d++) {
      i = cell[0] + [1, -1, 0, 0][d];
      j = cell[1] + [0, 0, 1, -1][d];

      if (has(cells, i, j) && seen[key(i, j)] !== true) {
        seen[key(i, j)] = true;
        queue.push(cells[key(i, j)]);
      }
    }
  }

  return count === keys.length;
}

/**
 * Where the end of the run lo - hi on side way (1 for hi, -1 for lo) ends up
 * pulled by, the handle kept under the finger: out it grows, in it shrinks
 * down to one, on past its other end it grows out that way instead.
 */
function pull(lo, hi, way, by) {
  var fixed = way > 0 ? lo : hi,
    edge = (way > 0 ? hi : lo) + by,
    size = (edge - fixed) * way + 1,
    other = (fixed - edge) * way - 1,
    far;

  if (size < 1 && other >= 1) {
    way = -way;
    size = other;
  }

  far = fixed + way * (Math.max(1, size) - 1);

  return [Math.min(fixed, far), Math.max(fixed, far)];
}

/**
 * @param [options] {Object} stepX, stepY (the footprint, 1 by 1); turns (a
 *   row pulled off to the side turns the corner: roads); corners (false: no
 *   handles off a rectangle's corners); resizable (false: no handles)
 */
export default function Selection(options) {
  options = options || {};
  this.stepX = options.stepX || 1;
  this.stepY = options.stepY || 1;
  this.turns = options.turns === true;
  this.corners = options.corners !== false;
  this.resizable = options.resizable !== false;
  this.ox = 0;
  this.oy = 0;
  this.cells = {};
  this.sig = null;
  // by the tile each is on: {tile, options: [{i, j, dx, dy}]}
  this.handles = {};
}

/**
 * Makes cells, laid from tile ox, oy on, the selection; whether that is
 * anything new (cells are made afresh whenever they change).
 */
Selection.prototype.select = function (ox, oy, cells, force) {
  if (
    !force &&
    this.sig !== null &&
    ox === this.ox &&
    oy === this.oy &&
    cells === this.cells
  )
    return false;

  var sig = ox + ":" + oy + ":" + Object.keys(cells).sort().join(";");

  if (!force && sig === this.sig) return false;

  this.ox = ox;
  this.oy = oy;
  this.cells = cells;
  this.sig = sig;
  this.handles = findHandles(this);

  return true;
};

/** Whether tile x, y is in the selection. */
Selection.prototype.contains = function (x, y) {
  return has(
    this.cells,
    Math.floor((x - this.ox) / this.stepX),
    Math.floor((y - this.oy) / this.stepY),
  );
};

/** A single footprint about tile, as near its middle as whole tiles allow. */
Selection.prototype.placeAt = function (tile, force) {
  var cells = {};

  add(cells, 0, 0);

  return this.select(
    Terrain.extractX(tile) - ((this.stepX - 1) >> 1),
    Terrain.extractY(tile) - ((this.stepY - 1) >> 1),
    cells,
    force,
  );
};

/** These tiles the selection (single-tile footprints, in one piece). */
Selection.prototype.selectTiles = function (tiles) {
  var x0 = Infinity,
    y0 = Infinity,
    cells = {},
    i;

  if (tiles.length === 0) return false;

  for (i = 0; i < tiles.length; i++) {
    x0 = Math.min(x0, Terrain.extractX(tiles[i]));
    y0 = Math.min(y0, Terrain.extractY(tiles[i]));
  }

  for (i = 0; i < tiles.length; i++)
    add(
      cells,
      (Terrain.extractX(tiles[i]) - x0) / this.stepX,
      (Terrain.extractY(tiles[i]) - y0) / this.stepY,
    );

  return this.select(x0, y0, cells, true);
};

/**
 * Turned round the way a building is: x is y and y is x, each footprint
 * with it, about its middle - turned back it is right where it was.
 */
Selection.prototype.rotate = function () {
  var list = cellList(this.cells),
    b = cellBounds(this.cells),
    sx = this.stepX,
    sy = this.stepY,
    cells = {},
    w = (b.i1 - b.i0 + 1) * sx,
    h = (b.j1 - b.j0 + 1) * sy,
    x0 = this.ox + b.i0 * sx + Math.trunc((w - h) / 2),
    y0 = this.oy + b.j0 * sy + Math.trunc((h - w) / 2),
    n;

  for (n = 0; n < list.length; n++)
    add(cells, list[n][1] - b.j0, list[n][0] - b.i0);

  this.stepX = sy;
  this.stepY = sx;

  return this.select(x0, y0, cells, true);
};

/** Where each footprint starts, in the order a build goes through them. */
Selection.prototype.anchors = function () {
  var list = cellList(this.cells),
    r = [];

  for (var n = 0; n < list.length; n++)
    r.push(
      Terrain.convertToIndex(
        this.ox + list[n][0] * this.stepX,
        this.oy + list[n][1] * this.stepY,
      ),
    );

  return r;
};

/** Every tile of the selection. */
Selection.prototype.tiles = function () {
  var anchors = this.anchors(),
    r = [],
    n,
    x,
    y;

  for (n = 0; n < anchors.length; n++) {
    for (y = 0; y < this.stepY; y++) {
      for (x = 0; x < this.stepX; x++) r.push(anchors[n] + x + y * Terrain.dy);
    }
  }

  return r;
};

/** The least and greatest x and y of its tiles. */
Selection.prototype.bounds = function () {
  var b = cellBounds(this.cells);

  return {
    x0: this.ox + b.i0 * this.stepX,
    y0: this.oy + b.j0 * this.stepY,
    x1: this.ox + (b.i1 + 1) * this.stepX - 1,
    y1: this.oy + (b.j1 + 1) * this.stepY - 1,
  };
};

/** Every handle: its tile and the ways it pulls. */
Selection.prototype.handleList = function () {
  var r = [];

  for (var tile in this.handles) r.push(this.handles[tile]);

  return r;
};

/**
 * A drag taken hold of at tile x, y: moving it, or by the handle on that
 * tile (null: moving). The view adds its own screen fields to it.
 */
Selection.prototype.grab = function (x, y, handle) {
  return {
    mode: handle === null ? MOVE : RESIZE,
    handle:
      handle !== null && handle.options.length === 1 ? handle.options[0] : null,
    options: handle !== null ? handle.options : null,
    x: x,
    y: y,
    ox: this.ox,
    oy: this.oy,
    cells: this.cells,
  };
};

/**
 * Which of options a handle pulls, from how far the finger went along the
 * tiles' x and y (ax, ay, in tiles, as the view sees it) - or null while
 * that is too little to tell: along whichever it went further, the one out
 * towards the finger, else the one in.
 */
Selection.prototype.choose = function (options, ax, ay) {
  var along = [ax, ay],
    first = Math.abs(ax) >= Math.abs(ay) ? 0 : 1,
    axes = [first, 1 - first],
    n,
    k,
    way,
    option,
    back;

  if (Math.abs(ax) + Math.abs(ay) < CHOOSE_DISTANCE) return null;

  for (n = 0; n < 2; n++) {
    way = along[axes[n]] < 0 ? -1 : 1;
    back = null;

    for (k = 0; k < options.length; k++) {
      option = options[k];

      if ((axes[n] === 0 ? option.dx : option.dy) === way) return option;

      if ((axes[n] === 0 ? option.dx : option.dy) === -way) back = option;
    }

    if (back !== null) return back;
  }

  return options[0];
};

/**
 * The drag carried on to the finger over tile x, y: moved, or pulled by its
 * handle (chosen already). Whether the selection changed.
 */
Selection.prototype.dragTo = function (drag, x, y) {
  var dx = x - drag.x,
    dy = y - drag.y,
    handle = drag.handle,
    cells,
    by,
    side,
    way,
    next,
    rx,
    ry,
    b,
    i,
    j,
    k;

  if (drag.mode === MOVE)
    return this.select(drag.ox + dx, drag.oy + dy, drag.cells);

  if (handle === null) return false;

  if (handle.dx !== 0 && handle.dy !== 0) {
    //a corner pulls both of its sides, and it stays a whole rectangle
    b = cellBounds(drag.cells);
    rx = pull(b.i0, b.i1, handle.dx, steps(dx, this.stepX));
    ry = pull(b.j0, b.j1, handle.dy, steps(dy, this.stepY));
    cells = {};

    for (i = rx[0]; i <= rx[1]; i++) {
      for (j = ry[0]; j <= ry[1]; j++) add(cells, i, j);
    }
  } else {
    by = handle.dx !== 0 ? steps(dx, this.stepX) : steps(dy, this.stepY);
    side = handle.dx !== 0 ? steps(dy, this.stepY) : steps(dx, this.stepX);

    //pulled off to the side as well, it turns the corner towards the
    //finger - as long as that cuts nothing off
    next =
      this.turns && side !== 0 ? pullRun(drag.cells, handle, by, side) : null;

    if (next !== null && connected(next)) {
      cells = next;
    } else {
      //pulled in, it stops short of cutting any of the rest off
      way = by < 0 ? -1 : 1;
      cells = drag.cells;

      for (k = way; k * way <= by * way; k += way) {
        next = pullRun(drag.cells, handle, k);

        if (!connected(next)) break;

        cells = next;
      }
    }
  }

  return this.select(drag.ox, drag.oy, cells);
};
