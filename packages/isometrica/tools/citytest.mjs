/**
 * Generates cities headless and checks them (fixtures/cities/check.js); exits 1
 * on any failure, and on a size or a flag there is none of.
 *
 *   node tools/citytest.mjs [--size=tiny,town,city,metropolis] [--seed=N]
 *                           [--seeds=N] [--at=x,y] [--map]
 *   node tools/citytest.mjs --earth [--map]
 *
 * --earth: the cities of fixtures/earth.js instead, on the ground players
 * stand on, each held to what it was.
 *
 * See packages/isometrica/.claude/skills/citygen.
 */
import { createServer } from "vite";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { oneOf, refuse, spot, takes, whole } from "./args.mjs";

//the modules only look for a window to hang a namespace on
globalThis.window = globalThis;

var here = path.dirname(fileURLToPath(import.meta.url)),
  args = process.argv.slice(2),
  flag = function (name, dflt) {
    //(the last said: the package's script says --seeds=12 first)
    var a = args.findLast(function (x) {
      return x.indexOf("--" + name + "=") === 0;
    });

    return a ? a.split("=")[1] : dflt;
  },
  seed = +flag("seed", 1),
  seeds = +flag("seeds", 1),
  sizes = flag("size", ""),
  at = spot("at", flag("at", "31979,27187")),
  showMap = args.indexOf("--map") !== -1,
  earth = args.includes("--earth");

takes(["--size=", "--seed=", "--seeds=", "--at=", "--map", "--earth"]);
if (earth && args.some((a) => /^--(size|seed|at)=/.test(a)))
  refuse("--earth has its own sizes, seeds and places");
whole("seed", seed, 0);
whole("seeds", seeds, 1);

var server = await createServer({
  root: path.join(here, ".."),
  configFile: false,
  logLevel: "error",
  appType: "custom",
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true, include: [] },
});

var failures = 0;

try {
  var Gen = await server.ssrLoadModule("/src/citygen/index.js"),
    Check = await server.ssrLoadModule("/fixtures/cities/check.js");

  var Earth = earth && (await server.ssrLoadModule("/fixtures/earth.js"));

  var all = earth ? [] : sizes ? sizes.split(",") : Object.keys(Gen.SIZES),
    runs = [];

  all.forEach(function (size) {
    oneOf("size", size, Object.keys(Gen.SIZES));
    for (var k = 0; k < seeds; k++) runs.push({ size: size, seed: seed + k });
  });

  if (earth)
    for (var name in Earth.PLACES)
      runs.push(Object.assign({ name: name }, Earth.PLACES[name]));

  for (var run of runs) {
    var started = performance.now(),
      out = earth
        ? Earth.cityOn(run)
        : Gen.default({ size: run.size, seed: run.seed, near: at }),
      took = performance.now() - started,
      report = Check.check(out),
      known = false;

    if (earth) {
      var changed = Earth.pinned(
        run,
        "city",
        Earth.hash(JSON.stringify(out.save)),
      );

      //what is known to be wrong with it, no more and no less
      known =
        run.known !== undefined && run.known.join() === report.problems.join();
      report.ok = known || (report.ok && run.known === undefined);
      if (!known && run.known !== undefined)
        report.problems.push(
          "known to be wrong with it was: " + run.known.join("; "),
        );
      if (changed) {
        report.ok = false;
        report.problems.push(changed);
      }
    }

    if (showMap) console.log(Check.map(out.plan));

    console.log(
      (report.ok ? "ok   " : "FAIL ") +
        (earth ? run.name + (known ? ", known wrong" : "") + ": " : "") +
        run.size +
        " seed " +
        run.seed +
        "  " +
        Math.round(took) +
        " ms  " +
        report.line,
    );

    if (report.opened)
      console.log(
        "       in the game: " +
          report.opened.population +
          " people of " +
          report.opened.capacity +
          ", " +
          report.opened.jobs +
          " jobs, net $" +
          Math.round(report.opened.budget.net) +
          " a tick" +
          Object.keys(report.wants)
            .map(function (w) {
              return ", " + report.wants[w].length + " " + w;
            })
            .join(""),
      );

    report.problems.forEach(function (p) {
      console.log("       " + p);
    });

    if (!report.ok) failures++;
  }
} finally {
  await server.close();
}

process.exit(failures > 0 ? 1 : 0);
