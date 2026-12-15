import { test } from "vitest";
import D from "./index.js";

var N = 100000,
  out = new Float64Array(N),
  out2 = new Float64Array(N),
  xs = new Float64Array(N);

for (var i = 0; i < N; i++) xs[i] = -((i * 13) % 1000) / 30;

test("detmath", async function ({ bench }) {
  await bench.compare(
    bench("sin, 100k", function () {
      for (var i = 0; i < N; i++) out[i] = D.sin(i * 0.001);
    }),
    bench("Math.sin, 100k", function () {
      for (var i = 0; i < N; i++) out[i] = Math.sin(i * 0.001);
    }),
    bench("exp, 100k", function () {
      for (var i = 0; i < N; i++) out[i] = D.exp(i * 0.0001 - 5);
    }),
    bench("exp, 100k, one at a time (a Gaussian's weights)", function () {
      for (var i = 0; i < N; i++) out[i] = D.exp(xs[i]);
    }),
    bench("expMany, 100k, 16 at a time", function () {
      for (var i = 0; i < N; i += 16)
        D.expMany(xs.subarray(i, i + 16), out.subarray(i, i + 16), 16);
    }),
    bench("sin and cos, 100k", function () {
      for (var i = 0; i < N; i++) {
        out[i] = D.sin(xs[i]);
        out2[i] = D.cos(xs[i]);
      }
    }),
    bench("sinCosMany, 100k", function () {
      D.sinCosMany(xs, out, out2, N);
    }),
    bench("pow, fractional, 100k", function () {
      for (var i = 0; i < N; i++) out[i] = D.pow(1 + i * 0.001, 1.37);
    }),
  );
});
