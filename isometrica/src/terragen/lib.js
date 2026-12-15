/**
 * Round 01's shared helpers: seeded noise, a macro map sampled smoothly,
 * sea level by land share. Prototypes only - a pick becomes `shared/`
 * libraries with tests and benches (skill `terrain` §5).
 */
import D from "shared/detmath";

export var WORLD = 65536;

//the seed every option uses unless TERRAIN_SEED says otherwise (the
//reviewer tries others)
export var SEED = +(globalThis.process?.env?.TERRAIN_SEED || 1);

export function hash(seed, x, y) {
  var h = Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b);

  h = Math.imul(h ^ x, 0xc2b2ae35);
  h ^= h >>> 15;
  h = Math.imul(h ^ y, 0x27d4eb2f);
  h ^= h >>> 13;
  h = Math.imul(h, 0x165667b1);

  return (h ^ (h >>> 16)) >>> 0;
}

export function rng(seed) {
  var a = seed >>> 0 || 1;

  return function () {
    a = (a + 0x6d2b79f5) | 0;

    var t = Math.imul(a ^ (a >>> 15), 1 | a);

    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;

    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

//the gradients' directions, 65,536 round the circle, worked out once: a
//table instead of a cos and a sin every corner (most of the noise's cost);
//x and y side by side, one cache line for both
var G = new Float64Array(131072);

for (var g = 0; g < 65536; g++) {
  G[2 * g] = D.cos(((g + 0.5) / 65536) * Math.PI * 2);
  G[2 * g + 1] = D.sin(((g + 0.5) / 65536) * Math.PI * 2);
}

function grad(seed, ix, iy, dx, dy) {
  var a = (hash(seed, ix, iy) >>> 16) << 1;

  return G[a] * dx + G[a + 1] * dy;
}

function fade(t) {
  return t * t * t * (t * (t * 6 - 15) + 10);
}

//gradient noise, -1..1 (about)
export function noise(seed, x, y) {
  var ix = Math.floor(x),
    iy = Math.floor(y),
    fx = x - ix,
    fy = y - iy,
    u = fade(fx),
    v = fade(fy),
    a = grad(seed, ix, iy, fx, fy),
    b = grad(seed, ix + 1, iy, fx - 1, fy),
    c = grad(seed, ix, iy + 1, fx, fy - 1),
    d = grad(seed, ix + 1, iy + 1, fx - 1, fy - 1);

  return 1.41 * (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v);
}

export function fbm(seed, x, y, octaves, gain = 0.5) {
  var s = 0,
    amp = 1,
    norm = 0;

  for (var i = 0; i < octaves; i++) {
    s += amp * noise(seed + i * 101, x, y);
    norm += amp;
    amp *= gain;
    //each octave turned ~37 degrees: no grain along the axes
    var t = 1.6 * x - 1.2 * y;

    y = 1.2 * x + 1.6 * y;
    x = t;
  }

  return s / norm;
}

//ridged multifractal (Musgrave): sharp crests, each octave weighted by the
//one before so the crests carry the detail, 0..1
export function ridged(seed, x, y, octaves, gain = 0.5) {
  var s = 0,
    amp = 1,
    w = 1,
    norm = 0;

  for (var i = 0; i < octaves; i++) {
    var n = 1 - Math.abs(noise(seed + i * 131, x, y));

    n *= n * w;
    w = Math.min(1, n * 2);
    s += n * amp;
    norm += amp;
    amp *= gain;
    //each octave turned ~37 degrees: no grain along the axes
    var t = 1.6 * x - 1.2 * y;

    y = 1.2 * x + 1.6 * y;
    x = t;
  }

  return s / norm;
}

//a coarse map of the world, N x N cells, channels of Float32Array
export function Macro(n) {
  this.n = n;
  this.cell = WORLD / n;
}

Macro.prototype.channel = function () {
  return new Float32Array(this.n * this.n);
};

//cell centre in tiles
Macro.prototype.at = function (i) {
  var x = i % this.n;

  return [(x + 0.5) * this.cell, ((i - x) / this.n + 0.5) * this.cell];
};

function cubic(p0, p1, p2, p3, t) {
  return (
    p1 +
    0.5 *
      t *
      (p2 -
        p0 +
        t * (2 * p0 - 5 * p1 + 4 * p2 - p3 + t * (3 * (p1 - p2) + p3 - p0)))
  );
}

//Catmull-Rom between cell centres: no creases along the cells; the last
//point asked kept on a channel that will change no more (atX set: makeWorld
//sets it once made - a height asks a channel at one point several times)
Macro.prototype.sample = function (ch, x, y) {
  if (ch.atX === x && ch.atY === y) return ch.atV;

  var n = this.n,
    fx = x / this.cell - 0.5,
    fy = y / this.cell - 0.5,
    ix = Math.floor(fx),
    iy = Math.floor(fy),
    tx = fx - ix,
    ty = fy - iy,
    x0 = Math.min(n - 1, Math.max(0, ix - 1)),
    x1 = Math.min(n - 1, Math.max(0, ix)),
    x2 = Math.min(n - 1, Math.max(0, ix + 1)),
    x3 = Math.min(n - 1, Math.max(0, ix + 2)),
    r0 = row(ch, Math.min(n - 1, Math.max(0, iy - 1)) * n, x0, x1, x2, x3, tx),
    r1 = row(ch, Math.min(n - 1, Math.max(0, iy)) * n, x0, x1, x2, x3, tx),
    r2 = row(ch, Math.min(n - 1, Math.max(0, iy + 1)) * n, x0, x1, x2, x3, tx),
    r3 = row(ch, Math.min(n - 1, Math.max(0, iy + 2)) * n, x0, x1, x2, x3, tx),
    v = cubic(r0, r1, r2, r3, ty);

  if (ch.atX !== undefined) {
    ch.atX = x;
    ch.atY = y;
    ch.atV = v;
  }

  return v;
};

function row(ch, yy, x0, x1, x2, x3, tx) {
  return cubic(ch[yy + x0], ch[yy + x1], ch[yy + x2], ch[yy + x3], tx);
}

//the value below which `share` of the cells lie
export function quantile(ch, share) {
  var a = Float32Array.from(ch).sort();

  return a[Math.min(a.length - 1, Math.floor(share * a.length))];
}

//box blur, r cells, in place (twice for a near-gaussian)
export function blur(macro, ch, r) {
  var n = macro.n,
    t = new Float32Array(ch.length);

  for (var pass = 0; pass < 2; pass++) {
    for (var y = 0; y < n; y++)
      for (var x = 0; x < n; x++) {
        var s = 0,
          c = 0;

        for (var i = -r; i <= r; i++) {
          var xx = x + i;

          if (xx >= 0 && xx < n) {
            s += ch[y * n + xx];
            c++;
          }
        }

        t[y * n + x] = s / c;
      }

    for (y = 0; y < n; y++)
      for (x = 0; x < n; x++) {
        s = 0;
        c = 0;

        for (i = -r; i <= r; i++) {
          var yy = y + i;

          if (yy >= 0 && yy < n) {
            s += t[yy * n + x];
            c++;
          }
        }

        ch[y * n + x] = s / c;
      }
  }
}

export function smoothstep(a, b, x) {
  var t = Math.min(1, Math.max(0, (x - a) / (b - a)));

  return t * t * (3 - 2 * t);
}

//the ground over a macro map's base (steps, <= 0 sea), belt (massif,
//0..1) and hills (0..1) - the same for every option, so they differ only in
//their macro maps. `smooth` 0..1 calms the peaks (a valley floor).
export function relief(seed, b, m, hl, x, y, peak, smooth = 0) {
  var h = b + fbm(seed + 11, x / 700, y / 700, 4) * 2;

  if (b > 0 && hl > 0.01)
    h += hl * 14 * (0.5 + 0.5 * fbm(seed + 17, x / 260, y / 260, 4));

  if (m > 0.01) {
    var r = ridged(seed + 13, x / 240, y / 240, 6, 0.6);

    h += m * 14 + D.pow(m, 1.5) * peak * r * (1 - 0.7 * smooth);
  }

  return Math.round(h);
}

//cells' nearest and second nearest of points, through a warp: plates
export function plates(macro, seed, count, warp) {
  var rand = rng(seed),
    px = [],
    py = [];

  for (var k = 0; k < count; k++) {
    px.push(rand() * 65536);
    py.push(rand() * 65536);
  }

  var n = macro.n * macro.n,
    first = new Int16Array(n),
    second = new Int16Array(n),
    edge = new Float32Array(n);

  for (var i = 0; i < n; i++) {
    var [x, y] = macro.at(i);

    x += warp * fbm(seed + 1, x / 12000, y / 12000, 5);
    y += warp * fbm(seed + 2, x / 12000, y / 12000, 5);

    var d1 = Infinity,
      d2 = Infinity,
      a = 0,
      b = 0;

    for (k = 0; k < count; k++) {
      var d = D.hypot(x - px[k], y - py[k]);

      if (d < d1) {
        d2 = d1;
        b = a;
        d1 = d;
        a = k;
      } else if (d < d2) {
        d2 = d;
        b = k;
      }
    }

    first[i] = a;
    second[i] = b;
    //distance to the boundary between the two, in tiles
    edge[i] = (d2 - d1) / 2;
  }

  return { px, py, first, second, edge, count };
}

//Braun & Willett's implicit stream power, receivers from a priority flood
//(Barnes) - knowledge/erosion.md. h in place (steps); sea (<= 0) is the
//base level. Returns log2 drainage area per cell.
export function erode(macro, h, uplift, steps, k) {
  var n = macro.n,
    N = n * n,
    rec = new Int32Array(N),
    order = new Int32Array(N),
    area = new Float32Array(N),
    seen = new Uint8Array(N),
    heapK = new Float32Array(N),
    heapV = new Int32Array(N);

  for (var s = 0; s < steps; s++) {
    var size = 0,
      top = 0;

    seen.fill(0);

    function push(key, v) {
      var i = size++;

      while (i > 0) {
        var p = (i - 1) >> 1;

        if (heapK[p] <= key) break;
        heapK[i] = heapK[p];
        heapV[i] = heapV[p];
        i = p;
      }
      heapK[i] = key;
      heapV[i] = v;
    }

    function pop() {
      var v = heapV[0],
        key = heapK[--size],
        val = heapV[size],
        i = 0;

      for (;;) {
        var c = 2 * i + 1;

        if (c >= size) break;
        if (c + 1 < size && heapK[c + 1] < heapK[c]) c++;
        if (heapK[c] >= key) break;
        heapK[i] = heapK[c];
        heapV[i] = heapV[c];
        i = c;
      }
      heapK[i] = key;
      heapV[i] = val;

      return v;
    }

    for (var i = 0; i < N; i++) {
      var x = i % n,
        y = (i - x) / n;

      if (h[i] <= 0 || x === 0 || y === 0 || x === n - 1 || y === n - 1) {
        seen[i] = 1;
        rec[i] = i;
        push(h[i], i);
      }
    }

    while (size > 0) {
      var c = pop();

      order[top++] = c;
      x = c % n;
      y = (c - x) / n;

      for (var d = 0; d < 8; d++) {
        var dx = [1, -1, 0, 0, 1, 1, -1, -1][d],
          dy = [0, 0, 1, -1, 1, -1, 1, -1][d],
          q = c + dy * n + dx;

        if (x + dx < 0 || x + dx >= n || y + dy < 0 || y + dy >= n) continue;
        if (seen[q]) continue;
        seen[q] = 1;
        rec[q] = c;
        //pits filled: a cell never lower than the one it drains to
        if (h[q] <= h[c]) h[q] = h[c] + 0.001;
        push(h[q], q);
      }
    }

    area.fill(1);
    for (i = top - 1; i >= 0; i--) {
      c = order[i];
      if (rec[c] !== c) area[rec[c]] += area[c];
    }

    for (i = 0; i < top; i++) {
      c = order[i];
      if (rec[c] === c || h[c] <= 0) continue;

      var r = rec[c],
        dist = Math.abs(c - r) === 1 || Math.abs(c - r) === n ? 1 : 1.414,
        F = (k * Math.sqrt(area[c])) / dist;

      h[c] = (h[c] + uplift[c] + F * h[r]) / (1 + F);
    }
  }

  for (i = 0; i < N; i++) area[i] = D.log2(area[i]);

  return area;
}

//B's ground: rough country by the hills field (flat to hilly), massifs
//whose ridges run along the belt's axis with valleys between them, and
//saddles along the crest where a slow field dips (passes)
export function relief2(seed, b, m, hl, ac, as, x, y, peak) {
  var amp = 0.5 + 15 * D.pow(hl, 1.6),
    h = b + fbm(seed + 11, x / 700, y / 700, 4) * 1.5;

  //fbm's spread is ~0.25: scaled to about +-1
  if (b > 0) h += amp * (1 + 2.4 * fbm(seed + 17, x / 220, y / 220, 5, 0.55));

  if (m > 0.01) {
    var th = D.atan2(as, ac) / 2,
      tx = D.cos(th),
      ty = D.sin(th),
      //along the axis stretched, across it short: long ridges
      u = (x * tx + y * ty) / 520,
      v = (-x * ty + y * tx) / 260,
      wu = u + 0.6 * fbm(seed + 51, x / 500, y / 500, 3),
      r = ridged(seed + 13, wu, v, 4, 0.5),
      saddle =
        0.35 +
        0.65 * smoothstep(-0.45, 0.25, fbm(seed + 53, x / 2200, y / 2200, 3));

    h += m * 12 + D.pow(m, 1.3) * peak * r * saddle;
  }

  return Math.round(h);
}
