/**
 * Runs every traffic testbed scenario headless; exits 1 if any does not hold.
 *
 *   node tools/traffictest.mjs [name ...] [--seed=N] [--seeds=N] [--verbose]
 *   node tools/traffictest.mjs --earth [--verbose]
 *
 * --earth: the roads of fixtures/earth.js's cities that say what is `driven`
 * on them, as they lie on the ground players stand on, each held to it.
 * See packages/isometrica/.claude/skills/traffic/SKILL.md (Testing).
 */
import { createServer } from "vite";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { oneOf, refuse, takes, whole } from "./args.mjs";

//the modules it loads only ever look for a window to hang a namespace on
globalThis.window = globalThis;

var here = path.dirname(fileURLToPath(import.meta.url)),
  args = process.argv.slice(2),
  names = args.filter(function (a) {
    return a[0] !== "-";
  }),
  flag = function (name, dflt) {
    var a = args.find(function (x) {
      return x.indexOf("--" + name + "=") === 0;
    });

    return a ? +a.split("=")[1] : dflt;
  },
  verbose = args.indexOf("--verbose") !== -1,
  seed = flag("seed", 1),
  seeds = flag("seeds", 1),
  earth = args.includes("--earth");

takes(["--seed=", "--seeds=", "--verbose", "--earth"], true);
if (earth && args.some((a) => a !== "--earth" && a !== "--verbose"))
  refuse("--earth has its own cities, and one seed");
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
  var S = await server.ssrLoadModule("/fixtures/trafficbed/scenarios.js"),
    scenarios = S.SCENARIOS,
    Earth = earth && (await server.ssrLoadModule("/fixtures/earth.js"));

  if (earth) {
    var Check = await server.ssrLoadModule("/fixtures/cities/check.js"),
      City = await server.ssrLoadModule("/fixtures/trafficbed/ofcity.js"),
      //(the roads are all that is asked of them)
      Free = await server.ssrLoadModule("/fixtures/freerules.js"),
      make = Free.worldOn(Free.default);

    scenarios = Object.keys(Earth.PLACES)
      .filter((name) => Earth.PLACES[name].driven !== undefined)
      .map((name) =>
        City.cityOf(
          name,
          Check.worldOf(Earth.cityOn(Earth.PLACES[name]).save, make),
        ),
      );
  }

  names.forEach(function (name) {
    oneOf(
      "scenario",
      name,
      S.SCENARIOS.map((scenario) => scenario.name),
    );
  });

  for (var scenario of scenarios) {
    if (names.length && names.indexOf(scenario.name) === -1) continue;

    for (var k = 0; k < seeds; k++) {
      var started = Date.now(),
        r = S.check(scenario, seed + k),
        rep = r.report;

      if (earth) {
        var turned = rep.uturns,
          other = Earth.pinned(
            Earth.PLACES[scenario.name],
            "driven",
            rep.arrived +
              " there, " +
              [turned.junction, turned.deadEnd, turned.road].join("/") +
              " round",
          );

        if (other) r.failed.push(other);
        r.ok = r.failed.length === 0;
      }
      if (!r.ok) failures++;

      console.log(
        (r.ok ? "ok   " : "FAIL ") +
          scenario.name.padEnd(20) +
          (seeds > 1 ? " seed " + (seed + k) : "") +
          "  " +
          rep.seconds +
          " s, " +
          rep.cars +
          " cars, " +
          rep.arrived +
          " got there, turned round " +
          rep.uturns.junction +
          "/" +
          rep.uturns.deadEnd +
          "/" +
          rep.uturns.road +
          "/" +
          rep.uturns.shut +
          " (junction/dead end/mid-road/at a road shut), stood at most " +
          rep.mostStood +
          " s" +
          "  [" +
          (Date.now() - started) +
          " ms]",
      );

      if (!r.ok) console.log("       " + r.failed.join("; "));
      if (!r.ok || verbose) {
        if (rep.badTurns.length)
          console.log(
            "       mid-road turns:",
            JSON.stringify(rep.badTurns.slice(0, 6)),
          );
        if (rep.mostStoodBy && rep.mostStood > 10)
          console.log("       stood longest:", JSON.stringify(rep.mostStoodBy));
        if (rep.locks.length)
          console.log("       locked:", JSON.stringify(rep.locks.slice(0, 4)));
        if (rep.overlaps.length)
          console.log(
            "       on top of each other:",
            JSON.stringify(rep.overlaps.slice(0, 4)),
          );
        if (rep.intoShut.length)
          console.log(
            "       onto a road shut:",
            JSON.stringify(rep.intoShut.slice(0, 4)),
          );
        if (rep.noRoute.length)
          console.log(
            "       no way:",
            JSON.stringify(rep.noRoute.slice(0, 4)),
          );
      }
    }
  }
} finally {
  await server.close();
}

process.exit(failures ? 1 : 0);
