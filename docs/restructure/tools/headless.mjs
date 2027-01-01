// node headless.mjs : what each headless entry pulls in (production edges, static+reexport+dynamic+worker), by directory; npm; browser globals ("!" at module top level, "f" in a function, "t" under typeof)
import fs from "node:fs";
const graph = JSON.parse(fs.readFileSync("graph.json"));
// the same names before the moves and after them
const at = (f) =>
  f
    .replace(/^(packages|apps)\//, "")
    .replace(
      /^isometrica\/src\/(view|view3d|worldmap|audio)\//,
      "isometrica-view/src/$1/",
    )
    .replace("city-sim/worker/world.js", "server/src/index.js")
    .replace("city-sim/worker/shares.js", "server/src/shares.js");
const edges = graph.edges.map((e) => ({
    ...e,
    from: at(e.from),
    to: at(e.to),
  })),
  globals = Object.fromEntries(
    Object.entries(graph.globals).map(([f, g]) => [at(f), g]),
  );
const out = {};
edges.forEach((e) => e.kind !== "pathstr" && (out[e.from] ||= []).push(e));
const files = Object.keys(out).concat(edges.map((e) => e.to));
const dir = (f) =>
  f.startsWith("shared/")
    ? f.split("/").slice(0, 2).join("/")
    : f.split("/").slice(0, -1).join("/");
const known = new Set(files);
function run(name, starts) {
  const gone = starts.filter((s) => !known.has(s));
  if (!starts.length || gone.length)
    throw new Error(name + ": nothing at " + (gone.join() || "all"));
  const seen = new Map(starts.map((s) => [s, null])),
    q = [...starts],
    ext = {};
  for (const f of q)
    for (const e of out[f] || []) {
      if (/^(npm|node|MISSING|GLOB|COMPUTED)/.test(e.to)) {
        (ext[e.to] ||= []).push(e.from + ":" + e.line);
        continue;
      }
      if (!seen.has(e.to)) {
        seen.set(e.to, f);
        q.push(e.to);
      }
    }
  const by = {};
  [...seen.keys()].forEach((f) => (by[dir(f)] ||= []).push(f.split("/").pop()));
  console.log("\n### " + name + " : " + seen.size + " files");
  Object.keys(by)
    .sort()
    .forEach((d) =>
      console.log(
        "  " +
          d +
          " (" +
          by[d].length +
          ")" +
          (/isometrica\/src\/(core|data)|^shared/.test(d)
            ? ""
            : ": " + by[d].join(" ")),
      ),
    );
  console.log("  external: " + JSON.stringify(ext));
  const g = [...seen.keys()]
    .filter((f) => globals[f])
    .map((f) => f + " " + JSON.stringify(globals[f]));
  console.log("  globals:\n    " + g.join("\n    "));
  const bad = [...seen.keys()].filter((f) =>
    /view3d|engine\/three|lab\/|city-sim\//.test(f),
  );
  if (bad.length)
    console.log(
      "  VIEW3D/THREE: " + bad.map((f) => f + " <- " + seen.get(f)).join("; "),
    );
}
const core = [...new Set(files)].filter(
  (f) =>
    /^isometrica\/src\/core\/.*\.js$/.test(f) &&
    !/\.test\.|\/fixtures\//.test(f),
);
run("all of core (" + core.length + ")", core);
for (const c of [
  "server",
  "mirror",
  "share",
  "sharehub",
  "shareclient",
  "serve",
])
  run("core/" + c, [`isometrica/src/core/${c}.js`]);
run("view/host", ["isometrica-view/src/view/host.js"]);
run("city-sim's server.worker", ["city-sim/src/server.worker.js"]);
run(
  "view all",
  [...new Set(files)].filter(
    (f) =>
      /^isometrica-view\/src\/view\/.*\.js$/.test(f) && !/\.test\./.test(f),
  ),
);
run("citygen", ["isometrica/src/citygen/index.js"]);
run("land/index", ["isometrica/src/land/index.js"]);
run("terragen/earth+ground", [
  "terragen/src/earth.js",
  "terragen/src/ground.js",
]);
run("ground", ["ground/src/index.js"]);
run("ground/mesh", ["ground/src/drawn.js"]);
run("view3d/world.worker", ["isometrica-view/src/view3d/world.worker.js"]);
run("worldmap/map.worker", ["isometrica-view/src/worldmap/map.worker.js"]);
for (const w of ["index", "saves"])
  run("city-sim/worker/" + w, [`city-sim/worker/${w}.js`]);
for (const w of ["index", "shares"]) run("server/" + w, [`server/src/${w}.js`]);
if (files.some((f) => f.startsWith("city-sim-rules/")))
  for (const w of [
    "index",
    "start",
    "cityarea",
    "replacing",
    "prices",
    "worth",
    "economy",
  ])
    run("city-sim-rules/" + w, [`city-sim-rules/src/${w}.js`]);
