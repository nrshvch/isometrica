/**
 * The spike's numbers (go3d step 02): the lab's city scene at each size and
 * layout in the container's Chromium, one row each - draw calls, triangles,
 * geometries, buffer bytes, build time, JS ms a frame (CPU side only: the
 * GPU here is software, its frame times are no evidence), and what one
 * building's change costs. node tools/go3d/measure.mjs [--quick]
 */
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";
import { launch } from "../world/page.mjs";

var here = path.dirname(fileURLToPath(import.meta.url)),
  root = path.join(here, "../.."),
  quick = process.argv.includes("--quick");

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

var server = await createServer({
  root: path.join(root, "lab"),
  configFile: path.join(root, "lab/vite.config.js"),
  server: { port: 0, host: "127.0.0.1" },
  logLevel: "error",
});

await server.listen();
var base = server.resolvedUrls.local[0].replace(/\/$/, "");
var browser = await launch(["--hide-scrollbars"]);

console.log(
  "| size | x | layout | chunk | cam | calls | tris | geoms | MB | gen ms | build ms | update ms | render ms | edit |",
);
console.log("|" + " --- |".repeat(14));

for (var r of quick ? RUNS.slice(3, 5) : RUNS) {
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

await browser.close();
await server.close();
