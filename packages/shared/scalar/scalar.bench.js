import { test } from "vitest";
import Random from "shared/random";
import { clamp, mod, smooth, smoothstep } from "./index.js";

var N = 100000,
  random = Random(1),
  v = new Float64Array(N),
  out = new Float64Array(N);

for (var k = 0; k < N; k++) v[k] = random.range(-2, 3);

test("scalar", async function ({ bench }) {
  await bench.compare(
    bench("clamp, 100k", function () {
      for (var i = 0; i < N; i++) out[i] = clamp(v[i], 0, 1);
    }),
    bench("mod, 100k", function () {
      for (var i = 0; i < N; i++) out[i] = mod(v[i], 1);
    }),
    bench("smooth, 100k", function () {
      for (var i = 0; i < N; i++) out[i] = smooth(v[i]);
    }),
    bench("smoothstep, 100k", function () {
      for (var i = 0; i < N; i++) out[i] = smoothstep(-1, 2, v[i]);
    }),
    bench("smoothstep written out, 100k", function () {
      for (var i = 0; i < N; i++) {
        var t = Math.max(0, Math.min(1, (v[i] + 1) / 3));

        out[i] = t * t * (3 - 2 * t);
      }
    }),
  );
});
