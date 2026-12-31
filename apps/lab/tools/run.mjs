/**
 * npm run test:3d - the lab's 3D pages drawn in the container's Chromium
 * (software GL) at 640x400, dpr 1, and compared to goldens/<name>.png;
 * renderer.info counts and console errors asserted. --update writes the
 * goldens; --scene=<name> runs one (emblem: a firm's emblem read forwards
 * on a truck's sides, emblem.mjs). The ground page's scenes (GROUNDS), side
 * by side, their ground's triangles also against goldens/ground.json,
 * and written to out/<scene>.triangles.txt - two builds' to diff. A scene
 * there is none of, and a golden or a number no scene is held to, fail.
 * See .claude/skills/go3d/SKILL.md, section 3.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";
import { oneOf, takes } from "isometrica/tools/args";
import { launch, flag, SEED } from "isometrica/tools/world/page";
import { compare } from "isometrica/tools/go3d/compare";
import { SCENES, GROUNDS } from "./scenes.mjs";
import { emblem } from "./emblem.mjs";

var here = path.dirname(fileURLToPath(import.meta.url)),
  LAB = path.join(here, ".."),
  GOLDENS = path.join(here, "goldens"),
  // git-ignored
  OUT = path.join(here, "out"),
  NUMBERS = path.join(GOLDENS, "ground.json"),
  // pages of the ground at once at most: each makes an Earth, twice (its
  // worker's too)
  PAGES = 4,
  update = process.argv.includes("--update"),
  only = flag("scene", null),
  // every picture there is
  shots = SCENES.concat(
    GROUNDS.flatMap(function (g) {
      return g.shots;
    }),
  ).map(function (s) {
    return s.name;
  });

takes(["--update", "--scene=", "--emblem-out="]);
if (only !== null) oneOf("scene", only, shots.concat("emblem"));

var server = await createServer({
    root: LAB,
    configFile: path.join(LAB, "vite.config.js"),
    // (a file saved meanwhile reloads no page)
    server: { port: 0, host: "127.0.0.1", hmr: false, watch: null },
    logLevel: "error",
  }),
  failed = 0;

await server.listen();
var base = server.resolvedUrls.local[0].replace(/\/$/, "");
var browser = await launch(["--hide-scrollbars"]);

fs.mkdirSync(GOLDENS, { recursive: true });
fs.mkdirSync(OUT, { recursive: true });

// a page of the scenes' size, what it says is wrong gathered in errors
async function open(errors) {
  var page = await browser.newPage({
    viewport: { width: 640, height: 400 },
    deviceScaleFactor: 1,
  });

  page.on("pageerror", function (e) {
    errors.push(e.message);
  });
  page.on("console", function (m) {
    if (m.type() === "error") errors.push(m.text());
  });

  return page;
}

// what is wrong with s's picture as page has it now, info its counts (its
// golden written with --update)
async function look(page, s, info, errors) {
  var png = await page.screenshot(),
    problems = [],
    file = path.join(GOLDENS, s.name + ".png");

  if (errors.length) problems.push("console errors: " + errors.join(" | "));
  if (info.calls < s.calls[0] || info.calls > s.calls[1])
    problems.push("draw calls " + info.calls + " outside " + s.calls);
  if (info.triangles < s.triangles[0] || info.triangles > s.triangles[1])
    problems.push("triangles " + info.triangles + " outside " + s.triangles);

  // (always: two builds' pictures to diff, as the triangles)
  fs.writeFileSync(path.join(OUT, s.name + ".actual.png"), png);
  if (update) {
    fs.writeFileSync(file, png);
    console.log("wrote", file);
  } else if (!fs.existsSync(file)) {
    problems.push("no golden " + file + " (run with --update)");
  } else {
    var r = compare(fs.readFileSync(file), png);

    if (!r.ok) {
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

  return problems;
}

function say(name, detail, problems) {
  console.log(
    (problems.length ? "FAIL " : "ok   ") + name,
    detail,
    problems.length ? "\n  " + problems.join("\n  ") : "",
  );
  if (problems.length) failed++;
}

function counts(info) {
  return "calls=" + info.calls + " tris=" + info.triangles;
}

for (var s of SCENES) {
  if (only && s.name !== only) continue;

  var errors = [],
    page = await open(errors);

  await page.goto(base + "/3d.html?still=1&scene=" + s.scene + "&t=" + s.t);
  await page.waitForFunction("window.__ready === true", null, {
    timeout: 60000,
  });

  var info = await page.evaluate("window.__info");

  say(s.name, counts(info), await look(page, s, info, errors));
  await page.close();
}

var kept = fs.existsSync(NUMBERS)
  ? JSON.parse(fs.readFileSync(NUMBERS, "utf8"))
  : {};

// what of the ground's numbers is not as kept: a line a chunk's mesh
function drifted(was, is) {
  var out = [];

  new Set(Object.keys(was).concat(Object.keys(is))).forEach(function (chunk) {
    var a = JSON.stringify((was[chunk] || {}).ground),
      b = JSON.stringify((is[chunk] || {}).ground);

    if (a !== b) out.push("chunk " + chunk + ": was " + a + ", is " + b);
  });

  return out;
}

async function ground(g) {
  var errors = [],
    shots = g.shots.filter(function (s) {
      return !only || s.name === only;
    }),
    page = await open(errors);

  try {
    await page.addInitScript(SEED);
    await page.goto(
      base + "/ground.html?scene=" + g.scene + "&shot=" + shots[0].name,
    );
    // (an error of the page's own: it will never be ready)
    await Promise.race([
      page.waitForFunction("window.__ready === true", null, {
        timeout: 180000,
      }),
      page.waitForEvent("pageerror", { timeout: 0 }).then(function (e) {
        throw e;
      }),
    ]);
    for (var s of shots) {
      var info = await page.evaluate("window.__shoot('" + s.name + "')");

      say(s.name, counts(info), await look(page, s, info, errors));
    }

    var is = await page.evaluate("window.__numbers()"),
      lines = await page.evaluate("window.__triangles()"),
      problems = update ? [] : drifted(kept[g.scene] || {}, is);

    fs.writeFileSync(
      path.join(OUT, g.scene + ".triangles.txt"),
      lines.join("\n") + "\n",
    );
    if (update) kept[g.scene] = is;
    say(g.scene + "'s ground", "cast=" + lines.length, problems);
  } catch (e) {
    say(g.scene, "", [e.message]);
  }
  await page.close();
}

// what is kept of a scene that is gone: held to nothing, it would say it was
var left = fs
  .readdirSync(GOLDENS)
  .filter(function (file) {
    return file.endsWith(".png") && !shots.includes(file.slice(0, -4));
  })
  .concat(
    // (--update writes these anew)
    Object.keys(update ? {} : kept)
      .filter(function (scene) {
        return !GROUNDS.some(function (g) {
          return g.scene === scene;
        });
      })
      .map(function (scene) {
        return path.basename(NUMBERS) + ": " + scene;
      }),
  );

say(
  "every golden has its scene",
  shots.length,
  left.map(function (what) {
    return what + " has none";
  }),
);

var grounds = GROUNDS.filter(function (g) {
  return (
    !only ||
    g.shots.some(function (s) {
      return s.name === only;
    })
  );
});

await Promise.all(
  Array.from({ length: Math.min(PAGES, os.cpus().length) }, async function () {
    while (grounds.length) await ground(grounds.shift());
  }),
);

if (update) {
  // (in the scenes' order, whichever was done first)
  var sorted = {};

  GROUNDS.forEach(function (g) {
    if (kept[g.scene]) sorted[g.scene] = kept[g.scene];
  });
  fs.writeFileSync(NUMBERS, JSON.stringify(sorted, null, 2) + "\n");
  console.log("wrote", NUMBERS);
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
