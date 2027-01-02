// What the long frames are made of: the game driven in REAL time (no held
// clock) in headless Chromium, a Chrome trace with V8's CPU profiler in it,
// a scenario at a time. For the page's main thread and each worker: the
// tasks' durations, and what the longest consist of.
//   node trace.mjs [--slow=<n>] [--only=<name>] [--dots=0.2] [--out=<dir>]
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

var REPO = new URL("../../../", import.meta.url).pathname.replace(/\/$/, "");
var require = createRequire(REPO + "/package.json");
var { chromium } = require("playwright");
var { createServer } = await import(
  REPO + "/node_modules/vite/dist/node/index.js"
);
var { seeded } = await import(
  REPO + "/packages/isometrica/tools/world/page.mjs"
);

function flag(name, d) {
  var a = process.argv.find((x) => x.indexOf("--" + name + "=") === 0);
  return a ? a.slice(name.length + 3) : d;
}
var slow = Number(flag("slow", "1")),
  only = flag("only", ""),
  DOTS = Number(flag("dots", "0.2")),
  OUT = flag(
    "out",
    path.dirname(new URL(import.meta.url).pathname) + "/traces",
  ),
  W = 1000,
  H = 625;
fs.mkdirSync(OUT, { recursive: true });

var root = REPO + "/apps/city-sim";
var server = await createServer({
  root: root,
  configFile: root + "/vite.config.js",
  logLevel: "error",
  server: { port: 0, host: "127.0.0.1", hmr: false, watch: null },
});
await server.listen();
var base = server.resolvedUrls.local[0].replace(/\/$/, "");
var browser = await chromium.launch({
  args: [
    "--use-gl=angle",
    "--use-angle=swiftshader",
    "--enable-unsafe-swiftshader",
    "--hide-scrollbars",
  ],
});

function probe() {
  var w = window.world3d,
    v = w.view,
    now = performance.now.bind(performance),
    PARTS = {},
    names = [];
  function timed(owner, name, part) {
    var f = owner[name];
    if (typeof f !== "function") return;
    if (!(part in PARTS)) {
      PARTS[part] = 0;
      names.push(part);
    }
    owner[name] = function () {
      var t = now();
      try {
        return f.apply(this, arguments);
      } finally {
        PARTS[part] += now() - t;
      }
    };
  }
  timed(v.ground, "want", "ground.want");
  timed(v.ground, "update", "ground.update");
  timed(v.ground, "read", "ground.read");
  timed(v.buildings, "follow", "buildings");
  timed(v.buildings, "update", "buildings");
  timed(v.trees, "follow", "trees");
  timed(v.trees, "update", "trees");
  timed(v.vehicles, "update", "cars.view");
  timed(v.stage, "render", "render");
  timed(v.words, "draw", "words");
  if (w.traffic) {
    timed(w.traffic, "frame", "traffic");
    timed(w.traffic.regions, "update", "traffic");
  }
  timed(w.host, "frame", "world.tick");
  window.__names = names;
  function frame() {
    return new Promise((r) => requestAnimationFrame(r));
  }
  window.__settle = async function () {
    for (var n = 0; n < 6000 && v.progress() < 1; n++) await frame();
    return v.progress();
  };
  // n frames, the camera moved before each by src(i, n, c0); a row a frame:
  // when, and each part's ms since the frame before
  window.__drive = async function (src, n, c0) {
    var move = src ? new Function("i", "n", "c0", src) : null,
      rows = [],
      last = {};
    names.forEach((k) => (last[k] = PARTS[k]));
    for (var i = 0; i < n; i++) {
      if (move) v.setCamera(move(i, n, c0));
      await frame();
      var row = [now()];
      names.forEach((k) => {
        row.push(PARTS[k] - last[k]);
        last[k] = PARTS[k];
      });
      rows.push(row);
    }
    return rows;
  };
}

var context = await browser.newContext({
  viewport: { width: W, height: H },
  deviceScaleFactor: DOTS,
});
var page = await context.newPage();
var cdp = await context.newCDPSession(page);
var errors = [];
page.on("pageerror", (e) => errors.push(e.message));
await page.addInitScript(seeded(9));
var tLoad = Date.now();
await page.goto(base + "/?debug=off");
await page.waitForFunction(
  "window.world3d && window.world3d.view && window.world3d.view.progress() >= 1",
  null,
  { timeout: 240000 },
);
console.log(
  "loaded to all ground there in " +
    (Date.now() - tLoad) +
    " ms (dev server, software GL)",
);
await page.evaluate(probe);
await page.evaluate(
  "window.world3d.view.setCamera({ scale: " +
    H / (2 * Math.tan((20 * Math.PI) / 180) * 40) +
    " })",
);
await page.evaluate("window.__settle()");
if (slow > 1) await cdp.send("Emulation.setCPUThrottlingRate", { rate: slow });
var caps = await page.evaluate("window.world3d.view.caps()"),
  start = await page.evaluate("window.world3d.view.getCamera({})"),
  partNames = await page.evaluate("window.__names");
console.log("camera at start: " + JSON.stringify(start));

// the same moves as alloc3d's phases, a step a frame
var scenarios = [
  ["rest", 120, ""],
  // at rest, but 1 MB of typed array made and dropped a frame: do buffers alone bring major collections?
  [
    "rest buffers",
    120,
    "window.__junk = new Float32Array(262144); window.__junk[i] = i; return {};",
  ],
  ["rest still", 120, "return {};"],
  [
    "pan near",
    120,
    "return { x: c0.x + 3 * (i + 1) * 0.8, y: c0.y - 3 * (i + 1) * 0.6 };",
  ],
  ["turn", 90, "return { yaw: c0.yaw + (i + 1) * 0.03 };"],
  [
    "zoom",
    120,
    "var t = (i + 1) / n * 2, u = t < 1 ? t : 2 - t; return { scale: c0.scale * Math.pow(" +
      caps.scaleMin +
      " / c0.scale, u) };",
  ],
  [
    "pan far",
    100,
    "return { scale: " +
      caps.scaleMin +
      ", x: c0.x + 12 * (i + 1) * 0.8, y: c0.y - 12 * (i + 1) * 0.6 };",
  ],
];

for (var sc of scenarios) {
  if (only ? only.split(",").indexOf(sc[0]) < 0 : /^rest /.test(sc[0]))
    continue;
  await page.evaluate((c) => window.world3d.view.setCamera(c), start);
  await page.evaluate("window.__settle()");
  await page.evaluate("window.__drive('', 30, null)");
  await browser.startTracing(page, {
    categories: [
      "devtools.timeline",
      "v8",
      "v8.execute",
      "toplevel",
      "blink.user_timing",
      "loading",
      "disabled-by-default-devtools.timeline",
      "disabled-by-default-v8.cpu_profiler",
      "disabled-by-default-v8.gc",
    ],
  });
  var t0 = Date.now();
  var rows = await page.evaluate(
    (a) => window.__drive(a[0], a[1], a[2]),
    [sc[2], sc[1], start],
  );
  // and till what was asked for has come
  var tail = await page.evaluate(
    "(async function(){ var t = performance.now(); await window.__settle(); return performance.now() - t; })()",
  );
  var ms = Date.now() - t0;
  var buf = await browser.stopTracing();
  var file =
    OUT +
    "/" +
    sc[0].replace(/ /g, "-") +
    (slow > 1 ? "-slow" + slow : "") +
    ".json";
  fs.writeFileSync(file, buf);
  fs.writeFileSync(
    file.replace(/\.json$/, ".frames.json"),
    JSON.stringify({ names: partNames, rows: rows, tail: tail, ms: ms }),
  );
  console.log(
    sc[0] +
      ": " +
      sc[1] +
      " frames in " +
      ms +
      " ms, " +
      (buf.length / 1e6).toFixed(1) +
      " MB of trace -> " +
      file +
      "; settling after took " +
      Math.round(tail) +
      " ms",
  );
}
if (errors.length) console.log("page errors: " + errors.join("; "));
await browser.close();
await server.close();
