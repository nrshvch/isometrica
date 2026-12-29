/**
 * What is checked of a mesh (run.mjs): open edges, triangles that pierce one
 * another, how many triangles two meshes do not share. A mesh: the 3 x 3
 * chunks round the place, [{p: positions, i: indices, x, z: its corner}].
 */

function* triangles(mesh) {
  for (const m of mesh)
    for (let q = 0; q < m.i.length; q += 3)
      yield [0, 1, 2].map((n) => {
        const v = m.i[q + n] * 3;

        return [m.p[v] + m.x, m.p[v + 1], m.p[v + 2] + m.z];
      });
}

const sub = (a, b) => a.map((v, i) => v - b[i]),
  dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross = (a, b) => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ],
  key = (p) => p.map((v) => Math.round(v * 500)).join();

/** Edges whose triangles do not close, but on the mesh's own rim. */
export function openEdges(mesh) {
  const edges = new Map(),
    x0 = Math.min(...mesh.map((m) => m.x)),
    z0 = Math.min(...mesh.map((m) => m.z)),
    size = 3 * 48;

  for (const t of triangles(mesh))
    for (let e = 0; e < 3; e++) {
      const a = key(t[e]),
        b = key(t[(e + 1) % 3]);

      if (a === b) continue;

      const k = a < b ? a + "|" + b : b + "|" + a,
        was = edges.get(k) || { n: 0, a: t[e], b: t[(e + 1) % 3] };

      was.n += a < b ? 1 : -1;
      edges.set(k, was);
    }

  const rim = (v, from) => v < from + 1.5 || v > from + size - 1.5;

  return [...edges.values()].filter(
    (e) =>
      e.n !== 0 &&
      !(rim(e.a[0], x0) && rim(e.b[0], x0)) &&
      !(rim(e.a[2], z0) && rim(e.b[2], z0)),
  ).length;
}

/** Where an edge of a triangle goes through the inside of another, in a box. */
export function piercings(mesh, box) {
  const list = [],
    bins = new Map(),
    found = new Set();

  for (const t of triangles(mesh)) {
    if (
      t.some(
        (p) => p[0] < box[0] || p[0] > box[1] || p[2] < box[2] || p[2] > box[3],
      )
    )
      continue;
    list.push(t);

    const xs = t.map((p) => p[0]),
      zs = t.map((p) => p[2]);

    for (let x = Math.floor(Math.min(...xs)); x <= Math.max(...xs); x++)
      for (let z = Math.floor(Math.min(...zs)); z <= Math.max(...zs); z++) {
        const k = x + "," + z;

        if (!bins.has(k)) bins.set(k, []);
        bins.get(k).push(t);
      }
  }

  function at(p, q, t) {
    let n = cross(sub(t[1], t[0]), sub(t[2], t[0]));
    const l = Math.hypot(...n);

    if (l < 1e-9) return null;
    n = n.map((v) => v / l);

    const a = dot(n, sub(p, t[0])),
      b = dot(n, sub(q, t[0]));

    if (a * b >= 0 || Math.min(Math.abs(a), Math.abs(b)) < 0.01) return null;

    const x = p.map((v, i) => v + (a / (a - b)) * (q[i] - v));

    for (let e = 0; e < 3; e++) {
      const side = sub(t[(e + 1) % 3], t[e]);

      if (dot(cross(side, sub(x, t[e])), n) / Math.hypot(...side) < 0.01)
        return null;
    }

    return x;
  }

  for (const near of bins.values())
    for (const a of near)
      for (const b of near)
        if (a !== b)
          for (let e = 0; e < 3; e++) {
            const x = at(a[e], a[(e + 1) % 3], b);

            if (x !== null) found.add(x.map((v) => v.toFixed(2)).join());
          }

  return [...found];
}

/** How many triangles of a are not in b. */
export function missing(a, b) {
  const seen = new Map(),
    name = (t) => t.map(key).sort().join("|");
  let n = 0;

  for (const t of triangles(b)) seen.set(name(t), (seen.get(name(t)) || 0) + 1);
  for (const t of triangles(a)) {
    const left = seen.get(name(t)) || 0;

    if (left === 0) n++;
    else seen.set(name(t), left - 1);
  }

  return n;
}
