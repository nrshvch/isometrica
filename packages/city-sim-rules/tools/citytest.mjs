/**
 * npm run test:cities - generates cities headless and checks them (isometrica's
 * fixtures/cities/check.js), opened on the game's economy; exits 1
 * on any failure, and on a size or a flag there is none of.
 *
 *   node tools/citytest.mjs [--size=tiny,town,city,metropolis] [--seed=N]
 *                           [--seeds=N] [--at=x,y] [--map]
 *   node tools/citytest.mjs --earth [--map]
 *
 * --earth: the cities of isometrica's fixtures/earth.js instead, on the ground players
 * stand on, each held to what it was, and a tick of it on the game's economy
 * (fixtures/townpins.js BOOKS): who lives and works there, taxes, trade, upkeep.
 *
 * See packages/isometrica/.claude/skills/citygen.
 */
import { fileURLToPath } from "node:url";
import { oneOf, refuse, spot, takes, whole } from "isometrica/tools/args";
import { loader } from "isometrica/tools/coreloader";
import { gameIn } from "./world.mjs";

//the modules only look for a window to hang a namespace on
globalThis.window = globalThis;

var args = process.argv.slice(2),
  flag = function (name, dflt) {
    var a = args.findLast(function (x) {
      return x.indexOf("--" + name + "=") === 0;
    });

    return a ? a.split("=")[1] : dflt;
  },
  seed = +flag("seed", 1),
  seeds = +flag("seeds", 12),
  sizes = flag("size", ""),
  at = spot("at", flag("at", "31979,27187")),
  showMap = args.indexOf("--map") !== -1,
  earth = args.includes("--earth");

takes(["--size=", "--seed=", "--seeds=", "--at=", "--map", "--earth"]);
if (earth && args.some((a) => /^--(size|seed|seeds|at)=/.test(a)))
  refuse("--earth has its own sizes, seeds and places");
whole("seed", seed, 0);
whole("seeds", seeds, 1);

var server = await loader();

var failures = 0;

//a fixture of this package's, beside the world (world.mjs)
function mine(name) {
  return server.ssrLoadModule(
    "/@fs" +
      fileURLToPath(new URL("../fixtures/" + name + ".js", import.meta.url)),
  );
}

try {
  var Gen = await server.ssrLoadModule("/src/citygen/index.js"),
    Check = await server.ssrLoadModule("/fixtures/cities/check.js"),
    //the game's world: what a city opened in it goes without
    game = await gameIn(server);

  var Earth = earth && (await server.ssrLoadModule("/fixtures/earth.js")),
    //what the game's economy makes of each of them, held too
    Towns = earth && (await mine("towns")),
    BOOKS = earth && (await mine("townpins")).BOOKS;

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
      report = Check.check(out, game),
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

      var world = Check.worldOf(out.save, game.newWorld);

      world.tick();

      var books = Towns.booksOf(game.citiesOf(world).getCities()[0]).line;

      if (books !== BOOKS[run.name]) {
        report.ok = false;
        report.problems.push(
          "a tick of it is " +
            books +
            ", was " +
            BOOKS[run.name] +
            " (city-sim-rules fixtures/townpins.js)",
        );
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
