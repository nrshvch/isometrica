/**
 * npm run test:pan3d - the big world's costs (go3d step 10): the game served
 * and driven in headless Chromium (software GL).
 *
 * At rest: the camera put at one stop after another, each till all of its
 * ground has come. What was meshed on the way, and what is held and drawn
 * there, is then the same on any machine, and held to what it was (REST_WAS).
 *
 * In motion: a long pan near and far, there and back, and a zoom out and in;
 * per frame what the main thread spent in each part of the view, chunks meshed,
 * put up as stand-ins, back from the kept, blocks of Terragen's ground handed in
 * by the worker: a table a phase. Most of that goes by who is faster, the
 * worker or the frames, and is told; held are hardly a hole, no block worked out on
 * the page's thread, the most chunks wanted, and the ground's work in
 * yards - the time of a piece of arithmetic that never changes, done beside it
 * every frame - so that a slow or a busy machine slows both (GROUND_YARDS).
 *
 * Then drags over ground never seen, so far on a frame however long it took:
 * whether any had a chunk in view with nothing to show (a hole), how much of
 * the view was a stand-in, and at the start's zoom, drawn whole, whether any
 * pixel was the sky's (a slit in the ground). All else is drawn at a fifth of
 * its pixels (DOTS): software GL's own work, and none of what is counted.
 *
 *   node tools/pan3d.mjs [--brief] [--drags] [--prod] [--seed=9]
 *                        [--slow=1] [--frame=0] [--late=0] [--json=<file>]
 *
 * --brief: shorter phases, what CI runs; --drags: no phases in motion;
 * --prod: against a production build; --json: the rows written out. --slow: the
 * page's processor so many times slower; --frame: every frame so many ms
 * longer; --late: a worker's answers so many ms later. A count is held only if
 * it is the same under all three: try a change of this file on them.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build, createServer, preview } from "vite";
import { takes, whole } from "isometrica/tools/args";
import { flag, launch, seeded } from "isometrica/tools/world/page";

var here = path.dirname(fileURLToPath(import.meta.url)),
  root = path.join(here, ".."),
  seed = Number(flag("seed", "9")),
  json = flag("json", ""),
  prod = process.argv.includes("--prod"),
  motion = !process.argv.includes("--drags"),
  brief = process.argv.includes("--brief"),
  // a machine made worse on purpose: its processor so many times slower, a
  // frame so many ms longer, a worker's answers so many late
  slow = Number(flag("slow", "1")),
  frameMs = Number(flag("frame", "0")),
  late = Number(flag("late", "0")),
  W = 1000,
  H = 625,
  failed = 0,
  started = Date.now();

takes(
  "--brief,--drags,--prod,--seed=,--json=,--slow=,--frame=,--late=".split(","),
);
whole("seed", seed, 0);
whole("slow", slow, 1);
whole("frame", frameMs, 0);
whole("late", late, 0);

// the pixels drawn, of one of the page's, each way
var DOTS = 0.2,
  // the most the ground may take of a frame on the page's thread, the mean of a
  // phase, the five phases' summed, in yards (measure): 5.7 to 7.3 in brief, 12
  // runs on a quiet machine, with slow frames, late workers or a slow processor;
  // 4.4 to 4.9 whole, longer phases with fewer heavy frames. Beside four other programs on four cores, in brief, 6.2 to 9.9, and over it
  // at first in two runs of three: so it is measured once more then, and the less
  // counts. Twice as dear came to 13.3 so. In ms (12 and 24 a frame once, 18 and
  // 32 with stand-ins) it went by whatever else the machine did:
  // docs/restructure/BASELINE.md, After phase 6
  GROUND_YARDS = brief ? 11 : 8,
  // seed 9's counts at rest (__rest), the same however fast the machine, its
  // frames and its workers are, summed over the stops: chunks meshed on the
  // way, chunks wanted, the ground's meshes and their triangles; and to a
  // hundredth, for cars go by in them, the triangles of all that is drawn (its
  // calls go by which kinds of car are about: told)
  AT_REST = ["builds", "wanted", "meshes", "faces", "triangles"],
  REST_WAS = [176, 385, 385, 1972330, 7334606],
  NEARLY = 0.01,
  // and the most chunks a frame wanted in each phase in motion. What is meshed,
  // put up as a stand-in, back from the kept or handed in on the way there goes
  // by who is faster, the worker or the frames: told, not held
  WANTED = { whole: [11, 10, 35, 40, 39], brief: [10, 9, 32, 40, 39] },
  // the frames of a drag, and how long each is taken to be, s: a frame is so
  // far on, not so long, or a slow machine would see one of them
  DRAG_FRAMES = 12,
  DRAG_STEP = 0.25,
  // the share of the view that may be a hole, the mean of the frames: a frame
  // puts up so many stand-ins and then as many as it has the time for
  // (view3d/ground stand), so on a processor four times slower one in a hundred
  // had a chunk with nothing yet; here, on a busy machine and with late
  // workers none
  HOLE = 0.02,
  // the sky's and the fog's colour (view3d SKY), and how near a pixel
  // must be to count as it, per channel: none in a drag at the start's
  // zoom, where the fog is out of sight - sky through the ground
  SKY = [0xae, 0xc8, 0xdc],
  NEAR_SKY = 6,
  // what the view may hold at rest, bytes: drawn and kept. In motion it is told:
  // a frame that lets go late held 96.1 MB
  HELD = 96e6,
  // what a frame may draw at the furthest zoom, whatever the seed
  FAR_CALLS = 700,
  FAR_TRIANGLES = 2.5e6;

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
  page = null,
  errors = [];

// in the page, before anything of it: its frames longer, its workers later
function worse(a) {
  var raf = window.requestAnimationFrame.bind(window),
    W = window.Worker;

  if (a[0] > 0)
    window.requestAnimationFrame = (f) => setTimeout(() => raf(f), a[0]);
  if (a[1] > 0)
    window.Worker = class extends W {
      set onmessage(f) {
        super.onmessage = (e) => setTimeout(f, a[1], e);
      }
    };
}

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

  // a yard: a piece of arithmetic over an array the size of a chunk's heights,
  // the same for ever
  var yard = new Float64Array(4096).map((_, i) => i % 97),
    sum = 0;

  function measure() {
    var t = now();

    for (var k = 0; k < 24; k++)
      for (var i = 1; i < yard.length; i++)
        sum += Math.sqrt(yard[i] * yard[i - 1] + k) * 0.5;
    if (sum < 0) throw new Error("no yard");

    return now() - t;
  }
  for (var warm = 0; warm < 50; warm++) measure();

  function frame() {
    return new Promise(function (resolve) {
      requestAnimationFrame(resolve);
    });
  }

  // what of the ground is in the scene: its meshes, and their triangles
  function ground() {
    var out = { meshes: 0, faces: 0 };

    v.ground.batch.group.traverse(function (o) {
      if (!o.isMesh) return;
      out.meshes++;
      out.faces += o.geometry.index.count / 3;
    });

    return out;
  }

  async function settled() {
    for (var k = 0; k < 3000 && v.progress() < 1; k++) await frame();

    return v.progress() >= 1;
  }

  /**
   * The camera put at each stop, and left there till all of it has come - so
   * that nothing goes by who is faster, the worker or the frames: what was
   * meshed on the way, and what is held and drawn there, summed.
   */
  window.__rest = async function (stops) {
    var o = {
        stops: stops.length,
        builds: 0,
        wanted: 0,
        meshes: 0,
        faces: 0,
        calls: 0,
        triangles: 0,
        bytes: 0,
        astray: 0,
        late: 0,
      },
      before;

    for (var i = 0; i < stops.length; i++) {
      v.setCamera(stops[i]);
      await frame();
      await settled();
      // (again: how high each chunk reaches is known only now - Ground#want)
      v.setCamera({ x: stops[i].x });
      await frame();
      if (!(await settled())) o.late++;
      await frame();

      var c = counts(),
        g = ground();

      // (the first stop is where it starts from)
      if (i > 0) o.builds += c.builds - before.builds;
      before = c;
      o.wanted += c.wanted;
      o.meshes += g.meshes;
      o.faces += g.faces;
      o.calls += c.calls;
      o.triangles += c.triangles;
      o.bytes = Math.max(o.bytes, c.bytes + c.held);
      if (c.meshed !== c.wanted) o.astray++;
    }

    return o;
  };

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
        row = {
          parts: Object.assign({}, PARTS),
          yard: measure(),
          coming: v.progress() < 1,
          hole: 1 - v.ground.covered(),
        };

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
  s.yard = rows.reduce((x, r) => x + r.yard, 0) / rows.length;
  s.yards = s.parts.groundAll.mean / s.yard;
  s.coming = rows.filter((r) => r.coming).length;
  s.holes = rows.filter((r) => r.hole > 0).length;
  s.hole = rows.reduce((x, r) => x + r.hole, 0) / rows.length;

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
      s.coming +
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
  console.log(
    "the ground's " +
      s.yards.toFixed(2) +
      " yards a frame (a yard " +
      s.yard.toFixed(2) +
      " ms)",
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
  again = null,
  rested = null,
  dragged = null;

/**
 * The stops of the part at rest, off the way of the rest of it: along the
 * start's zoom, out to the furthest and back in by steps, along the furthest.
 */
function restStops(c, scaleMin) {
  var at = { x: c.x - 600, y: c.y - 200 },
    out = [];

  function stop(dx, dy, u) {
    at = { x: at.x + dx, y: at.y + dy };
    out.push({ x: at.x, y: at.y, scale: c.scale * (scaleMin / c.scale) ** u });
  }

  for (var i = 0; i < 5; i++) stop(-36, 27, 0);
  [0.5, 1, 0.5, 0, 0.5, 1].forEach((u) => stop(0, 0, u));
  for (i = 0; i < 4; i++) stop(-60, 45, 1);
  for (i = 0; i < 2; i++) stop(120, -90, 1);

  return out;
}

// the ground's part of a frame, the phases' means together
function yardsOf(all) {
  return all.reduce((sum, s) => sum + s.yards, 0);
}

function share(x) {
  return +(x * 100).toFixed(1) + "%";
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

  for (var n = 1; n <= a[4]; n++) {
    var s = n * a[8];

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

// a page of its own on the game, a new player's; its view's parts timed, the
// camera where the parts in motion start from, all of its ground there
async function fresh() {
  if (page !== null) await page.context().close();

  var context = await browser.newContext({
    viewport: { width: W, height: H },
    deviceScaleFactor: DOTS,
  });

  page = await context.newPage();
  page.on("pageerror", function (e) {
    errors.push(e.message);
  });
  await page.addInitScript(seeded(seed));
  await page.addInitScript(worse, [frameMs, late]);
  if (slow > 1)
    await (
      await context.newCDPSession(page)
    ).send("Emulation.setCPUThrottlingRate", { rate: slow });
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
}

try {
  await fresh();

  var start = await page.evaluate("window.world3d.view.getCamera({})"),
    caps = await page.evaluate("window.world3d.view.caps()"),
    // the phases: a name, frames, the camera of frame i of n from c0
    phases = [
      // the start's zoom, 3 tiles a frame, out and back the same way
      [
        "pan near, out",
        brief ? 32 : 240,
        "return { x: c0.x + 3 * (i + 1) * 0.8, y: c0.y - 3 * (i + 1) * 0.6 };",
      ],
      [
        "pan near, back",
        brief ? 32 : 240,
        "return { x: c0.x - 3 * (i + 1) * 0.8, y: c0.y + 3 * (i + 1) * 0.6 };",
      ],
      // out to the furthest and in again, twice
      [
        "zoom out and in",
        brief ? 40 : 120,
        "var t = (i + 1) / n * 4, u = t % 2 < 1 ? t % 1 : 1 - (t % 1 || (t % 2 ? 1 : 0)); " +
          "if (i === n - 1) u = 0; " +
          "return { scale: c0.scale * Math.pow(" +
          caps.scaleMin +
          " / c0.scale, u) };",
      ],
      // the furthest zoom, 12 tiles a frame, out and back
      [
        "pan far, out",
        brief ? 32 : 160,
        "return { scale: " +
          caps.scaleMin +
          ", x: c0.x + 12 * (i + 1) * 0.8, y: c0.y - 12 * (i + 1) * 0.6 };",
      ],
      [
        "pan far, back",
        brief ? 32 : 160,
        "return { x: c0.x - 12 * (i + 1) * 0.8, y: c0.y + 12 * (i + 1) * 0.6 };",
      ],
    ];

  var stops = restStops(start, caps.scaleMin);

  rested = await page.evaluate((stops) => window.__rest(stops), stops);
  console.log(
    "\n## at rest - " +
      rested.stops +
      " stops, each till all of it had come; in all: " +
      AT_REST.concat("calls")
        .map((k) => k + " " + rested[k])
        .join(", "),
  );
  // the phases in motion, from the start, all of its ground there
  var go = async function () {
    var all = [];

    await page.evaluate((c) => window.__rest([c]), start);
    for (var ph of phases) {
      var res = await page.evaluate(
          (a) => window.__pan(a[0], a[1]),
          [ph[1], ph[2]],
        ),
        s = summary(ph[0], res);

      print(s);
      all.push(s);
    }

    return all;
  };

  if (motion) {
    out = await go();
    // (what else the machine does falls on one frame or another; work that is
    // dearer is dearer again, all of it done again from the start)
    if (yardsOf(out) > GROUND_YARDS) {
      console.log("\nthe ground's part over its bound: once more");
      await fresh();
      await page.evaluate((stops) => window.__rest(stops), stops);
      again = await go();
    }
  }

  // the drags: a name, the zoom, tiles a second (90 at the start's zoom is
  // a screen in half a second)
  var screen = W / caps.scaleMin,
    drags = [
      ["start zoom, 45 tiles a second", start.scale, 45],
      ["start zoom, 90 tiles a second", start.scale, 90],
      ["furthest zoom, a screen in 2 s", caps.scaleMin, screen / 2],
    ];

  if (brief) drags.shift();
  dragged = [];
  // (the start's zoom looked at to the pixel, the furthest not)
  function dots(ratio) {
    return page.evaluate(
      "window.world3d.view.stage.renderer.setPixelRatio(" + ratio + ")",
    );
  }

  for (var k = 0; k < drags.length; k++) {
    await dots(drags[k][1] === start.scale ? 1 : DOTS);

    var d = await page.evaluate(drag, [
      start.x,
      start.y,
      drags[k][1],
      drags[k][2],
      DRAG_FRAMES,
      k + 1,
      drags[k][1] === start.scale ? SKY : null,
      NEAR_SKY,
      DRAG_STEP,
    ]);

    d.name = drags[k][0];
    dragged.push(d);
  }
} catch (e) {
  check("ran", false, e.stack || String(e));
}

if (dragged && dragged.length > 0) {
  console.log(
    "\n## drags, " +
      DRAG_FRAMES +
      " frames each, " +
      DRAG_STEP +
      " s on a frame, over ground never seen\n" +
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
      d.name + ": holes in view",
      d.holeMean <= HOLE && d.frames === DRAG_FRAMES,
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

if (rested !== null) {
  check(
    "at rest: every stop's ground there, and none that is not wanted",
    rested.late === 0 && rested.astray === 0,
    rested.late + " never there, " + rested.astray + " with more or less",
  );
  check(
    "at rest: bytes held",
    rested.bytes <= HELD,
    (rested.bytes / 1e6).toFixed(1) + " MB",
  );
  if (seed === 9)
    AT_REST.forEach(function (name, k) {
      var was = REST_WAS[k],
        by = k < 4 ? 0 : was * NEARLY;

      check(
        "at rest: " + name,
        Math.abs(rested[name] - was) <= by,
        rested[name] + ", was " + was,
      );
    });
}

if (out.length === 5) {
  console.log("");
  out.forEach(function (s, k) {
    if (/pan/.test(s.name)) {
      check(
        s.name + ": no block of the ground worked out on the page's thread",
        s.worked === 0,
        String(s.worked),
      );
    }
    check(
      s.name + ": holes in view",
      s.hole <= HOLE,
      s.holes + " of " + s.frames + " frames, mean " + share(s.hole),
    );
    if (seed === 9)
      check(
        s.name + ": the chunks wanted at most",
        s.wanted === WANTED[brief ? "brief" : "whole"][k],
        s.wanted + ", was " + WANTED[brief ? "brief" : "whole"][k],
      );
  });
  var yards = again ? Math.min(yardsOf(out), yardsOf(again)) : yardsOf(out);

  check(
    "the ground's part of a frame, the five phases' together",
    yards <= GROUND_YARDS,
    yards.toFixed(2) +
      " yards (at most " +
      GROUND_YARDS +
      ")" +
      (again ? ", the less of two" : ""),
  );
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
    JSON.stringify({ rest: rested, phases: out, drags: dragged }, null, 1),
  );
console.log(
  failed ? failed + " failed" : "all passed",
  "(" + ((Date.now() - started) / 1000).toFixed(1) + " s)",
);
await browser.close();
await server.close();
process.exit(failed ? 1 : 0);
