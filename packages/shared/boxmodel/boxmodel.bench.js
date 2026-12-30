import { test } from "vitest";
import {
  model,
  bySize,
  clusters,
  hulls,
  fallen,
  inside,
  pressed,
  seen,
  tinted,
} from "./index.js";

// a house's worth of boxes: walls, a cut roof, 400 small parts on the walls
// and round it (windows, beams, flowers), as a generator builds one
var N = 402,
  bounds = new Float32Array(N * 6),
  colors = new Uint8Array(N * 3).fill(150),
  cutFirst = new Uint32Array(N + 1),
  planes = Float32Array.from([0, 1, -0.5, 22, 0, 1, 0.5, 34]),
  mask = new Uint8Array(N).fill(1),
  ids = new Int32Array(N),
  tint = new Uint8Array(N * 3);

bounds.set([0, 0, 0, 24, 15, 18], 0);
bounds.set([-1, 15, -1, 25, 24, 19], 6);
cutFirst.fill(2, 2);
for (var i = 2; i < N; i++) {
  var x = (i * 7) % 24,
    y = (i * 3) % 14,
    side = i % 4;

  bounds.set(
    side < 2
      ? [x, y, side ? 18 : -0.4, x + 1.5, y + 1, side ? 18.4 : 0]
      : [
          side === 2 ? -0.4 : 24,
          y,
          x % 18,
          side === 2 ? 0 : 24.4,
          y + 1,
          (x % 18) + 1.5,
        ],
    i * 6,
  );
}
var o = {
  n: N,
  bounds: bounds,
  colors: colors,
  planes: planes,
  cutFirst: cutFirst,
  floor: 0,
  scale: 1 / 32,
};

test("boxmodel", async ({ bench }) => {
  await bench.compare(
    bench("model, a house of 402 boxes", function () {
      model(o);
    }),
    bench("model, the same with sliver 0.5", function () {
      model(Object.assign({}, o, { sliver: 0.5 }));
    }),
    bench("pressed, 402 boxes", function () {
      pressed(bounds, N, 0.65);
    }),
    bench("fallen + inside, 402 boxes", function () {
      var f = fallen(bounds, colors, N, null, { lot: [-1, -1, 25, 19] });

      inside(f.bounds, f.colors, f.n, [0, 0, 0, 12, 99, 19]);
    }),
    bench("seen, 402 boxes at two distances", function () {
      seen(bounds, colors, N, null, 1.56, 3, 0.7, 0.5, mask);
      seen(bounds, colors, N, null, 0.33, 3, 0.7, 0.5, mask);
    }),
    bench("seen with hosts + tinted, 402 boxes", function () {
      seen(bounds, colors, N, null, 0.33, 3, 0.7, 0.5, mask, ids);
      tinted(bounds, colors, N, null, mask, ids, tint);
    }),
    bench("bySize + clusters + hulls, 402 boxes", function () {
      bySize(bounds, N, 0.5, 4, null, mask);
      var n = clusters(bounds, colors, N, mask, 0.01, 20, ids);

      hulls(bounds, colors, N, ids, n);
    }),
  );
});
