/**
 * The spike's numbers (go3d step 02): the lab's city scene at each size and
 * layout in the container's Chromium, one row each - draw calls, triangles,
 * geometries, buffer bytes, build time, JS ms a frame (CPU side only: the
 * GPU here is software, its frame times are no evidence), and what one
 * building's change costs. node tools/go3d/measure.mjs [--quick]
 * --detail: step 02b's table instead - the detail scene (stand-in buildings
 * with levels, trees) beside the box city, at 1x, 4x, 16x, near and whole,
 * levels worked out for a 1080-pixel screen; --only=<pairs> keeps the rows
 * whose parameters are those (--only=x=1,cam=whole,scene=detail).
 */
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";
import { launch } from "../world/page.mjs";
import {
  BatchedMesh,
  BoxGeometry,
  Matrix4,
  MeshBasicMaterial,
  PerspectiveCamera,
} from "three";

var here = path.dirname(fileURLToPath(import.meta.url)),
  root = path.join(here, "../.."),
  LAB = path.join(root, "../../apps/lab"),
  quick = process.argv.includes("--quick"),
  detailed = process.argv.includes("--detail"),
  only = (process.argv.find((a) => a.startsWith("--only=")) || "").slice(7);

var RUNS = [
  { size: "tiny" },
  { size: "town" },
  { size: "city" },
  { size: "metropolis" },
  { size: "metropolis", layout: "instanced" },
  { size: "metropolis", layout: "chunked" },
  { size: "metropolis", chunk: 48 },
  { size: "metropolis", x: 4 },
  { size: "metropolis", x: 4, layout: "instanced" },
  { size: "metropolis", x: 16 },
  { size: "metropolis", x: 16, layout: "instanced" },
  { size: "metropolis", x: 16, layout: "chunked" },
  { size: "metropolis", x: 16, chunk: 48 },
  { size: "metropolis", x: 16, cam: "corner" },
  { size: "metropolis", x: 16, cam: "corner", layout: "instanced" },
  { size: "metropolis", x: 16, cam: "corner", chunk: 48 },
];

// step 02b: the box city, then the detail scene with every level drawn at
// level 0, by chunk (parts merged), and with parts instanced or batched
// windows and trees a size of the plan has (from the detail scene's facts)
var PARTS = {};

var DETAIL = [],
  ZERO = [];

[1, 4, 16].forEach(function (x) {
  ["near", "whole"].forEach(function (cam) {
    var at = { size: "metropolis", x: x, cam: cam, chunk: 48 },
      to24 = { chunk: 24 };

    DETAIL.push(Object.assign({ scene: "city" }, at));
    DETAIL.push(Object.assign({ scene: "city" }, at, to24));
    ["merged", "instanced", "mixed"].forEach(function (parts) {
      DETAIL.push(Object.assign({ scene: "detail", parts: parts }, at));
      DETAIL.push(Object.assign({ scene: "detail", parts: parts }, at, to24));
    });
    DETAIL.push(
      Object.assign({ scene: "detail", parts: "mixed", px: "1" }, at),
    );
    // a BatchedMesh with instances to draw stalls the container's software
    // GL for minutes: only where no chunk is at level 0
    if (cam === "whole")
      DETAIL.push(Object.assign({ scene: "detail", parts: "batched" }, at));
    // every chunk at level 0, last: the heaviest
    ZERO.push(
      Object.assign({ scene: "detail", lod: "0", parts: "merged" }, at),
    );
    ZERO.push(Object.assign({ scene: "detail", lod: "0", parts: "mixed" }, at));
  });
});
DETAIL = DETAIL.concat(ZERO);

var server = await createServer({
  root: LAB,
  configFile: path.join(LAB, "vite.config.js"),
  server: { port: 0, host: "127.0.0.1" },
  logLevel: "error",
});

await server.listen();
var base = server.resolvedUrls.local[0].replace(/\/$/, "");
var browser = await launch(["--hide-scrollbars"]);

if (detailed)
  console.log(
    "| x | cam | scene | chunk | calls | tris | levels | MB | build ms | update ms | render ms | edit |\n" +
      "|" +
      " --- |".repeat(12),
  );
else {
  console.log(
    "| size | x | layout | chunk | cam | calls | tris | geoms | MB | gen ms | build ms | update ms | render ms | edit |",
  );
  console.log("|" + " --- |".repeat(14));
}

var rows = (detailed ? DETAIL : quick ? RUNS.slice(3, 5) : RUNS).filter(
  function (r) {
    // --only=x=1,cam=whole: every pair as the row has it ("-" for unset)
    return (
      !only ||
      only.split(",").every(function (pair) {
        var kv = pair.split("=");

        return String(r[kv[0]] === undefined ? "-" : r[kv[0]]) === kv[1];
      })
    );
  },
);

for (var r of rows) {
  if (detailed) {
    await detailRow(r);
    continue;
  }
  var page = await browser.newPage({
      viewport: { width: 640, height: 400 },
      deviceScaleFactor: 1,
    }),
    errors = [],
    q = new URLSearchParams(
      Object.assign({ scene: "city", still: "1", t: "1" }, r),
    );

  page.on("pageerror", function (e) {
    errors.push(e.message);
  });
  await page.goto(base + "/3d.html?" + q);
  await page.waitForFunction("window.__ready === true", null, {
    timeout: 300000,
  });

  var facts = await page.evaluate("window.__facts"),
    bench = await page.evaluate("window.__bench(" + (quick ? 5 : 20) + ")"),
    edit = await page.evaluate(
      "window.__edit(" + JSON.stringify(r.layout ? "" : "remerge") + ", 10)",
    ),
    inPlace = r.layout
      ? null
      : await page.evaluate("window.__edit('inplace', 10)"),
    geoms = bench.info.geometries;

  console.log(
    "| " +
      [
        r.size,
        facts.x,
        facts.layout,
        facts.chunk,
        r.cam || "whole",
        bench.info.calls,
        bench.info.triangles,
        geoms,
        (facts.bytes / 1048576).toFixed(1),
        facts.generateMs.toFixed(0),
        facts.buildMs.toFixed(0),
        bench.updateMs.toFixed(2),
        bench.renderMs.toFixed(2),
        (inPlace
          ? "remerge " +
            edit.editMs.toFixed(2) +
            "+" +
            edit.renderMs.toFixed(1) +
            " ms " +
            (edit.bytes / 1024).toFixed(0) +
            " KB; in place " +
            inPlace.editMs.toFixed(3) +
            "+" +
            inPlace.renderMs.toFixed(1) +
            " ms " +
            inPlace.bytes +
            " B"
          : edit.editMs.toFixed(3) +
            "+" +
            edit.renderMs.toFixed(1) +
            " ms " +
            edit.bytes +
            " B") + (errors.length ? " ERRORS: " + errors.join(" | ") : ""),
      ].join(" | ") +
      " |",
  );
  console.error(
    "  buildings " + facts.buildings,
    "roads " + facts.roads,
    "cars " + facts.cars,
    "traffic " + facts.traffic,
  );
  await page.close();
}

// one row of step 02b's table
async function detailRow(r) {
  var page = await browser.newPage({
      viewport: { width: 640, height: 400 },
      deviceScaleFactor: 1,
    }),
    errors = [],
    heavy = r.lod === "0" && r.x > 1,
    q = new URLSearchParams(
      Object.assign({ still: "1", t: "1", lodpx: "1080" }, r),
    );

  page.on("pageerror", function (e) {
    errors.push(e.message);
  });
  try {
    await page.goto(base + "/3d.html?" + q);
    await page.waitForFunction("window.__ready === true", null, {
      timeout: 300000,
    });

    var facts = await page.evaluate("window.__facts"),
      bench = await page.evaluate(
        "window.__bench(" + (heavy ? 2 : quick ? 3 : 10) + ")",
      ),
      levels = await page.evaluate("window.__levels ? window.__levels() : ''"),
      edit =
        r.scene === "detail"
          ? await page.evaluate("window.__edit('', " + (heavy ? 2 : 5) + ")")
          : await page.evaluate("window.__edit('inplace', 5)"),
      label =
        r.scene === "city"
          ? "box"
          : "lod " +
            (r.lod || "auto") +
            (r.parts ? " " + r.parts : "") +
            (r.px ? " px" + r.px : "");

    facts = await page.evaluate("window.__facts");
    if (facts.own) PARTS[r.x] = facts.own.windows + facts.own.trees;
    console.log(
      "| " +
        [
          r.x,
          r.cam,
          label,
          r.chunk,
          bench.info.calls,
          bench.info.triangles,
          levels,
          (facts.bytes / 1048576).toFixed(1),
          facts.buildMs.toFixed(0),
          bench.updateMs.toFixed(2),
          bench.renderMs.toFixed(2),
          edit.editMs.toFixed(2) +
            "+" +
            edit.renderMs.toFixed(1) +
            " ms " +
            (edit.bytes / 1024).toFixed(0) +
            " KB" +
            (errors.length ? " ERRORS: " + errors.join(" | ") : ""),
        ].join(" | ") +
        " |",
    );
  } catch (e) {
    console.log(
      "| " +
        [r.x, r.cam, r.scene, r.chunk].join(" | ") +
        " | FAILED: " +
        e.message.split("\n")[0] +
        (errors.length ? " " + errors.join(" | ") : "") +
        " |",
    );
  }
  await page.close();
}

await browser.close();
await server.close();
if (detailed) batchedCost();

/**
 * What one BatchedMesh of every window and tree costs the CPU, in Node (it
 * cannot be drawn here): its per-instance cull and draw list each pass, an
 * instance's edit, the textures it uploads.
 */
function batchedCost() {
  console.log(
    "\n| x | instances | cull a pass ms | edit ms | matrices KB | indirect KB |",
  );
  console.log("|" + " --- |".repeat(6));
  Object.keys(PARTS).forEach(function (x) {
    var n = PARTS[x],
      side = Math.ceil(Math.sqrt(n)),
      bm = new BatchedMesh(n, 64, 128, new MeshBasicMaterial()),
      g = bm.addGeometry(new BoxGeometry(0.2, 0.2, 0.05)),
      m = new Matrix4(),
      cam = new PerspectiveCamera(40, 1.6, 0.1, 5000),
      best = Infinity,
      edit = Infinity;

    bm.sortObjects = false;
    for (var i = 0; i < n; i++) {
      bm.addInstance(g);
      m.makeTranslation((i % side) * 0.5, 0, ((i / side) | 0) * 0.5);
      bm.setMatrixAt(i, m);
    }
    cam.position.set(side * 0.25, side * 0.3, side * 0.6);
    cam.lookAt(side * 0.25, 0, side * 0.25);
    cam.updateMatrixWorld();
    for (var k = 0; k < 10; k++) {
      var t = performance.now();

      bm._updateDrawParameters(cam, bm.geometry, bm.material);
      best = Math.min(best, performance.now() - t);
      t = performance.now();
      bm.deleteInstance(k);
      bm.addInstance(g);
      bm.setMatrixAt(k, m);
      edit = Math.min(edit, performance.now() - t);
    }
    console.log(
      "| " +
        [
          x,
          n,
          best.toFixed(2),
          edit.toFixed(2),
          (bm._matricesTexture.image.data.byteLength / 1024).toFixed(0),
          (bm._indirectTexture.image.data.byteLength / 1024).toFixed(0),
        ].join(" | ") +
        " |",
    );
  });
}
