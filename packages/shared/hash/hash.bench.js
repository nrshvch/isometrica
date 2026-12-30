import { test } from "vitest";
import Hash from "./index.js";

//a frame's instance data: 10k sprites, 24 floats each (packages/engine/perf/bench)
var floats = new Float32Array(10000 * 24),
  unaligned = new Uint8Array(floats.byteLength + 1),
  h = Hash();

for (var i = 0; i < floats.length; i++) floats[i] = i * 0.25;
unaligned.set(new Uint8Array(floats.buffer), 1);

test("Hash", async function ({ bench }) {
  await bench.compare(
    bench("bytes, 960 KB aligned", function () {
      h.reset().bytes(floats).digest();
    }),
    bench("bytes, 960 KB unaligned", function () {
      h.reset().bytes(unaligned, 1).digest();
    }),
    bench("f64, 10k numbers", function () {
      h.reset();
      for (var i = 0; i < 10000; i++) h.f64(i * 0.5);
      h.digest();
    }),
    bench("str, 10k short names", function () {
      h.reset();
      for (var i = 0; i < 10000; i++) h.str("drawArraysInstanced");
      h.digest();
    }),
  );
});
