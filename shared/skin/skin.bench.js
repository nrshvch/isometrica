import { test } from "vitest";
import Skin from "./index.js";

// a crown of 7 lobes, as a tree's
function crown(x, y, z) {
  var d = Infinity;

  for (var i = 0; i < 7; i++)
    d = Math.min(
      d,
      Math.hypot(x - Math.cos(i) * 8, y - 24 - (i % 3), z - Math.sin(i) * 8) -
        8,
    );
  return d;
}

var made = new Skin(crown, { x: 0, y: 24, z: 0, reach: 20 });

test("skin", async ({ bench }) => {
  await bench.compare(
    bench("a crown felt", function () {
      new Skin(crown, { x: 0, y: 24, z: 0, reach: 20 });
    }),
    bench("a mesh of it, 56 triangles", function () {
      made.mesh(7, 4, 0);
    }),
  );
});
