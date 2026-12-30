/**
 * node tools/go3d/turntable.mjs [--model=<id or part of one>] [--out=<dir>]
 * [--cell=320x240] [--colour=<key>] - the lab's models page
 * (apps/lab/models) drawn in headless Chromium (software GL): each model a
 * sheet, <out>/<id>.jpg - eight yaws at two tilts, then its three levels,
 * from above, with the sun behind it, and small as the game shows it.
 * What the go3d model verifier and a step's report look at. --one=<file>
 * with --yaw= --tilt= --d= --x= --z= (the point looked at) --level=
 * --size=WxH: a single picture (png).
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";
import { launch, flag } from "../world/page.mjs";

var here = path.dirname(fileURLToPath(import.meta.url)),
  root = path.join(here, "../.."),
  LAB = path.join(root, "../../apps/lab"),
  only = flag("model", ""),
  out = path.resolve(flag("out", path.join(root, "go3d/out/models"))),
  cell = flag("cell", "320x240").split("x").map(Number),
  colour = flag("colour", ""),
  one = flag("one", "");

var server = await createServer({
  root: LAB,
  configFile: path.join(LAB, "vite.config.js"),
  server: { port: 0, host: "127.0.0.1" },
  logLevel: "error",
});

await server.listen();

var base = server.resolvedUrls.local[0].replace(/\/$/, ""),
  browser = await launch(["--hide-scrollbars"]),
  size = one ? flag("size", "1280x800").split("x").map(Number) : cell,
  page = await browser.newPage({
    viewport: { width: size[0], height: size[1] },
    deviceScaleFactor: 1,
  }),
  errors = [];

page.on("pageerror", function (e) {
  errors.push(e.message);
});
page.on("console", function (m) {
  if (m.type() === "error") errors.push(m.text());
});
await page.goto(base + "/models.html?still=1&w=" + size[0] + "&h=" + size[1]);
await page.waitForFunction("window.__ready === true", null, { timeout: 60000 });

var models = (await page.evaluate("window.__models")).filter(function (m) {
  return m.id.indexOf(only) >= 0;
});

async function shot(o) {
  var facts = await page.evaluate(function (x) {
    return window.__show(x);
  }, o);

  return { png: await page.screenshot(), facts: facts };
}

fs.mkdirSync(out, { recursive: true });
if (one) {
  var m0 = models[0],
    r = await shot({
      model: m0.id,
      level: +flag("level", "0"),
      colour: colour || m0.colours[0] || "",
      yaw: +flag("yaw", "35"),
      tilt: +flag("tilt", "30"),
      d: +flag("d", "0"),
      x: +flag("x", "0"),
      z: +flag("z", "0"),
      all: flag("all", "0") === "1",
      shade: flag("shade", "0") === "1",
    });

  fs.writeFileSync(path.resolve(one), r.png);
  console.log(JSON.stringify(r.facts));
} else {
  // the sheet is put together by a page of its own: the cells as images
  var sheet = await browser.newPage({
    viewport: { width: cell[0] * 8, height: cell[1] * 3 },
    deviceScaleFactor: 1,
  });

  for (var m of models) {
    var cells = [],
      key = colour || m.colours[0] || "",
      first = null,
      levels = [];

    for (var tilt of [22, 50])
      for (var k = 0; k < 8; k++)
        cells.push({
          model: m.id,
          level: 0,
          colour: key,
          yaw: k * 45 + 20,
          tilt: tilt,
          d: 0,
          all: false,
          shade: false,
        });
    for (var level of [0, 1, 2])
      cells.push({
        model: m.id,
        level: level,
        colour: key,
        yaw: 35,
        tilt: 30,
        d: 0,
        all: false,
        shade: false,
      });
    cells.push(
      {
        model: m.id,
        level: 0,
        colour: key,
        yaw: 0,
        tilt: 90,
        d: 0,
        all: false,
        shade: false,
      },
      {
        model: m.id,
        level: 0,
        colour: key,
        yaw: 35,
        tilt: 30,
        d: 0,
        all: false,
        shade: true,
      },
      {
        model: m.id,
        level: 0,
        colour: m.colours[1] || key,
        yaw: 215,
        tilt: 30,
        d: 0,
        all: false,
        shade: false,
      },
      // as the game shows it: its nearest zoom (10 tiles off, on a
      // 1000-pixel screen: this cell a part of that), then its levels' own
      {
        model: m.id,
        level: 0,
        colour: key,
        yaw: 35,
        tilt: 45,
        d: (10 * cell[1]) / 1000,
        all: false,
        shade: false,
      },
      {
        model: m.id,
        level: 1,
        colour: key,
        yaw: 35,
        tilt: 45,
        d: (60 * cell[1]) / 1000,
        all: false,
        shade: false,
      },
    );

    var urls = [];

    for (var c of cells) {
      var s = await shot(c);

      if (first === null) first = s.facts;
      if (c.tilt === 30 && c.yaw === 35 && !c.shade) levels[c.level] = s.facts;
      urls.push("data:image/png;base64," + s.png.toString("base64"));
    }
    await sheet.setContent(
      '<body style="margin:0;background:#222;display:grid;grid-template-columns:repeat(8,' +
        cell[0] +
        'px)">' +
        urls
          .map(function (u) {
            return '<img src="' + u + '" style="display:block">';
          })
          .join("") +
        "</body>",
    );
    await sheet.waitForFunction(
      "Array.from(document.images).every(function (i) { return i.complete; })",
    );

    var file = path.join(out, m.id.replace(/\//g, "-") + ".jpg");

    fs.writeFileSync(
      file,
      await sheet.screenshot({ type: "jpeg", quality: 82 }),
    );
    console.log(
      m.id,
      "triangles " + first.levels.join(" / "),
      "bytes " +
        levels
          .map(function (f) {
            return f.bytes;
          })
          .join(" / "),
      "calls " + first.calls,
      "->",
      path.relative(process.cwd(), file),
    );
  }
}
if (errors.length) console.log("console errors:\n  " + errors.join("\n  "));
await browser.close();
await server.close();
process.exit(errors.length ? 1 : 0);
