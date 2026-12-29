/**
 * node isometrica/lab/ground-3d/run.mjs <scene> [--pictures] [--scale=2]
 *   [--mesh=<file>] [--write]
 *
 * The game served with the prototype in it (hooks.mjs), a scene of
 * scenes.json dug, its mesh checked (check.mjs), and with --pictures its
 * views drawn to out/ here (software GL). `untouched` is also compared with
 * today's mesh, triangle for triangle. The result is held against reference/
 * (--write writes it); --mesh writes the mesh itself, for `missing` (check.mjs).
 */
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { createServer } from "vite";
import { flag, launch, seeded } from "../../tools/world/page.mjs";
import { solidOf, meshOf, groundOf } from "./hooks.mjs";
import { ballOf, hashOf, missing, openEdges, piercings } from "./check.mjs";

const here = import.meta.dirname,
  root = path.join(here, "../../.."),
  name = process.argv[2],
  scene = JSON.parse(fs.readFileSync(path.join(here, "scenes.json")))[name],
  pictures = process.argv.includes("--pictures"),
  out = path.join(here, "out"),
  // the place, tiles
  X = 35142,
  Y = 32887;

if (scene === undefined) throw new Error("no scene " + name);

const FILES = {
  "terragen/solid.js": (code) => solidOf(code, scene.edits),
  "view3d/solidmesh.js": (code) => meshOf(code, scene.edits, scene.noise),
  "view3d/ground.js": (code) =>
    groundOf(code) +
    '\nimport { Mesh as WM, MeshBasicMaterial as WB } from "three";\n' +
    "globalThis.__wire = { WM, WB };\n",
};

// the game's page with the prototype in it, or as it is; f(page)
async function play(prototype, f) {
  const server = await createServer({
    root: path.join(root, "city-sim"),
    configFile: path.join(root, "city-sim/vite.config.js"),
    logLevel: "error",
    cacheDir: path.join(
      root,
      "node_modules/.cache/ground-3d",
      String(prototype),
    ),
    plugins: [
      {
        name: "ground-3d",
        enforce: "pre",
        transform(code, id) {
          const file = Object.keys(FILES).find((n) =>
            id.split("?")[0].endsWith(n),
          );

          return prototype && file ? FILES[file](code) : undefined;
        },
      },
    ],
    server: { port: 0, host: "127.0.0.1" },
  });

  await server.listen();

  const browser = await launch(["--hide-scrollbars"]),
    context = await browser.newContext({
      viewport: { width: 1100, height: 800 },
      deviceScaleFactor: Number(flag("scale", "1")),
    }),
    page = await context.newPage();

  page.on("pageerror", (e) => console.log("page error:", e.message));
  await page.addInitScript(seeded(9));
  await page.goto(server.resolvedUrls.local[0] + "?debug=off");
  await ready(page);

  try {
    return await f(page);
  } finally {
    await browser.close();
    await server.close();
  }
}

function ready(page) {
  return page.waitForFunction(
    "window.world3d && window.world3d.view && window.world3d.view.progress() >= 1",
    null,
    { timeout: 180000 },
  );
}

// the 3 x 3 chunks round the place, without their skirts
function meshed(page) {
  return page.evaluate(
    async ([X, Y, src]) => {
      const m = await import(src),
        cx = Math.floor(X / m.CHUNK),
        cy = Math.floor(Y / m.CHUNK),
        list = [];

      for (let j = -1; j < 2; j++)
        for (let i = -1; i < 2; i++) {
          const g = m.chunkOf(
            window.world3d.core,
            (cy + j) * m.ACROSS + cx + i,
          ).ground;

          list.push({
            x: (cx + i) * m.CHUNK,
            z: (cy + j) * m.CHUNK,
            p: Array.from(g.positions),
            i: Array.from(g.indices.slice(0, g.walls + g.walled)),
          });
        }

      return list;
    },
    [X, Y, "/@fs" + path.join(root, "isometrica/src/view3d/chunkmesh.js")],
  );
}

async function draw(page) {
  await page.addStyleTag({
    content:
      "body *{visibility:hidden!important} body canvas.shot{visibility:visible!important}",
  });
  await page.evaluate(() => {
    const v = window.world3d.view;

    v.canvas.classList.add("shot");
    v.setHours(false, null);
    v.setGrid(false);
    // seen from low, the horizon would lie in fog
    Object.defineProperty(v.fogFloor, "value", { get: () => 0, set() {} });
  });

  for (const view of scene.views) {
    await page.evaluate((c) => {
      const v = window.world3d.view,
        o = v.orbit;

      delete o.y;
      o.y = v.lookedAt;
      v.setCamera({ ...c, tilt: Math.max(30, c.tilt) });
      // (lower than the game lets one)
      o.tilt = c.tilt;
      if (c.h !== undefined)
        Object.defineProperty(o, "y", {
          get: () => c.h,
          set() {},
          configurable: true,
        });
      v.setCamera({ x: c.x, y: c.y });
    }, view.cam);
    await page.waitForTimeout(500);
    await ready(page);
    await page.evaluate((on) => {
      const v = window.world3d.view,
        b = v.ground.batch,
        { WM, WB } = globalThis.__wire;

      v.trees.group.visible = !on;
      (globalThis.__lines || []).forEach((m) => m.parent.remove(m));
      globalThis.__lines = [];
      if (on) {
        const ink = new WB({ wireframe: true, color: 0, fog: false });

        b.material.polygonOffset = true;
        b.material.polygonOffsetFactor = 2;
        b.material.polygonOffsetUnits = 4;
        b.meshes.forEach((m) => {
          const c = new WM(m.geometry, ink);

          c.position.copy(m.position);
          b.group.add(c);
          c.updateMatrixWorld();
          globalThis.__lines.push(c);
        });
      }
      v.dirty = true;
    }, !!view.wire);
    await page.waitForTimeout(3000);

    const file = path.join(out, name + "-" + view.name + ".png");

    await page.screenshot({ path: file });
    console.log("drawn", path.relative(root, file));
  }
}

fs.mkdirSync(out, { recursive: true });

const mesh = await play(true, async (page) => {
  const m = await meshed(page);

  if (pictures) await draw(page);

  return m;
});

const box =
    name === "place"
      ? [35130, 35160, 32880, 32908]
      : [35169, 35203, 32908, 32960],
  // what a mesh of this scene is to be, whoever made it
  result = {
    triangles: mesh.reduce((n, m) => n + m.i.length / 3, 0),
    openEdges: openEdges(mesh),
    piercings: name === "untouched" ? 0 : piercings(mesh, box).length,
    chunks: mesh.map((m) => ({
      x: m.x,
      y: m.z,
      triangles: m.i.length / 3,
      hash: hashOf(m),
    })),
    balls: scene.edits
      .filter((e) => e[1] === "ball")
      .map((e) => ballOf(mesh, e[2])),
  };

console.log(
  name + ":",
  result.triangles,
  "triangles,",
  result.openEdges,
  "open edges,",
  result.piercings,
  "piercings",
);

if (name === "untouched") {
  const today = await play(false, meshed);

  console.log(
    "not as today:",
    missing(today, mesh),
    "triangles gone,",
    missing(mesh, today),
    "new",
  );
}

const reference = path.join(here, "reference", name + ".json"),
  text = JSON.stringify(result);

if (flag("mesh", "")) fs.writeFileSync(flag("mesh", ""), JSON.stringify(mesh));
if (process.argv.includes("--write")) {
  fs.mkdirSync(path.dirname(reference), { recursive: true });
  fs.writeFileSync(reference, text);
  console.log("reference written");
} else {
  const same = JSON.stringify(JSON.parse(fs.readFileSync(reference))) === text;

  console.log(same ? "as the reference" : "NOT as the reference");
  if (!same) process.exitCode = 1;
}
process.exit();
