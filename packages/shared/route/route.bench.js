import { test } from "vitest";
import { Router } from "./index.js";

//a town's roads: a 200 x 200 grid with every fourth row and column a street
var W = 200,
  streets = {
    next: function (n, out) {
      var x = n % W,
        y = (n - x) / W,
        alongX = y % 4 === 0,
        alongY = x % 4 === 0;

      if (alongX && x + 1 < W) out.push(n + 1);
      if (alongX && x > 0) out.push(n - 1);
      if (alongY && y + 1 < W) out.push(n + W);
      if (alongY && y > 0) out.push(n - W);

      return out;
    },
    cost: function () {
      return 1;
    },
    h: function (n, end) {
      return (
        Math.abs((n % W) - (end % W)) +
        Math.abs(Math.floor(n / W) - Math.floor(end / W))
      );
    },
  },
  out = [];

test("Router", async function ({ bench }) {
  var r = Router(4096);

  await bench.compare(
    bench("find, 40 tiles across the town", function () {
      r.find(80 * W + 80, 120 * W + 120, streets, out);
    }),
    bench("find, corner to corner, 400 tiles", function () {
      r.find(0, 196 * W + 196, streets, out);
    }),
    bench("toward, a step", function () {
      r.toward(80 * W + 80, 120 * W + 120, streets, null);
    }),
  );
});
