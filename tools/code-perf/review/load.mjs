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
var DOTS = Number(flag("dots", "0.2")),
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

var context = await browser.newContext({
  viewport: { width: W, height: H },
  deviceScaleFactor: DOTS,
});
var page = await context.newPage();
await page.addInitScript(seeded(9));
// once, to fill the dev server's transforms and the browser's cache; then traced
await page.goto(base + "/?debug=off");
await page.waitForFunction(
  "window.world3d && window.world3d.view && window.world3d.view.progress() >= 1",
  null,
  { timeout: 240000 },
);
await page.close();
page = await context.newPage();
await page.addInitScript(seeded(9));
await browser.startTracing(page, {
  categories: [
    "devtools.timeline",
    "v8",
    "v8.execute",
    "toplevel",
    "loading",
    "disabled-by-default-devtools.timeline",
    "disabled-by-default-v8.cpu_profiler",
  ],
});
var t0 = Date.now();
await page.goto(base + "/?debug=off");
await page.waitForFunction("window.world3d && window.world3d.view", null, {
  timeout: 240000,
});
var tView = Date.now() - t0;
await page.waitForFunction("window.world3d.view.progress() >= 1", null, {
  timeout: 240000,
});
var tAll = Date.now() - t0;
var buf = await browser.stopTracing();
fs.writeFileSync(OUT + "/load.json", buf);
console.log(
  "load (dev server, a second visit, a saved-nothing profile: a new player's generated town): the view up after " +
    tView +
    " ms, all ground there after " +
    tAll +
    " ms; " +
    (buf.length / 1e6).toFixed(1) +
    " MB of trace",
);
await browser.close();
await server.close();
