/**
 * Small ground with everything in it at once - points and tiles pulled, leans,
 * boxes, slabs and balls dug and heaped, things standing on it and in it, day -
 * by a seed, and its mesh as a hash of the very bytes the GPU is given.
 */
import { createHash } from "node:crypto";
import Random from "shared/random";
import { DIG, Ground, HEAP, ball, box, slab } from "../src/index.js";
import { daylight } from "../src/light.js";
import { meshOf } from "../src/mesh.js";
import { colours } from "./scenes.js";

var X = 48 * 600,
  Y = 48 * 700,
  SIZE = 24,
  LANDS = [
    () => 60,
    (x, y) => (x - X + ((y - Y) >> 2) > 12 ? 90 : 60),
    (x, y) => (((x >> 3) + (y >> 3)) & 1 ? 60 : 77),
    (x, y) => 60 + Math.floor((x - X) / 3) + ((y - Y) >> 3),
  ];

function groundOf(r, land) {
  var g = new Ground(land);

  function four(from, to) {
    return [0, 0, 0, 0].map(() => r.int(from, to));
  }

  for (var n = r.int(3, 8); n > 0; n--) {
    var x = X + r.int(2, 20),
      y = Y + r.int(2, 20),
      at = (y << 16) ^ x,
      h = r.int(48, 84),
      kind = r.int(0, 9);

    if (kind === 0) g.apply({ points: { [at]: h } });
    else if (kind < 4)
      g.apply({ own: { [at]: four(0, 3).map((by) => h + by) } });
    else if (kind === 4) g.apply({ lean: { [at]: four(-2, 2) } });
    else
      g.apply(
        g.plan([
          [
            r.chance(0.7) ? DIG : HEAP,
            kind < 7
              ? box(x, x + r.int(1, 9), y, y + r.int(1, 5), h, h + r.int(2, 14))
              : kind < 9
                ? ball(x, y, h, r.int(1, 6))
                : slab(x, y, four(h, h + 3), four(h + 4, h + 9)),
          ],
        ]),
      );
  }

  return g;
}

/** A scene's mesh: how many vertices, and all of its bytes hashed. */
export function exactOf(seed) {
  var r = Random(seed),
    g = groundOf(r, LANDS[seed % LANDS.length]),
    m = meshOf(g, X, Y, SIZE, SIZE, {
      seed: 1,
      colours: colours,
      always: true,
      day: daylight(g),
      stands: (x, y, floor) => (x * 3 + y * 5 + (floor ? 1 : 0)) % 7 === 0,
    }),
    all = createHash("sha256");

  ["positions", "normals", "colors", "indices", "marks"].forEach(function (k) {
    var a = m[k];

    all.update("|" + k + "|");
    if (a) all.update(new Uint8Array(a.buffer, a.byteOffset, a.byteLength));
  });
  all.update([m.cast, m.hem, m.walled].join());

  return m.vertices + " " + all.digest("hex").slice(0, 16);
}
