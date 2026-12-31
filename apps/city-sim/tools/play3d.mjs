/**
 * npm run test:play3d - go3d VERIFY L6 scenarios 1-3 at the plain address
 * (4-6, 8 and the L4 counts: play3d/tools.mjs; --tools runs those alone):
 * the game served (Vite, development; --prod: built and served as it is
 * deployed) and driven in headless Chromium (software
 * GL) through its own canvas - a new player's town started (Math.random
 * seeded), the ground streamed as the camera pans across chunks, a full
 * turn, the zoom and the tilt through their caps by mouse and by touch, a
 * click picking its tile, the world's clock going on; the fog closing the
 * view at the lowest tilt on the highest ground near the start; one golden
 * of the town (play3d/goldens/play3d-ground.png, --update writes
 * it). See apps/city-sim/.claude/skills/ui/SKILL.md (The view).
 *
 * The game is served once and played by several processes of this file at
 * a time (a browser each: --base=<address>), a part each (play3d/parts.mjs):
 * the first seed in its parts, the other seeds whole - software GL takes a
 * core a page. --part=<a,b>: those parts alone; CI's jobs take so many each.
 *
 * CI's runner draws a frame or two a second: a check waits for what it
 * asks about, or moves the page's clock on itself; none sleeps a while and
 * looks. --slow=<n> plays it with the processor n times slower.
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { availableParallelism } from "node:os";
import { build, createServer, preview } from "vite";
import { oneOf, refuse, takes, whole } from "isometrica/tools/args";
import { flag, launch, seeded } from "isometrica/tools/world/page";
import { compare } from "isometrica/tools/go3d/compare";
import { PARTS, SEEDS, plan } from "./play3d/parts.mjs";
import { farms, tools } from "./play3d/tools.mjs";
import { handed } from "./play3d/handed.mjs";
import { cliffs } from "./play3d/walls.mjs";
import { overlays } from "./play3d/overlays.mjs";
import { nature } from "./play3d/nature.mjs";
import { floors } from "./play3d/floors.mjs";
import { shaping } from "./play3d/shaping.mjs";

var here = path.dirname(fileURLToPath(import.meta.url)),
  root = path.join(here, ".."),
  GOLDEN = path.join(here, "play3d/goldens/play3d-ground.png"),
  // git-ignored
  OUT = path.join(here, "play3d/out"),
  update = process.argv.includes("--update"),
  W = 640,
  H = 400,
  // WebGL's and the driver's refusals in the console, whatever their level
  GL_REFUSAL = /GL_INVALID_|GL_OUT_OF_MEMORY|WebGL: |GL ERROR|CONTEXT_LOST/,
  // what the view opened at before it opened at 2D's size: 40 tiles off
  OPENED = H / (2 * Math.tan((20 * Math.PI) / 180) * 40),
  // the sky and the fog (isometrica-view view3d SKY), and how near a pixel must
  // be to it to be fog, per channel
  SKY = [0xae, 0xc8, 0xdc],
  NEAR_SKY = 6,
  // 2D's grass lit at ten in the morning on flat ground (its lighting:
  // albedo * (ambient + sun * up)) and in a shadow (albedo * ambient), and
  // a chunk of ground's mesh at most
  // (before 09d: 10,600 vertices, 314,000 bytes)
  GRASS_LIT = [53, 102, 34],
  GRASS_SHADE = [21, 43, 17],
  CHUNK_VERTICES = 4000,
  CHUNK_BYTES = 130000,
  // the starts played (Math.random's seed, a town each): the first in
  // full, with the golden; the rest the per-seed part - the town, the fog,
  // a road and a car on it, the counts (--seeds=a,b,c: others)
  GOLDEN_SEED = SEEDS[0],
  // how long the world's clock is given to move on, ms
  CLOCK_MS = 30000,
  // how long the game is given to open, ms: a hang's guard, no measure (a
  // busy runner takes minutes). What it does to open is bounded instead
  // (opens): the chunks in sight meshed once each (a spare or two: the
  // town may change under one), so many chunks, blocks of ground and
  // answers of the worker's at the most - the same however slow the
  // machine: 3 to 4, 7 to 13, 3 to 9 on seeds 9, 1, 14 at 1 to 8 times
  // slower. Frames are not: fewer go by the slower it is (37 to 24)
  OPEN_MS = 300000,
  OPENS = { again: 2, wanted: 8, blocks: 24, answers: 18 },
  // --slow=<n>: the page's processor n times slower, as a busy runner's
  slow = Number(flag("slow", "1")),
  // these by a name of their own
  ALONE = [
    ["--tools", "tools,farms"],
    ["--nature", "nature"],
    ["--floors", "floors"],
    ["--shaping", "shaping,foot"],
    ["--overlays", "tools"],
  ],
  seeds = flag("seeds", SEEDS.join()).split(",").map(Number),
  seed = seeds[0],
  full = true,
  failed = 0,
  // open flat grass near the start (ground), for the switches' checks
  flatGrass = null,
  started = Date.now(),
  last = started;

// a check's line: its seed, and the seconds since the one before
function check(name, ok, detail) {
  var now = Date.now(),
    took = ((now - last) / 1000).toFixed(1);

  last = now;
  console.log(
    (ok ? "ok   " : "FAIL ") +
      "[" +
      seed +
      " +" +
      took +
      "s] " +
      name +
      (detail ? "  " + detail : ""),
  );
  if (!ok) failed++;
}

takes(
  "prod,update,brief,tools,nature,overlays,floors,shaping,seeds=,slow=,jobs=,part=,base="
    .split(",")
    .map((name) => "--" + name),
);
// (a start of no number would be seed 0's)
if (!/^\d+(,\d+)*$/.test(flag("seeds", "9")) || !(slow >= 1))
  refuse("--seeds=9,1,14 and --slow=4 are numbers");
whole("jobs", Number(flag("jobs", "1")), 1);

var prod = process.argv.includes("--prod"),
  // a player of a game served by another process, and which part it plays
  served = flag("base", ""),
  parts = flag("part", ALONE.find(([f]) => process.argv.includes(f))?.[1] || "")
    .split(",")
    .filter(Boolean),
  part = parts[0],
  config = {
    root: root,
    configFile: path.join(root, "vite.config.js"),
    logLevel: "error",
  },
  server;

parts.forEach((q) => oneOf("part", q, PARTS.concat("all")));

if (served) server = null;
else if (prod) {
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

var base = served || server.resolvedUrls.local[0].replace(/\/$/, "");

if (!served) {
  var bad = await players();

  console.log(
    bad ? bad + " of the parts failed" : "all parts passed",
    "(" + ((Date.now() - started) / 1000).toFixed(1) + " s)",
  );
  await server.close();
  process.exit(bad ? 1 : 0);
}

var browser = await launch(["--hide-scrollbars"]),
  page,
  errors = [],
  // the saves server (/api) is not there under Vite's dev server: a city
  // reopened asks it and is told 404 - not the game's error
  api404 = 0;

for (seed of seeds) {
  full = seed === seeds[0] && !process.argv.includes("--brief");

  // a context of its own: a new player, nothing saved
  var context = await browser.newContext({
    viewport: { width: W, height: H },
    deviceScaleFactor: 1,
    hasTouch: true,
  });

  page = await context.newPage();
  // a click waits for a few frames, and a frame may be seconds
  page.setDefaultTimeout(120000);
  if (slow > 1) {
    var throttle = await context.newCDPSession(page);

    await throttle.send("Emulation.setCPUThrottlingRate", { rate: slow });
  }
  page.on("response", function (r) {
    if (r.status() === 404 && new URL(r.url()).pathname.startsWith("/api/"))
      api404++;
  });
  page.on("pageerror", function (e) {
    errors.push(e.message);
  });
  page.on("console", function (m) {
    // an error - and what the graphics driver refuses, which comes as a
    // warning (a draw refused is a blank picture, not a thrown error)
    if (m.type() === "error" || GL_REFUSAL.test(m.text()))
      errors.push(m.text());
  });

  try {
    await page.addInitScript(seeded(seed));
    await page.addInitScript(watchOpening);
    await page.goto(base + "/?debug=off");
    await opens("the start");
    await page.evaluate(helpers);

    // it opens with a tile 2D's size on screen whatever the window (go3d
    // 10d): 45.25 px its edge face on, 2D's frame at zoom 1
    var opened = (await page.evaluate("window.__p.cam()")).scale;

    check(
      "10d. it opens with a tile 45.25 px on screen, 2D's",
      Math.abs(opened - 45.2548) < 0.05,
      opened.toFixed(2) + " px a tile in a window " + W + " by " + H,
    );
    // the checks that start from the opening view were written at the
    // distance it opened at then (40 tiles: OPENED px a tile here)
    await page.evaluate("window.__p.set({ scale: " + OPENED + " })");
    // the plants, the stones and the bears (go3d step 12)
    if (part === "nature") {
      await nature({ page, check, settle, full });
      await context.close();
      continue;
    }
    // the farms across the switches of their level (step 11)
    if (part === "farms") {
      await farms({ page, check, settle });
      await context.close();
      continue;
    }
    // the floors under the ground (step 15): the golden seed's; --floors alone
    if (part === "floors") {
      await floors({ page, check, out: OUT, opens, helpers });
      await context.close();
      continue;
    }
    // the ground tool (step 16): the golden seed's; --shaping alone
    if (part === "shaping" || part === "foot") {
      await shaping({ page, check, out: OUT, foot: part === "foot" });
      await context.close();
      continue;
    }
    // which way round the world is shown, at the opening view (go3d 10e)
    if (part !== "tools") await handed({ page, check });
    if (part !== "tools") await run();
    if (part === "all") await nature({ page, check, settle, full });
    // the overlays as 2D drew them (go3d 10d), the first seed's: after the
    // tools' scenarios in the town, before it is saved and reloaded
    // (--overlays: alone)
    var over = () => overlays({ page, check, settle, drag });

    if (part !== "play" && process.argv.includes("--overlays")) await over();
    else if (part !== "play")
      await tools({
        page,
        check,
        base,
        settle,
        drag,
        helpers,
        full,
        farms: part === "all",
        overlays: over,
        opens,
      });
  } catch (e) {
    check("ran", false, e.stack || String(e));
  }
  await context.close();
}

errors = errors.filter(function (e) {
  return !(/status of 404/.test(e) && api404-- > 0);
});
check("no console errors", errors.length === 0, errors.join(" | "));
console.log(
  failed ? failed + " failed" : "all passed",
  "(" + ((Date.now() - started) / 1000).toFixed(1) + " s)",
);
await browser.close();
process.exit(failed ? 1 : 0);

// The seeds played by processes of this file, as many at a time as there
// are cores: what each printed, in order, once it ended; how many failed.
async function players() {
  var jobs = plan({
    seeds: seeds,
    brief: process.argv.includes("--brief"),
    parts: parts,
  }).map((j) =>
    ["--base=" + base, "--seeds=" + j.seed, "--part=" + j.part]
      .concat(j.full ? [] : ["--brief"])
      .concat(update ? ["--update"] : [])
      .concat(process.argv.includes("--overlays") ? ["--overlays"] : [])
      .concat(slow > 1 ? ["--slow=" + slow] : []),
  );

  var playing = new Set(),
    next = 0,
    bad = 0,
    shown = 0,
    out = jobs.map(() => null);

  function one() {
    if (next >= jobs.length) return Promise.resolve();

    var i = next++;

    return new Promise(function (resolve) {
      var child = spawn(
          process.execPath,
          [fileURLToPath(import.meta.url)].concat(jobs[i]),
          { stdio: ["ignore", "pipe", "pipe"] },
        ),
        text = "";

      playing.add(child);
      child.stdout.on("data", (d) => (text += d));
      child.stderr.on("data", (d) => (text += d));
      child.on("close", function (code) {
        playing.delete(child);
        out[i] = text;
        if (code !== 0) bad++;
        // in the seeds' order, as far as they have ended
        while (shown < out.length && out[shown] !== null)
          process.stdout.write(out[shown++]);
        resolve(one());
      });
    });
  }

  // stopped (a run cancelled), those it started stop at once, and with each
  // its browser, which ends as its pipe does
  for (var signal of ["SIGINT", "SIGTERM"])
    process.once(signal, function () {
      playing.forEach((child) => child.kill("SIGKILL"));
      process.exit(1);
    });

  // software GL takes a core a page and the server and the browsers' own
  // processes the rest: half the cores' worth of parts at a time, so a
  // runner of 2-4 cores is not starved (--jobs=<n>: another number)
  await Promise.all(
    Array.from(
      {
        length: Math.max(
          1,
          Number(flag("jobs", "0")) || Math.floor(availableParallelism() / 2),
        ),
      },
      one,
    ),
  );
  return bad;
}

// In a page from its start: what it had done when its view was first
// whole, into window.__opened
function watchOpening() {
  function look() {
    var v = window.world3d && window.world3d.view;

    if (!v || v.progress() < 1) return requestAnimationFrame(look);

    var s = v.stats(),
      far = v.ground.remote;

    window.__opened = {
      ms: Math.round(performance.now()),
      wanted: s.wanted,
      builds: s.builds,
      blocks: far === null ? 0 : far.blocksIn,
      answers: far === null ? 0 : far.answers,
      frames: far === null ? 0 : far.frame,
    };
  }
  requestAnimationFrame(look);
}

// the page just gone to is open: what it took
async function opens(what) {
  await page.waitForFunction("window.__opened", null, { timeout: OPEN_MS });

  var o = await page.evaluate("window.__opened");

  check(
    "opens (" +
      what +
      ") with no more work than it takes: its chunks meshed once, blocks and answers of the worker's within bounds",
    o.wanted > 0 &&
      o.wanted <= OPENS.wanted &&
      o.builds <= o.wanted + OPENS.again &&
      o.blocks <= OPENS.blocks &&
      o.answers <= OPENS.answers,
    "after " + (o.ms / 1000).toFixed(1) + " s, " + JSON.stringify(o),
  );
}

// window.__p: what the scenarios ask of the page
function helpers() {
  var v = window.world3d.view;

  function frames(n) {
    return new Promise(function (resolve) {
      function next() {
        if (n-- <= 0) resolve();
        else requestAnimationFrame(next);
      }
      next();
    });
  }

  window.__p = {
    frames: frames,
    cam: function () {
      return v.getCamera({});
    },
    caps: function () {
      return v.caps();
    },
    set: function (c) {
      v.setCamera(c);
    },
    // where the first animal of a farm's stands, into out (view3d/animals
    // `at`); false if there is none. A wild one (view/herds KINDS 4 and 5)
    // has no farm
    farmAnimal: function (out) {
      var a = v.animals;

      for (var i = 0; i < a.herds.count(); i++)
        if (a.at(i, out)[3] < 4) return true;
      return false;
    },
    // how many of the farms' animals are in the pens drawn
    farmsDrawn: function () {
      var a = v.animals,
        c = a.herds.animals.cols,
        n = 0;

      for (var i = 0; i < a.herds.count(); i++) {
        var s = a.herds.animals.live[i];

        if (c.kind[s] < 4 && a.shown[c.pen[s]]) n++;
      }
      return n;
    },
    // the view's frames going by (its chunks read, its clocks run), none
    // drawn, till the function it gives is called: a picture no one looks
    // at is most of a frame's time in software GL
    undrawn: function () {
      var stage = v.stage,
        render = stage.render;

      stage.render = function () {};

      return function () {
        stage.render = render;
        v.dirty = true;
      };
    },
    // every chunk in sight meshed, a frame drawn after - none for who
    // draws its own (undrawn)
    settle: async function (undrawn) {
      var draw = window.__p.undrawn();

      try {
        for (var i = 0; i < 900 && v.progress() < 1; i++) await frames(1);
        // and the relief's shadow for it shown (view3d shade.js)
        for (i = 0; i < 300 && !v.shade.idle(); i++) await frames(1);
        if (undrawn) await frames(2);
      } finally {
        draw();
      }
      if (!undrawn) await frames(2);
      return v.progress();
    },
    meshed: function () {
      return Array.from(v.ground.meshed.subarray(0, v.ground.meshedCount));
    },
    stats: function () {
      return v.stats();
    },
    // the canvas as drawn now: a PNG and its top and bottom rows' pixels
    grab: function () {
      var gl = v.canvas,
        c = document.createElement("canvas");

      v.stage.render();
      c.width = gl.width;
      c.height = gl.height;
      var g = c.getContext("2d");

      g.drawImage(gl, 0, 0);

      return {
        png: c.toDataURL("image/png"),
        top: Array.from(g.getImageData(0, 0, c.width, 1).data),
        bottom: Array.from(g.getImageData(0, c.height - 1, c.width, 1).data),
      };
    },
    // the highest ground within r tiles of x, y (tile middles, every 2)
    highest: function (x, y, r) {
      var t = window.world3d.core.terrain,
        c = [0, 0, 0, 0],
        best = [x, y, -1e9];

      for (var j = -r; j <= r; j += 2)
        for (var i = -r; i <= r; i += 2) {
          var tx = Math.floor(x + i),
            ty = Math.floor(y + j);

          t.tileCorners((ty << 16) ^ tx, c);
          var h = (c[0] + c[1] + c[2] + c[3]) / 4;

          if (h > best[2]) best = [tx + 0.5, ty + 0.5, h];
        }

      return best;
    },
    tile: function (x, y) {
      return (Math.floor(y) << 16) ^ Math.floor(x);
    },
    // the ground's meshes where chunks meet: every top vertex on a chunk's
    // edge by its place in the world, and how far apart the normals of two
    // chunks' vertices at one place are at most
    seams: function () {
      var at = new Map(),
        pairs = 0,
        worst = 0,
        vertices = 0,
        bytes = 0,
        chunks = 0;

      v.ground.batch.meshes.forEach(function (m) {
        var g = m.geometry,
          p = g.attributes.position,
          n = g.attributes.normal;

        chunks++;
        vertices += p.count;
        for (var name in g.attributes)
          bytes += g.attributes[name].array.byteLength;
        if (g.index) bytes += g.index.array.byteLength;
        for (var i = 0; i < p.count; i++) {
          var x = p.getX(i),
            z = p.getZ(i);

          if (n.getY(i) <= 0.001 || (x % 48 !== 0 && z % 48 !== 0)) continue;

          var key =
              x + m.position.x + "," + p.getY(i) + "," + (z + m.position.z),
            mine = [n.getX(i), n.getY(i), n.getZ(i)],
            other = at.get(key);

          if (other === undefined) at.set(key, mine);
          else {
            pairs++;
            worst = Math.max(
              worst,
              Math.abs(mine[0] - other[0]),
              Math.abs(mine[1] - other[1]),
              Math.abs(mine[2] - other[2]),
            );
          }
        }
      });

      return {
        pairs: pairs,
        worst: worst,
        chunks: chunks,
        vertices: Math.round(vertices / chunks),
        bytes: Math.round(bytes / chunks),
      };
    },
    // open flat grass near x, y: the corner of a block of w by d tiles all
    // at one height, nothing built nor growing on them
    open: function (x, y, w, d) {
      var core = window.world3d.core,
        c = [0, 0, 0, 0];

      function clear(tx, ty, h) {
        var t = (ty << 16) ^ tx;

        core.terrain.tileCorners(t, c);

        return (
          c[0] === h &&
          c[1] === h &&
          c[2] === h &&
          c[3] === h &&
          core.buildingService.get(t) === null &&
          core.envService.getTree(t) === null
        );
      }

      for (var r = 0; r < 200; r++)
        for (var j = -r; j <= r; j++)
          for (var i = -r; i <= r; i += Math.abs(j) === r ? 1 : 2 * r || 1) {
            var x0 = Math.floor(x) + i,
              y0 = Math.floor(y) + j,
              ok = true;

            core.terrain.tileCorners((y0 << 16) ^ x0, c);

            var h = c[0];

            if (h < 2) continue;
            for (var b = 0; ok && b < d; b++)
              for (var a = 0; ok && a < w; a++) ok = clear(x0 + a, y0 + b, h);
            if (ok) return [x0, y0, h];
          }

      return null;
    },
    // the ground alone, no clouds, drawn now - by the sun and the sky, or
    // (sun false) the sky alone, as in a shadow: the mean colour round
    // each tile middle of `at` ([x, y, h] each), and of the darkest line
    // of pixels along the tiles' edge between each and the next
    probe: function (at, sun, cloud) {
      var gl = v.canvas,
        c = document.createElement("canvas"),
        hidden = [v.buildings.group, v.trees.group, v.vehicles.group],
        cover = v.sky.uniforms.skyCloud.value[0];

      hidden.forEach(function (g) {
        g.visible = false;
      });
      // (cloud: the sky all cloud instead, 1)
      v.sky.uniforms.skyCloud.value[0] = cloud || 0;
      v.sun.visible = sun !== false;
      v.stage.render();
      c.width = gl.width;
      c.height = gl.height;

      var g = c.getContext("2d"),
        k = gl.width / gl.clientWidth;

      g.drawImage(gl, 0, 0);
      v.sun.visible = true;
      v.sky.uniforms.skyCloud.value[0] = cover;
      hidden.forEach(function (g) {
        g.visible = true;
      });

      var data = g.getImageData(0, 0, c.width, c.height).data,
        acc = [0, 0, 0, 0];

      function add(x, y) {
        var i = (Math.round(y * k) * c.width + Math.round(x * k)) * 4;

        acc[0] += data[i];
        acc[1] += data[i + 1];
        acc[2] += data[i + 2];
        acc[3]++;
      }

      function mean() {
        var m = [acc[0] / acc[3], acc[1] / acc[3], acc[2] / acc[3]];

        acc = [0, 0, 0, 0];

        return m.map(function (x) {
          return +x.toFixed(1);
        });
      }

      var out = { middles: [], lines: [], north: v.sky.north },
        px = at.map(function (a) {
          return window.__p.screen(a[0], a[1], a[2]);
        });

      for (var i = 0; i < at.length; i++) {
        var s = px[i],
          o = px[i + 1] || px[i - 1],
          tile = Math.hypot(o[0] - s[0], o[1] - s[1]),
          r = Math.floor(0.3 * tile),
          a,
          b;

        for (b = -r; b <= r; b++)
          for (a = -r; a <= r; a++) add(s[0] + a, s[1] + b);
        out.middles.push(mean());
        if (i + 1 === at.length) continue;

        // the edge: halfway, a line across the way from one to the other
        var dx = (o[0] - s[0]) / tile,
          dy = (o[1] - s[1]) / tile,
          dark = null;

        for (var q = -1.5; q <= 1.5; q += 0.5) {
          for (b = -tile; b <= tile; b++)
            add(
              s[0] + dx * (tile / 2 + q) - dy * b,
              s[1] + dy * (tile / 2 + q) + dx * b,
            );

          var m = mean();

          if (dark === null || m[0] + m[1] + m[2] < dark[0] + dark[1] + dark[2])
            dark = m;
        }
        out.lines.push(dark);
      }

      return out;
    },
    // the grid's line between the tiles `a` and `b` ([x, y, h] middles,
    // side by side): the ground alone drawn with the grid as it is and
    // with it off, a pixel at a time from one middle to the other - how
    // wide the line is, pixels (what it covers of each pixel, summed, over
    // GRID_COVER: view/grid.js), and the most it covers of one
    gridLine: function (a, b) {
      var gl = v.canvas,
        c = document.createElement("canvas"),
        hidden = [v.buildings.group, v.trees.group, v.vehicles.group],
        cover = v.sky.uniforms.skyCloud.value[0],
        was = v.grid.value,
        g = c.getContext("2d", { willReadFrequently: true }),
        k = gl.width / gl.clientWidth,
        s0 = window.__p.screen(a[0], a[1], a[2]),
        s1 = window.__p.screen(b[0], b[1], b[2]),
        n = Math.round(Math.hypot(s1[0] - s0[0], s1[1] - s0[1])),
        rows = [];

      hidden.forEach(function (o) {
        o.visible = false;
      });
      v.sky.uniforms.skyCloud.value[0] = 0;
      c.width = gl.width;
      c.height = gl.height;
      [was, 0].forEach(function (on) {
        v.grid.value = on;
        v.stage.render();
        g.drawImage(gl, 0, 0);

        var data = g.getImageData(0, 0, c.width, c.height).data,
          row = [];

        for (var i = 0; i <= n; i++) {
          var x = Math.round((s0[0] + ((s1[0] - s0[0]) * i) / n) * k),
            y = Math.round((s0[1] + ((s1[1] - s0[1]) * i) / n) * k);

          // green: the grass's strongest
          row.push(data[(y * c.width + x) * 4 + 1]);
        }
        rows.push(row);
      });
      v.grid.value = was;
      v.sky.uniforms.skyCloud.value[0] = cover;
      hidden.forEach(function (o) {
        o.visible = true;
      });
      v.stage.render();

      var sum = 0,
        most = 0;

      // the line's colour (view/grid.js GRID_COLOUR), green, 0..255
      for (var q = 0; q <= n; q++) {
        var covered = Math.max(
          0,
          (rows[1][q] - rows[0][q]) / (rows[1][q] - 0.06 * 255),
        );

        sum += covered;
        most = Math.max(most, covered);
      }

      return {
        on: was,
        tile: n,
        width: +(sum / 0.5).toFixed(2),
        most: +most.toFixed(2),
      };
    },
    // the wood with the most trees round x, y (looked for r tiles out,
    // every 24): its middle, [x, y]
    wood: function (x, y, r) {
      var core = window.world3d.core,
        best = null,
        most = -1;

      for (var j = -r; j <= r; j += 24)
        for (var i = -r; i <= r; i += 24) {
          var n = 0;

          for (var b = -60; b < 60; b += 4)
            for (var a = -60; a < 60; a += 4)
              if (
                core.envService.getTree(
                  ((Math.floor(y) + j + b) << 16) ^ (Math.floor(x) + i + a),
                ) !== null
              )
                n++;
          if (n > most) {
            most = n;
            best = [Math.floor(x) + i, Math.floor(y) + j];
          }
        }

      return best;
    },
    // how much the sun's cast shadows darken the picture drawn now, from
    // straight above x, y: by rings of ground `rings` ([from, to] tiles
    // off the middle, a square's) the share of the light they take
    // (1 - with them / without), and the share of the tiles with a tree
    // (cloud: the sky all cloud meanwhile, 1)
    shadowed: function (x, y, rings, cloud) {
      var core = window.world3d.core,
        gl = v.canvas,
        c = document.createElement("canvas"),
        g = c.getContext("2d", { willReadFrequently: true }),
        k = gl.width / gl.clientWidth,
        o = [0, 0, 0],
        corners = [0, 0, 0, 0],
        was = v.sun.shadow.intensity,
        cover = v.sky.uniforms.skyCloud.value[0],
        pictures = [];

      c.width = gl.width;
      c.height = gl.height;
      if (cloud) v.sky.uniforms.skyCloud.value[0] = cloud;
      [was, 0].forEach(function (intensity) {
        v.sun.shadow.intensity = intensity;
        v.stage.render();
        g.drawImage(gl, 0, 0);
        pictures.push(g.getImageData(0, 0, c.width, c.height).data);
      });
      v.sun.shadow.intensity = was;
      v.sky.uniforms.skyCloud.value[0] = cover;
      v.stage.render();

      return rings.map(function (ring) {
        var lit = 0,
          plain = 0,
          trees = 0,
          tiles = 0;

        for (var j = -ring[1]; j < ring[1]; j++)
          for (var i = -ring[1]; i < ring[1]; i++) {
            if (Math.max(Math.abs(i + 0.5), Math.abs(j + 0.5)) < ring[0])
              continue;

            var tx = Math.floor(x) + i,
              ty = Math.floor(y) + j;

            core.terrain.tileCorners((ty << 16) ^ tx, corners);
            v.toScreen(
              tx + 0.5,
              ty + 0.5,
              (corners[0] + corners[1] + corners[2] + corners[3]) / 4,
              o,
            );

            var px = Math.round(o[0] * k),
              py = Math.round(o[1] * k);

            if (px < 0 || py < 0 || px >= c.width || py >= c.height) continue;

            var q = (py * c.width + px) * 4;

            lit += pictures[0][q] + pictures[0][q + 1] + pictures[0][q + 2];
            plain += pictures[1][q] + pictures[1][q + 1] + pictures[1][q + 2];
            tiles++;
            if (core.envService.getTree((ty << 16) ^ tx) !== null) trees++;
          }

        return {
          tiles: tiles,
          wooded: +(trees / (tiles || 1)).toFixed(3),
          taken: +(1 - lit / (plain || 1)).toFixed(3),
        };
      });
    },
    // how bright the picture is, drawn now: its pixels' mean, 0..255
    bright: function () {
      var gl = v.canvas,
        c = document.createElement("canvas"),
        g = c.getContext("2d");

      v.stage.render();
      c.width = 64;
      c.height = 40;
      g.drawImage(gl, 0, 0, 64, 40);

      var data = g.getImageData(0, 0, 64, 40).data,
        sum = 0;

      for (var i = 0; i < data.length; i += 4)
        sum += (data[i] + data[i + 1] + data[i + 2]) / 3;

      return +(sum / (data.length / 4)).toFixed(1);
    },
    // of the ground within r tiles of x, y the two tiles sloped most
    // towards and away from the light now (ramps a step a tile and more,
    // nothing built on them): [x, y, h, how much towards] each
    sides: function (x, y, r) {
      var core = window.world3d.core,
        d = v.sky.dir,
        flat = Math.hypot(d[0], d[2]) || 1,
        c = [0, 0, 0, 0],
        to = null,
        away = null;

      for (var j = -r; j <= r; j++)
        for (var i = -r; i <= r; i++) {
          var tx = Math.floor(x) + i,
            ty = Math.floor(y) + j,
            t = (ty << 16) ^ tx;

          core.terrain.tileCorners(t, c);
          if (
            Math.min(c[0], c[1], c[2], c[3]) < 2 ||
            c[0] + c[3] !== c[1] + c[2] ||
            core.buildingService.get(t) !== null
          )
            continue;

          // the way up the tile, and how much its top looks to the light
          var gx = (c[1] + c[3] - c[0] - c[2]) / 2,
            gy = (c[2] + c[3] - c[0] - c[1]) / 2,
            facing = -(gx * d[0] + gy * d[2]) / flat,
            spot = [
              tx + 0.5,
              ty + 0.5,
              (c[0] + c[1] + c[2] + c[3]) / 4,
              facing,
            ];

          if (to === null || facing > to[3]) to = spot;
          if (away === null || facing < away[3]) away = spot;
        }

      return { to: to, away: away };
    },
    // by the Earth's rough heights within 500 tiles of x, y, the ground a
    // mountain stands most in the light's way of now: [x, y, by how many
    // steps over the light's ray]
    shaded: function (x, y) {
      var terrain = window.world3d.core.terrain,
        d = v.sky.dir,
        flat = Math.hypot(d[0], d[2]) || 1,
        rise = (d[1] / flat) * 4,
        best = null;

      for (var j = -500; j <= 500; j += 8)
        for (var i = -500; i <= 500; i += 8) {
          var tx = Math.floor(x + i),
            ty = Math.floor(y + j),
            h = terrain.getRoughHeight(tx, ty),
            deep = 0;

          if (h < 2) continue;
          for (var far = 16; far <= 64; far += 16)
            deep = Math.max(
              deep,
              terrain.getRoughHeight(
                Math.floor(tx + (d[0] / flat) * far),
                Math.floor(ty + (d[2] / flat) * far),
              ) -
                h -
                rise * far,
            );
          if (best === null || deep > best[2])
            best = [tx + 0.5, ty + 0.5, deep];
        }

      return best;
    },
    // of the ground within r tiles of x, y that does not slope away from
    // the light now, the tile higher ground stands most in the way of
    // (within 80 tiles towards the light; by 6 steps over the light's
    // ray at the least): [x, y, h, how much towards, by how many steps],
    // or null
    behind: function (x, y, r) {
      var core = window.world3d.core,
        d = v.sky.dir,
        flat = Math.hypot(d[0], d[2]) || 1,
        // steps a tile the light's ray rises
        rise = (d[1] / flat) * 4,
        c = [0, 0, 0, 0],
        best = null;

      function high(px, py) {
        core.terrain.tileCorners((Math.floor(py) << 16) ^ Math.floor(px), c);

        return (c[0] + c[1] + c[2] + c[3]) / 4;
      }

      for (var j = -r; j <= r; j += 2)
        for (var i = -r; i <= r; i += 2) {
          var tx = Math.floor(x) + i,
            ty = Math.floor(y) + j,
            t = (ty << 16) ^ tx;

          core.terrain.tileCorners(t, c);
          if (
            Math.min(c[0], c[1], c[2], c[3]) < 2 ||
            c[0] + c[3] !== c[1] + c[2] ||
            core.buildingService.get(t) !== null
          )
            continue;

          var gx = (c[1] + c[3] - c[0] - c[2]) / 2,
            gy = (c[2] + c[3] - c[0] - c[1]) / 2,
            facing = -(gx * d[0] + gy * d[2]) / flat,
            h = (c[0] + c[1] + c[2] + c[3]) / 4,
            deep = 0;

          if (facing < 0) continue;
          for (var far = 2; far <= 80; far += 2)
            deep = Math.max(
              deep,
              high(
                tx + 0.5 + (d[0] / flat) * far,
                ty + 0.5 + (d[2] / flat) * far,
              ) -
                h -
                rise * far,
            );
          if (deep >= 6 && (best === null || deep > best[4]))
            best = [tx + 0.5, ty + 0.5, h, facing, deep];
        }

      return best;
    },
    // the day run at its fastest for n frames, a 60th of a second of it a
    // frame whatever the machine's (the view's own clock set, the game's
    // 5 minutes a second): each frame's picture against the one before -
    // how far the shadows' edges moved along the rows (the places a row's
    // brightness crosses the middle between the picture's dark and light,
    // to a share of a pixel, each matched to the nearest in the next
    // frame), and how many frames were another picture
    running: async function (hour, n) {
      var gl = v.canvas,
        c = document.createElement("canvas"),
        g = c.getContext("2d", { willReadFrequently: true }),
        at = 0,
        was = null,
        moves = [],
        changed = 0,
        hours = [],
        held = v.held;

      c.width = gl.width;
      c.height = gl.height;
      v.clockOf = function () {
        return hour * 3600000 + at * 5000;
      };
      v.setHours(true);

      function edges() {
        g.drawImage(gl, 0, 0);

        var data = g.getImageData(0, 0, c.width, c.height).data,
          lum = new Float32Array(c.width * c.height),
          sorted,
          mid,
          rows = [];

        for (var q = 0; q < lum.length; q++)
          lum[q] = data[q * 4] + data[q * 4 + 1] + data[q * 4 + 2];
        sorted = Float32Array.from(lum).sort();
        mid =
          (sorted[Math.floor(sorted.length * 0.1)] +
            sorted[Math.floor(sorted.length * 0.9)]) /
          2;
        for (var y = 100; y < c.height - 100; y += 4) {
          var row = [];

          for (var x = 20; x < c.width - 20; x++) {
            var a = lum[y * c.width + x] - mid,
              b = lum[y * c.width + x + 1] - mid;

            if (a < 0 !== b < 0) row.push(x + a / (a - b));
          }
          rows.push(row);
        }

        return { rows: rows, sum: sorted.reduce((s, x) => s + x, 0) };
      }

      // the fields of the relief's shadow for the day's run there first
      for (var w = 0; w < 600 && (v.shade.asked || v.shade.mix < 1); w++)
        await frames(1);
      for (var f = 0; f <= n; f++) {
        at = f;
        await frames(1);
        v.stage.render();
        hours.push(v.hours().hour);

        var now = edges();

        if (was !== null) {
          if (now.sum !== was.sum) changed++;
          for (var r = 0; r < now.rows.length; r++)
            for (var e of was.rows[r]) {
              var nearest = 1e9;

              for (var e2 of now.rows[r])
                nearest = Math.min(nearest, Math.abs(e2 - e));
              if (nearest < 4) moves.push(nearest);
            }
        }
        was = now;
      }
      v.clockOf = null;
      // the hour held as it was
      v.setHours(false, held);
      moves.sort(function (a, b) {
        return a - b;
      });

      return {
        frames: n,
        changed: changed,
        edges: moves.length,
        mean: +(moves.reduce((s, x) => s + x, 0) / (moves.length || 1)).toFixed(
          3,
        ),
        p95: +(moves[Math.floor(moves.length * 0.95)] || 0).toFixed(3),
        p99: +(moves[Math.floor(moves.length * 0.99)] || 0).toFixed(3),
        hours: [hours[0], hours[hours.length - 1]],
      };
    },
    screen: function (x, y, h) {
      return Array.from(v.toScreen(x, y, h, new Float64Array(3)));
    },
    clock: function () {
      return window.world3d.core.clock;
    },
  };
}

function near(a, b, e) {
  return Math.abs(a - b) <= e;
}

function cam() {
  return page.evaluate("window.__p.cam()");
}

async function settle(undrawn) {
  return page.evaluate("window.__p.settle(" + (undrawn === true) + ")");
}

async function drag(x0, y0, dx, dy, button, steps) {
  await page.mouse.move(x0, y0);
  await page.mouse.down({ button: button || "left" });
  for (var i = 1; i <= (steps || 8); i++)
    await page.mouse.move(
      x0 + (dx * i) / (steps || 8),
      y0 + (dy * i) / (steps || 8),
    );
  await page.mouse.up({ button: button || "left" });
}

// two fingers from a to b (each [x0, y0, x1, y1]), through the CDP
async function twoFingers(cdp, from, to, steps) {
  function points(t) {
    return [0, 1].map(function (f) {
      return {
        x: from[f * 2] + (to[f * 2] - from[f * 2]) * t,
        y: from[f * 2 + 1] + (to[f * 2 + 1] - from[f * 2 + 1]) * t,
        id: f,
      };
    });
  }

  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: points(0),
  });
  for (var i = 1; i <= steps; i++)
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: points(i / steps),
    });
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });
}

function sum(c) {
  return c[0] + c[1] + c[2];
}

// the ground itself (go3d 09d): the meshes' normals where chunks meet, and
// in a frame drawn straight down over open flat grass - the grid's line at
// a tile's edge, flat neighbours one shade, the light 2D's
async function ground(town) {
  // where the ground is rough: round the highest of it near the start
  await page.evaluate(function (t) {
    var top = window.__p.highest(t[0], t[1], 160);

    window.__p.set({ x: top[0], y: top[1], yaw: 45, tilt: 45, scale: 10 });
  }, town);
  await settle();

  var seams = await page.evaluate("window.__p.seams()");

  check(
    "ground: normals the same where two chunks meet",
    seams.pairs > 200 && seams.worst < 1e-4,
    JSON.stringify(seams),
  );
  check(
    "ground: a chunk's mesh within bounds",
    seams.vertices < CHUNK_VERTICES && seams.bytes < CHUNK_BYTES,
    seams.vertices + " vertices, " + seams.bytes + " bytes a chunk",
  );

  var open = await page.evaluate(function (t) {
    return window.__p.open(t[0], t[1], 5, 3);
  }, town);

  if (open === null) return check("ground: open flat grass", false, "none");
  flatGrass = open;

  // the nearest zoom and half of it: the grid's line 3 pixels wide at the
  // one and half that at the other, scaling with the ground (view/grid.js)
  var nearest = (await page.evaluate("window.__p.caps()")).scaleMax;

  for (var scale of [nearest, nearest / 2]) {
    await page.evaluate(function (a) {
      window.__p.set({
        x: a[0] + 2.5,
        y: a[1] + 2.5,
        yaw: 0,
        tilt: 90,
        scale: a[3],
      });
    }, open.concat(scale));
    await settle();

    var at = [1.5, 2.5, 3.5].map(function (i) {
        return [open[0] + i, open[1] + 1.5, open[2]];
      }),
      p = await page.evaluate(function (a) {
        return window.__p.probe(a);
      }, at),
      mid = p.middles,
      mean = sum(mid[0].map((c, i) => c + mid[1][i] + mid[2][i])) / 3,
      detail =
        "at " + open + " scale " + scale.toFixed(1) + " " + JSON.stringify(p);

    var line = await page.evaluate(function (a) {
        return window.__p.gridLine(a[0], a[1]);
      }, at),
      wide = scale === nearest ? 3 : 1.5;

    check(
      "ground: the grid's line " +
        wide +
        " px wide at " +
        (scale === nearest ? "the nearest zoom" : "half the zoom") +
        ", half see-through",
      line.on === 1 &&
        Math.abs(line.width - wide) <= wide / 3 &&
        // a whole pixel of it lets half the ground through, never less
        line.most > (scale === nearest ? 0.4 : 0.2) &&
        line.most < 0.56,
      "scale " + scale.toFixed(1) + " " + JSON.stringify(line),
    );
    check(
      "ground: flat tiles side by side one shade, scale " + scale.toFixed(1),
      mid.every(function (m) {
        return Math.abs(sum(m) - mean) < 0.05 * mean;
      }),
      detail,
    );
    // 2D's grass (58, 110, 36) at ten: in the sun (ambient + sun * n.l),
    // and by the sky alone, as in a shadow (ambient)
    if (p.north === 0) {
      check(
        "ground: grass in the sun 2D's colour, scale " + scale.toFixed(1),
        mid.every(function (m) {
          return m.every(function (c, i) {
            return near(c, GRASS_LIT[i], 5);
          });
        }),
        detail,
      );

      var shade = await page.evaluate(function (a) {
        return window.__p.probe(a, false);
      }, at);

      check(
        "ground: grass in shadow 2D's colour, scale " + scale.toFixed(1),
        shade.middles.every(function (m) {
          return m.every(function (c, i) {
            return near(c, GRASS_SHADE[i], 4);
          });
        }),
        JSON.stringify(shade.middles),
      );
    }
  }
}

// the menu's row or button named so, clicked (the menu opened for it)
async function menu(name) {
  if ((await page.locator('[role="menu"]').count()) === 0)
    await page.locator('button[aria-label="Menu"]').first().click();
  await page
    .locator('[role="menu"] button')
    .filter({ hasText: new RegExp("^" + name) })
    .first()
    .click();
  await page.evaluate("window.__p.frames(2)");
}

// the menu's switches (step 10b): the grid on and off, kept; the hour
// held at noon and at night, the picture's brightness apart, the screens
// dark with the night; a mountain's side away from a low sun plainly
// darker than the side towards it; the day's cycle run and held. Left as
// found: the grid on, the light held at ten in the morning.
async function switches(town, open) {
  var state =
    "(function () { var v = window.world3d.view, h = v.hours();" +
    " return { grid: v.grid.value, kept: localStorage.getItem('isometrica.grid')," +
    " cycle: h.cycle, held: h.held, night: h.night," +
    " dayNight: localStorage.getItem('isometrica.daynight')," +
    " screens: document.querySelector('.night') !== null }; })()";

  var at = [
      [open[0] + 1.5, open[1] + 1.5, open[2]],
      [open[0] + 2.5, open[1] + 1.5, open[2]],
    ],
    s0 = await page.evaluate(state);

  await menu("Grid");

  var s1 = await page.evaluate(state),
    off = await page.evaluate(function (a) {
      return window.__p.gridLine(a[0], a[1]);
    }, at);

  await menu("Grid");

  var s2 = await page.evaluate(state),
    on = await page.evaluate(function (a) {
      return window.__p.gridLine(a[0], a[1]);
    }, at);

  check(
    "the menu's Grid: on as 2D's to begin with, off and on again, kept",
    s0.grid === 1 &&
      s1.grid === 0 &&
      s1.kept === "off" &&
      off.width === 0 &&
      s2.grid === 1 &&
      s2.kept === "on" &&
      on.width > 1,
    JSON.stringify([s0, s1, off, s2, on]),
  );

  // the hours over the highest ground near the start
  await page.evaluate(function (t) {
    var top = window.__p.highest(t[0], t[1], 160);

    window.__p.set({ x: top[0], y: top[1], yaw: 45, tilt: 45, scale: 8 });
  }, town);
  await settle();

  var still = await page.evaluate("window.__p.bright()");

  await menu("Noon");

  var noon = await page.evaluate("window.__p.bright()"),
    sNoon = await page.evaluate(state);

  await menu("Night");

  var night = await page.evaluate("window.__p.bright()"),
    sNight = await page.evaluate(state);

  check(
    "the hours: noon and night held by hand, the picture's brightness apart",
    sNoon.held === 13.25 &&
      !sNoon.night &&
      !sNoon.screens &&
      sNight.held === 1 &&
      sNight.night &&
      sNight.screens &&
      night < 0.6 * noon &&
      night > 12 &&
      Math.abs(noon - still) < 0.35 * still,
    "still " +
      still +
      ", noon " +
      noon +
      ", night " +
      night +
      " " +
      JSON.stringify([sNoon, sNight]),
  );

  // a low sun: the ground alone, a slope towards it against one away
  await menu("Evening");

  var sides = await page.evaluate(function (t) {
      var top = window.__p.highest(t[0], t[1], 160);

      return window.__p.sides(top[0], top[1], 40);
    }, town),
    lit = [];

  for (var side of [sides.to, sides.away]) {
    await page.evaluate(function (a) {
      window.__p.set({ x: a[0], y: a[1], yaw: 0, tilt: 90, scale: 30 });
    }, side);
    await settle();

    // by the sun and the sky, over by the sky alone: the ground's own
    // colour out of it
    var both = await page.evaluate(function (a) {
        return window.__p.probe([a, [a[0] + 1, a[1], a[2]]]);
      }, side),
      sky = await page.evaluate(function (a) {
        return window.__p.probe([a, [a[0] + 1, a[1], a[2]]], false);
      }, side);

    lit.push(sum(both.middles[0]) / sum(sky.middles[0]));
  }
  check(
    "the hours: at a low sun a slope away from it plainly darker than one towards it",
    sides.to[3] > 0.5 &&
      sides.away[3] < -0.5 &&
      lit[1] < 0.85 * lit[0] &&
      lit[0] > 1.1,
    "towards " +
      JSON.stringify(sides.to) +
      " lit " +
      lit[0].toFixed(2) +
      " of the sky's alone, away " +
      JSON.stringify(sides.away) +
      " " +
      lit[1].toFixed(2),
  );

  // the relief's own shadow (Evening held): ground turned to the sun with
  // higher ground in its way is lit by the sky alone - with the relief's
  // shadow left out its slope has it plainly sunlit
  // (a place for it: by the Earth's rough heights within 500 tiles of the
  // town the ground a mountain stands most in the light's way of, then by
  // the ground itself round there)
  var rough = await page.evaluate(function (t) {
      var best = window.__p.shaded(t[0], t[1]);

      window.__p.set({ x: best[0], y: best[1], yaw: 0, tilt: 90, scale: 30 });

      return best;
    }, town),
    hidden = null;

  await settle();

  var hid = await page.evaluate(function (a) {
    return window.__p.behind(a[0], a[1], 24);
  }, rough);

  if (hid !== null) {
    await page.evaluate(function (a) {
      window.__p.set({ x: a[0], y: a[1], yaw: 0, tilt: 90, scale: 30 });
    }, hid);
    await settle();
    hidden = await page.evaluate(function (a) {
      var u = window.world3d.view.sky.uniforms.skyRelief.value,
        at = [a, [a[0] + 1, a[1], a[2]]],
        out = {
          with: window.__p.probe(at).middles[0],
          sky: window.__p.probe(at, false).middles[0],
          // the same ground under a sky all cloud
          cloud: window.__p.probe(at, true, 1).middles[0],
        };

      u[1] = 0;
      out.without = window.__p.probe(at).middles[0];
      u[1] = 1;

      return out;
    }, hid);
  }
  check(
    "the hours: a mountain casts its shadow - ground turned to a low sun behind higher ground is lit by the sky alone",
    hidden !== null &&
      sum(hidden.without) > 1.1 * sum(hidden.sky) &&
      sum(hidden.with) < 1.03 * sum(hidden.sky),
    "at " + JSON.stringify(hid) + " " + JSON.stringify(hidden),
  );

  // and a cloud takes direct light, nothing else: in the relief's shadow
  // too the ground is no brighter under one
  check(
    "the hours: a cloud never brightens ground in a mountain's shadow",
    hidden !== null && sum(hidden.cloud) <= sum(hidden.with) + 1.5,
    hidden === null
      ? ""
      : "under a cloud " +
          JSON.stringify(hidden.cloud) +
          ", with none " +
          JSON.stringify(hidden.with),
  );

  // under a cloud never brighter than with none (flat open ground, the
  // sky all cloud), at a low sun neither, and at noon darker
  var under = {};

  await page.evaluate(function (a) {
    window.__p.set({ x: a[0][0], y: a[0][1], yaw: 0, tilt: 90, scale: 30 });
  }, at);
  await settle();
  // (Evening is held already: its button again would let the hour go)
  for (var hour of ["Morning", "Noon", "Evening"]) {
    await menu(hour);
    under[hour] = await page.evaluate(function (a) {
      if (window.world3d.view.hours().held === null) return null;

      return [
        window.__p.probe(a).middles[0],
        window.__p.probe(a, true, 1).middles[0],
      ];
    }, at);
  }
  check(
    "the hours: a cloud never brightens the ground, at a low sun neither; at noon it darkens it",
    under.Evening !== null &&
      under.Morning !== null &&
      under.Noon !== null &&
      sum(under.Evening[1]) <= sum(under.Evening[0]) + 1.5 &&
      sum(under.Morning[1]) <= sum(under.Morning[0]) + 1.5 &&
      sum(under.Noon[1]) < 0.9 * sum(under.Noon[0]),
    JSON.stringify(under),
  );

  // far out over a wood at a low sun (Evening, held): the trees' shadows take
  // their share of the light past 40 tiles off the middle as within it
  // (the shadow's box ended there: a straight line across the wood), and
  // the same wood at night is not one black
  var wood = await page.evaluate(function (t) {
    var w = window.__p.wood(t[0], t[1], 240);

    window.__p.set({ x: w[0], y: w[1], yaw: 0, tilt: 90, scale: 6 });

    return w;
  }, town);

  await settle();

  var rings = await page.evaluate(function (w) {
      var view = window.world3d.view;

      // out to what the screen shows of it: half its width in tiles
      return window.__p.shadowed(w[0], w[1], [
        [8, 34],
        [44, Math.floor(view.width / 2 / view.getCamera({}).scale) - 1],
      ]);
    }, wood),
    // and the same wood under a sky all cloud at its thickest: a fifth of
    // the direct light is left (sky.js CLOUD_TAKES), so of what is cast
    covered = await page.evaluate(function (w) {
      return window.__p.shadowed(w[0], w[1], [[0, 34]], 1);
    }, wood);

  check(
    "the hours: what trees cast fades with the cloud over them (under the thickest <= 40% of the share it takes clear)",
    rings[0].taken > 0.04 &&
      covered[0].taken >= -0.004 &&
      covered[0].taken <= 0.4 * rings[0].taken,
    "the shadows take " +
      rings[0].taken +
      " of the light with no cloud, " +
      covered[0].taken +
      " under one",
  );

  // the day run at its fastest at the opening zoom over the wood at a
  // low sun: every frame another light, a shadow's edge about a pixel a
  // frame at the most
  await page.evaluate(function (w) {
    window.__p.set({ x: w[0], y: w[1], yaw: 0, tilt: 90, scale: 22 });
  }, wood);
  await settle();

  var ran = await page.evaluate("window.__p.running(7, 24)");

  await page.evaluate(function (w) {
    window.__p.set({ x: w[0], y: w[1], yaw: 0, tilt: 90, scale: 6 });
  }, wood);
  await settle();
  check(
    "the hours: the running day's shadows move every frame, an edge no more than about a pixel a frame",
    ran.changed === ran.frames &&
      ran.edges > 200 &&
      ran.mean > 0.01 &&
      ran.p95 <= 1 &&
      ran.p99 <= 1.5,
    JSON.stringify(ran),
  );

  await menu("Night");

  var dark = await page.evaluate("window.__p.bright()");

  check(
    "the hours: far out at a low sun the trees' shadows do not stop at a line; the wood at night not black",
    rings[0].wooded > 0.05 &&
      rings[1].wooded > 0.05 &&
      rings[0].taken > 0.04 &&
      rings[1].taken / rings[1].wooded >
        0.5 * (rings[0].taken / rings[0].wooded) &&
      dark > 14 &&
      dark < 60,
    "at " +
      JSON.stringify(wood) +
      " " +
      JSON.stringify(rings) +
      ", night " +
      dark,
  );

  // the day going by with the clock, then held again at ten
  await menu("Day and night");

  var sCycle = await page.evaluate(state);

  await menu("Day and night");

  var sHeld = await page.evaluate(state);

  check(
    "the hours: the day's cycle run by the clock, and held again",
    sCycle.cycle &&
      sCycle.held === null &&
      sCycle.dayNight === "on" &&
      !sHeld.cycle &&
      sHeld.held === null &&
      sHeld.dayNight === "off" &&
      !sHeld.night,
    JSON.stringify([sCycle, sHeld]),
  );
  await page.keyboard.press("Escape");
  await page.evaluate("window.__p.frames(2)");
}

function png(dataUrl) {
  return Buffer.from(dataUrl.split(",")[1], "base64");
}

function isSky(row) {
  for (var i = 0; i < row.length; i += 4)
    if (
      !near(row[i], SKY[0], NEAR_SKY) ||
      !near(row[i + 1], SKY[1], NEAR_SKY) ||
      !near(row[i + 2], SKY[2], NEAR_SKY)
    )
      return false;

  return true;
}

async function run() {
  var start = await cam(),
    caps = await page.evaluate("window.__p.caps()");

  // 1. the world: a town, its ground drawn, the clock going on
  var town = await page.evaluate(function () {
    var c = window.world3d.player.city(),
      m = c ? c.center() : null;

    return m ? [m.x + 0.5, m.y + 0.5, c.name()] : null;
  });

  // where its save says it was last looked at (2D's: a generated town's
  // save has a view of its own; go3d 10d), else over its middle
  var kept = await page.evaluate(function () {
    var v = window.world3d.core.persistence.view();

    return v && Array.isArray(v.at) ? [v.at[0] + 0.5, v.at[1] + 0.5] : null;
  });
  var over = kept || town;

  check(
    "a town, the camera over it",
    town !== null &&
      near(start.x, over[0], 0.01) &&
      near(start.y, over[1], 0.01) &&
      Math.hypot(start.x - town[0], start.y - town[1]) < 12,
    town
      ? town[2] +
          " at " +
          town.slice(0, 2) +
          ", its save's view " +
          kept +
          ", the camera " +
          [start.x, start.y]
      : "no city",
  );

  // (the clock moves on a frame, and a starved page - a runner of few
  // cores, the parts side by side - may draw none for seconds: waited for
  // up to CLOCK_MS, failed only if it never moves)
  var c0 = await page.evaluate("window.__p.clock()"),
    c1 = c0,
    since = Date.now();

  while (c1 <= c0 && Date.now() - since < CLOCK_MS) {
    await page.waitForTimeout(250);
    c1 = await page.evaluate("window.__p.clock()");
  }

  check(
    "the world's clock goes on",
    c1 > c0,
    c0 +
      " -> " +
      c1 +
      " ms in " +
      ((Date.now() - since) / 1000).toFixed(1) +
      " s",
  );

  // the clouds' shadows drift by the page's clock: held still for pictures
  await page.evaluate("window.world3d.view.sky.still = true");

  if (full) {
    await ground(town);
    if (flatGrass !== null) {
      // (its checks are over flat grass at the nearest zoom, as ground's)
      await page.evaluate(function (a) {
        window.__p.set({
          x: a[0] + 2.5,
          y: a[1] + 2.5,
          yaw: 0,
          tilt: 90,
          scale: 1000,
        });
      }, flatGrass);
      await settle();
      await switches(town, flatGrass);
    }

    // the golden: the ground of the start, a fixed camera - without the
    // cars and the farms' animals, which go by the page's clock (L4 and
    // the tools' part check them)
    await page.evaluate(function (t) {
      // from the side the view opens at (2D's unturned side)
      window.__p.set({ x: t[0], y: t[1], yaw: 225, tilt: 45, scale: 14 });
    }, town);
    await settle();
    await page.evaluate(function () {
      window.world3d.view.vehicles.group.visible = false;
      // (its update shows it again each frame: out of the scene instead)
      window.world3d.view.animals.group.removeFromParent();
    });

    var shot = png((await page.evaluate("window.__p.grab()")).png);

    await page.evaluate(function () {
      window.world3d.view.vehicles.group.visible = true;
      window.world3d.view.stage.world.add(window.world3d.view.animals.group);
    });

    if (seed !== GOLDEN_SEED) {
      // another start's picture is not the golden's
    } else if (update || !fs.existsSync(GOLDEN)) {
      fs.writeFileSync(GOLDEN, shot);
      check("golden written", update, GOLDEN);
    } else {
      var r = compare(fs.readFileSync(GOLDEN), shot);

      if (!r.ok) {
        fs.mkdirSync(OUT, { recursive: true });
        fs.writeFileSync(path.join(OUT, "play3d-ground.actual.png"), shot);
        if (r.diff)
          fs.writeFileSync(path.join(OUT, "play3d-ground.diff.png"), r.diff);
      }
      check(
        "golden: the ground of the start",
        r.ok,
        r.reason || (r.fraction * 100).toFixed(3) + "% of pixels differ",
      );
    }

    // a click: the tile under it (straight down, nothing hides a tile)
    await page.evaluate(function (t) {
      window.__p.set({ x: t[0], y: t[1], yaw: 0, tilt: 90, scale: 24 });
    }, town);
    await settle();

    var picks = [];

    for (var off of [
      [0, 0],
      [3, -2],
      [-4, 3],
    ]) {
      var at = await page.evaluate(function (a) {
        var c = window.__p.cam(),
          x = Math.floor(c.x) + a[0] + 0.5,
          y = Math.floor(c.y) + a[1] + 0.5;

        return { tile: window.__p.tile(x, y), s: window.__p.screen(x, y, c.h) };
      }, off);

      await page.mouse.click(at.s[0], at.s[1]);
      picks.push([at.tile, await page.evaluate("window.world3d.picked")]);
    }
    // (taps on nothing put the overlays away and brought them back, as
    // 2D's did - go3d 10d: shown for what is played next)
    await page.evaluate(function () {
      window.world3d.buildman.inspect(null);
      window.world3d.buildman.hidden.show();
    });
    check(
      "a click picks the tile under it",
      picks.every(function (p) {
        return p[0] === p[1];
      }),
      JSON.stringify(picks),
    );

    // 2. pan across chunks by dragging: chunks stream in and out
    await page.evaluate(function (t) {
      window.__p.set({ x: t[0], y: t[1], yaw: 0, tilt: 60, scale: 14 });
    }, town);
    await settle();

    var before = await cam(),
      had = await page.evaluate("window.__p.meshed()"),
      builds = (await page.evaluate("window.__p.stats()")).builds;

    for (var i = 0; i < 8; i++) await drag(W / 2, H / 2 - 120, 0, 240);
    await settle();

    var after = await cam(),
      has = await page.evaluate("window.__p.meshed()"),
      built = (await page.evaluate("window.__p.stats()")).builds - builds,
      gone = had.filter(function (k) {
        return has.indexOf(k) < 0;
      }).length,
      moved = Math.hypot(after.x - before.x, after.y - before.y);

    check(
      "pan: dragged across chunks",
      moved > 96,
      moved.toFixed(1) + " tiles (chunks of 48)",
    );
    check(
      "pan: chunks streamed in and out",
      built > 0 && gone > 0,
      built + " meshed, " + gone + " let go, " + has.length + " held",
    );

    // 3. a full turn by a right drag, the tilt to both caps, the zoom
    // through its range by the wheel
    var turned = 0,
      yaw = after.yaw;

    for (i = 0; i < 14; i++) {
      await drag(W / 2 - 50, H / 2, 100, 0, "right", 4);

      var y = (await cam()).yaw,
        d = (((y - yaw + 540) % 360) - 180) * -1;

      turned += d;
      yaw = y;
    }
    check(
      "turn: a full circle by a right drag",
      Math.abs(turned) >= 360,
      turned.toFixed(0) + " degrees",
    );

    // (from under the top bar: its funds grow wider as the town earns, over
    // the middle of the screen once the page has run long enough)
    await drag(W / 2, 110, 0, 190, "right", 8);
    var up = (await cam()).tilt;

    // and over its bottom one
    await drag(W / 2, 290, 0, -220, "right", 8);
    await drag(W / 2, 290, 0, -220, "right", 8);
    var low = (await cam()).tilt;

    check(
      "tilt: to both caps by a right drag",
      near(up, caps.tiltMax, 0.01) && near(low, caps.tiltMin, 0.01),
      up.toFixed(1) + ", " + low.toFixed(1),
    );

    await page.mouse.move(W / 2, H / 2);
    for (i = 0; i < 12; i++) await page.mouse.wheel(0, 400);
    var out = (await cam()).scale;

    for (i = 0; i < 12; i++) await page.mouse.wheel(0, -400);
    var inn = (await cam()).scale;

    check(
      "zoom: through the range by the wheel",
      near(out, caps.scaleMin, 0.01) && near(inn, caps.scaleMax, 0.01),
      out.toFixed(2) + " .. " + inn.toFixed(2),
    );

    // by touch: two fingers apart zoom in, turned turn, up together tilt
    var cdp = await page.context().newCDPSession(page);

    await page.evaluate(function () {
      window.__p.set({ tilt: 50, scale: 12, yaw: 0 });
    });

    var t0 = await cam();

    await twoFingers(cdp, [280, 200, 360, 200], [240, 200, 400, 200], 6);
    var t1 = await cam();

    // the ground under each finger before they turn (the point of its ray
    // at the height looked at), and where it is drawn after
    var under = await page.evaluate(function (h) {
      var v = window.world3d.view;

      return [280, 360].map(function (sx) {
        var r = v.ray(sx, 200, new Float64Array(6)),
          k = (h - r[2]) / r[5];

        return [r[0] + r[3] * k, r[1] + r[4] * k, h];
      });
    }, t1.h);

    await twoFingers(cdp, [280, 200, 360, 200], [292, 172, 348, 228], 6);
    var t2 = await cam();
    var went = await page.evaluate(function (pts) {
      return pts.map(function (p) {
        return window.__p.screen(p[0], p[1], p[2]);
      });
    }, under);
    // how far the ground that was under each finger is from it now, px;
    // at this tilt 6-7 px with the ground turned their way, 50 against
    var TWIST_PX = 10,
      away = [
        Math.hypot(went[0][0] - 292, went[0][1] - 172),
        Math.hypot(went[1][0] - 348, went[1][1] - 228),
      ];

    await twoFingers(cdp, [280, 260, 360, 260], [280, 160, 360, 160], 6);
    var t3 = await cam();

    check(
      "touch: pinch zooms",
      near(t1.scale / t0.scale, 2, 0.05),
      t0.scale.toFixed(1) + " -> " + t1.scale.toFixed(1),
    );
    check(
      "touch: two fingers turned turn",
      // the fingers turned 45 clockwise and the ground went round with
      // them: what was under each finger is still by it (the tilt squashes
      // the ground's circle, so not to the pixel; turned the other way it
      // is some 50 px away)
      away[0] < TWIST_PX && away[1] < TWIST_PX,
      "the ground under the fingers now at " +
        went
          .map(function (p) {
            return p[0].toFixed(0) + "," + p[1].toFixed(0);
          })
          .join(" and ") +
        ", the fingers at 292,172 and 348,228 (" +
        away[0].toFixed(1) +
        ", " +
        away[1].toFixed(1) +
        " px off; yaw " +
        t1.yaw.toFixed(1) +
        " -> " +
        t2.yaw.toFixed(1) +
        ")",
    );
    check(
      "touch: two fingers up together tilt",
      t3.tilt < t2.tilt - 10,
      t2.tilt.toFixed(1) + " -> " + t3.tilt.toFixed(1),
    );

    // a twist must not tilt (go3d 10d): one finger held, the other taken
    // 30 degrees round it - the spot between them goes up and down 20 px -
    // at the lowest tilt, where the cap kept every wobble up, and above it
    var twists = [];

    for (var tilt0 of [caps.tiltMin, 50]) {
      await page.evaluate(function (t) {
        window.__p.set({ tilt: t, scale: 12, yaw: 0 });
      }, tilt0);

      var w0 = await cam();

      // from (400, 200) round (280, 200) by 30 degrees, in three strokes
      await twoFingers(cdp, [280, 200, 400, 200], [280, 200, 396, 231], 4);
      await twoFingers(cdp, [280, 200, 396, 231], [280, 200, 384, 260], 4);
      await twoFingers(cdp, [280, 200, 384, 260], [280, 200, 396, 231], 4);

      var w1 = await cam();

      twists.push([tilt0, w1.tilt, w0.yaw, w1.yaw]);
    }
    check(
      "10d. touch: a twist does not tilt (at the lowest tilt, and at 50)",
      twists.every(function (t) {
        return (
          Math.abs(t[1] - t[0]) < 1e-9 &&
          Math.abs(((t[3] - t[2] + 540) % 360) - 180) > 10
        );
      }),
      twists
        .map(function (t) {
          return (
            "tilt " + t[0] + " -> " + t[1] + ", yaw " + t[2] + " -> " + t[3]
          );
        })
        .join("; "),
    );

    // one finger drags the ground (and is a tap when it does not move)
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ x: 320, y: 150, id: 0 }],
    });
    for (i = 1; i <= 6; i++)
      await cdp.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: [{ x: 320, y: 150 + i * 20, id: 0 }],
      });
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
    var t4 = await cam();

    check(
      "touch: one finger pans",
      Math.hypot(t4.x - t3.x, t4.y - t3.y) > 2,
      Math.hypot(t4.x - t3.x, t4.y - t3.y).toFixed(1) + " tiles",
    );
  }

  // the fog: at the lowest tilt on the highest ground near the start, the
  // top of the picture is sky, at the furthest zoom and the nearest
  var top = await page.evaluate(function (t) {
    return window.__p.highest(t[0], t[1], 160);
  }, town);
  var reach = [];

  for (var scale of [caps.scaleMin, caps.scaleMax])
    for (var yw of [0, 90, 180, 270]) {
      await page.evaluate(
        function (a) {
          window.__p.set({
            x: a[0],
            y: a[1],
            yaw: a[3],
            tilt: window.__p.caps().tiltMin,
            scale: a[2],
          });
        },
        [top[0], top[1], scale, yw],
      );
      await settle();

      var g = await page.evaluate("window.__p.grab()"),
        s = await page.evaluate("window.__p.stats()");

      reach.push({
        scale: +scale.toFixed(2),
        yaw: yw,
        sky: isSky(g.top),
        ground: !isSky(g.bottom),
        reach: Math.round(s.reach),
        chunks: s.wanted,
        triangles: s.triangles,
        calls: s.calls,
      });
      if (scale === caps.scaleMin && yw === 0) {
        fs.mkdirSync(OUT, { recursive: true });
        fs.writeFileSync(path.join(OUT, "play3d-fog.png"), png(g.png));
      }
    }

  check(
    "fog: the top row is sky at the lowest tilt on the highest ground",
    reach.every(function (r) {
      return r.sky && r.ground;
    }),
    "at " + top.map(Math.round) + " " + JSON.stringify(reach),
  );

  // the relief's shadow on a cliff's walls (play3d/walls.mjs)
  await cliffs({ page, check, settle, town, seed });
}
