/**
 * Inland water for a concept sheet (round 05), routed over the ground
 * itself - its gullies and creases - and the same whichever window or
 * chunk asks. Design: rounds/05-water/DESIGN.md.
 *
 * - Routing: on fixed blocks of the world (256 tiles, a margin of 128),
 *   over the unrounded ground (src.raw) at tile middles: a priority flood
 *   (pits filled with a tiny rise, so everything drains), each tile to its
 *   steepest lower neighbour, flow summed downhill. A tile is its block's.
 * - Streams: tiles gathering `minAcc` tiles or more; drawn as a curve
 *   through the tiles' middles (each link a quadratic from the middle of
 *   the link in to the middle of the link out), wider as they gather.
 * - Rivers: src.water's tiles (the valleys' and the troughs').
 * - Falls: a link stepping 2+ steps down between neighbour tiles.
 * - Lakes: filled pits 4+ steps deep, 150+ tiles, a stream through them,
 *   half a step under the spill (6.5 over the floor at most); the shore
 *   along the contour. A basin is the block's where its floor lies.
 *
 * waterOf(src, x0, y0, n, o) -> per tile of the n x n window (o.G: the
 * tiles' ground, o.minCorner(i, j)): kind (0, 1 stream, 2 river, 3 lake),
 * level, acc, falls (a Set of "a>b" 4-neighbour pairs), lakes, and segs:
 * the streams' curves as short pieces [x1, y1, x2, y2, half width] in the
 * window's tiles.
 */
export function waterOf(src, x0, y0, n, o = {}) {
  var G = o.G,
    A = o.minAcc ?? 150,
    kind = new Uint8Array(n * n),
    level = new Float32Array(n * n),
    acc = new Float32Array(n * n),
    falls = new Set(),
    segs = [],
    lk = new Set(),
    i,
    j,
    c;

  //a tile's routing, wherever it is: [acc, dx, dy] (dx = dy = 0: an outlet)
  var at = (x, y) => {
    var B = block(src, Math.floor(x / CORE), Math.floor(y / CORE)),
      li = x - B.x0,
      lj = y - B.y0,
      q = lj * B.N + li,
      d = B.to[q];

    return [B.acc[q], d < 0 ? 0 : DI[d], d < 0 ? 0 : DJ[d]];
  };

  for (j = 0; j < n; j++)
    for (i = 0; i < n; i++) {
      c = j * n + i;
      if (G[c] <= 0) continue;

      var x = x0 + i,
        y = y0 + j;

      if (src.water && src.water(x + 0.5, y + 0.5)) {
        kind[c] = 2;
        level[c] = G[c];
        continue;
      }

      var r = at(x, y);

      acc[c] = r[0];
      if (r[0] >= A && !(src.dry && src.dry(x + 0.5, y + 0.5))) {
        kind[c] = 1;
        level[c] = G[c];
      }
    }

  //lakes, from the blocks whose basins can reach the window
  for (
    var by = Math.floor((y0 - 128) / CORE);
    by <= Math.floor((y0 + n + 128) / CORE);
    by++
  )
    for (
      var bx = Math.floor((x0 - 128) / CORE);
      bx <= Math.floor((x0 + n + 128) / CORE);
      bx++
    )
      for (var L of block(src, bx, by).lakes) {
        var hit = false;

        for (var [cx, cy] of L.cells)
          for (var dy = -1; dy <= 1; dy++)
            for (var dx = -1; dx <= 1; dx++) {
              i = cx + dx - x0;
              j = cy + dy - y0;
              if (i < 0 || j < 0 || i >= n || j >= n) continue;
              c = j * n + i;
              if (kind[c] === 3 || kind[c] === 2) continue;
              if (o.minCorner(i, j) >= L.level) continue;
              kind[c] = 3;
              level[c] = L.level;
              hit = true;
            }
        if (hit) lk.add(L.id);
      }

  //the streams' curves and falls, link by link
  var wide = (a) => Math.min(0.34, 0.07 + 0.05 * Math.log2(1 + a / A)),
    isStream = (x, y, a) => a >= A && !(src.dry && src.dry(x + 0.5, y + 0.5)),
    quad = (p0, p1, p2, w) => {
      var prev = p0;

      for (var t = 1; t <= 6; t++) {
        var u = t / 6,
          q = [
            (1 - u) * (1 - u) * p0[0] + 2 * u * (1 - u) * p1[0] + u * u * p2[0],
            (1 - u) * (1 - u) * p0[1] + 2 * u * (1 - u) * p1[1] + u * u * p2[1],
          ];

        segs.push([prev[0], prev[1], q[0], q[1], w]);
        prev = q;
      }
    };

  for (j = -1; j <= n; j++)
    for (i = -1; i <= n; i++) {
      var inWin = i >= 0 && j >= 0 && i < n && j < n;

      c = j * n + i;
      if (inWin && kind[c] !== 1) continue;
      var R = at(x0 + i, y0 + j);

      if (!isStream(x0 + i, y0 + j, R[0])) continue;

      var mid = [i + 0.5, j + 0.5],
        out = [i + 0.5 + R[1] / 2, j + 0.5 + R[2] / 2],
        ups = 0;

      for (var d = 0; d < 8; d++) {
        var ui = i + DI[d],
          uj = j + DJ[d],
          U = at(x0 + ui, y0 + uj);

        if (U[1] !== -DI[d] || U[2] !== -DJ[d]) continue;
        if (!isStream(x0 + ui, y0 + uj, U[0])) continue;
        ups++;
        quad([i + 0.5 + DI[d] / 2, j + 0.5 + DJ[d] / 2], mid, out, wide(U[0]));
      }
      if (!ups) quad(mid, mid, out, wide(R[0]));

      //a fall: the link down 2+ steps, over each wall it crosses
      if (!inWin) continue;
      var ri = i + R[1],
        rj = j + R[2];

      if (ri < 0 || rj < 0 || ri >= n || rj >= n || G[c] - G[rj * n + ri] < 2)
        continue;
      for (var [ei, ej] of [
        [i + R[1], j],
        [i, j + R[2]],
      ]) {
        if ((ei === i && ej === j) || ei < 0 || ej < 0 || ei >= n || ej >= n)
          continue;
        var e = ej * n + ei;

        if (G[c] - G[e] >= 2) falls.add(c + ">" + e);
      }
      if (R[1] && R[2]) {
        var di = i + R[1],
          dj = j + R[2];

        if (di >= 0 && dj >= 0 && di < n && dj < n) {
          var dd = dj * n + di;

          for (var e2 of [j * n + di, dj * n + i])
            if (G[e2] - G[dd] >= 2) falls.add(e2 + ">" + dd);
        }
      }
    }

  return { kind, level, acc, falls, lakes: lk.size, segs };
}

//the routing of one block of the world, worked out once
var CORE = 256,
  MG = 128,
  blocks = new Map(),
  raws = new Map(),
  DI = [1, -1, 0, 0, 1, 1, -1, -1],
  DJ = [0, 0, 1, -1, 1, -1, 1, -1];

//the unrounded ground at a tile's middle, by 64-tile pieces kept
function rawAt(src, x, y) {
  var px = x >> 6,
    py = y >> 6,
    key = px + "," + py,
    a = raws.get(key);

  if (!a) {
    a = new Float32Array(64 * 64);
    for (var j = 0; j < 64; j++)
      for (var i = 0; i < 64; i++)
        a[j * 64 + i] = (src.raw || src.height)(
          px * 64 + i + 0.5,
          py * 64 + j + 0.5,
        );
    raws.set(key, a);
  }
  return a[(y - py * 64) * 64 + (x - px * 64)];
}

function block(src, bx, by) {
  var key = bx + "," + by;

  if (blocks.has(key)) return blocks.get(key);

  var N = CORE + 2 * MG,
    gx0 = bx * CORE - MG,
    gy0 = by * CORE - MG,
    R = new Float32Array(N * N),
    F = new Float32Array(N * N),
    seen = new Uint8Array(N * N),
    heap = new Heap(N * N),
    i,
    j,
    c,
    d,
    e;

  //the ground a little rough (+-0.4 step at ~9 and ~4 tiles, fixed to the
  //world), so water meanders over a flat instead of running ruler-straight
  for (j = 0; j < N; j++)
    for (i = 0; i < N; i++)
      R[j * N + i] =
        rawAt(src, gx0 + i, gy0 + j) +
        0.55 * (vnoise(gx0 + i, gy0 + j, 9) - 0.5) +
        0.25 * (vnoise(gx0 + i + 911, gy0 + j, 4) - 0.5);

  //the flood: from the rim and the sea, lowest first; a pit filled with a
  //tiny rise so every tile has a lower neighbour
  for (j = 0; j < N; j++)
    for (i = 0; i < N; i++) {
      c = j * N + i;
      if (i === 0 || j === 0 || i === N - 1 || j === N - 1 || R[c] <= 0) {
        seen[c] = 1;
        F[c] = R[c];
        heap.push(c, F[c]);
      }
    }
  while (heap.size) {
    c = heap.pop();
    var ci = c % N,
      cj = (c - ci) / N;

    for (d = 0; d < 8; d++) {
      var ni = ci + DI[d],
        nj = cj + DJ[d];

      if (ni < 0 || nj < 0 || ni >= N || nj >= N) continue;
      e = nj * N + ni;
      if (seen[e]) continue;
      seen[e] = 1;
      F[e] = Math.max(R[e], F[c] + 1e-3);
      heap.push(e, F[e]);
    }
  }

  //each tile to its steepest lower neighbour; flow summed from the top
  var to = new Int8Array(N * N).fill(-1),
    acc = new Float32Array(N * N).fill(1),
    order = Array.from({ length: N * N }, (_, q) => q).sort(
      (a, b) => F[b] - F[a],
    );

  for (j = 0; j < N; j++)
    for (i = 0; i < N; i++) {
      c = j * N + i;
      if (R[c] <= 0 || i === 0 || j === 0 || i === N - 1 || j === N - 1)
        continue;
      var best = 0;

      for (d = 0; d < 8; d++) {
        e = (j + DJ[d]) * N + i + DI[d];
        var s = (F[c] - F[e]) / (d < 4 ? 1 : 1.414);

        if (s > best) {
          best = s;
          to[c] = d;
        }
      }
    }
  for (var t = 0; t < N * N; t++) {
    c = order[t];
    if (to[c] < 0) continue;
    acc[c + DJ[to[c]] * N + DI[to[c]]] += acc[c];
  }

  //lakes: the filled pits, deep and big, a stream through them
  var lakes = [],
    mark = new Uint8Array(N * N);

  for (c = 0; c < N * N; c++) {
    if (mark[c] || F[c] - R[c] < 0.5) continue;
    var cells = [c],
      lo = c,
      top = 0,
      most = 0;

    mark[c] = 1;
    for (var k = 0; k < cells.length; k++) {
      var u = cells[k],
        ui = u % N,
        uj = (u - ui) / N;

      if (R[u] < R[lo]) lo = u;
      top = Math.max(top, F[u]);
      most = Math.max(most, acc[u]);
      for (d = 0; d < 8; d++) {
        ni = ui + DI[d];
        nj = uj + DJ[d];
        if (ni < 0 || nj < 0 || ni >= N || nj >= N) continue;
        e = nj * N + ni;
        if (!mark[e] && F[e] - R[e] >= 0.5) {
          mark[e] = 1;
          cells.push(e);
        }
      }
    }

    var li = lo % N,
      lj = (lo - li) / N;

    if (top - R[lo] < 4 || cells.length < 150 || most < 150) continue;
    if (li < MG || lj < MG || li >= MG + CORE || lj >= MG + CORE) continue;

    var lvl = Math.round(Math.min(top - 0.5, R[lo] + 6.5)) - 0.5;

    lakes.push({
      id: gx0 + li + "," + (gy0 + lj),
      level: lvl,
      cells: cells
        .filter((q) => R[q] < lvl + 0.5)
        .map((q) => [gx0 + (q % N), gy0 + ((q / N) | 0)]),
    });
  }

  var B = { x0: gx0, y0: gy0, N, to, acc, lakes };

  blocks.set(key, B);
  return B;
}

//value noise in 0..1 over a lattice `size` tiles apart
function vnoise(x, y, size) {
  var u = x / size,
    v = y / size,
    i = Math.floor(u),
    j = Math.floor(v),
    fu = u - i,
    fv = v - j,
    r = (a, b) => {
      var h = Math.imul(a, 374761393) ^ Math.imul(b, 668265263);

      h = Math.imul(h ^ (h >>> 13), 1274126177);
      return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
    };

  fu = fu * fu * (3 - 2 * fu);
  fv = fv * fv * (3 - 2 * fv);
  return (
    (r(i, j) * (1 - fu) + r(i + 1, j) * fu) * (1 - fv) +
    (r(i, j + 1) * (1 - fu) + r(i + 1, j + 1) * fu) * fv
  );
}

//a binary min-heap of indices by key
class Heap {
  constructor(cap) {
    this.id = new Int32Array(cap);
    this.key = new Float32Array(cap);
    this.size = 0;
  }

  push(i, k) {
    var p = this.size++;

    while (p > 0) {
      var up = (p - 1) >> 1;

      if (this.key[up] <= k) break;
      this.id[p] = this.id[up];
      this.key[p] = this.key[up];
      p = up;
    }
    this.id[p] = i;
    this.key[p] = k;
  }

  pop() {
    var top = this.id[0],
      li = this.id[--this.size],
      lk = this.key[this.size],
      p = 0;

    for (;;) {
      var c = 2 * p + 1;

      if (c >= this.size) break;
      if (c + 1 < this.size && this.key[c + 1] < this.key[c]) c++;
      if (this.key[c] >= lk) break;
      this.id[p] = this.id[c];
      this.key[p] = this.key[c];
      p = c;
    }
    this.id[p] = li;
    this.key[p] = lk;
    return top;
  }
}
