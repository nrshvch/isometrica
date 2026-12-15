import { test } from "vitest";
import Random from "../random/index.js";
import { Frontier } from "./index.js";

//a town's lots: 6,400 candidates offered, a tenth offered again as the
//town grows round them, taken till none is left
var N = 6400;

test("Frontier", async function ({ bench }) {
  var random = Random(1),
    f = Frontier(N, random.next, 0.5);

  await bench.compare(
    bench("offer 6,400, re-offer 640, take all", function () {
      for (var i = 0; i < N; i++) f.offer(i, (i * 7919) % 101);
      for (i = 0; i < N; i += 10) f.offer(i, 50);
      while (f.take() >= 0);
    }),
    bench("offer and take one at a time, 6,400", function () {
      for (var i = 0; i < N; i++) {
        f.offer(i, (i * 7919) % 101);
        f.take();
      }
    }),
  );
});
