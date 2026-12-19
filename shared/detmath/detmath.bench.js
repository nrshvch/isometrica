import { test } from "vitest";
import D from "./index.js";

var N = 100000,
  out = new Float64Array(N);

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
    bench("pow, fractional, 100k", function () {
      for (var i = 0; i < N; i++) out[i] = D.pow(1 + i * 0.001, 1.37);
    }),
  );
});
