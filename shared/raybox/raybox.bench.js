import { test } from "vitest";
import { cast } from "./index.js";

// a street's worth of boxes along a ray's way (a tap's candidates), and a
// town's (every box of every building in sight)
function boxes(n) {
  var b = new Float32Array(n * 6),
    s = 12345;

  function r() {
    s = (Math.imul(s, 1103515245) + 12345) | 0;
    return ((s >>> 8) & 0xffff) / 65536;
  }
  for (var i = 0; i < n; i++) {
    var x = r() * 60,
      y = r() * 60,
      z = r() * 2;

    b.set([x, y, z, x + 0.2 + r(), y + 0.2 + r(), z + 0.2 + r() * 3], i * 6);
  }

  return b;
}

var street = boxes(400),
  town = boxes(20000),
  // every fourth a roof under two slopes
  planes = new Float32Array(100 * 8),
  first = new Int32Array(401),
  ray = [-5, 30, 8, 1, 0.02, -0.12],
  out = [0, 0];

for (var i = 0, k = 0; i < 400; i++) {
  first[i] = k;
  if (i % 4 === 0) {
    var mid = (street[i * 6] + street[i * 6 + 3]) / 2,
      top = street[i * 6 + 5];

    planes.set([1, 0, 1, mid + top, -1, 0, 1, top - mid], k * 4);
    k += 2;
  }
}
first[400] = k;

test("raybox", async ({ bench }) => {
  await bench.compare(
    bench("a ray against 400 boxes", function () {
      cast(ray, street, 400, out);
    }),
    bench("a ray against 400 boxes, 100 of them cut", function () {
      cast(ray, street, 400, out, undefined, planes, first);
    }),
    bench("a ray against 20000 boxes", function () {
      cast(ray, town, 20000, out);
    }),
  );
});
