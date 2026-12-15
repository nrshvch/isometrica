/**
 * Inland water for a concept sheet (round 05), the same whichever window
 * or chunk asks: design in rounds/05-water/DESIGN.md.
 *
 * - Streams follow the world's drainage channels (src.channel: routed once
 *   over a coarse grid, curved between its cells), so they wander and
 *   agree across chunks; a stream where a channel of `minFlow` cells'
 *   flow passes, wider as it gathers.
 * - Rivers: src.water's tiles (the valleys' rivers, the troughs').
 * - Falls: a stream or river stepping 2+ steps down to the next tile of
 *   its own course.
 * - Lakes: worked out on fixed blocks of the world (256 tiles, a margin of
 *   128) at 2 tiles a cell - a priority flood breaching shallow pits: only
 *   basins 3+ steps deep, 80+ tiles big and on a stream's course
 *   hold water, at half a step
 *   under their spill (a tarn: 6.5 steps over its floor at most). A tile
 *   is the lake's where its ground dips under that level: the shore runs
 *   along the contour.
 *
 * waterOf(src, x0, y0, n, o) -> per tile of the n x n window (o.G: the
 * tiles' ground, the corners' mean): kind (0 none, 1 stream, 2 river,
 * 3 lake), level, flow, side (the stream's offset, -1..1 across the tile,
 * for drawing), falls: a Set of "a>b" pairs of 4-neighbour tiles, lakes.
 */
export function waterOf(src, x0, y0, n, o = {}) {
  var G = o.G,
    MIN = o.minFlow ?? 1,
    kind = new Uint8Array(n * n),
    level = new Float32Array(n * n),
    flow = new Float32Array(n * n),
    falls = new Set();

  for (var j = 0; j < n; j++)
    for (var i = 0; i < n; i++) {
      var c = j * n + i,
        x = x0 + i + 0.5,
        y = y0 + j + 0.5;

      if (G[c] <= 0) continue;
      if (src.water && src.water(x, y)) {
        kind[c] = 2;
        level[c] = G[c];
        continue;
      }

      var q = src.channel(x, y, MIN);

      if (q.d <= 0.7 + halfWidth(q.flow)) {
        kind[c] = 1;
        level[c] = G[c];
        flow[c] = q.flow;
      }
    }

  //falls: down 2+ steps between two tiles of a course
  for (j = 0; j < n; j++)
    for (i = 0; i < n; i++) {
      c = j * n + i;
      if (kind[c] !== 1 && kind[c] !== 2) continue;
      for (var e of [c + 1, c + n]) {
        if ((e === c + 1 && i === n - 1) || e >= n * n || !kind[e]) continue;
        if (G[c] - G[e] >= 2) falls.add(c + ">" + e);
        else if (G[e] - G[c] >= 2) falls.add(e + ">" + c);
      }
    }

  //lakes, from the blocks the window touches
  var lk = new Set();

  for (var by = Math.floor(y0 / 256); by <= Math.floor((y0 + n) / 256); by++)
    for (var bx = Math.floor(x0 / 256); bx <= Math.floor((x0 + n) / 256); bx++)
      for (var L of lakeBlock(src, bx, by, MIN)) {
        var hit = false;

        for (var [cx, cy] of L.cells)
          for (var dy = -1; dy <= 1; dy++)
            for (var dx = -1; dx <= 1; dx++)
              for (var t = 0; t < 4; t++) {
                i = 2 * (cx + dx) + (t & 1) - x0;
                j = 2 * (cy + dy) + (t >> 1) - y0;
                if (i < 0 || j < 0 || i >= n || j >= n) continue;
                c = j * n + i;
                if (kind[c] === 3 || o.minCorner(i, j) >= L.level) continue;
                kind[c] = 3;
                level[c] = L.level;
                hit = true;
              }
        if (hit) lk.add(L.id);
      }

  return { kind, level, flow, falls, lakes: lk.size };
}

//a stream's half width in tiles by its flow (cells of 64 x 64 tiles)
export function halfWidth(f) {
  return Math.min(0.3, 0.08 + 0.05 * Math.log2(Math.max(1, f)));
}

//the lakes of one block of the world, worked out once
var blocks = new Map();

function lakeBlock(src, bx, by, minFlow) {
  var height = src.height;

  var key = bx + "," + by + "," + minFlow;

  if (blocks.has(key)) return blocks.get(key);

  var R = 2,
    CORE = 128,
    MG = 64,
    N = CORE + 2 * MG,
    cx0 = bx * CORE - MG,
    cy0 = by * CORE - MG,
    h = new Float32Array(N * N),
    F = new Float32Array(N * N),
    seen = new Uint8Array(N * N),
    heap = new Heap(N * N),
    i,
    j,
    c;

  //a cell's ground: its middle corner's
  for (j = 0; j < N; j++)
    for (i = 0; i < N; i++)
      h[j * N + i] = Math.round(height((cx0 + i) * R + 1, (cy0 + j) * R + 1));

  for (j = 0; j < N; j++)
    for (i = 0; i < N; i++) {
      c = j * N + i;
      if (i === 0 || j === 0 || i === N - 1 || j === N - 1 || h[c] <= 0) {
        seen[c] = 1;
        F[c] = h[c];
        heap.push(c, h[c]);
      }
    }
  while (heap.size) {
    c = heap.pop();
    var ci = c % N,
      cj = (c - ci) / N;

    for (var d = 0; d < 8; d++) {
      var ni = ci + DI[d],
        nj = cj + DJ[d];

      if (ni < 0 || nj < 0 || ni >= N || nj >= N) continue;
      var e = nj * N + ni;

      if (seen[e]) continue;
      seen[e] = 1;
      F[e] = Math.max(h[e], F[c]);
      heap.push(e, F[e]);
    }
  }

  //basins: the filled cells joined, kept if deep and big, their floor in
  //the block's core (a basin is its floor's block's)
  var out = [],
    mark = new Uint8Array(N * N);

  for (c = 0; c < N * N; c++) {
    if (mark[c] || F[c] - h[c] < 0.5) continue;
    var cells = [c],
      lo = c;

    mark[c] = 1;
    for (var k = 0; k < cells.length; k++) {
      var u = cells[k],
        ui = u % N,
        uj = (u - ui) / N;

      if (h[u] < h[lo]) lo = u;
      for (d = 0; d < 8; d++) {
        ni = ui + DI[d];
        nj = uj + DJ[d];
        if (ni < 0 || nj < 0 || ni >= N || nj >= N) continue;
        e = nj * N + ni;
        if (!mark[e] && F[e] - h[e] >= 0.5 && F[e] === F[u]) {
          mark[e] = 1;
          cells.push(e);
        }
      }
    }

    var li = lo % N,
      lj = (lo - li) / N,
      spill = F[lo],
      depth = spill - h[lo];

    if (depth < 3 || cells.length * R * R < 80) continue;
    if (li < MG || lj < MG || li >= MG + CORE || lj >= MG + CORE) continue;
    //on a stream's course: a lake is where running water pools
    if (src.channel((cx0 + li) * R + 1, (cy0 + lj) * R + 1, minFlow).d > 12)
      continue;

    var lvl = Math.min(spill - 0.5, h[lo] + 6.5);

    out.push({
      id: (cx0 + li) * R + "," + (cy0 + lj) * R,
      level: lvl,
      cells: cells
        .filter((u) => h[u] < lvl)
        .map((u) => [cx0 + (u % N), cy0 + ((u / N) | 0)]),
    });
  }

  blocks.set(key, out);
  return out;
}

var DI = [1, -1, 0, 0, 1, 1, -1, -1],
  DJ = [0, 0, 1, -1, 1, -1, 1, -1];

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
