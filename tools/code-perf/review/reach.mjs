// How much of what runs every frame is marked @hot? V8's precise coverage
// with call counts on the page's thread, frames played on a held clock as
// alloc3d plays them; each function of the repository that ran, with how
// often a frame, held against the list of marked functions (hot.list, made
// by the lint rule itself: hot-list.mjs).
//   node reach.mjs
import fs from "node:fs";
import { createRequire } from "node:module";
var REPO = new URL("../../../", import.meta.url).pathname.replace(/\/$/, "");
var HERE = new URL(".", import.meta.url).pathname;
var require = createRequire(REPO + "/package.json");
var { chromium } = require("playwright");
var { createServer } = await import(
  REPO + "/node_modules/vite/dist/node/index.js"
);
var { seeded } = await import(
  REPO + "/packages/isometrica/tools/world/page.mjs"
);

var hot = new Set(
  fs
    .readFileSync(HERE + "hot.list", "utf8")
    .trim()
    .split("\n")
    .map((l) => l.split(":").slice(0, 2).join(":")),
);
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
  ],
});
var context = await browser.newContext({
  viewport: { width: 1000, height: 625 },
  deviceScaleFactor: 0.2,
});
var page = await context.newPage();
var cdp = await context.newCDPSession(page);
await page.addInitScript(seeded(9));
await page.clock.install();
await cdp.send("Profiler.enable");
await cdp.send("Profiler.startPreciseCoverage", {
  callCount: true,
  detailed: false,
});
await page.goto(base + "/?debug=off");
await page.waitForFunction(
  "window.world3d && window.world3d.view && window.world3d.view.progress() >= 1",
  null,
  { timeout: 240000 },
);
await page.evaluate(function () {
  var v = window.world3d.view;
  function frame() {
    return new Promise((r) =>
      requestAnimationFrame(() => requestAnimationFrame(r)),
    );
  }
  window.__settle = async function () {
    for (var n = 0; v.progress() < 1 && n < 4000; n++) await frame();
    await frame();
  };
  window.__move = function (i, n, c0, src) {
    v.setCamera(new Function("i", "n", "c0", src)(i, n, c0));
  };
});
await page.evaluate(
  "window.world3d.view.setCamera({ scale: " +
    625 / (2 * Math.tan((20 * Math.PI) / 180) * 40) +
    " })",
);
await page.evaluate("window.__settle()");
var caps = await page.evaluate("window.world3d.view.caps()"),
  start = await page.evaluate("window.world3d.view.getCamera({})");
await cdp.send("Profiler.takePreciseCoverage");

var sources = new Map();
async function lineOf(url, offset) {
  if (!sources.has(url)) {
    var text = await (await fetch(url)).text(),
      starts = [0];
    for (var i = 0; i < text.length; i++)
      if (text.charCodeAt(i) === 10) starts.push(i + 1);
    sources.set(url, starts);
  }
  var s = sources.get(url),
    lo = 0,
    hi = s.length - 1;
  while (lo < hi) {
    var mid = (lo + hi + 1) >> 1;
    if (s[mid] <= offset) lo = mid;
    else hi = mid - 1;
  }
  return lo + 1;
}
function fileOf(url) {
  var at =
    url.indexOf("/@fs/") >= 0
      ? url.slice(url.indexOf("/@fs/") + 4)
      : url.replace(/^https?:\/\/[^/]+/, "");
  at = at.replace(/\?.*$/, "");
  if (at.indexOf("/src/") === 0) at = REPO + "/apps/city-sim" + at;
  return at;
}
async function rowsOf(result) {
  var rows = [];
  for (var sc of result) {
    var f = fileOf(sc.url);
    if (f.indexOf(REPO) !== 0 || f.indexOf("node_modules") >= 0) continue;
    for (var fn of sc.functions) {
      var r = fn.ranges[0];
      if (r.count === 0 || (r.startOffset === 0 && fn.functionName === ""))
        continue;
      var line = await lineOf(sc.url, r.startOffset);
      rows.push({
        file: f.slice(REPO.length + 1),
        line: line,
        name: fn.functionName,
        count: r.count,
        hot: hot.has(f + ":" + line),
      });
    }
  }
  return rows;
}
async function play(src, n) {
  for (var i = 0; i < n; i++) {
    if (src)
      await page.evaluate(
        (a) => window.__move(a[0], a[1], a[2], a[3]),
        [i, n, start, src],
      );
    await page.clock.runFor(16);
  }
}
var phases = [
  ["rest", 60, ""],
  [
    "pan near (new ground)",
    32,
    "return { x: c0.x + 3 * (i + 1) * 0.8, y: c0.y - 3 * (i + 1) * 0.6 };",
  ],
  [
    "zoom out and in",
    40,
    "var t = (i + 1) / n * 2, u = t < 1 ? t : 2 - t; return { scale: c0.scale * Math.pow(" +
      caps.scaleMin +
      " / c0.scale, u) };",
  ],
];
var out = {};
for (var ph of phases) {
  await page.evaluate((c) => window.world3d.view.setCamera(c), start);
  await page.evaluate("window.__settle()");
  await page.clock.pauseAt((await page.evaluate("Date.now()")) + 500);
  await play("", 5);
  await cdp.send("Profiler.takePreciseCoverage");
  await play(ph[2], ph[1]);
  var rows = await rowsOf(
    (await cdp.send("Profiler.takePreciseCoverage")).result,
  );
  await page.clock.resume();
  out[ph[0]] = { frames: ph[1], rows: rows };
  var n = ph[1];
  var every = rows.filter((r) => r.count >= n),
    many = rows.filter((r) => r.count >= 20 * n);
  var callsAll = rows.reduce((a, r) => a + r.count, 0),
    callsHot = rows.filter((r) => r.hot).reduce((a, r) => a + r.count, 0);
  console.log("\n## " + ph[0] + " - " + n + " frames");
  console.log(
    "  functions of the repository that ran: " +
      rows.length +
      "; marked @hot among them: " +
      rows.filter((r) => r.hot).length,
  );
  console.log(
    "  ran at least once a frame: " +
      every.length +
      ", marked " +
      every.filter((r) => r.hot).length +
      " (" +
      Math.round((100 * every.filter((r) => r.hot).length) / every.length) +
      "%)",
  );
  console.log(
    "  ran at least 20 times a frame: " +
      many.length +
      ", marked " +
      many.filter((r) => r.hot).length +
      " (" +
      Math.round(
        (100 * many.filter((r) => r.hot).length) / Math.max(1, many.length),
      ) +
      "%)",
  );
  console.log(
    "  calls in all: " +
      callsAll +
      " (" +
      Math.round(callsAll / n) +
      " a frame); into marked functions: " +
      Math.round((100 * callsHot) / callsAll) +
      "%",
  );
  var byDir = new Map();
  every.forEach(function (r) {
    var d = r.file
        .split("/")
        .slice(0, r.file.startsWith("packages/isometrica") ? 4 : 3)
        .join("/"),
      e = byDir.get(d) || [0, 0];
    e[0]++;
    if (r.hot) e[1]++;
    byDir.set(d, e);
  });
  console.log("  at least once a frame, by area: functions / marked");
  [...byDir]
    .sort((a, b) => b[1][0] - a[1][0])
    .forEach((e) =>
      console.log(
        "    " +
          String(e[1][0]).padStart(4) +
          " / " +
          String(e[1][1]).padStart(3) +
          "  " +
          e[0],
      ),
    );
  console.log("  the most called that are not marked (calls a frame)");
  rows
    .filter((r) => !r.hot)
    .sort((a, b) => b.count - a.count)
    .slice(0, 25)
    .forEach((r) =>
      console.log(
        "    " +
          String(Math.round(r.count / n)).padStart(7) +
          "  " +
          (r.name || "(anonymous)") +
          "  " +
          r.file +
          ":" +
          r.line,
      ),
    );
}
fs.writeFileSync(HERE + "reach.json", JSON.stringify(out));
// sanity: the marked functions the tool matched at all
var seen = new Set();
Object.values(out).forEach((o) =>
  o.rows.forEach((r) => {
    if (r.hot) seen.add(r.file + ":" + r.line);
  }),
);
console.log(
  "\nmarked functions seen running in any phase: " +
    seen.size +
    " of " +
    hot.size +
    " marked in the repository",
);
await browser.close();
await server.close();
