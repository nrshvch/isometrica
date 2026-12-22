import { test } from "vitest";
import Lru from "./index.js";

// a view's chunks: a few hundred kept, most asks for one that is there
test("lru", async function ({ bench }) {
  var l = new Lru(400 * 80000),
    n = 0;

  for (var i = 0; i < 400; i++) l.set(i, { i: i }, 80000);

  await bench.compare(
    bench("get, 400 kept", function () {
      for (var i = 0; i < 400; i++) l.get((i * 7) % 400);
    }),
    bench("set past the budget, one let go each", function () {
      for (var i = 0; i < 400; i++) l.set(400 + n++, { i: i }, 80000);
    }),
  );
});
