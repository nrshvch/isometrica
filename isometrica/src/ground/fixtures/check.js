/**
 * What the ground's tests look at in a mesh: open edges, triangles through one
 * another, its triangles by name, the angles of a ball dug in it. The
 * prototype's check.mjs (branch claude/ground-3d-prototype,
 * isometrica/lab/ground-3d), the same numbers out. A mesh: pieces {x, z: its
 * corner, p: positions, i: indices}.
 */
import { createHash } from "node:crypto";

/** Each triangle as three points in the world. */
export function triangles(mesh) {
  var out = [];

  mesh.forEach(function (m) {
    for (var q = 0; q < m.i.length; q += 3)
      out.push(
        [0, 1, 2].map(function (n) {
          var v = m.i[q + n] * 3;

          return [m.p[v] + m.x, m.p[v + 1], m.p[v + 2] + m.z];
        }),
      );
  });

  return out;
}

function sub(a, b) {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function dot(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function cross(a, b) {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

function key(p) {
  return p.map((v) => Math.round(v * 500)).join();
}

/** Edges whose triangles do not close, but on the mesh's rim: [a, b] each. */
export function openEdges(mesh, w, h) {
  var edges = new Map(),
    x0 = Math.min(...mesh.map((m) => m.x)),
    z0 = Math.min(...mesh.map((m) => m.z));

  triangles(mesh).forEach(function (t) {
    for (var e = 0; e < 3; e++) {
      var a = key(t[e]),
        b = key(t[(e + 1) % 3]);

      if (a === b) continue;

      var k = a < b ? a + "|" + b : b + "|" + a,
        was = edges.get(k);

      if (was === undefined)
        edges.set(k, (was = { n: 0, a: t[e], b: t[(e + 1) % 3] }));
      was.n += a < b ? 1 : -1;
    }
  });

  function rim(v, from, size) {
    return v < from + 1.5 || v > from + size - 1.5;
  }

  return [...edges.values()]
    .filter(
      (e) =>
        e.n !== 0 &&
        !(rim(e.a[0], x0, w) && rim(e.b[0], x0, w)) &&
        !(rim(e.a[2], z0, h) && rim(e.b[2], z0, h)),
    )
    .map((e) => [e.a, e.b]);
}

/** Where an edge of a triangle goes through the inside of another, in a box. */
export function piercings(mesh, box) {
  var bins = new Map(),
    found = new Set();

  triangles(mesh).forEach(function (t) {
    var xs = t.map((p) => p[0]),
      zs = t.map((p) => p[2]),
      x0 = Math.min(...xs),
      x1 = Math.max(...xs),
      z0 = Math.min(...zs),
      z1 = Math.max(...zs);

    if (x0 < box[0] || x1 > box[1] || z0 < box[2] || z1 > box[3]) return;

    var n = cross(sub(t[1], t[0]), sub(t[2], t[0])),
      l = Math.hypot(...n),
      o = {
        t: t,
        n: l < 1e-9 ? null : n.map((v) => v / l),
        lo: Math.min(t[0][1], t[1][1], t[2][1]),
        hi: Math.max(t[0][1], t[1][1], t[2][1]),
      };

    for (var x = Math.floor(x0); x <= x1; x++)
      for (var z = Math.floor(z0); z <= z1; z++) {
        var k = x * 65536 + z;

        if (!bins.has(k)) bins.set(k, []);
        bins.get(k).push(o);
      }
  });

  function at(p, q, o) {
    var n = o.n,
      t = o.t,
      a = dot(n, sub(p, t[0])),
      b = dot(n, sub(q, t[0]));

    if (a * b >= 0 || Math.min(Math.abs(a), Math.abs(b)) < 0.01) return null;

    var x = p.map((v, i) => v + (a / (a - b)) * (q[i] - v));

    for (var e = 0; e < 3; e++) {
      var side = sub(t[(e + 1) % 3], t[e]);

      if (dot(cross(side, sub(x, t[e])), n) / Math.hypot(...side) < 0.01)
        return null;
    }

    return x;
  }

  bins.forEach(function (near) {
    near.forEach(function (a) {
      near.forEach(function (b) {
        if (a === b || b.n === null || a.hi < b.lo || b.hi < a.lo) return;
        for (var e = 0; e < 3; e++) {
          var x = at(a.t[e], a.t[(e + 1) % 3], b);

          if (x !== null) found.add(x.map((v) => v.toFixed(2)).join());
        }
      });
    });
  });

  return [...found];
}

/** A chunk's triangles by name, to a thousandth of a tile, in order. */
export function names(chunk) {
  return triangles([chunk])
    .map((t) =>
      t
        .map((p) => p.map((v) => Math.round(v * 1000)).join())
        .sort()
        .join("|"),
    )
    .sort();
}

/** The prototype's hash of them. */
export function hashOf(names) {
  return createHash("sha256")
    .update(names.join("\n"))
    .digest("hex")
    .slice(0, 16);
}

/**
 * A whole mesh's print (index.js meshOf's; null: none), all the GPU is given of
 * it in its order: how many vertices, of them not the skirt's, indices that
 * cast, and a hash of its arrays. Places are rounded to 1/1024 of a tile: whole
 * numbers of those all of them but a skirt's, and those not near a
 * half. Normals, colours, indices and marks are whole as they are.
 * fixtures/frozen.json has these prints of the chunks the ground of before go3d
 * step 17 was compared to, equal to its to the number when they were taken; a
 * test that fails says what is there now.
 */
export function printOf(g) {
  if (g === null) return null;

  var all = createHash("sha256");

  all.update(Array.from(g.positions, (v) => Math.round(v * 1024)).join());
  ["normals", "colors", "indices", "marks"].forEach(function (k) {
    all.update("|" + k + "|" + (g[k] ? g[k].join() : ""));
  });

  return [g.vertices, g.hem, g.cast, all.digest("hex").slice(0, 16)].join(" ");
}

function degrees(v) {
  return ((v * 180) / Math.PI).toFixed(2);
}

function tally(list) {
  var n = {};

  list.sort((a, b) => a - b).forEach((v) => (n[v] = (n[v] || 0) + 1));

  return Object.entries(n).sort((a, b) => a[0] - b[0]);
}

/**
 * A dug ball [x, y, z, r], tiles: its facets (all of a facet within 0.6 of a
 * tile of the sphere, looking in), how far their corners lie off it, and the
 * angles, [degrees, how many]: `facets` between a facet and level ground, 180
 * a level ceiling; `section` of the edges in the wall x = its middle.
 */
export function ballOf(mesh, ball) {
  var middle = [ball[0], ball[2], ball[1]],
    facets = [],
    section = new Map(),
    off = 0;

  triangles(mesh).forEach(function (t) {
    var far = t.map((p) => Math.hypot(...sub(p, middle)) - ball[3]);

    if (far.some((v) => Math.abs(v) >= 0.6)) return;

    var n = cross(sub(t[1], t[0]), sub(t[2], t[0])),
      l = Math.hypot(...n);

    if (l < 1e-9) return;
    n = n.map((v) => v / l);

    var at = [0, 1, 2].map((i) => (t[0][i] + t[1][i] + t[2][i]) / 3),
      to = sub(middle, at);

    if (dot(n, to) / Math.hypot(...to) < 0.3) return;
    facets.push(degrees(Math.acos(Math.max(-1, Math.min(1, n[1])))));
    off = Math.max(off, ...far.map(Math.abs));
    for (var e = 0; e < 3; e++) {
      var a = t[e],
        b = t[(e + 1) % 3];

      if (Math.abs(a[0] - ball[0]) < 1e-3 && Math.abs(b[0] - ball[0]) < 1e-3)
        section.set(
          [key(a), key(b)].sort().join("|"),
          degrees(Math.atan2(Math.abs(a[1] - b[1]), Math.abs(a[2] - b[2]))),
        );
    }
  });

  return {
    ball: ball,
    triangles: facets.length,
    off: Number(off.toFixed(3)),
    facets: tally(facets),
    section: tally([...section.values()]),
  };
}

/**
 * The tops of one mesh that another has not: heights, places, normals, colours
 * - three points each. A top looks up and is no wall: seen
 * from above there is some of it. `but` of a tile, x and z: not looked at.
 */
export function topsGone(was, is, but) {
  function all(m) {
    var out = new Map(),
      g = m.g;

    for (var t = 0; t < m.i.length; t += 3) {
      var v = [0, 1, 2].map((n) => m.i[t + n]),
        p = v.map((n) => [
          g.positions[n * 3] + m.x,
          g.positions[n * 3 + 1],
          g.positions[n * 3 + 2] + m.z,
        ]),
        up =
          (p[1][2] - p[0][2]) * (p[2][0] - p[0][0]) -
          (p[1][0] - p[0][0]) * (p[2][2] - p[0][2]),
        name = v
          .map((n, k) =>
            p[k]
              .map((w) => Math.round(w * 1000))
              .concat(
                // (a facet's by whichever of its corners came first)
                Array.from(g.normals.subarray(n * 3, n * 3 + 3), (w) =>
                  Math.round(w / 64),
                ),
                Array.from(g.colors.subarray(n * 3, n * 3 + 3)),
              )
              .join(),
          )
          .sort()
          .join("|");

      // (a wall between two lines that stand apart is seen from above as well)
      if (
        up > 0.2 &&
        p.every((a, k) => {
          var b = p[(k + 1) % 3];

          return (
            Math.abs(a[1] - b[1]) < Math.hypot(a[0] - b[0], a[2] - b[2]) + 1e-3
          );
        })
      )
        out.set(name, p);
    }

    return out;
  }

  var has = all(is),
    gone = [];

  all(was).forEach(function (p, name) {
    var x = Math.floor((p[0][0] + p[1][0] + p[2][0]) / 3),
      z = Math.floor((p[0][2] + p[1][2] + p[2][2]) / 3);

    if (!has.has(name) && !(but && but(x, z))) gone.push(p);
  });

  return gone;
}
