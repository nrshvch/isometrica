/**
 * npm run test:3d - the lab's 3D pages drawn in the container's Chromium
 * (software GL) at 640x400, dpr 1, and compared to go3d/goldens/<name>.png;
 * renderer.info counts and console errors asserted. --update writes the
 * goldens; --scene=<name> runs one (emblem: a firm's emblem read forwards
 * on a truck's sides, emblem.mjs). See .claude/skills/go3d/SKILL.md, section 3.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";
import { launch } from "../world/page.mjs";
import { flag } from "../world/page.mjs";
import { compare } from "./compare.mjs";
import { SCENES } from "./scenes.mjs";
import { emblem } from "./emblem.mjs";

var here = path.dirname(fileURLToPath(import.meta.url)),
  root = path.join(here, "../.."),
  GOLDENS = path.join(root, "go3d/goldens"),
  // git-ignored (go3d/.gitignore)
  OUT = path.join(root, "go3d/out"),
  update = process.argv.includes("--update"),
  only = flag("scene", null);

var server = await createServer({
    root: path.join(root, "lab"),
    configFile: path.join(root, "lab/vite.config.js"),
    server: { port: 0, host: "127.0.0.1" },
    logLevel: "error",
  }),
  failed = 0;

await server.listen();
var base = server.resolvedUrls.local[0].replace(/\/$/, "");
var browser = await launch(["--hide-scrollbars"]);

fs.mkdirSync(GOLDENS, { recursive: true });
fs.mkdirSync(OUT, { recursive: true });

for (var s of SCENES) {
  if (only && s.name !== only) continue;

  var errors = [],
    page = await browser.newPage({
      viewport: { width: 640, height: 400 },
      deviceScaleFactor: 1,
    });

  page.on("pageerror", function (e) {
    errors.push(e.message);
  });
  page.on("console", function (m) {
    if (m.type() === "error") errors.push(m.text());
  });
  await page.goto(base + "/3d.html?still=1&scene=" + s.scene + "&t=" + s.t);
  await page.waitForFunction("window.__ready === true", null, {
    timeout: 60000,
  });

  var png = await page.screenshot(),
    info = await page.evaluate("window.__info"),
    problems = [],
    file = path.join(GOLDENS, s.name + ".png");

  if (errors.length) problems.push("console errors: " + errors.join(" | "));
  if (info.calls < s.calls[0] || info.calls > s.calls[1])
    problems.push("draw calls " + info.calls + " outside " + s.calls);
  if (info.triangles < s.triangles[0] || info.triangles > s.triangles[1])
    problems.push("triangles " + info.triangles + " outside " + s.triangles);

  if (update) {
    fs.writeFileSync(file, png);
    console.log("wrote", file);
  } else if (!fs.existsSync(file)) {
    problems.push("no golden " + file + " (run with --update)");
  } else {
    var r = compare(fs.readFileSync(file), png);

    if (!r.ok) {
      fs.writeFileSync(path.join(OUT, s.name + ".actual.png"), png);
      if (r.diff)
        fs.writeFileSync(path.join(OUT, s.name + ".diff.png"), r.diff);
      problems.push(
        "picture differs: " +
          (r.reason || (r.fraction * 100).toFixed(3) + "% of pixels") +
          " (see " +
          OUT +
          ")",
      );
    }
  }

  console.log(
    (problems.length ? "FAIL " : "ok   ") + s.name,
    "calls=" + info.calls,
    "tris=" + info.triangles,
    problems.length ? "\n  " + problems.join("\n  ") : "",
  );
  if (problems.length) failed++;
  await page.close();
}

// a firm's emblem reads forwards on both sides of its truck (emblem.mjs)
if (!only || only === "emblem") {
  var e = await emblem(browser, base, flag("emblem-out", ""));

  console.log((e.ok ? "ok   " : "FAIL ") + "emblem", e.detail);
  if (!e.ok) failed++;
}

await browser.close();
await server.close();
process.exit(failed ? 1 : 0);
