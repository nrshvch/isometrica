/**
 * npm run test:same3d - the game's picture of two trees, held to the same
 * bytes (skill `code-perf`): what a change that is to draw nothing
 * differently - one of how the code is written, of its memory - is tried by.
 *
 * The game served and played in headless Chromium (software GL) with the
 * page's clock held from before it loads, at a set date - still while it
 * loads, then moved on a frame of 16 ms at a time: so many frames for the town
 * to come in, so many at each stop of the camera, whatever the machine - the
 * world's hour, its cars and animals are where the frames put them. A stop waits (by the real clock, between frames)
 * for the worker's ground, and fails if it has not all come.
 *
 *   node tools/same3d.mjs --out=<dir>           the pictures, one a stop
 *   node tools/same3d.mjs --against=<dir>       drawn again and held to those
 *                         [--seed=9] [--wait=<ms a frame>]
 *
 * Math.random is seeded, and what three.js draws from it for its objects'
 * ids is given a stream of its own (told by the caller's file, so served
 * from source, never built): the traffic draws from Math.random too, and an
 * object more or less made is not another picture.
 *
 * Twice on one tree says whether a stop is the same twice at all.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";
import { takes, whole } from "isometrica/tools/args";
import { flag, launch, seeded } from "isometrica/tools/world/page";

var here = path.dirname(fileURLToPath(import.meta.url)),
  root = path.join(here, ".."),
  seed = Number(flag("seed", "9")),
  out = flag("out", ""),
  against = flag("against", ""),
  // the real time the worker is given between two frames, ms
  WAIT = Number(flag("wait", "25")),
  W = 1000,
  H = 625,
  FRAME = 16,
  // the page's date as it loads: a summer's noon
  DATE = Date.UTC(2026, 5, 1, 12),
  // frames for the town to come in, and at each stop
  LOAD = 600,
  STOP = 320,
  failed = 0;

takes("--out=,--against=,--seed=,--wait=".split(","));
whole("seed", seed, 0);
if (!out === !against) {
  console.error("one of --out=<dir> and --against=<dir>");
  process.exit(2);
}

// a name, the camera from the one the game opens with (c0), and the hour
// the light is held at from there on (none: the world's own)
var STOPS = [
  ["town", "return {};"],
  ["near", "return { scale: c0.scale * 2.5, tilt: 35, yaw: c0.yaw + 40 };"],
  ["low", "return { scale: c0.scale * 1.2, tilt: 18, yaw: c0.yaw + 200 };"],
  ["far", "return { scale: c0.scale / 5, tilt: 50, yaw: c0.yaw + 90 };"],
  [
    "away",
    "return { x: c0.x + 90, y: c0.y - 60, scale: c0.scale, tilt: c0.tilt, yaw: c0.yaw + 300 };",
  ],
  ["back", "return { x: c0.x, y: c0.y, yaw: c0.yaw, tilt: c0.tilt };"],
  // the hour held: a low sun's long shadows of what stands and drives, a night
  [
    "evening",
    "return { scale: c0.scale * 2.5, tilt: 40, yaw: c0.yaw + 40 };",
    18.5,
  ],
  [
    "night",
    "return { scale: c0.scale * 1.5, tilt: 35, yaw: c0.yaw + 130 };",
    23,
  ],
];

var server = await createServer({
  root: root,
  configFile: path.join(root, "vite.config.js"),
  logLevel: "error",
  // (a file saved while it runs would load the page anew)
  server: { port: 0, host: "127.0.0.1", hmr: false, watch: null },
});

await server.listen();

var base = server.resolvedUrls.local[0].replace(/\/$/, ""),
  browser = await launch(["--hide-scrollbars"]),
  errors = [];

// In the page, over the seeded Math.random: what three.js draws for its
// objects' ids comes from a stream of its own. The traffic draws its chances
// from Math.random too, so a material or a mesh more or less made would
// otherwise move every car after it - and be told as another picture.
function apart() {
  var world = Math.random,
    s = 12345;

  Math.random = function () {
    var at = new Error().stack.split("\n")[2] || "";

    if (at.indexOf("/deps/three") < 0) return world();
    s = (Math.imul(s, 1664525) + 1013904223) | 0;
    return (s >>> 0) / 4294967296;
  };
}

function sleep(ms) {
  return new Promise(function (resolve) {
    setTimeout(resolve, ms);
  });
}

// n frames by the page's clock, the worker given its time between them
async function frames(page, n) {
  for (var i = 0; i < n; i++) {
    await page.clock.runFor(FRAME);
    await sleep(WAIT);
  }
}

function fail(what) {
  failed++;
  console.log("FAIL " + what);
}

try {
  var context = await browser.newContext({
      viewport: { width: W, height: H },
      deviceScaleFactor: 1,
    }),
    page = await context.newPage();

  page.on("pageerror", function (e) {
    errors.push(e.message);
  });
  await page.addInitScript(seeded(seed));
  await page.addInitScript(apart);
  await page.clock.install({ time: DATE });
  await page.clock.pauseAt(DATE + 1000);
  await page.goto(base + "/?debug=off");
  // loading is by the real clock - the page's stands still till the view is
  // up, so the world and the view start at the same moment of it on any
  // machine; nothing drawn till a stop is looked at: frames that cost no GL
  await page.waitForFunction(
    "window.world3d && window.world3d.view && window.world3d.view.stage",
    null,
    { timeout: 180000 },
  );
  await page.evaluate(function () {
    var v = window.world3d.view;

    window.__drawn = v.stage.render;
    v.stage.render = function () {};
  });
  await frames(page, LOAD);
  if (!(await page.evaluate("window.world3d.view.progress() >= 1")))
    throw new Error("the game has not loaded in " + LOAD + " frames");

  var c0 = await page.evaluate("window.world3d.view.getCamera({})"),
    dir = out || against;

  if (out) fs.mkdirSync(out, { recursive: true });
  for (var s = 0; s < STOPS.length; s++) {
    var name = STOPS[s][0];

    await page.evaluate(
      function (a) {
        var v = window.world3d.view;

        v.setCamera(new Function("c0", a[0])(a[1]));
        if (a[2] !== null) v.setHours(false, a[2]);
      },
      [STOPS[s][1], c0, STOPS[s][2] === undefined ? null : STOPS[s][2]],
    );
    await frames(page, STOP);
    if (!(await page.evaluate("window.world3d.view.progress() >= 1"))) {
      fail(name + ": its ground has not all come in " + STOP + " frames");
      continue;
    }
    // drawn now, by a frame of its own
    await page.evaluate(function () {
      var v = window.world3d.view;

      v.stage.render = window.__drawn;
      v.dirty = true;
    });
    await page.clock.runFor(FRAME);

    var png = await page.screenshot(),
      file = path.join(dir, name + ".png");

    await page.evaluate(function () {
      window.world3d.view.stage.render = function () {};
    });
    if (out) {
      fs.writeFileSync(file, png);
      console.log("wrote " + file);
    } else if (!fs.existsSync(file)) fail(name + ": no " + file);
    else if (!fs.readFileSync(file).equals(png)) {
      fs.writeFileSync(path.join(dir, name + ".other.png"), png);
      fail(name + ": not the same picture (" + name + ".other.png beside it)");
    } else console.log("ok   " + name + ": the same bytes");
  }
  if (errors.length) fail("the page's errors: " + errors.join(" | "));
} finally {
  await browser.close();
  await server.close();
}

if (failed) {
  console.log(failed + " failed");
  process.exit(1);
}
console.log(out ? "written" : "all the same");
