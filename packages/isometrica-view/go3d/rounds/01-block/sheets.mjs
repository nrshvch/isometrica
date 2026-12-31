/**
 * Round 01's sheets for the owner: every option drawn by the lab page
 * (3d.html?scene=round1) in headless Chromium at device scale 2, put
 * together into contact.png (4 options x day and night, the whole block)
 * and closeup.png (close on the houses: level 0 and 1 by day, level 0 at
 * night; the whole block at level 1), and the counts each option draws.
 *   node packages/isometrica-view/go3d/rounds/01-block/sheets.mjs [--texels=16]
 * Stills go to the git-ignored go3d/out/round1/.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";
import { launch, flag } from "isometrica/tools/world/page";

var here = path.dirname(fileURLToPath(import.meta.url)),
  root = path.join(here, "../../.."),
  LAB = path.join(root, "../../apps/lab"),
  OUT = path.join(root, "go3d/out/round1"),
  texels = flag("texels", "32"),
  OPTS = ["a", "b", "c", "d"],
  NAMES = { a: "A texel", b: "B faceted", c: "C soft toy", d: "D ink" };

fs.mkdirSync(OUT, { recursive: true });

var server = await createServer({
  root: LAB,
  configFile: path.join(LAB, "vite.config.js"),
  server: { port: 0, host: "127.0.0.1" },
  logLevel: "error",
});

await server.listen();

var base = server.resolvedUrls.local[0].replace(/\/$/, ""),
  browser = await launch(["--hide-scrollbars"]),
  errors = [],
  counts = {};

// one still: its PNG as a data URL, and what was drawn
async function still(opt, time, level, cam, w, h) {
  var page = await browser.newPage({
      viewport: { width: w, height: h },
      deviceScaleFactor: 2,
    }),
    q =
      "opt=" +
      opt +
      "&time=" +
      time +
      "&level=" +
      level +
      "&cam=" +
      cam +
      "&texels=" +
      texels;

  page.on("pageerror", (e) => errors.push(q + ": " + e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(q + ": " + m.text());
  });
  await page.goto(
    base + "/3d.html?scene=round1&still=1&w=" + w + "&h=" + h + "&" + q,
  );
  await page.waitForFunction("window.__ready === true", null, {
    timeout: 120000,
  });

  var png = await page.screenshot(),
    drawn = await page.evaluate("[window.__info, window.__facts]");

  fs.writeFileSync(
    path.join(OUT, [opt, time, level, cam].join("-") + ".png"),
    png,
  );
  await page.close();
  return {
    url: "data:image/png;base64," + png.toString("base64"),
    info: drawn[0],
    facts: drawn[1],
  };
}

// a sheet: rows of labelled stills, screenshot at device scale 2
async function sheet(file, title, rows, w, h) {
  var html =
    "<body style='margin:0;background:#202124;color:#eee;font:15px/1.3 system-ui,sans-serif'>" +
    "<div style='padding:10px 12px 4px;font-size:18px'>" +
    title +
    "</div><table style='border-spacing:6px'><tr><td></td>" +
    OPTS.map(
      (o) =>
        "<td style='text-align:center;font-weight:600'>" + NAMES[o] + "</td>",
    ).join("") +
    "</tr>";

  for (var r of rows)
    html +=
      "<tr><td style='writing-mode:vertical-rl;transform:rotate(180deg);text-align:center'>" +
      r.label +
      "</td>" +
      r.cells
        .map(
          (c) =>
            "<td><img src='" +
            c.url +
            "' style='width:" +
            w +
            "px;height:" +
            h +
            "px;display:block'></td>",
        )
        .join("") +
      "</tr>";
  html += "</table></body>";

  var page = await browser.newPage({
    viewport: { width: 4 * (w + 6) + 40, height: 200 },
    deviceScaleFactor: 2,
  });

  await page.setContent(html);
  await page.screenshot({ path: path.join(here, file), fullPage: true });
  await page.close();
}

var contact = [
    { label: "day", time: "day" },
    { label: "night", time: "night" },
  ],
  close = [
    { label: "level 0, day", time: "day", level: 0, cam: "close" },
    { label: "level 1, day", time: "day", level: 1, cam: "close" },
    { label: "level 0, night", time: "night", level: 0, cam: "close" },
    { label: "level 1, whole block", time: "day", level: 1, cam: "wide" },
  ];

for (var row of contact) {
  row.cells = [];
  for (var o of OPTS) {
    var s = await still(o, row.time, 0, "wide", 390, 250);

    row.cells.push(s);
    if (row.time === "day") counts[o + "0"] = s;
  }
}
for (row of close) {
  row.cells = [];
  for (o of OPTS) {
    s = await still(o, row.time, row.level, row.cam, 390, 250);
    row.cells.push(s);
    if (row.cam === "wide") counts[o + "1"] = s;
  }
}

await sheet(
  "contact.png",
  "Round 01 - the block: four directions, level 0, the same camera",
  contact,
  390,
  250,
);
await sheet(
  "closeup.png",
  "Round 01 - close on the houses, and the simplified level",
  close,
  390,
  250,
);

console.log(
  "option level  calls  drawn-tris  block-tris  tree-tris  buffer-KB  texture-KB  ink-segments",
);
for (o of OPTS)
  for (var l = 0; l < 2; l++) {
    var c = counts[o + l],
      f = c.facts;

    console.log(
      [
        o,
        l,
        c.info.calls,
        c.info.triangles,
        f.triangles,
        f.trees,
        (f.bytes / 1024).toFixed(0),
        (f.texture / 1024).toFixed(0),
        f.lines || 0,
      ]
        .map(String)
        .map((v) => v.padStart(6))
        .join(" "),
    );
  }
console.log(
  errors.length ? "console errors:\n" + errors.join("\n") : "no console errors",
);

await browser.close();
await server.close();
