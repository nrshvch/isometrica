import { test } from "vitest";
import Jobs from "./index.js";

// a view's chunks asked for every frame: forty wanted, a few sent
test("jobs", async function ({ bench }) {
  var jobs = new Jobs(function () {}, { workers: 2, flight: 2 }),
    n = 0;

  await bench.compare(
    bench("40 asked, pumped, 4 answered", function () {
      for (var i = 0; i < 40; i++) jobs.ask(n + i, i, null);
      jobs.pump();
      for (i = 0; i < 4; i++) jobs.done(n + i);
      n += 4;
    }),
    bench("40 asked, the far half pruned, pumped", function () {
      for (var i = 0; i < 40; i++) jobs.ask(n + i, i, null);
      jobs.prune(function (key) {
        return key - n < 20;
      });
      jobs.pump();
      for (i = 0; i < 4; i++) jobs.done(n + i);
      n += 4;
    }),
  );
});
