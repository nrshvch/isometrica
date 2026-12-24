/**
 * npm run map:world - a world's map made ahead: the coarse levels
 * (src/worldmap/levels.js MADE) of one seed's world, as files in
 * src/worldmap/worlds/<seed>/, a thread a core.
 *
 * Usage: node tools/worldmap.mjs [--seed=n] [--check]
 *   --seed   another world than the default one
 *   --check  only says whether the files are of the world as it is now
 */
import fs from "node:fs";
import path from "node:path";
import { availableParallelism } from "node:os";
import { fileURLToPath } from "node:url";
import {
  Worker,
  isMainThread,
  parentPort,
  workerData,
} from "node:worker_threads";
import { pack } from "../../shared/raster/index.js";
import { loader } from "./coreloader.mjs";

globalThis.window = globalThis;

var self = fileURLToPath(import.meta.url),
  WORLDS = path.join(path.dirname(self), "../src/worldmap/worlds");

function flag(name) {
  var found = process.argv.find(function (a) {
    return a.startsWith("--" + name + "=");
  });

  return found === undefined ? undefined : found.slice(name.length + 3);
}

async function world(seed) {
  var server = await loader(),
    { makeEarth } = await server.ssrLoadModule("/src/terragen/earth.js"),
    { makeGround } = await server.ssrLoadModule("/src/terragen/ground.js"),
    Terrain = (await server.ssrLoadModule("/src/core/terrain.js")).default,
    sample = await server.ssrLoadModule("/src/worldmap/sample.js"),
    levels = await server.ssrLoadModule("/src/worldmap/levels.js"),
    earth = makeEarth({ seed: seed });

  // the climate cooled by its heights
  Terrain.useGround(makeGround(earth));

  return { server, earth, sample, levels };
}

if (isMainThread) {
  var started = Date.now(),
    asked = flag("seed"),
    seed = asked === undefined ? undefined : Number(asked),
    w = await world(seed),
    print = w.sample.printOf(w.earth.seed, w.earth.height),
    dir = path.join(WORLDS, String(w.earth.seed)),
    about = path.join(dir, "world.json");

  if (process.argv.includes("--check")) {
    var had = fs.existsSync(about)
      ? JSON.parse(fs.readFileSync(about, "utf8")).print
      : "none";

    console.log("the map is of " + had + ", the world is " + print);
    await w.server.close();
    process.exit(had === print ? 0 : 1);
  }

  var tasks = [],
    bytes = 0;

  w.levels.MADE.forEach(function (level) {
    var n = w.levels.across(level);

    for (var j = 0; j < n; j++)
      for (var i = 0; i < n; i++) tasks.push({ level, i, j });
  });
  await w.server.close();
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });

  await Promise.all(
    Array.from({ length: availableParallelism() }, function () {
      return new Promise(function (resolve, reject) {
        var worker = new Worker(self, { workerData: { seed } });

        worker.on("error", reject);
        worker.on("message", function (m) {
          if (m.file) {
            fs.writeFileSync(path.join(dir, m.name), m.file);
            bytes += m.file.length;
          }
          if (tasks.length) worker.postMessage(tasks.shift());
          else worker.terminate().then(resolve);
        });
      });
    }),
  );
  fs.writeFileSync(about, '{ "print": "' + print + '" }\n');
  console.log(
    print + ": " + (bytes / 1048576).toFixed(2) + " MB in",
    ((Date.now() - started) / 1000).toFixed(0) + " s",
  );
} else {
  var { earth, sample, levels } = await world(workerData.seed);

  parentPort.on("message", async function (t) {
    var span = t.level.step * t.level.size,
      s = new sample.Sampling(
        earth.height,
        t.i * span,
        t.j * span,
        t.level.step,
        t.level.size,
      );

    s.run(Infinity);
    parentPort.postMessage({
      name: levels.nameOf(t.level, t.i, t.j) + ".worldmap",
      file: await pack(s.data, s.side, sample.CHANNELS, sample.SMOOTH),
    });
  });
  parentPort.postMessage({});
}
