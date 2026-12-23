import { test } from "vitest";
import { strokes, stroke, reset, STYLE } from "./index.js";

// a city's border (a ring of 600 points over rough ground) and a
// selection's tiles (200 rings of four points)
var ring = new Float32Array(600 * 3),
  tile = new Float32Array(12),
  w = strokes(4096);

for (var i = 0; i < 600; i++) {
  var a = (i / 600) * Math.PI * 2;

  ring[i * 3] = Math.cos(a) * 60;
  ring[i * 3 + 1] = Math.sin(i * 0.7) * 0.5;
  ring[i * 3 + 2] = Math.sin(a) * 60;
}

test("strokes", async ({ bench }) => {
  await bench.compare(
    bench("a border of 600 points", function () {
      reset(w);
      stroke(w, ring, 600, true, null, STYLE);
    }),
    bench("200 tiles' rings", function () {
      reset(w);
      for (var t = 0; t < 200; t++) {
        tile[0] = tile[9] = t;
        tile[3] = tile[6] = t + 1;
        tile[8] = tile[11] = 1;
        stroke(w, tile, 4, true, null, STYLE);
      }
    }),
  );
});
