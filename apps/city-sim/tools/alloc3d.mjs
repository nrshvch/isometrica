/**
 * npm run test:alloc3d - what the game allocates a frame (skill `code-perf`):
 * the game served and driven in headless Chromium (software GL), V8's
 * sampling heap profiler on the page's thread, its collections traced.
 *
 * A phase is so many frames of 16 ms by the page's clock, which is held and
 * moved on a frame at a time (Playwright's), however long software GL takes
 * over one: at rest with the day going by and the cars driving, panned,
 * turned, zoomed. For each: bytes allocated a frame, the collections and
 * their pauses, and who allocated - by the function that did and by the
 * nearest function of the repository's own up the stack (three's
 * allocations told as their caller's).
 *
 * Over ground that is there (rest, pan slow, turn) a frame allocates the same
 * on any machine, but for what the profiler's samples leave out: held to
 * BUDGET by --check. Over new ground the worker's pace decides: told alone.
 *
 *   node tools/alloc3d.mjs [--brief] [--prod] [--seed=9] [--top=25]
 *                          [--phase=<name>] [--stacks=<n>] [--libs]
 *                          [--warm=<frames>] [--json=<file>] [--check]
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build, createServer, preview } from "vite";
import { takes, whole } from "isometrica/tools/args";
import { flag, launch, seeded } from "isometrica/tools/world/page";

var here = path.dirname(fileURLToPath(import.meta.url)),
  root = path.join(here, ".."),
  repo = path.join(root, "..", ".."),
  seed = Number(flag("seed", "9")),
  top = Number(flag("top", "25")),
  only = flag("phase", ""),
  // --stacks=<n>: the ways there too, so many functions deep
  STACK = Number(flag("stacks", "0")),
  // --libs: three's and React's functions in the ways too
  LIBS = process.argv.includes("--libs"),
  json = flag("json", ""),
  prod = process.argv.includes("--prod"),
  brief = process.argv.includes("--brief"),
  checked = process.argv.includes("--check"),
  W = 1000,
  H = 625,
  DOTS = 0.2,
  // a sample every so many bytes allocated, on average
  EVERY = 1024,
  // a frame by the page's clock, ms: its requestAnimationFrame's own step
  FRAME = 16,
  // frames at rest, undrawn, before a phase is measured
  WARM = Number(flag("warm", "600")),
  failed = 0;

takes(
  "--brief,--prod,--check,--libs,--seed=,--top=,--phase=,--stacks=,--warm=,--json=".split(
    ",",
  ),
);
whole("seed", seed, 0);
whole("top", top, 1);

// the most a frame may allocate on the page's thread, bytes, the phase's mean
// (--brief, seed 9): what it was when last measured and half as much again
var BUDGET = { rest: 77000, "pan slow": 95000, turn: 73000 };

var config = {
    root: root,
    configFile: path.join(root, "vite.config.js"),
    logLevel: "error",
  },
  server;

if (prod) {
  await build(config);
  server = await preview(
    Object.assign({}, config, { preview: { port: 0, host: "127.0.0.1" } }),
  );
} else {
  server = await createServer(
    // (a file saved while it runs would load the page anew)
    Object.assign({}, config, {
      server: { port: 0, host: "127.0.0.1", hmr: false, watch: null },
    }),
  );
  await server.listen();
}

var base = server.resolvedUrls.local[0].replace(/\/$/, ""),
  browser = await launch([
    "--hide-scrollbars",
    "--enable-precise-memory-info",
    "--js-flags=--expose-gc",
  ]),
  errors = [];

// in the page: frames played one at a time, the camera moved before each
function probe() {
  var v = window.world3d.view;

  function frame() {
    return new Promise(function (resolve) {
      requestAnimationFrame(function () {
        requestAnimationFrame(resolve);
      });
    });
  }

  window.__settle = async function () {
    var n = 0;

    while (v.progress() < 1 && n < 4000) {
      await frame();
      n++;
    }
    window.gc();
    await frame();
  };

  // nothing drawn, or drawn again: frames that warm the code up cost no GL
  var render = v.stage.render;

  window.__draws = function (on) {
    v.stage.render = on ? render : function () {};
  };

  // the camera of frame i of n from c0, before the clock is moved on
  window.__move = function (i, n, c0, src) {
    v.setCamera(new Function("i", "n", "c0", src)(i, n, c0));
  };
}

// a function of the profile as a place: the repository's own by its path
function place(frame) {
  var url = frame.url || "",
    at = url.indexOf("/@fs/") >= 0 ? url.slice(url.indexOf("/@fs/") + 4) : url;

  at = at.replace(/^https?:\/\/[^/]+/, "").replace(/\?.*$/, "");
  if (at.indexOf(repo) === 0) at = at.slice(repo.length + 1);
  else if (at.indexOf("/src/") === 0) at = "apps/city-sim" + at;

  return {
    own: at !== "" && at.indexOf("node_modules") < 0 && at.indexOf("/") >= 0,
    name:
      (frame.functionName || "(anonymous)") +
      "  " +
      (at === "" ? "(native)" : at + ":" + (frame.lineNumber + 1)),
  };
}

// the profile's tree summed two ways: by who allocated, and by the nearest
// of the repository's own functions up the stack
function sums(profile) {
  var self = new Map(),
    owner = new Map(),
    paths = new Map(),
    total = 0;

  function add(map, key, bytes) {
    map.set(key, (map.get(key) || 0) + bytes);
  }

  (function walk(node, own, chain) {
    var p = place(node.callFrame),
      mine = p.own ? p.name : own,
      way = p.own || LIBS ? chain.concat(p.name) : chain;

    if (node.selfSize > 0) {
      total += node.selfSize;
      add(self, p.name, node.selfSize);
      add(owner, mine, node.selfSize);
      // the way there, the repository's own functions, the last few
      add(paths, way.slice(-STACK).join("\n             < "), node.selfSize);
    }
    for (var c of node.children) walk(c, mine, way);
  })(profile.head, "(none of the repository's)", []);

  return { self: self, owner: owner, paths: paths, total: total };
}

function rows(map, frames, n) {
  return [...map]
    .sort((a, b) => b[1] - a[1])
    .slice(0, n)
    .map((r) => ({ bytes: Math.round(r[1] / frames), at: r[0] }));
}

// the trace's collections on the page's thread - not its workers' - how
// many, how long: the threads named CrRendererMain are the pages' own
function collections(events) {
  var minor = 0,
    major = 0,
    ms = 0,
    worst = 0,
    mains = new Set(),
    e;

  for (e of events)
    if (
      e.ph === "M" &&
      e.name === "thread_name" &&
      e.args &&
      e.args.name === "CrRendererMain"
    )
      mains.add(e.pid + ":" + e.tid);
  for (e of events) {
    if (e.ph !== "X") continue;
    if (e.name !== "MinorGC" && e.name !== "MajorGC") continue;
    if (mains.size > 0 && !mains.has(e.pid + ":" + e.tid)) continue;
    if (e.name === "MinorGC") minor++;
    else major++;
    ms += e.dur / 1000;
    worst = Math.max(worst, e.dur / 1000);
  }

  return { minor: minor, major: major, ms: ms, worst: worst };
}

var out = [],
  page;

// n frames of a phase on the held clock, the camera moved before each
async function play(ph, start, n) {
  for (var i = 0; i < n; i++) {
    if (ph[2] !== "")
      await page.evaluate(
        (a) => window.__move(a[0], a[1], a[2], a[3]),
        [i, n, start, ph[2]],
      );
    await page.clock.runFor(FRAME);
  }
}

try {
  var context = await browser.newContext({
      viewport: { width: W, height: H },
      deviceScaleFactor: DOTS,
    }),
    cdp;

  page = await context.newPage();
  cdp = await context.newCDPSession(page);

  page.on("pageerror", function (e) {
    errors.push(e.message);
  });
  await page.addInitScript(seeded(seed));
  await page.clock.install();
  await page.goto(base + "/?debug=off");
  await page.waitForFunction(
    "window.world3d && window.world3d.view && window.world3d.view.progress() >= 1",
    null,
    { timeout: 180000 },
  );
  await page.evaluate(probe);
  await page.evaluate(
    "window.world3d.view.setCamera({ scale: " +
      H / (2 * Math.tan((20 * Math.PI) / 180) * 40) +
      " })",
  );
  await page.evaluate("window.__settle()");

  var caps = await page.evaluate("window.world3d.view.caps()"),
    start = await page.evaluate("window.world3d.view.getCamera({})"),
    k = brief ? 1 : 3,
    // a name, frames, the camera of frame i of n from c0 (none: at rest)
    phases = [
      ["rest", 60 * k, ""],
      // half a tile a frame over ground that is there: the view's own work
      [
        "pan slow",
        40 * k,
        "var u = i < n / 2 ? i + 1 : n - i - 1; return { x: c0.x + 0.5 * u * 0.8, y: c0.y - 0.5 * u * 0.6 };",
      ],
      // 3 tiles a frame over new ground: chunks streamed
      [
        "pan near",
        32 * k,
        "return { x: c0.x + 3 * (i + 1) * 0.8, y: c0.y - 3 * (i + 1) * 0.6 };",
      ],
      ["turn", 32 * k, "return { yaw: c0.yaw + (i + 1) * 0.03 };"],
      [
        "zoom out and in",
        40 * k,
        "var t = (i + 1) / n * 2, u = t < 1 ? t : 2 - t; " +
          "return { scale: c0.scale * Math.pow(" +
          caps.scaleMin +
          " / c0.scale, u) };",
      ],
      [
        "pan far",
        32 * k,
        "return { scale: " +
          caps.scaleMin +
          ", x: c0.x + 12 * (i + 1) * 0.8, y: c0.y - 12 * (i + 1) * 0.6 };",
      ],
    ];

  if (only !== "" && !phases.some((ph) => ph[0] === only))
    throw new Error(
      "no phase " + only + ": " + phases.map((ph) => ph[0]).join(", "),
    );
  for (var ph of phases) {
    if (only !== "" && ph[0] !== only) continue;
    // from the start, all of its ground there, the clock going; then held
    await page.evaluate((c) => window.world3d.view.setCamera(c), start);
    await page.evaluate("window.__settle()");
    await page.clock.pauseAt((await page.evaluate("Date.now()")) + 500);
    // the phase played through once undrawn, and a while at rest: what a
    // frame allocates once V8 has its code optimised, not the numbers it
    // boxes before that
    await page.evaluate("window.__draws(false)");
    await play(ph, start, ph[1]);
    await play(["", 0, ""], start, WARM);
    await page.evaluate((c) => window.world3d.view.setCamera(c), start);
    await page.evaluate("window.__draws(true)");
    await play(["", 0, ""], start, 2);
    await browser.startTracing(page, {
      categories: ["devtools.timeline", "v8"],
    });
    await cdp.send("HeapProfiler.startSampling", {
      samplingInterval: EVERY,
      includeObjectsCollectedByMajorGC: true,
      includeObjectsCollectedByMinorGC: true,
    });

    var t0 = Date.now();

    await play(ph, start, ph[1]);

    var ms = Date.now() - t0,
      profile = (await cdp.send("HeapProfiler.stopSampling")).profile,
      trace = JSON.parse((await browser.stopTracing()).toString()),
      s = sums(profile),
      gc = collections(trace.traceEvents),
      res = {
        phase: ph[0],
        frames: ph[1],
        ms: Math.round(ms),
        bytes: Math.round(s.total / ph[1]),
        gc: gc,
        self: rows(s.self, ph[1], top),
        owner: rows(s.owner, ph[1], top),
      };

    await page.clock.resume();
    out.push(res);
    console.log(
      "\n## " +
        res.phase +
        " - " +
        res.frames +
        " frames: " +
        res.bytes +
        " bytes a frame (" +
        Math.round(res.ms / res.frames) +
        " ms each here); collections " +
        gc.minor +
        " minor, " +
        gc.major +
        " major, " +
        gc.ms.toFixed(1) +
        " ms in all, the longest " +
        gc.worst.toFixed(1) +
        " ms",
    );
    console.log("\n  by the repository's function (bytes a frame)");
    res.owner.forEach((r) =>
      console.log("  " + String(r.bytes).padStart(9) + "  " + r.at),
    );
    if (STACK > 0) {
      console.log("\n  by the way there");
      rows(s.paths, ph[1], top).forEach((r) =>
        console.log("  " + String(r.bytes).padStart(9) + "  " + r.at),
      );
    }
    console.log("\n  by who allocated");
    res.self.forEach((r) =>
      console.log("  " + String(r.bytes).padStart(9) + "  " + r.at),
    );
    if (checked && BUDGET[res.phase] !== undefined) {
      var ok = res.bytes <= BUDGET[res.phase];

      console.log(
        (ok ? "ok   " : "FAIL ") +
          res.phase +
          ": " +
          res.bytes +
          " bytes a frame, at most " +
          BUDGET[res.phase],
      );
      if (!ok) failed++;
    }
  }
  if (errors.length) {
    console.log("FAIL the page's errors: " + errors.join("; "));
    failed++;
  }
  if (json) fs.writeFileSync(json, JSON.stringify(out, null, 1));
} finally {
  await browser.close();
  await server.close();
}
process.exit(failed ? 1 : 0);
