/**
 * npm run test:pan3d - the big world's costs measured (go3d step 10): the
 * game served and driven in headless Chromium (software GL) over a long
 * pan near and far, there and back, and a zoom out and in; per frame what
 * the main thread spent in each part of the view (the ground's want and
 * update, the trees, the buildings, the cars, the draw), chunks meshed,
 * Terragen blocks worked out on the page's thread and handed in from the
 * worker, bytes held, draw calls and triangles. A table a phase, then the
 * bounds checked. Software GL: the draw's time is no evidence, the other
 * parts' and the counts are. Then drags by the wall clock (the camera
 * moved by the time gone, as a hand moves it) over ground never seen:
 * whether any frame had a chunk in view with nothing to show (a hole),
 * how much of the view was a stand-in, how long the ground took to come
 * after the drag stopped, and at the start's zoom whether any pixel was
 * the sky's (a slit in the ground). --drags: the drags alone. --prod: against a production build;
 * --seed=n; --json=<file> the rows written out.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build, createServer, preview } from "vite";
import { flag, launch, seeded } from "../../isometrica/tools/world/page.mjs";

var here = path.dirname(fileURLToPath(import.meta.url)),
  root = path.join(here, ".."),
  seed = Number(flag("seed", "9")),
  json = flag("json", ""),
  prod = process.argv.includes("--prod"),
  W = 1000,
  H = 625,
  failed = 0,
  started = Date.now();

// the bounds (go3d step 10): what the ground may take of a frame on the
// page's thread while panning, ms (the worst frame, and 99 in 100); the
// blocks of Terragen's ground it may work out there; what the view may
// hold, bytes; and what a frame may draw at the furthest zoom
// (the ground's: 12 and 24 - p99 5.3 to 10.3 ms, worst 6.8 to 17.2 measured
// run to run here since the skirts, the
// player's chunks meshed on the page - in a phase that put up no stand-in; in one that
// did, STAND_MS and STAND_MS_WORST - a stand-in is 1.3-2 ms and a frame of
// the far pan, 12 tiles on, wants 3-5 of them beside an apply)
var GROUND_MS = 12,
  GROUND_MS_WORST = 24,
  STAND_MS = 18,
  STAND_MS_WORST = 32,
  // the sky's and the fog's colour (view3d SKY), and how near a pixel
  // must be to count as it, per channel: none in a drag at the start's
  // zoom, where the fog is out of sight - sky through the ground
  SKY = [0xae, 0xc8, 0xdc],
  NEAR_SKY = 6,
  HELD = 96e6,
  FAR_CALLS = 700,
  FAR_TRIANGLES = 2.5e6,
  // a drag at 90 tiles a second (a screen in half a second at the start's
  // zoom): the share of the view that may be a hole, mean over its frames
  FAST_HOLE = 0.05;

function check(name, ok, detail) {
  console.log((ok ? "ok   " : "FAIL ") + name + (detail ? "  " + detail : ""));
  if (!ok) failed++;
}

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
    Object.assign({}, config, { server: { port: 0, host: "127.0.0.1" } }),
  );
  await server.listen();
}

var base = server.resolvedUrls.local[0].replace(/\/$/, ""),
  browser = await launch(["--hide-scrollbars"]),
  context = await browser.newContext({
    viewport: { width: W, height: H },
    deviceScaleFactor: 1,
  }),
  page = await context.newPage(),
  errors = [];

page.on("pageerror", function (e) {
  errors.push(e.message);
});

// in the page: the view's parts timed, a phase played a frame at a time
function probe() {
  var w = window.world3d,
    v = w.view,
    PARTS = {},
    now = performance.now.bind(performance);

  function timed(owner, name, part) {
    var f = owner[name];

    PARTS[part] = PARTS[part] || 0;
    owner[name] = function () {
      var t = now();

      try {
        return f.apply(this, arguments);
      } finally {
        PARTS[part] += now() - t;
      }
    };
  }

  timed(v.ground, "want", "want");
  timed(v.ground, "update", "ground");
  timed(v.ground, "read", "ground");
  timed(v.buildings, "follow", "buildings");
  timed(v.buildings, "update", "buildings");
  timed(v.trees, "follow", "trees");
  timed(v.trees, "update", "trees");
  timed(v.vehicles, "update", "cars");
  timed(v.stage, "render", "draw");
  timed(v, "setCamera", "camera");
  if (w.traffic) {
    timed(w.traffic, "frame", "traffic");
    timed(w.traffic.regions, "update", "traffic");
  }
  timed(w.host, "frame", "world");

  function counts() {
    var g = w.core.terrain.constructor.ground(),
      s = v.stats();

    return {
      builds: s.builds,
      worked: g && g.counts ? g.counts.worked : 0,
      put: g && g.counts ? g.counts.put : 0,
      bytes: s.bytes,
      calls: s.calls,
      triangles: s.triangles,
      wanted: s.wanted,
      meshed: s.meshed,
      trees: s.trees,
      cars: s.cars,
      held: s.kept || 0,
      hits: s.hits || 0,
      roughs: s.roughs || 0,
      here: s.here === undefined ? s.builds : s.here,
    };
  }

  function frame() {
    return new Promise(function (resolve) {
      requestAnimationFrame(resolve);
    });
  }

  /**
   * steps frames, the camera moved by move(i) before each: every frame's
   * parts (ms) and counts.
   */
  window.__pan = async function (steps, src) {
    var move = new Function("i", "n", "c0", src),
      c0 = v.getCamera({}),
      rows = [],
      before = counts(),
      k;

    await frame();
    for (var i = 0; i < steps; i++) {
      for (k in PARTS) PARTS[k] = 0;
      v.setCamera(move(i, steps, c0));
      await frame();

      var c = counts(),
        row = { parts: Object.assign({}, PARTS), holes: v.progress() < 1 };

      row.builds = c.builds - before.builds;
      row.worked = c.worked - before.worked;
      row.put = c.put - before.put;
      row.hits = c.hits - before.hits;
      row.roughs = c.roughs - before.roughs;
      row.here = c.here - before.here;
      row.bytes = c.bytes;
      row.held = c.held;
      row.calls = c.calls;
      row.triangles = c.triangles;
      row.wanted = c.wanted;
      row.trees = c.trees;
      row.cars = c.cars;
      before = c;
      rows.push(row);
    }
    // how long until all in sight is there, frames
    var settle = 0;

    while (v.progress() < 1 && settle < 2000) {
      await frame();
      settle++;
    }

    return { rows: rows, settle: settle, end: v.getCamera({}) };
  };
}

function pct(sorted, p) {
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))];
}

function summary(name, out) {
  var rows = out.rows,
    parts = {},
    s = { name: name, frames: rows.length, settle: out.settle };

  rows.forEach(function (r) {
    // the ground's own of a frame: what it wants and what it meshes
    r.parts.groundAll = (r.parts.want || 0) + (r.parts.ground || 0);
    // all of the page's thread but the draw (software GL)
    r.parts.script = 0;
    for (var k in r.parts)
      if (k !== "draw" && k !== "script" && k !== "groundAll")
        r.parts.script += r.parts[k];
    for (k in r.parts) (parts[k] = parts[k] || []).push(r.parts[k]);
  });
  s.parts = {};
  for (var k in parts) {
    var a = parts[k].slice().sort(function (x, y) {
      return x - y;
    });

    s.parts[k] = {
      mean:
        a.reduce(function (x, y) {
          return x + y;
        }, 0) / a.length,
      p99: pct(a, 0.99),
      max: a[a.length - 1],
    };
  }
  ["builds", "worked", "put", "hits", "here", "roughs"].forEach(function (k) {
    s[k] = rows.reduce(function (x, r) {
      return x + r[k];
    }, 0);
  });
  ["bytes", "held", "calls", "triangles", "wanted", "trees", "cars"].forEach(
    function (k) {
      s[k] = rows.reduce(function (x, r) {
        return Math.max(x, r[k]);
      }, 0);
    },
  );
  s.holes = rows.filter(function (r) {
    return r.holes;
  }).length;

  return s;
}

function print(s) {
  console.log(
    "\n## " +
      s.name +
      " - " +
      s.frames +
      " frames; chunks meshed " +
      s.builds +
      " (on the page's thread " +
      s.here +
      ", back from the kept " +
      s.hits +
      "), blocks worked on the page's thread " +
      s.worked +
      ", handed in " +
      s.put +
      "; frames with a chunk's ground still to come " +
      s.holes +
      ", " +
      s.settle +
      " more to settle",
  );
  console.log(
    "most: wanted " +
      s.wanted +
      " chunks, " +
      (s.bytes / 1e6).toFixed(1) +
      " MB drawn, " +
      (s.held / 1e6).toFixed(1) +
      " MB kept, " +
      s.calls +
      " calls, " +
      s.triangles +
      " triangles, " +
      s.trees +
      " trees, " +
      s.cars +
      " cars",
  );
  console.log(
    "| part | mean ms | p99 ms | worst ms |\n| --- | --- | --- | --- |",
  );
  Object.keys(s.parts)
    .sort()
    .forEach(function (k) {
      var p = s.parts[k];

      console.log(
        "| " +
          k +
          " | " +
          p.mean.toFixed(2) +
          " | " +
          p.p99.toFixed(1) +
          " | " +
          p.max.toFixed(1) +
          " |",
      );
    });
}

var out = [],
  dragged = null;

function share(x) {
  return Math.round(x * 100) + "%";
}

// in the page: the camera dragged from 400 * dir tiles off x, y at speed
// tiles a second for secs, by the clock; a hole is a chunk wanted with
// nothing to show (ground covered), a stand-in one whose ground is still
// to come (progress)
async function drag(a) {
  var v = window.world3d.view,
    g = v.ground,
    ang = a[5] * 1.3,
    ux = Math.cos(ang),
    uy = Math.sin(ang),
    x0 = a[0] + a[5] * 400 * ux,
    y0 = a[1] + a[5] * 400 * uy,
    f = () => new Promise((r) => requestAnimationFrame(r)),
    o = {
      frames: 0,
      holeFrames: 0,
      holeMean: 0,
      holeMax: 0,
      roughMean: 0,
      roughMax: 0,
      sky: 0,
    };

  // the pixels of the frame as drawn that are the sky's colour c within d
  function sky(c, d) {
    var gl = v.canvas,
      cv = document.createElement("canvas"),
      n = 0;

    v.stage.render();
    cv.width = gl.width;
    cv.height = gl.height;

    var x = cv.getContext("2d");

    x.drawImage(gl, 0, 0);

    var p = x.getImageData(0, 0, cv.width, cv.height).data;

    for (var i = 0; i < p.length; i += 4)
      if (
        Math.abs(p[i] - c[0]) <= d &&
        Math.abs(p[i + 1] - c[1]) <= d &&
        Math.abs(p[i + 2] - c[2]) <= d
      )
        n++;

    return n;
  }

  v.setCamera({ x: x0, y: y0, yaw: 45, tilt: 45, scale: a[2] });
  for (var i = 0; i < 3000 && v.progress() < 1; i++) await f();

  var start = performance.now();

  while (performance.now() - start < a[4] * 1000) {
    var s = (performance.now() - start) / 1000;

    v.setCamera({ x: x0 + ux * a[3] * s, y: y0 + uy * a[3] * s });
    await f();

    var hole = 1 - g.covered(),
      rough = 1 - g.progress();

    if (a[6]) o.sky = Math.max(o.sky, sky(a[6], a[7]));

    o.frames++;
    if (hole > 0) o.holeFrames++;
    o.holeMean += hole;
    o.holeMax = Math.max(o.holeMax, hole);
    o.roughMean += rough;
    o.roughMax = Math.max(o.roughMax, rough);
  }

  var stop = performance.now();

  for (i = 0; i < 6000 && v.progress() < 1; i++) await f();
  o.fill = performance.now() - stop;
  o.ms = Math.round((stop - start) / o.frames);
  o.holeMean /= o.frames;
  o.roughMean /= o.frames;

  return o;
}

try {
  await page.addInitScript(seeded(seed));
  await page.goto(base + "/?debug=off");
  await page.waitForFunction(
    "window.world3d && window.world3d.view && window.world3d.view.progress() >= 1",
    null,
    { timeout: 120000 },
  );
  await page.evaluate(probe);
  // the bounds were measured from the distance the view opened at then
  // (40 tiles; it opens at 2D's 45.25 px a tile since go3d 10d)
  await page.evaluate(
    "window.world3d.view.setCamera({ scale: " +
      H / (2 * Math.tan((20 * Math.PI) / 180) * 40) +
      " })",
  );
  await page.waitForFunction("window.world3d.view.progress() >= 1", null, {
    timeout: 120000,
  });

  var start = await page.evaluate("window.world3d.view.getCamera({})"),
    caps = await page.evaluate("window.world3d.view.caps()"),
    // the phases: a name, frames, the camera of frame i of n from c0
    phases = [
      // the start's zoom, 3 tiles a frame, out and back the same way
      [
        "pan near, out",
        240,
        "return { x: c0.x + 3 * (i + 1) * 0.8, y: c0.y - 3 * (i + 1) * 0.6 };",
      ],
      [
        "pan near, back",
        240,
        "return { x: c0.x - 3 * (i + 1) * 0.8, y: c0.y + 3 * (i + 1) * 0.6 };",
      ],
      // out to the furthest and in again, twice
      [
        "zoom out and in",
        120,
        "var t = (i + 1) / n * 4, u = t % 2 < 1 ? t % 1 : 1 - (t % 1 || (t % 2 ? 1 : 0)); " +
          "if (i === n - 1) u = 0; " +
          "return { scale: c0.scale * Math.pow(" +
          caps.scaleMin +
          " / c0.scale, u) };",
      ],
      // the furthest zoom, 12 tiles a frame, out and back
      [
        "pan far, out",
        160,
        "return { scale: " +
          caps.scaleMin +
          ", x: c0.x + 12 * (i + 1) * 0.8, y: c0.y - 12 * (i + 1) * 0.6 };",
      ],
      [
        "pan far, back",
        160,
        "return { x: c0.x - 12 * (i + 1) * 0.8, y: c0.y + 12 * (i + 1) * 0.6 };",
      ],
    ];

  for (var ph of process.argv.includes("--drags") ? [] : phases) {
    var res = await page.evaluate(
        function (a) {
          return window.__pan(a[0], a[1]);
        },
        [ph[1], ph[2]],
      ),
      s = summary(ph[0], res);

    print(s);
    out.push(s);
  }

  // the drags: a name, the zoom, tiles a second, whether no frame may
  // have a hole (else FAST_HOLE of the view, mean)
  var screen = W / caps.scaleMin,
    drags = [
      ["start zoom, 45 tiles a second", start.scale, 45, true],
      ["start zoom, 90 tiles a second", start.scale, 90, false],
      ["furthest zoom, a screen in 2 s", caps.scaleMin, screen / 2, true],
    ];

  dragged = [];

  for (var k = 0; k < drags.length; k++) {
    var d = await page.evaluate(drag, [
      start.x,
      start.y,
      drags[k][1],
      drags[k][2],
      4,
      k + 1,
      drags[k][1] === start.scale ? SKY : null,
      NEAR_SKY,
    ]);

    d.name = drags[k][0];
    d.strict = drags[k][3];
    dragged.push(d);
  }
} catch (e) {
  check("ran", false, e.stack || String(e));
}

if (dragged && dragged.length === 3) {
  console.log(
    "\n## drags by the wall clock, 4 s each over ground never seen\n" +
      "| drag | frames (ms each) | frames with a hole | hole in view, mean / worst | stand-in in view, mean / worst | ground all there after |\n" +
      "| --- | --- | --- | --- | --- | --- |",
  );
  dragged.forEach(function (d) {
    console.log(
      "| " +
        [
          d.name,
          d.frames + " (" + d.ms + ")",
          d.holeFrames,
          share(d.holeMean) + " / " + share(d.holeMax),
          share(d.roughMean) + " / " + share(d.roughMax),
          (d.fill / 1000).toFixed(1) + " s",
        ].join(" | ") +
        " |",
    );
  });
  console.log("");
  dragged.forEach(function (d) {
    if (/start zoom/.test(d.name))
      check(
        d.name + ": no pixel of sky through the ground",
        d.sky === 0,
        d.sky + " pixels in the worst frame",
      );
    check(
      d.name + ": " + (d.strict ? "no frame with a hole" : "holes in view"),
      d.strict ? d.holeFrames === 0 : d.holeMean <= FAST_HOLE,
      d.holeFrames +
        " of " +
        d.frames +
        " frames, mean " +
        share(d.holeMean) +
        ", worst " +
        share(d.holeMax),
    );
  });
}

if (out.length === 5) {
  console.log("");
  out.forEach(function (s) {
    var g = s.parts.groundAll;

    var stood = s.roughs > 0,
      ms = stood ? STAND_MS : GROUND_MS,
      worst = stood ? STAND_MS_WORST : GROUND_MS_WORST;

    check(
      s.name + ": the ground's part of a frame",
      g.p99 <= ms && g.max <= worst,
      "p99 " +
        g.p99.toFixed(1) +
        " ms, worst " +
        g.max.toFixed(1) +
        " ms (bounds " +
        ms +
        ", " +
        worst +
        ": " +
        s.roughs +
        " stand-ins put up)",
    );
    if (/pan/.test(s.name)) {
      check(
        s.name + ": no block of the ground worked out on the page's thread",
        s.worked === 0,
        String(s.worked),
      );
    }
    check(
      s.name + ": bytes held",
      s.bytes + s.held <= HELD,
      ((s.bytes + s.held) / 1e6).toFixed(1) + " MB",
    );
  });
  check(
    "pan near, back: chunks from the cache",
    out[1].hits > 0 && out[1].hits >= out[1].builds * 0.5,
    out[1].hits + " of " + out[1].builds,
  );
  check(
    "the furthest zoom: draw calls and triangles",
    out[3].calls <= FAR_CALLS && out[3].triangles <= FAR_TRIANGLES,
    out[3].calls + " calls, " + out[3].triangles + " triangles",
  );
}
check("no page errors", errors.length === 0, errors.join(" | "));
if (json)
  fs.writeFileSync(
    json,
    JSON.stringify({ phases: out, drags: dragged }, null, 1),
  );
console.log(
  failed ? failed + " failed" : "all passed",
  "(" + ((Date.now() - started) / 1000).toFixed(1) + " s)",
);
await browser.close();
await server.close();
process.exit(failed ? 1 : 0);
