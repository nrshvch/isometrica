/**
 * Inland water for a concept sheet (round 05), routed over the ground
 * itself - its gullies and creases - and the same whichever window or
 * chunk asks. Design: rounds/05-water/DESIGN.md.
 *
 * - Routing: on fixed blocks of the world (256 tiles, a margin of 128),
 *   over the unrounded ground (src.raw) at tile middles: a priority flood
 *   (pits filled with a tiny rise, so everything drains), each tile to its
 *   steepest lower neighbour, flow summed downhill. A tile is its block's.
 * - Streams (o.streams; off - the owner, 2026-12-15: they read as climbing
 *   and running across the slope): tiles gathering `minAcc` tiles or more; drawn as a curve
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
    tr2 = [],
    done = new Set(),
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

    return [B.acc[q], d < 0 ? 0 : DI[d], d < 0 ? 0 : DJ[d], B.dep[q]];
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
      if (o.streams && r[0] >= A && !(src.dry && src.dry(x + 0.5, y + 0.5))) {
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
              var X = x0 + i - 0.5,
                Y = y0 + j - 0.5;

              if (
                Math.min(
                  rawBil(src, X, Y),
                  rawBil(src, X + 1, Y),
                  rawBil(src, X, Y + 1),
                  rawBil(src, X + 1, Y + 1),
                ) >= L.level
              )
                continue;
              kind[c] = 3;
              level[c] = L.level;
              hit = true;
            }
        if (hit) lk.add(L.id);
      }

  //falls: a link down 2+ steps, drawn on each wall it crosses
  for (j = 0; j < n; j++)
    for (i = 0; i < n; i++) {
      c = j * n + i;
      if (kind[c] !== 1) continue;
      var R = at(x0 + i, y0 + j),
        ri = i + R[1],
        rj = j + R[2];

      if (ri < 0 || rj < 0 || ri >= n || rj >= n || G[c] - G[rj * n + ri] < 2)
        continue;
      for (var [ei, ej] of [
        [ri, j],
        [i, rj],
      ]) {
        if (ei === i && ej === j) continue;
        var e = ej * n + ei;

        if (R[1] && R[2]) {
          if (G[e] - G[rj * n + ri] >= 2) falls.add(e + ">" + (rj * n + ri));
        } else if (G[c] - G[e] >= 2) falls.add(c + ">" + e);
      }
    }

  //the courses: each traced from its head (or a junction) down its links,
  //then smoothed (Chaikin) and slid toward the lowest ground across it
  //(the crease), so it runs in the gully, not along the grid's diagonal
  var PAD = 12,
    W2 = n + 2 * PAD,
    isS = new Uint8Array(W2 * W2),
    rec = new Int32Array(W2 * W2).fill(-1),
    ac = new Float32Array(W2 * W2),
    ups = new Uint8Array(W2 * W2);

  for (j = 0; j < W2; j++)
    for (i = 0; i < W2; i++) {
      var wx = x0 + i - PAD,
        wy = y0 + j - PAD,
        Q = at(wx, wy),
        wi = i - PAD,
        wj = j - PAD,
        inW = wi >= 0 && wj >= 0 && wi < n && wj < n;

      c = j * W2 + i;
      ac[c] = Q[0];
      if (
        !o.streams ||
        (inW ? kind[wj * n + wi] !== 1 : !isStreamAt(wx, wy, Q[0]))
      )
        continue;
      isS[c] = 1;
      var qi = i + Q[1],
        qj = j + Q[2];

      if ((Q[1] || Q[2]) && qi >= 0 && qj >= 0 && qi < W2 && qj < W2)
        rec[c] = qj * W2 + qi;
    }
  for (c = 0; c < W2 * W2; c++) if (isS[c] && rec[c] >= 0) ups[rec[c]]++;

  var smooth = (P) => {
      for (var it = 0; it < 3; it++) {
        var Q2 = [P[0]];

        for (var k = 0; k + 1 < P.length; k++) {
          var p0 = P[k],
            p1 = P[k + 1];

          Q2.push([
            0.75 * p0[0] + 0.25 * p1[0],
            0.75 * p0[1] + 0.25 * p1[1],
            p0[2],
          ]);
          Q2.push([
            0.25 * p0[0] + 0.75 * p1[0],
            0.25 * p0[1] + 0.75 * p1[1],
            p1[2],
          ]);
        }
        Q2.push(P[P.length - 1]);
        P = Q2;
      }
      return P;
    },
    slide = (P) =>
      P.map((p, k) => {
        if (k === 0 || k === P.length - 1) return p;
        var dx = P[k + 1][0] - P[k - 1][0],
          dy = P[k + 1][1] - P[k - 1][1],
          L = Math.hypot(dx, dy) || 1,
          nx = -dy / L,
          ny = dx / L,
          best = 0,
          bz = Infinity;

        for (var t = -2; t <= 2; t += 0.5) {
          var z =
            rawBil(src, x0 - PAD + p[0] + nx * t, y0 - PAD + p[1] + ny * t) +
            0.25 * t * t;

          if (z < bz) {
            bz = z;
            best = t;
          }
        }
        //where no crease steers it, a gentle meander (+-0.7 tile at ~20)
        //instead of the grid's straight diagonal
        var wob =
          1.4 *
          (vnoise(x0 - PAD + p[0], y0 - PAD + p[1], 20) - 0.5) *
          (1 - Math.min(1, Math.abs(best)));

        if (CARVE) return p;

        return [
          p[0] + nx * (0.7 * best + wob),
          p[1] + ny * (0.7 * best + wob),
          p[2],
        ];
      });

  for (c = 0; c < W2 * W2; c++) {
    //a course starts at a head (nothing flowing in) or below a junction
    if (!isS[c] || ups[c] !== 0) continue;

    var path = [],
      v = c,
      guard = 0;

    while (v >= 0 && guard++ < 4 * W2) {
      path.push([(v % W2) + 0.5, ((v / W2) | 0) + 0.5, ac[v]]);
      var nx2 = rec[v];

      if (nx2 < 0 || !isS[nx2]) {
        if (nx2 >= 0)
          path.push([(nx2 % W2) + 0.5, ((nx2 / W2) | 0) + 0.5, ac[v]]);
        break;
      }
      if (ups[nx2] >= 2) {
        //a junction: end here; the trunk below starts its own course
        path.push([(nx2 % W2) + 0.5, ((nx2 / W2) | 0) + 0.5, ac[v]]);
        tr2.push(nx2);
        break;
      }
      v = nx2;
    }
    emit(path);
  }
  //the trunks below junctions, each traced the same way
  for (var t2 = 0; t2 < tr2.length; t2++) {
    var c2 = tr2[t2];

    if (done.has(c2)) continue;
    done.add(c2);
    var path2 = [],
      v2 = c2,
      g2 = 0;

    while (v2 >= 0 && g2++ < 4 * W2) {
      path2.push([(v2 % W2) + 0.5, ((v2 / W2) | 0) + 0.5, ac[v2]]);
      var n2 = rec[v2];

      if (n2 < 0 || !isS[n2]) {
        if (n2 >= 0)
          path2.push([(n2 % W2) + 0.5, ((n2 / W2) | 0) + 0.5, ac[v2]]);
        break;
      }
      if (ups[n2] >= 2) {
        path2.push([(n2 % W2) + 0.5, ((n2 / W2) | 0) + 0.5, ac[v2]]);
        tr2.push(n2);
        break;
      }
      v2 = n2;
    }
    emit(path2);
  }

  function emit(path) {
    if (path.length < 2) return;
    //smoothed, slid into the crease, then averaged over ~1.5 tiles so a
    //shallow crease never makes it wiggle
    var P = slide(smooth(path)),
      M2 = 12;

    P = P.map((p, k) => {
      if (k === 0 || k === P.length - 1) return p;
      var r = Math.min(M2, k, P.length - 1 - k),
        sx2 = 0,
        sy2 = 0;

      for (var q = k - r; q <= k + r; q++) {
        sx2 += P[q][0];
        sy2 += P[q][1];
      }
      return [sx2 / (2 * r + 1), sy2 / (2 * r + 1), p[2]];
    });

    for (var k = 0; k + 1 < P.length; k++)
      segs.push([
        P[k][0] - PAD,
        P[k][1] - PAD,
        P[k + 1][0] - PAD,
        P[k + 1][1] - PAD,
        Math.min(0.32, 0.04 + 0.07 * Math.log2(P[k][2] / A)),
      ]);
  }
  function isStreamAt(x, y, a) {
    return a >= A && !(src.dry && src.dry(x + 0.5, y + 0.5));
  }

  //each window tile's receiver in the window (-1: none, or outside)
  var to = new Int32Array(n * n).fill(-1),
    rises = 0,
    links = 0,
    filled = 0,
    filled1 = 0,
    across = 0,
    crease = 0,
    fillMax = 0,
    sloped = 0,
    off = 0;

  for (j = 0; j < n; j++)
    for (i = 0; i < n; i++) {
      var Rr = at(x0 + i, y0 + j),
        ti = i + Rr[1],
        tj = j + Rr[2];

      if ((Rr[1] || Rr[2]) && ti >= 0 && tj >= 0 && ti < n && tj < n)
        to[j * n + i] = tj * n + ti;
    }
  //the courses as drawn (round 07): a link rising on G, and how far each
  //runs off the fall line of the unrounded ground (degrees)
  for (c = 0; c < n * n; c++) {
    if (kind[c] !== 1 || to[c] < 0 || kind[to[c]] === 3) continue;
    var ci2 = c % n,
      cj2 = (c - ci2) / n,
      ri2 = to[c] % n,
      rj2 = (to[c] - ri2) / n,
      X2 = x0 + ci2,
      Y2 = y0 + cj2,
      //the fall line of the land round it (over 8 tiles): in a crease the
      //tile's own slope points across, into it
      gx2 = (rawBil(src, X2 + 4, Y2) - rawBil(src, X2 - 4, Y2)) / 4,
      gy2 = (rawBil(src, X2, Y2 + 4) - rawBil(src, X2, Y2 - 4)) / 4,
      gl = Math.hypot(gx2, gy2),
      lx = ri2 - ci2,
      ly = rj2 - cj2;

    links++;
    var fd = at(X2, Y2)[3];

    if (fd > 0.01) filled++;
    if (fd > 1) filled1++;
    fillMax = Math.max(fillMax, fd);
    if (G[to[c]] > G[c] + 0.01) rises++;
    //only where the land slopes (0.15+ steps a tile): on a flat the fall
    //line means nothing
    if (gl / 2 >= 0.15 && ++sloped)
      off +=
        (Math.acos(
          Math.max(
            -1,
            Math.min(1, -(gx2 * lx + gy2 * ly) / gl / Math.hypot(lx, ly)),
          ),
        ) *
          180) /
        Math.PI;
    //in its crease: no lower than the ground either side across it
    var pa = (cj2 + lx) * n + ci2 - ly,
      pb = (cj2 - lx) * n + ci2 + ly;

    if (
      ci2 - ly >= 0 &&
      ci2 + ly >= 0 &&
      ci2 - ly < n &&
      ci2 + ly < n &&
      cj2 + lx >= 0 &&
      cj2 - lx >= 0 &&
      cj2 + lx < n &&
      cj2 - lx < n
    ) {
      across++;
      if (G[c] <= G[pa] + 0.01 && G[c] <= G[pb] + 0.01) crease++;
    }
  }

  return {
    to,
    courses: {
      links,
      rises,
      filled,
      filled1,
      fillMax,
      inCrease: across ? crease / across : 0,
      sloped,
      offFall: sloped ? off / sloped : 0,
    },
    kind,
    level,
    acc,
    falls,
    lakes: lk.size,
    segs,
    //the unrounded ground at a point: lake shores along its contour
    raw: (x, y) => rawBil(src, x - 0.5, y - 0.5),
  };
}

//round 07 (CARVE=1): water straight down the unrounded ground - no
//roughness, no slide or meander drawn; iso cuts the drawn ground along
//the courses so they never rise (iso --carve 1)
var CARVE = !!globalThis.process?.env.CARVE,
  //the roughness water meanders by on a flat (ROUGH=0..1; 1 round 05's)
  ROUGH = +(globalThis.process?.env.ROUGH ?? (CARVE ? 0.5 : 1));

//the routing of one block of the world, worked out once
var CORE = 256,
  MG = 128,
  blocks = new Map(),
  raws = new Map(),
  DI = [1, -1, 0, 0, 1, 1, -1, -1],
  DJ = [0, 0, 1, -1, 1, -1, 1, -1];

//the unrounded ground between tiles' middles (x, y: tile coordinates,
//integers at a middle), bilinear
function rawBil(src, x, y) {
  var i = Math.floor(x),
    j = Math.floor(y),
    u = x - i,
    v = y - j;

  return (
    (rawAt(src, i, j) * (1 - u) + rawAt(src, i + 1, j) * u) * (1 - v) +
    (rawAt(src, i, j + 1) * (1 - u) + rawAt(src, i + 1, j + 1) * u) * v
  );
}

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
        ROUGH *
          (0.55 * (vnoise(gx0 + i, gy0 + j, 9) - 0.5) +
            0.25 * (vnoise(gx0 + i + 911, gy0 + j, 4) - 0.5));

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

    //round 07 (CARVE): every basin a stream runs into that is 1.5+ steps
    //deep is a pond or a lake, full to its lip - water never crosses a dry
    //basin; shallower ones the stream cuts through (iso --carve)
    if (CARVE) {
      if (top - R[lo] < 1.5 || cells.length < 12 || most < 150) continue;
    } else if (top - R[lo] < 4 || cells.length < 150 || most < 150) continue;
    if (li < MG || lj < MG || li >= MG + CORE || lj >= MG + CORE) continue;

    var lvl = CARVE
      ? Math.floor(top) - 0.5
      : Math.round(Math.min(top - 0.5, R[lo] + 6.5)) - 0.5;

    if (lvl <= R[lo]) continue;

    lakes.push({
      id: gx0 + li + "," + (gy0 + lj),
      level: lvl,
      cells: cells
        .filter((q) => R[q] < lvl + 0.5)
        .map((q) => [gx0 + (q % N), gy0 + ((q / N) | 0)]),
    });
  }

  //how deep each tile was filled (round 07: courses through filled pits)
  var dep = new Float32Array(N * N);

  for (c = 0; c < N * N; c++) dep[c] = F[c] - R[c];

  var B = { x0: gx0, y0: gy0, N, to, acc, lakes, dep };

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
