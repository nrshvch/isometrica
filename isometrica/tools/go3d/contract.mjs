/**
 * npm run test:contract - the view contract's tests (go3d VERIFY L3): the
 * lab's contract page (lab/contract) in headless Chromium, its view driven
 * through the contract - the camera set and read back, tiles picked at
 * their middles on flat ground, a slope and a cliff from every side, a
 * highlight set and cleared, a building built through the world's commands
 * reported to the view. --view=2d (the default) or 3d (whose buildings are
 * P4's: there "the view shows it" is a note).
 * See isometrica/docs/view.md (Tests).
 */
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";
import { launch, flag } from "../world/page.mjs";

var here = path.dirname(fileURLToPath(import.meta.url)),
  root = path.join(here, "../.."),
  kind = flag("view", "2d"),
  W = 1280,
  H = 800,
  failed = 0,
  started = Date.now();

function check(name, ok, detail) {
  console.log((ok ? "ok   " : "FAIL ") + name + (detail ? "  " + detail : ""));
  if (!ok) failed++;
}

function note(name, ok, detail) {
  console.log((ok ? "ok   " : "note ") + name + (detail ? "  " + detail : ""));
}

var server = await createServer({
  root: path.join(root, "lab"),
  configFile: path.join(root, "lab/vite.config.js"),
  server: { port: 0, host: "127.0.0.1" },
  logLevel: "error",
});

await server.listen();

var base = server.resolvedUrls.local[0].replace(/\/$/, ""),
  browser = await launch(["--hide-scrollbars"]),
  page = await browser.newPage({
    viewport: { width: W, height: H },
    deviceScaleFactor: 1,
  }),
  errors = [];

page.on("pageerror", function (e) {
  errors.push(e.message);
});
page.on("console", function (m) {
  if (m.type() === "error") errors.push(m.text());
});

try {
  await page.goto(base + "/contract.html?view=" + kind);
  await page.waitForFunction("window.__ready === true", null, {
    timeout: 60000,
  });
  await run();
} catch (e) {
  check("ran", false, e.stack || String(e));
}

check("no console errors", errors.length === 0, errors.join(" | "));
console.log(
  failed ? failed + " failed" : "all passed",
  "(" + kind + ", " + ((Date.now() - started) / 1000).toFixed(1) + " s)",
);
await browser.close();
await server.close();
process.exit(failed ? 1 : 0);

// what has been painted of what is on screen, all of it, a few frames on
async function settle() {
  await page.evaluate(async function () {
    var c = window.__c;

    for (var i = 0; i < 600 && c.view.progress() < 1; i++) await c.frames(1);
    await c.frames(3);
  });
}

async function run() {
  check(
    "keeps the contract",
    (await page.evaluate("window.__c.conforms()")).length === 0,
  );

  await camera();
  await picks();
  await highlights();
  await built();
}

// the camera set and read back; the point it looks at mid-screen
async function camera() {
  var r = await page.evaluate(async function () {
    var c = window.__c,
      v = c.view,
      cam = c.camera(),
      tiles = c.tiles(),
      mid = c.centre(tiles.flat[100]),
      out = {},
      s = new Float64Array(3);

    v.setCamera({ x: mid[0], y: mid[1], tilt: 0, yaw: 0, scale: 64 });
    await c.frames(2);
    out.set = Object.assign({}, v.getCamera(cam));
    out.want = mid;
    v.toScreen(cam.x, cam.y, cam.h, s);
    out.middle = Array.from(s);
    out.size = c.size();
    out.caps = v.caps();
    out.yaws = [];
    for (var q = 0; q < 4; q++) {
      var want = (out.caps.yaw0 + q * 90 + 360) % 360;

      v.setCamera({ yaw: want });
      await c.frames(1);
      out.yaws.push([want, v.getCamera(cam).yaw]);
    }
    v.setCamera({ scale: out.caps.scaleMax });
    out.zoomIn = [out.caps.scaleMax, v.getCamera(cam).scale];
    v.setCamera({ scale: out.caps.scaleMin });
    out.zoomOut = [out.caps.scaleMin, v.getCamera(cam).scale];
    v.setCamera({ tilt: 90 });
    await c.frames(1);
    out.top = v.getCamera(cam).tilt;
    v.setCamera({ tilt: out.caps.tiltMin });
    await c.frames(1);
    out.side = v.getCamera(cam).tilt;

    return out;
  });

  var near = function (a, b, e) {
    return Math.abs(a - b) <= e;
  };

  check(
    "camera: set x, y read back",
    near(r.set.x, r.want[0], 0.05) && near(r.set.y, r.want[1], 0.05),
    JSON.stringify(r.set),
  );
  check(
    "camera: the point looked at is mid-screen",
    near(r.middle[0], r.size[0] / 2, 1.5) &&
      near(r.middle[1], r.size[1] / 2, 1.5),
    r.middle.slice(0, 2).map(Math.round) + " of " + r.size,
  );
  check(
    "camera: every yaw it can show, read back",
    r.yaws.every(function (y) {
      var d = Math.abs(y[0] - y[1]) % 360;

      return Math.min(d, 360 - d) < 0.5;
    }),
    JSON.stringify(r.yaws.map((y) => y.map(Math.round))),
  );
  check(
    "camera: scale to its caps, read back",
    near(r.zoomIn[1] / r.zoomIn[0], 1, 0.02) &&
      near(r.zoomOut[1] / r.zoomOut[0], 1, 0.02),
    JSON.stringify([r.zoomIn, r.zoomOut].map((z) => z.map(Math.round))),
  );
  check(
    "camera: tilt to the top and back",
    near(r.top, r.caps.tiltMax, 0.5) && near(r.side, r.caps.tiltMin, 0.5),
    r.top.toFixed(1) + ", " + r.side.toFixed(1),
  );
}

// every tile of the patch: its middle to the screen and picked again, from
// every yaw and from above. A middle another tile stands in front of is
// hidden, not wrong: the pick met something nearer along the same ray
async function picks() {
  var poses = await page.evaluate(function () {
    var caps = window.__c.view.caps(),
      out = [];

    for (var q = 0; q < 4; q++)
      out.push({ yaw: caps.yaw0 + q * 90, tilt: caps.tiltMin });
    out.push({ yaw: caps.yaw0, tilt: caps.tiltMax });

    return out;
  });

  for (var pose of poses) {
    await page.evaluate(async function (pose) {
      var c = window.__c,
        tiles = c.tiles(),
        mid = c.centre(tiles.slope[108]);

      c.view.setCamera({
        x: mid[0],
        y: mid[1],
        yaw: pose.yaw,
        tilt: pose.tilt,
        scale: c.view.caps().scaleMin,
      });
    }, pose);
    await settle();

    var r = await page.evaluate(function () {
      var c = window.__c,
        v = c.view,
        tiles = c.tiles(),
        size = c.size(),
        s = new Float64Array(3),
        out = {};

      ["flat", "slope", "cliff", "edge"].forEach(function (part) {
        var o = (out[part] = {
          seen: 0,
          same: 0,
          hidden: 0,
          wrong: [],
          inner: 0,
          legacy: 0,
          legacyOff: [],
        });

        tiles[part].forEach(function (tile) {
          var m = c.centre(tile);

          v.toScreen(m[0], m[1], m[2], s);
          if (s[0] < 2 || s[1] < 2 || s[0] > size[0] - 2 || s[1] > size[1] - 2)
            return;
          o.seen++;

          var p = c.pick(s[0], s[1]),
            ray = c.ray(s[0], s[1]),
            // t of the middle along the ray: by its height
            t = (m[2] - ray[2]) / ray[5];

          if (p.tile === tile) o.same++;
          else if (p.t < t - 1e-6) o.hidden++;
          else o.wrong.push([tile, p.tile, p.t, t]);

          if (c.rim(tile)) return;
          o.inner++;

          var l = c.legacy(s[0], s[1]);

          if (l === p.tile) o.legacy++;
          else if (o.legacyOff.length < 4) o.legacyOff.push([tile, p.tile, l]);
        });
      });

      return out;
    });

    var name = "pick: yaw " + Math.round(pose.yaw) + " tilt " + pose.tilt;

    for (var part of ["flat", "slope", "cliff", "edge"]) {
      var o = r[part];

      check(
        name + ", " + part,
        o.seen > 0 && o.wrong.length === 0,
        o.seen +
          " seen, " +
          o.same +
          " the tile, " +
          o.hidden +
          " hidden" +
          (o.wrong.length ? " WRONG " + JSON.stringify(o.wrong) : ""),
      );
      // the 2D view's own pick by its sprites' pixels: asserted on flat
      // ground; elsewhere a measurement (docs/view.md, Picking)
      if (kind === "2d")
        (part === "flat" ? check : note)(
          name + ", " + part + ": the 2D view's own pick agrees",
          o.legacy === o.inner,
          o.legacy +
            " of " +
            o.inner +
            " off the rim" +
            (o.legacyOff.length ? " " + JSON.stringify(o.legacyOff) : ""),
        );
    }
  }
}

async function highlights() {
  var r = await page.evaluate(async function () {
    var c = window.__c,
      v = c.view,
      HL = c.SHOWS.HIGHLIGHT,
      t = c.tiles().flat.slice(0, 3),
      out = {};

    var a = v.highlight(t, { fill: "rgba(255,0,0,0.4)" }),
      b = v.highlight(c.tiles().slope.slice(0, 5), { outline: true });

    await c.frames(2);
    out.on = t.every((x) => (v.probe(x) & HL) !== 0);
    out.outline = (v.probe(c.tiles().slope[2]) & HL) !== 0;
    v.unhighlight(a);
    v.unhighlight(b);
    await c.frames(2);
    out.off = t.every((x) => (v.probe(x) & HL) === 0);
    out.outlineOff = (v.probe(c.tiles().slope[2]) & HL) === 0;

    return out;
  });

  check("highlight: set", r.on && r.outline, JSON.stringify(r));
  check("highlight: cleared", r.off && r.outlineOff, JSON.stringify(r));
}

async function built() {
  var r = await page.evaluate(async function () {
    var c = window.__c,
      before,
      b;

    c.feed.clear();
    before = c.view.probe(c.world.tile(-9, -9));
    b = c.build(-9, -9);

    var fed = c.feed.has(b.tile, c.CHANGE.BUILDING);

    await c.frames(3);

    return {
      there: b.there,
      fed: fed,
      before: before,
      after: c.view.probe(b.tile),
      BUILDING: c.SHOWS.BUILDING,
    };
  });

  check("build: the world has it", r.there);
  check("build: the world's feed tells of it", r.fed);
  (kind === "3d" ? note : check)(
    "build: the view shows it",
    (r.before & r.BUILDING) === 0 && (r.after & r.BUILDING) !== 0,
    "probe before " + r.before + ", after " + r.after,
  );
}
