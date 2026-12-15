/**
 * Inland water for a concept sheet (round 05): lakes, streams, rivers and
 * waterfalls worked out on a window of ground (and a margin round it, so
 * streams come in from beyond the edge). Design: rounds/05-water/DESIGN.md.
 *
 * - The ground's pits filled from the window's edge and the sea (a
 *   priority flood): every tile drains to the tile that reached it.
 * - Flow: each tile hands its area downstream.
 * - Lakes: filled pits a step or more deep, of 15+ tiles, flat at their
 *   spill level.
 * - Rivers: tiles with a catchment of `river` or more on gentle ground;
 *   their water falls 1 step over 3 tiles at most, carved up to 1.5 steps
 *   into the ground - more than that and the river falls instead.
 * - Streams: catchments of `stream` or more, drawn as a strip on the
 *   ground (like a road), down slopes of up to 3 steps.
 * - Falls: a stream or river leaving a tile 2+ steps above the next.
 *
 * waterOf(height, x0, y0, n, o) -> per tile of the n x n window:
 *   kind (0 none, 1 stream, 2 river, 3 lake), level (water's height),
 *   down (index of the tile it drains to, -1 off the window), acc, and
 *   falls: a Set of "a>b" tile pairs.
 */
export function waterOf(height, x0, y0, n, o = {}) {
  var M = o.margin ?? Math.round(n / 2),
    N = n + 2 * M,
    STREAM = o.stream ?? 150,
    RIVER = o.river ?? 6000,
    gx0 = x0 - M,
    gy0 = y0 - M,
    w = N + 1,
    corner = new Float32Array(w * w);

  for (var j = 0; j <= N; j++)
    for (var i = 0; i <= N; i++)
      corner[j * w + i] = Math.round(height(gx0 + i, gy0 + j));

  //a tile's ground: its corners' mean
  var G = new Float32Array(N * N);

  for (j = 0; j < N; j++)
    for (i = 0; i < N; i++)
      G[j * N + i] =
        (corner[j * w + i] +
          corner[j * w + i + 1] +
          corner[(j + 1) * w + i] +
          corner[(j + 1) * w + i + 1]) /
        4;

  //routing sees the ground a little rough (+-0.35 step at ~6 tiles), so
  //streams wander down an even slope instead of running along the grid
  var R = new Float32Array(N * N);

  for (j = 0; j < N; j++)
    for (i = 0; i < N; i++)
      R[j * N + i] = G[j * N + i] + 0.7 * (vnoise(gx0 + i, gy0 + j, 6) - 0.5);

  //the priority flood: from the edge and the sea, lowest first
  var F = new Float32Array(N * N),
    to = new Int32Array(N * N).fill(-1),
    seen = new Uint8Array(N * N),
    order = new Int32Array(N * N),
    k = 0,
    heap = new Heap(N * N);

  for (j = 0; j < N; j++)
    for (i = 0; i < N; i++) {
      var c = j * N + i;

      if (i === 0 || j === 0 || i === N - 1 || j === N - 1 || G[c] <= 0) {
        seen[c] = 1;
        F[c] = G[c];
        heap.push(c, R[c]);
      }
    }

  var DI = [1, -1, 0, 0, 1, 1, -1, -1],
    DJ = [0, 0, 1, -1, 1, -1, 1, -1];

  while (heap.size) {
    c = heap.pop();
    order[k++] = c;

    var ci = c % N,
      cj = (c - ci) / N;

    for (var d = 0; d < 8; d++) {
      var ni = ci + DI[d],
        nj = cj + DJ[d];

      if (ni < 0 || nj < 0 || ni >= N || nj >= N) continue;

      var q = nj * N + ni;

      if (seen[q]) continue;
      seen[q] = 1;
      to[q] = c;
      //over a flat or a filled pit a tiny rise, so the way out is found
      F[q] = Math.max(G[q], F[c] + 1e-4);
      heap.push(q, Math.max(R[q], F[c] + 1e-4));
    }
  }

  //flow: area downstream, highest first
  var acc = new Float32Array(N * N).fill(1);

  for (var t = k - 1; t >= 0; t--) {
    c = order[t];
    if (to[c] >= 0 && G[c] > 0) acc[to[c]] += acc[c];
  }

  //lakes: filled pits a step deep and 15 tiles or more
  var kind = new Uint8Array(N * N),
    level = new Float32Array(N * N),
    lakeId = new Int32Array(N * N).fill(-1),
    lakes = [];

  for (c = 0; c < N * N; c++) {
    if (lakeId[c] >= 0 || F[c] - G[c] < 1 || G[c] <= 0) continue;

    var comp = [c],
      lv = Math.round(F[c]);

    lakeId[c] = lakes.length;
    for (var h = 0; h < comp.length; h++) {
      var u = comp[h],
        ui = u % N,
        uj = (u - ui) / N;

      for (d = 0; d < 4; d++) {
        ((ni = ui + DI[d]), (nj = uj + DJ[d]));
        if (ni < 0 || nj < 0 || ni >= N || nj >= N) continue;
        q = nj * N + ni;
        if (lakeId[q] < 0 && F[q] - G[q] >= 0.5 && G[q] > 0) {
          lakeId[q] = lakes.length;
          comp.push(q);
        }
      }
    }
    lakes.push({ cells: comp, level: lv });
  }
  //a shallow basin full to its lip; a deep or wide one (the noise's closed
  //valleys) only a tarn in its bottom, no outlet - else the mountains are
  //all lakes
  for (var L of lakes) {
    if (L.cells.length < 15) continue;

    var gmin = Infinity;

    for (u of L.cells) gmin = Math.min(gmin, G[u]);
    if (L.level - gmin > 6 || L.cells.length > 3000)
      L.level = Math.round(gmin + 3);
    for (u of L.cells)
      if (G[u] < L.level) {
        kind[u] = 3;
        level[u] = L.level;
      }
  }

  //rivers and streams, from the outlets upstream (pop order): a river's
  //water no steeper than 1 step over 3 tiles, carved 1.5 steps at most
  var falls = new Set();

  for (t = 0; t < k; t++) {
    c = order[t];
    //not on a basin's dry floor, where the fill (not the ground) leads
    if (kind[c] === 3 || G[c] <= 0 || acc[c] < STREAM || F[c] - G[c] > 0.5)
      continue;

    var dn = to[c],
      below = dn >= 0 ? (kind[dn] ? level[dn] : G[dn]) : G[c],
      run =
        dn >= 0 && dn % N !== c % N && dn - (dn % N) !== c - (c % N) ? 1.41 : 1;

    if (acc[c] >= RIVER) {
      var cand = below + run / 3;

      if (G[c] <= cand) level[c] = Math.max(below, G[c]);
      else if (G[c] - cand <= 1.5) level[c] = cand;
      else {
        level[c] = G[c];
        if (G[c] - below >= 2) falls.add(c + ">" + dn);
      }
      kind[c] = 2;
    } else {
      kind[c] = 1;
      level[c] = G[c];
      if (dn >= 0 && G[c] - below >= 2) falls.add(c + ">" + dn);
    }
  }

  //the window's tiles out of the margin
  var out = {
    kind: new Uint8Array(n * n),
    level: new Float32Array(n * n),
    acc: new Float32Array(n * n),
    down: new Int32Array(n * n).fill(-1),
    falls: new Set(),
    lakes: 0,
  };
  var inWin = (c) => {
    var ci = c % N,
      cj = (c - ci) / N;

    return ci >= M && cj >= M && ci < M + n && cj < M + n
      ? (cj - M) * n + (ci - M)
      : -1;
  };

  for (c = 0; c < N * N; c++) {
    var wc = inWin(c);

    if (wc < 0) continue;
    out.kind[wc] = kind[c];
    out.level[wc] = level[c];
    out.acc[wc] = acc[c];
    out.down[wc] = to[c] >= 0 ? inWin(to[c]) : -1;
  }
  for (var f of falls) {
    var [a, b] = f.split(">").map(Number),
      wa = inWin(a),
      wb = inWin(b);

    if (wa >= 0 && wb >= 0) out.falls.add(wa + ">" + wb);
  }
  out.lakes = lakes.filter(
    (L) => L.cells.length >= 15 && L.cells.some((u) => inWin(u) >= 0),
  ).length;
  return out;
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
