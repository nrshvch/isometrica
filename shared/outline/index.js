/**
 * The outline of a set of tiles: closed rings along the tiles' edges, one
 * a piece and one a hole, each wound with its tiles on the left (x to the
 * right, y a quarter turn anticlockwise of it), a point at every grid
 * point on the way. For a line round an area that follows the ground: a
 * border, a reach.
 *
 *   var o = trace(xs, ys, n);        // tiles (xs[i], ys[i]): i..i+1 each way
 *   o.start[r]..o.start[r + 1]       // ring r's edges, of o.rings
 *   o.x[k], o.y[k], o.way[k]         // edge k leaves this grid point, this
 *                                    // way: 0 +x, 1 +y, 2 -x, 3 -y
 *   o.tx[k], o.ty[k]                 // the tile it runs along, inside
 *   inward(wayIn, wayOut, out)       // which way a point between two edges
 *                                    // is pulled to lie inside: a unit a
 *                                    // way, both at a corner
 */

// tile coordinates up to this either way (a key: x + y * SPAN)
var HALF = 1 << 21,
  SPAN = HALF * 2;

/** The steps of a way: 0 +x, 1 +y, 2 -x, 3 -y. */
export var DX = [1, 0, -1, 0],
  DY = [0, 1, 0, -1];

// which way to go on at a grid point, by the way come in: the turn
// towards the inside first, straight on, the other turn, then back
var PREFERENCE = [1, 0, 3, 2];

// from the grid point an edge leaves and its way to the tile it runs along
var TILE_X = [0, -1, -1, 0],
  TILE_Y = [0, 0, -1, -1];

function key(x, y) {
  return x + HALF + (y + HALF) * SPAN;
}

/**
 * The rings round tiles (xs[i], ys[i]), i < n; a tile given twice counts
 * once. {rings, edges, start, x, y, way, tx, ty}: typed arrays, exact.
 */
export function trace(xs, ys, n) {
  var tiles = new Set(),
    // each edge of the outline by the grid point it leaves and its way
    // (key * 4 + way): false until walked
    open = new Map(),
    i,
    w;

  for (i = 0; i < n; i++) tiles.add(key(xs[i], ys[i]));
  for (i = 0; i < n; i++) {
    var x = xs[i],
      y = ys[i];

    // the tile's own four edges, anticlockwise from its corner x, y
    if (!tiles.has(key(x, y - 1))) open.set(key(x, y) * 4, false);
    if (!tiles.has(key(x + 1, y))) open.set(key(x + 1, y) * 4 + 1, false);
    if (!tiles.has(key(x, y + 1))) open.set(key(x + 1, y + 1) * 4 + 2, false);
    if (!tiles.has(key(x - 1, y))) open.set(key(x, y + 1) * 4 + 3, false);
  }

  var edges = open.size,
    out = {
      rings: 0,
      edges: edges,
      start: null,
      x: new Int32Array(edges),
      y: new Int32Array(edges),
      way: new Uint8Array(edges),
      tx: new Int32Array(edges),
      ty: new Int32Array(edges),
    },
    starts = [0],
    k = 0;

  open.forEach(function (used, first) {
    if (open.get(first)) return;

    var e = first;

    while (e >= 0) {
      var way = e % 4,
        p = (e - way) / 4,
        px = (p % SPAN) - HALF,
        py = Math.floor(p / SPAN) - HALF,
        qx = px + DX[way],
        qy = py + DY[way],
        q = key(qx, qy) * 4;

      open.set(e, true);
      out.x[k] = px;
      out.y[k] = py;
      out.way[k] = way;
      out.tx[k] = px + TILE_X[way];
      out.ty[k] = py + TILE_Y[way];
      k++;
      e = -1;
      for (w = 0; w < 4; w++) {
        var next = q + ((way + PREFERENCE[w]) % 4);

        if (open.get(next) === false) {
          e = next;
          break;
        }
      }
    }
    starts.push(k);
  });
  out.rings = starts.length - 1;
  out.start = Uint32Array.from(starts);

  return out;
}

/**
 * Which way the point between an edge come in by (wayIn) and the one left
 * by (wayOut) is pulled to lie inside its ring, into out [dx, dy]: a unit
 * square to a straight run, a unit each way at a corner - so a line pulled
 * in by so much keeps that far from every edge.
 */
export function inward(wayIn, wayOut, out) {
  // inside is to the left of the way gone: (-dy, dx)
  out[0] = 0 - DY[wayIn];
  out[1] = DX[wayIn];
  if (wayIn !== wayOut) {
    out[0] -= DY[wayOut];
    out[1] += DX[wayOut];
  }

  return out;
}
