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
 * of the town (isometrica/go3d/goldens/play3d-ground.png, --update writes
 * it). See city-sim/.claude/skills/ui/SKILL.md (The view).
 *
 * The game is served once and played by several processes of this file at
 * a time (a browser each: --base=<address> --part=play|tools): the first
 * seed's play and its tools apart, the other seeds whole - software GL
 * takes a core a page, and one after another they took ten minutes.
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { availableParallelism } from "node:os";
import { build, createServer, preview } from "vite";
import { flag, launch, seeded } from "../../isometrica/tools/world/page.mjs";
import { compare } from "../../isometrica/tools/go3d/compare.mjs";
import { tools } from "./play3d/tools.mjs";

var here = path.dirname(fileURLToPath(import.meta.url)),
  root = path.join(here, ".."),
  GOLDEN = path.join(root, "../isometrica/go3d/goldens/play3d-ground.png"),
  // git-ignored (go3d/.gitignore)
  OUT = path.join(root, "../isometrica/go3d/out"),
  update = process.argv.includes("--update"),
  W = 640,
  H = 400,
  // the sky and the fog (isometrica view3d SKY), and how near a pixel must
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
  GOLDEN_SEED = 9,
  seeds = flag("seeds", "9,1,14").split(",").map(Number),
  seed = seeds[0],
  full = true,
  failed = 0,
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

var prod = process.argv.includes("--prod"),
  // a player of a game served by another process, and which part it plays
  served = flag("base", ""),
  part = flag("part", process.argv.includes("--tools") ? "tools" : "both"),
  config = {
    root: root,
    configFile: path.join(root, "vite.config.js"),
    logLevel: "error",
  },
  server;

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
  page.on("response", function (r) {
    if (r.status() === 404 && new URL(r.url()).pathname.startsWith("/api/"))
      api404++;
  });
  page.on("pageerror", function (e) {
    errors.push(e.message);
  });
  page.on("console", function (m) {
    if (m.type() === "error") errors.push(m.text());
  });

  try {
    await page.addInitScript(seeded(seed));
    await page.goto(base + "/?debug=off");
    await page.waitForFunction(
      "window.world3d && window.world3d.view && window.world3d.view.progress() >= 1",
      null,
      { timeout: 90000 },
    );
    await page.evaluate(helpers);
    if (part !== "tools") await run();
    if (part !== "play")
      await tools({ page, check, base, settle, drag, helpers, full });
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
  var jobs = [],
    brief = process.argv.includes("--brief");

  seeds.forEach(function (s, i) {
    var whole = i === 0 && !brief,
      parts = part !== "both" ? [part] : whole ? ["play", "tools"] : ["both"];

    for (var q of parts)
      jobs.push(
        ["--base=" + base, "--seeds=" + s, "--part=" + q]
          .concat(whole ? [] : ["--brief"])
          .concat(update ? ["--update"] : []),
      );
  });

  var next = 0,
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

      child.stdout.on("data", (d) => (text += d));
      child.stderr.on("data", (d) => (text += d));
      child.on("close", function (code) {
        out[i] = text;
        if (code !== 0) bad++;
        // in the seeds' order, as far as they have ended
        while (shown < out.length && out[shown] !== null)
          process.stdout.write(out[shown++]);
        resolve(one());
      });
    });
  }

  await Promise.all(
    Array.from({ length: Math.max(1, availableParallelism()) }, one),
  );
  return bad;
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
    // every chunk in sight meshed, a frame drawn after
    settle: async function () {
      for (var i = 0; i < 900 && v.progress() < 1; i++) await frames(1);
      await frames(2);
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
    probe: function (at, sun) {
      var gl = v.canvas,
        c = document.createElement("canvas"),
        hidden = [v.buildings.group, v.trees.group, v.vehicles.group],
        cover = v.sky.uniforms.skyCloud.value[0];

      hidden.forEach(function (g) {
        g.visible = false;
      });
      v.sky.uniforms.skyCloud.value[0] = 0;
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

async function settle() {
  return page.evaluate("window.__p.settle()");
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

  for (var scale of [60, 24]) {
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
      detail = "at " + open + " scale " + scale + " " + JSON.stringify(p);

    check(
      "ground: the grid's line at a tile's edge, scale " + scale,
      p.lines.every(function (l, i) {
        var k = sum(l) / ((sum(mid[i]) + sum(mid[i + 1])) / 2);

        return k > 0.78 && k < 0.95;
      }),
      detail,
    );
    check(
      "ground: flat tiles side by side one shade, scale " + scale,
      mid.every(function (m) {
        return Math.abs(sum(m) - mean) < 0.05 * mean;
      }),
      detail,
    );
    // 2D's grass (58, 110, 36) at ten: in the sun (ambient + sun * n.l),
    // and by the sky alone, as in a shadow (ambient)
    if (p.north === 0) {
      check(
        "ground: grass in the sun 2D's colour, scale " + scale,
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
        "ground: grass in shadow 2D's colour, scale " + scale,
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

  check(
    "a town, the camera over it",
    town !== null &&
      near(start.x, town[0], 0.01) &&
      near(start.y, town[1], 0.01),
    town ? town[2] + " at " + town.slice(0, 2) : "no city",
  );

  var c0 = await page.evaluate("window.__p.clock()");

  await page.waitForTimeout(2000);

  var c1 = await page.evaluate("window.__p.clock()");

  check("the world's clock goes on", c1 > c0, c0 + " -> " + c1 + " ms");

  // the clouds' shadows drift by the page's clock: held still for pictures
  await page.evaluate("window.world3d.view.sky.still = true");

  if (full) {
    await ground(town);

    // the golden: the ground of the start, a fixed camera - without the
    // cars, which drive by the page's clock (L4 checks them)
    await page.evaluate(function (t) {
      window.__p.set({ x: t[0], y: t[1], yaw: 45, tilt: 45, scale: 14 });
    }, town);
    await settle();
    await page.evaluate("window.world3d.view.vehicles.group.visible = false");

    var shot = png((await page.evaluate("window.__p.grab()")).png);

    await page.evaluate("window.world3d.view.vehicles.group.visible = true");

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

    await drag(W / 2, 40, 0, 320, "right", 8);
    var up = (await cam()).tilt;

    // from under the HUD's top bar and over its bottom one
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

    await twoFingers(cdp, [280, 200, 360, 200], [292, 172, 348, 228], 6);
    var t2 = await cam();

    await twoFingers(cdp, [280, 260, 360, 260], [280, 160, 360, 160], 6);
    var t3 = await cam();

    check(
      "touch: pinch zooms",
      near(t1.scale / t0.scale, 2, 0.05),
      t0.scale.toFixed(1) + " -> " + t1.scale.toFixed(1),
    );
    check(
      "touch: two fingers turned turn",
      Math.abs(((t2.yaw - t1.yaw + 540) % 360) - 180 + 45) < 2,
      t1.yaw.toFixed(1) + " -> " + t2.yaw.toFixed(1),
    );
    check(
      "touch: two fingers up together tilt",
      t3.tilt < t2.tilt - 10,
      t2.tilt.toFixed(1) + " -> " + t3.tilt.toFixed(1),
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
}
