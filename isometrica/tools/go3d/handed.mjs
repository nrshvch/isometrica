/**
 * go3d 10e: which way round the running game shows the world - measured
 * through the view contract (toScreen) at the opening view, at 2D's four
 * sides and from above; the cars' side of their road; the sun. Prints
 * JSON; --shot=<file> writes the opening view's picture, --layout=<file>
 * (--near=, --thumb=: a road close by, a thumbnail) the town from 2D's side beside 2D's own layout of the same tiles.
 *   node isometrica/tools/go3d/handed.mjs [--seed=9] [--shot=f.png]
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";
import { PNG } from "pngjs";
import { flag, launch, seeded } from "../world/page.mjs";

var here = path.dirname(fileURLToPath(import.meta.url)),
  root = path.join(here, "../../../city-sim"),
  server = await createServer({
    root: root,
    configFile: path.join(root, "vite.config.js"),
    logLevel: "error",
    server: { port: 0, host: "127.0.0.1" },
  });

await server.listen();

var base = server.resolvedUrls.local[0].replace(/\/$/, ""),
  browser = await launch(["--hide-scrollbars"]),
  context = await browser.newContext({
    viewport: { width: 1000, height: 700 },
    deviceScaleFactor: 1,
  }),
  page = await context.newPage(),
  shot = flag("shot", "");

await page.addInitScript(seeded(+flag("seed", "9")));
await page.goto(base + "/?debug=off");
await page.waitForFunction(
  "window.world3d && window.world3d.view && window.world3d.view.progress() >= 1",
  null,
  { timeout: 120000 },
);

async function settle() {
  await page.evaluate(async function () {
    var v = window.world3d.view;

    for (var i = 0; i < 900 && v.progress() < 1; i++)
      await new Promise(requestAnimationFrame);
    for (i = 0; i < 300 && !v.shade.idle(); i++)
      await new Promise(requestAnimationFrame);
    await new Promise(requestAnimationFrame);
  });
}

// a step along +x, +y and up on the screen, CSS px (y down the screen)
function axes() {
  var v = window.world3d.view,
    c = v.getCamera({}),
    o = v.toScreen(c.x, c.y, c.h, [0, 0, 0]),
    r = function (a) {
      return [
        Math.round((a[0] - o[0]) * 10) / 10,
        Math.round((a[1] - o[1]) * 10) / 10,
      ];
    };

  return {
    yaw: Math.round(c.yaw * 10) / 10,
    tilt: c.tilt,
    "+x": r(v.toScreen(c.x + 1, c.y, c.h, [0, 0, 0])),
    "+y": r(v.toScreen(c.x, c.y + 1, c.h, [0, 0, 0])),
    up: r(v.toScreen(c.x, c.y, c.h + 4, [0, 0, 0])),
  };
}

await settle();

var out = { opening: await page.evaluate(axes) };

if (shot) await page.screenshot({ path: shot });

// the cars: of each driving straight, which side of its road's middle it
// is on by its heading, in the world (2D's rightOf: (dy, -dx)) and as seen
out.cars = await page.evaluate(async function () {
  var w = window.world3d,
    v = w.view,
    t = w.traffic,
    was = new Map(),
    world = { right: 0, left: 0 },
    seen = { right: 0, left: 0 };

  function each(fn) {
    t.agents.forEach(function (car) {
      if (!car.asleep && car.driver) fn(car, car.driver.x, car.driver.y);
    });
  }
  for (var n = 0; n < 40; n++) {
    await new Promise(requestAnimationFrame);
    t.frame(500, performance.now());
  }
  each(function (car, x, y) {
    was.set(car, [x, y]);
  });
  for (n = 0; n < 6; n++) {
    await new Promise(requestAnimationFrame);
    t.frame(100, performance.now());
  }
  each(function (car, x, y) {
    var a = was.get(car);

    if (!a) return;

    var dx = x - a[0],
      dy = y - a[1],
      l = Math.hypot(dx, dy);

    // going straight along an axis
    if (l < 0.02 || Math.min(Math.abs(dx), Math.abs(dy)) > l * 0.02) return;
    dx /= l;
    dy /= l;

    // the road's middle beside it (a tile's middle is a whole number here)
    var mx = Math.abs(dx) > 0.5 ? x : Math.round(x),
      my = Math.abs(dx) > 0.5 ? Math.round(y) : y,
      side = (x - mx) * dy + (y - my) * -dx;

    if (Math.abs(side) < 0.05) return;
    world[side > 0 ? "right" : "left"]++;

    var h = v.getCamera({}).h,
      p = v.toScreen(x + 0.5, y + 0.5, h, [0, 0, 0]),
      q = v.toScreen(x + 0.5 + dx, y + 0.5 + dy, h, [0, 0, 0]),
      m = v.toScreen(mx + 0.5, my + 0.5, h, [0, 0, 0]),
      sx = q[0] - p[0],
      sy = q[1] - p[1],
      // on the screen (y down) the right of going (sx, sy) is (-sy, sx)
      s = (p[0] - m[0]) * -sy + (p[1] - m[1]) * sx;

    seen[s > 0 ? "right" : "left"]++;
  });

  return { world: world, seen: seen };
});

// 2D's four sides (turns 0..3: yaws 225, 135, 45, 315, tilt 30) and above
out.sides = [];
for (var yaw of [225, 135, 45, 315]) {
  await page.evaluate(function (y) {
    window.world3d.view.setCamera({ yaw: y, tilt: 30 });
  }, yaw);
  out.sides.push(await page.evaluate(axes));
}
for (yaw of [0, 180]) {
  await page.evaluate(function (y) {
    window.world3d.view.setCamera({ yaw: y, tilt: 90 });
  }, yaw);
  out.sides.push(await page.evaluate(axes));
}

// the sun at ten (the hour held) as the view has it ([x, up, y]), and
// where its light stands on the screen from above with north (+y) up
out.sun = await page.evaluate(function () {
  var v = window.world3d.view;

  return { dir: v.sky.dir.map((d) => Math.round(d * 1000) / 1000) };
});

// --layout=<png>: the town from 2D's unturned side at 2D's tilt, and
// beside it the same tiles laid out by 2D's own projection (engine
// render/cameras.js side: x a pixel across and half up, y a pixel back
// and half up) from the core's buildings - roads grey, buildings white
var layout = flag("layout", "");

if (layout) {
  await page.evaluate(function () {
    window.world3d.view.setCamera({ yaw: 225, tilt: 30, scale: 14 });
  });
  await settle();

  var W = 1000,
    H = 700,
    left = PNG.sync.read(await page.screenshot()),
    town = await page.evaluate(function () {
      var w = window.world3d,
        c = w.view.getCamera({}),
        list = [];

      Object.values(w.core.world.buildings.buildings).forEach(function (b) {
        var x = b.tile & 0xffff,
          y = b.tile >>> 16,
          turned = (b.rotation | 0) & 1;

        if (Math.abs(x - c.x) > 60 || Math.abs(y - c.y) > 60) return;
        if (b.data.classCode === 2) return;
        list.push([
          x - c.x,
          y - c.y,
          turned ? b.data.sizeY : b.data.sizeX,
          turned ? b.data.sizeX : b.data.sizeY,
          b.data.classCode === 1 ? 1 : 0,
        ]);
      });
      return { list: list, a: c.scale / Math.SQRT2 };
    }),
    sheet = new PNG({ width: W * 2, height: H });

  for (var i = 0; i < W * 2 * H; i++)
    sheet.data.set(
      i % (W * 2) < W ? [0, 0, 0, 255] : [58, 104, 44, 255],
      i * 4,
    );
  PNG.bitblt(left, sheet, 0, 0, W, H, 0, 0);
  // a tile's diamond, filled: every pixel whose ground point is in it
  town.list.forEach(function (b) {
    var col = b[4] ? [120, 122, 126] : [236, 236, 232],
      a = town.a,
      r = Math.ceil((b[2] + b[3]) * a) + 2,
      mx = (b[0] + b[2] / 2 - (b[1] + b[3] / 2)) * a,
      my = (-(b[0] + b[2] / 2 + b[1] + b[3] / 2) * a) / 2;

    for (var py = -r; py <= r; py++)
      for (var px = -r; px <= r; px++) {
        // back from the screen to the ground: sx = (x - y) a, sy = -(x + y) a / 2
        var sx = mx + px,
          sy = my + py,
          x = (sx / a - (2 * sy) / a) / 2,
          y = (-sx / a - (2 * sy) / a) / 2,
          X = Math.round(W + W / 2 + sx),
          Y = Math.round(H / 2 + sy);

        if (
          x < b[0] + 0.06 ||
          y < b[1] + 0.06 ||
          x > b[0] + b[2] - 0.06 ||
          y > b[1] + b[3] - 0.06 ||
          X < W ||
          X >= W * 2 ||
          Y < 0 ||
          Y >= H
        )
          continue;
        sheet.data.set(col.concat(255), (Y * W * 2 + X) * 4);
      }
  });
  fs.writeFileSync(layout, PNG.sync.write(sheet));
  await page.evaluate(function () {
    window.world3d.view.setCamera({ yaw: 225, tilt: 45, scale: 0 });
  });
}

// --near=<png>: a road with a car on it from the opening side, close
var near = flag("near", "");

if (near) {
  await page.evaluate(function () {
    var w = window.world3d,
      car = w.traffic.agents.find((c) => !c.asleep && c.driver);

    w.view.setCamera({
      x: car.driver.x + 0.5,
      y: car.driver.y + 0.5,
      yaw: 225,
      tilt: 50,
      scale: 60,
    });
  });
  await settle();
  await page.screenshot({ path: near });
}

// --thumb=<png>: a catalogue code's thumbnail (--code=, the croft's)
var thumb = flag("thumb", "");

if (thumb) {
  var url = await page.evaluate(function (code) {
    return window.world3d.view.thumbnail(code);
  }, +flag("code", "4013"));

  fs.writeFileSync(thumb, Buffer.from(url.split(",")[1], "base64"));
}

console.log("opening", JSON.stringify(out.opening));
console.log("cars", JSON.stringify(out.cars));
out.sides.forEach((s) => console.log("side", JSON.stringify(s)));
console.log("sun", JSON.stringify(out.sun));
await browser.close();
await server.close();
process.exit(0);
