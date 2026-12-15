/**
 * Drainage (round 04): water routed over a coarse grid of a height
 * function, once, so valleys branch like trees and run to the sea.
 *
 * - A priority flood from the sea (and the grid's edge) visits land in
 *   rising order; each cell drains to the cell it was reached from, so the
 *   network is a forest rooted at the coast, pits filled on the way.
 * - Flow: each cell's area (cells) summed downstream.
 * - query(x, y): the nearest channel segment (a cell's centre to its
 *   receiver's) of at least `min` cells' flow, within `reach` cells -
 *   its distance in tiles and its flow - for valley profiles and rivers.
 *
 * Generic: knows a height function and nothing of the world.
 */

/**
 * @param o {size: tiles a side, cell: tiles a cell, height: (x, y) =>
 *        number (<= 0 is sea), jitter: (x, y) => number added to the
 *        height for routing only (breaks flats' straight lines)}
 */
export function makeDrainage(o) {
  var n = Math.round(o.size / o.cell),
    //routed here, or routed before (another thread's, its data posted)
    d = o.data || route(o, n),
    hgt = d.hgt,
    to = d.to,
    flow = d.flow,
    from = d.from;

  //each channel segment's geometry, worked out once a cell and kept (the
  //cells round the last few places asked: 64 x 64 of them, by position):
  //the straight segment a -> b, and the Catmull-Rom curve through the
  //cells' centres (from[a], a, b, to[b]) as S straight pieces, up to tMax
  //of the way (a mouth only to the coast) - per piece its start, direction
  //and squared length, the same numbers query worked out a point at a time
  var S = 6,
    SEG = 6 + 5 * S,
    keyOf = new Int32Array(4096).fill(-1),
    geo = new Float64Array(4096 * SEG);

  function cellGeo(a, b) {
    var slot = ((((a / n) | 0) & 63) << 6) | ((a % n) & 63),
      g = slot * SEG;

    if (keyOf[slot] === a) return g;
    keyOf[slot] = a;

    var ax = ((a % n) + 0.5) * o.cell,
      ay = (((a / n) | 0) + 0.5) * o.cell,
      bx = ((b % n) + 0.5) * o.cell,
      by = (((b / n) | 0) + 0.5) * o.cell,
      f = from[a],
      t3c = to[b],
      p0x = f >= 0 ? ((f % n) + 0.5) * o.cell : 2 * ax - bx,
      p0y = f >= 0 ? (((f / n) | 0) + 0.5) * o.cell : 2 * ay - by,
      p3x = t3c >= 0 ? ((t3c % n) + 0.5) * o.cell : 2 * bx - ax,
      p3y = t3c >= 0 ? (((t3c / n) | 0) + 0.5) * o.cell : 2 * by - ay,
      tMax = hgt[b] <= 0 ? (o.mouth ?? 0.55) : 1,
      px = ax,
      py = ay;

    geo[g] = ax;
    geo[g + 1] = ay;
    geo[g + 2] = bx - ax;
    geo[g + 3] = by - ay;
    geo[g + 4] = (bx - ax) * (bx - ax) + (by - ay) * (by - ay);
    geo[g + 5] = tMax;
    for (var s = 1; s <= S; s++) {
      var t = (s / S) * tMax,
        t2 = t * t,
        t3 = t2 * t,
        qx =
          0.5 *
          (2 * ax +
            (bx - p0x) * t +
            (2 * p0x - 5 * ax + 4 * bx - p3x) * t2 +
            (3 * ax - p0x - 3 * bx + p3x) * t3),
        qy =
          0.5 *
          (2 * ay +
            (by - p0y) * t +
            (2 * p0y - 5 * ay + 4 * by - p3y) * t2 +
            (3 * ay - p0y - 3 * by + p3y) * t3),
        k = g + 6 + 5 * (s - 1);

      geo[k] = px;
      geo[k + 1] = py;
      geo[k + 2] = qx - px;
      geo[k + 3] = qy - py;
      geo[k + 4] = Math.max(
        1e-9,
        (qx - px) * (qx - px) + (qy - py) * (qy - py),
      );
      px = qx;
      py = qy;
    }

    return g;
  }

  //distance from (x, y) to cell g's curve, and how far along the nearest
  //point is (into cv)
  var cv = new Float64Array(2);

  function curveDist(x, y, g) {
    var best = Infinity,
      bt = 0,
      tMax = geo[g + 5];

    for (var s = 1; s <= S; s++) {
      var k = g + 6 + 5 * (s - 1),
        px = geo[k],
        py = geo[k + 1],
        vx = geo[k + 2],
        vy = geo[k + 3],
        u = Math.max(
          0,
          Math.min(1, ((x - px) * vx + (y - py) * vy) / geo[k + 4]),
        ),
        ex = x - px - u * vx,
        ey = y - py - u * vy,
        dd = Math.sqrt(ex * ex + ey * ey);

      if (dd < best) {
        best = dd;
        bt = ((s - 1 + u) / S) * tMax;
      }
    }
    cv[0] = best;
    cv[1] = bt;
  }

  /**
   * @param rank (d, flow) => which channel counts (least wins), rising with
   *        d and falling with flow - say a valley's reach, so where two
   *        valleys meet they agree; default the nearest
   * @returns {d: tiles to that channel of >= min cells' flow (Infinity
   *          if none within reach), flow: its flow at the near end}
   */
  function query(x, y, min, reach = 3, rank = null) {
    var cx = Math.floor(x / o.cell),
      cy = Math.floor(y / o.cell),
      best = Infinity,
      br = Infinity,
      bf = 0,
      half = o.cell * 0.5,
      list = channels(cx, cy, min, reach),
      count = list[0];

    for (var l = 1; l <= count; l++) {
      var a = list[l],
        b = to[a];

      //the segment from a's centre to b's
      var g = cellGeo(a, b),
        ax = geo[g],
        ay = geo[g + 1],
        vx = geo[g + 2],
        vy = geo[g + 3],
        t = Math.max(
          0,
          Math.min(1, ((x - ax) * vx + (y - ay) * vy) / geo[g + 4]),
        ),
        ex = x - ax - t * vx,
        ey = y - ay - t * vy,
        dd = Math.sqrt(ex * ex + ey * ey);

      //near enough to matter: the curve instead of the straight line;
      //a mouth (into the sea) drawn only to the coast, o.mouth of the way
      if (
        rank
          ? rank(Math.max(0, dd - half), Math.max(flow[a], flow[b])) < br
          : dd < best + half
      ) {
        curveDist(x, y, g);

        //the flow grows along the segment, toward the receiver's
        var cf = flow[a] + cv[1] * Math.max(0, flow[b] - flow[a]),
          cr = rank ? rank(cv[0], cf) : cv[0];

        if (cr < br) {
          br = cr;
          best = cv[0];
          bf = cf;
        }
      }
    }

    return { d: best, flow: bf };
  }

  //the cells within reach of cell cx, cy that carry a channel of >= min
  //flow, in the order query looks at them (row by row): its count, then
  //them; the last few asked kept, one a (min, reach), so the points of a
  //cell look at those alone
  var LISTS = 4,
    lMin = new Float64Array(LISTS).fill(NaN),
    lReach = new Int32Array(LISTS),
    lx = new Int32Array(LISTS),
    ly = new Int32Array(LISTS),
    lists = [],
    lNext = 0;

  function channels(cx, cy, min, reach) {
    var k = 0;

    while (k < LISTS && (lMin[k] !== min || lReach[k] !== reach)) k++;
    if (k === LISTS) {
      k = lNext;
      lNext = (lNext + 1) % LISTS;
      lMin[k] = min;
      lReach[k] = reach;
      lists[k] = new Int32Array(1 + (2 * reach + 1) * (2 * reach + 1));
      lx[k] = cx + 1;
    }

    var list = lists[k];

    if (lx[k] === cx && ly[k] === cy) return list;
    lx[k] = cx;
    ly[k] = cy;

    var c = 0;

    for (var j = cy - reach; j <= cy + reach; j++) {
      if (j < 0 || j >= n) continue;
      for (var i2 = cx - reach; i2 <= cx + reach; i2++) {
        if (i2 < 0 || i2 >= n) continue;

        var a = j * n + i2;

        if (to[a] >= 0 && flow[a] >= min) list[++c] = a;
      }
    }
    list[0] = c;

    return list;
  }

  return { n, cell: o.cell, flow, to, query, data: d };
}

//the routing: each cell's height, receiver, flow and main donor
function route(o, n) {
  var N = n * n,
    hgt = new Float32Array(N),
    to = new Int32Array(N).fill(-1),
    flow = new Float32Array(N),
    order = new Int32Array(N),
    seen = new Uint8Array(N),
    heap = new Heap(N),
    k = 0,
    i;

  for (i = 0; i < N; i++) {
    var x = ((i % n) + 0.5) * o.cell,
      y = (((i / n) | 0) + 0.5) * o.cell;

    hgt[i] = o.height(x, y) + (o.jitter ? o.jitter(x, y) : 0);
  }

  //seeds: the sea, and the grid's rim
  for (i = 0; i < N; i++) {
    var cx = i % n,
      cy = (i / n) | 0;

    if (hgt[i] <= 0 || cx === 0 || cy === 0 || cx === n - 1 || cy === n - 1) {
      seen[i] = 1;
      heap.push(i, Math.min(0, hgt[i]));
    }
  }

  var DX = [1, -1, 0, 0, 1, 1, -1, -1],
    DY = [0, 0, 1, -1, 1, -1, 1, -1];

  while (heap.size) {
    var c = heap.pop(),
      hc = heap.lastKey;

    order[k++] = c;

    var ix = c % n,
      iy = (c / n) | 0;

    for (var d = 0; d < 8; d++) {
      var qx = ix + DX[d],
        qy = iy + DY[d];

      if (qx < 0 || qy < 0 || qx >= n || qy >= n) continue;

      var q = qy * n + qx;

      if (seen[q]) continue;
      //no X: a diagonal link never crosses one already made
      if (d >= 4) {
        var a1 = iy * n + qx,
          a2 = qy * n + ix;

        if (to[a1] === a2 || to[a2] === a1) continue;
      }
      seen[q] = 1;
      to[q] = c;
      //filled: never lower than where it drains to (pits become lakes'
      //floors, drained over their lip); on the flats a random rise, so the
      //channels wander instead of running straight from the lip
      heap.push(q, Math.max(hgt[q], hc + 1e-3 * (1 + 9 * rand(q))));
    }
  }

  //flow: land cells in falling order hand their area downstream
  for (i = k - 1; i >= 0; i--) {
    c = order[i];
    if (hgt[c] <= 0) continue;
    flow[c] += 1;
    if (to[c] >= 0) flow[to[c]] += flow[c];
  }

  //each cell's main donor (the upstream cell of most flow): channels drawn
  //as curves through the cells' centres
  var from = new Int32Array(N).fill(-1);

  for (i = 0; i < N; i++) {
    var r = to[i];

    if (r >= 0 && (from[r] < 0 || flow[i] > flow[from[r]])) from[r] = i;
  }

  return { hgt, to, flow, from };
}

//0..1 from a cell's index, the same each run
function rand(i) {
  var h = Math.imul(i ^ 0x9e3779b9, 0x85ebca6b);

  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

//a binary min-heap of cell indices by key
function Heap(cap) {
  var idx = new Int32Array(cap),
    key = new Float32Array(cap),
    self = { size: 0, lastKey: 0, push, pop };

  function push(i, kv) {
    var p = self.size++;

    while (p > 0) {
      var up = (p - 1) >> 1;

      if (key[up] <= kv) break;
      idx[p] = idx[up];
      key[p] = key[up];
      p = up;
    }
    idx[p] = i;
    key[p] = kv;
  }

  function pop() {
    var top = idx[0],
      last = --self.size,
      li = idx[last],
      lk = key[last],
      p = 0;

    self.lastKey = key[0];
    while (true) {
      var l = 2 * p + 1;

      if (l >= last) break;

      var r = l + 1,
        m = r < last && key[r] < key[l] ? r : l;

      if (key[m] >= lk) break;
      idx[p] = idx[m];
      key[p] = key[m];
      p = m;
    }
    idx[p] = li;
    key[p] = lk;
    return top;
  }

  return self;
}
