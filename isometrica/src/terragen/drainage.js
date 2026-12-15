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
import D from "shared/detmath";

/**
 * @param o {size: tiles a side, cell: tiles a cell, height: (x, y) =>
 *        number (<= 0 is sea), jitter: (x, y) => number added to the
 *        height for routing only (breaks flats' straight lines)}
 */
export function makeDrainage(o) {
  var n = Math.round(o.size / o.cell),
    N = n * n,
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

  function cxy(c2) {
    return [((c2 % n) + 0.5) * o.cell, (((c2 / n) | 0) + 0.5) * o.cell];
  }

  //distance from (x, y) to the Catmull-Rom curve p1 -> p2 (p0, p3 its
  //neighbours), up to t of the way; and how far along the nearest point is
  function curveDist(x, y, p0, p1, p2, p3, tMax) {
    var best = Infinity,
      bt = 0,
      px = p1[0],
      py = p1[1],
      S = 6;

    for (var s = 1; s <= S; s++) {
      var t = (s / S) * tMax,
        t2 = t * t,
        t3 = t2 * t,
        qx =
          0.5 *
          (2 * p1[0] +
            (p2[0] - p0[0]) * t +
            (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
            (3 * p1[0] - p0[0] - 3 * p2[0] + p3[0]) * t3),
        qy =
          0.5 *
          (2 * p1[1] +
            (p2[1] - p0[1]) * t +
            (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
            (3 * p1[1] - p0[1] - 3 * p2[1] + p3[1]) * t3),
        vx = qx - px,
        vy = qy - py,
        u = Math.max(
          0,
          Math.min(
            1,
            ((x - px) * vx + (y - py) * vy) / Math.max(1e-9, vx * vx + vy * vy),
          ),
        ),
        dd = D.hypot(x - px - u * vx, y - py - u * vy);

      if (dd < best) {
        best = dd;
        bt = ((s - 1 + u) / S) * tMax;
      }
      px = qx;
      py = qy;
    }

    return [best, bt];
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
      bf = 0;

    for (var j = cy - reach; j <= cy + reach; j++) {
      if (j < 0 || j >= n) continue;
      for (var i2 = cx - reach; i2 <= cx + reach; i2++) {
        if (i2 < 0 || i2 >= n) continue;

        var a = j * n + i2,
          b = to[a];

        if (b < 0 || flow[a] < min) continue;

        //the segment from a's centre to b's
        var ax = (i2 + 0.5) * o.cell,
          ay = (j + 0.5) * o.cell,
          bx = ((b % n) + 0.5) * o.cell,
          by = (((b / n) | 0) + 0.5) * o.cell,
          vx = bx - ax,
          vy = by - ay,
          t = Math.max(
            0,
            Math.min(1, ((x - ax) * vx + (y - ay) * vy) / (vx * vx + vy * vy)),
          ),
          dd = D.hypot(x - ax - t * vx, y - ay - t * vy);

        //near enough to matter: the curve instead of the straight line;
        //a mouth (into the sea) drawn only to the coast, o.mouth of the way
        if (
          rank
            ? rank(Math.max(0, dd - o.cell * 0.5), Math.max(flow[a], flow[b])) <
              br
            : dd < best + o.cell * 0.5
        ) {
          var mouth = hgt[b] <= 0,
            cv = curveDist(
              x,
              y,
              from[a] >= 0 ? cxy(from[a]) : [2 * ax - bx, 2 * ay - by],
              [ax, ay],
              [bx, by],
              to[b] >= 0 ? cxy(to[b]) : [2 * bx - ax, 2 * by - ay],
              mouth ? (o.mouth ?? 0.55) : 1,
            );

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
    }

    return { d: best, flow: bf };
  }

  return { n, cell: o.cell, flow, to, query };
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
