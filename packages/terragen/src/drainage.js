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

  //curveDist's: the curve's four points (x and y of each) handed in, and
  //what it found handed back - the distance, and how far along
  var CURVE = new Float64Array(8),
    FOUND = new Float64Array(2);

  //distance from (x, y) to the Catmull-Rom curve p1 -> p2 (p0, p3 its
  //neighbours; in CURVE), up to t of the way; and how far along the nearest
  //point is: into FOUND
  // @hot a channel near a point, several a height
  function curveDist(x, y, tMax) {
    var p0x = CURVE[0],
      p0y = CURVE[1],
      p1x = CURVE[2],
      p1y = CURVE[3],
      p2x = CURVE[4],
      p2y = CURVE[5],
      p3x = CURVE[6],
      p3y = CURVE[7],
      best = Infinity,
      bt = 0,
      px = p1x,
      py = p1y,
      S = 6;

    for (var s = 1; s <= S; s++) {
      var t = (s / S) * tMax,
        t2 = t * t,
        t3 = t2 * t,
        qx =
          0.5 *
          (2 * p1x +
            (p2x - p0x) * t +
            (2 * p0x - 5 * p1x + 4 * p2x - p3x) * t2 +
            (3 * p1x - p0x - 3 * p2x + p3x) * t3),
        qy =
          0.5 *
          (2 * p1y +
            (p2y - p0y) * t +
            (2 * p0y - 5 * p1y + 4 * p2y - p3y) * t2 +
            (3 * p1y - p0y - 3 * p2y + p3y) * t3),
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

    FOUND[0] = best;
    FOUND[1] = bt;
  }

  /**
   * @param rank (d, flow) => which channel counts (least wins), rising with
   *        d and falling with flow - say a valley's reach, so where two
   *        valleys meet they agree; default the nearest
   * @param [out] what is answered, to write it into: one made if not given
   * @returns {d: tiles to that channel of >= min cells' flow (Infinity
   *          if none within reach), flow: its flow at the near end}
   */
  // @hot the channels near a point, three times a height on the land
  function query(x, y, min, reach = 3, rank = null, out = null) {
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
            fa = from[a],
            tb = to[b];

          //the donor's centre, a's, b's, the receiver's: where there is
          //none, the segment carried on
          if (fa >= 0) {
            CURVE[0] = ((fa % n) + 0.5) * o.cell;
            CURVE[1] = (((fa / n) | 0) + 0.5) * o.cell;
          } else {
            CURVE[0] = 2 * ax - bx;
            CURVE[1] = 2 * ay - by;
          }
          CURVE[2] = ax;
          CURVE[3] = ay;
          CURVE[4] = bx;
          CURVE[5] = by;
          if (tb >= 0) {
            CURVE[6] = ((tb % n) + 0.5) * o.cell;
            CURVE[7] = (((tb / n) | 0) + 0.5) * o.cell;
          } else {
            CURVE[6] = 2 * bx - ax;
            CURVE[7] = 2 * by - ay;
          }
          curveDist(x, y, mouth ? (o.mouth ?? 0.55) : 1);

          //the flow grows along the segment, toward the receiver's
          var cd = FOUND[0],
            cf = flow[a] + FOUND[1] * Math.max(0, flow[b] - flow[a]),
            cr = rank ? rank(cd, cf) : cd;

          if (cr < br) {
            br = cr;
            best = cd;
            bf = cf;
          }
        }
      }
    }

    // alloc: only for a caller that hands no out in
    if (out === null) return { d: best, flow: bf };
    out.d = best;
    out.flow = bf;

    return out;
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
