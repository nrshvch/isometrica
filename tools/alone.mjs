/**
 * npm run test:alone - every package's tests with nothing there but the
 * package and what it may import: each is copied, by itself, to a folder of its
 * own with the packages under it (MAY: docs/restructure/PLAN.md's table), every
 * one of them given what its package.json declares and no more, and its tests
 * run there - the world's headless ones too. An import of anything else,
 * however it is written, finds nothing. Exits 1 if any fails.
 *
 *   node tools/alone.mjs [name ...] [--keep]
 *
 * --keep: the folders are left, to look into. Needs `npm ci` (what is not the
 * repository's own is linked to, not installed).
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

var ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), ".."),
  WORLD = ["ground", "terragen", "world-sync", "shared"],
  // who may import whom, as eslint.config.mjs has it
  MAY = {
    shared: [],
    "world-sync": ["shared"],
    terragen: ["shared"],
    engine: ["shared"],
    ground: ["terragen", "shared"],
    isometrica: WORLD,
    "isometrica-view": ["isometrica", "engine"].concat(WORLD),
    "city-sim-rules": ["isometrica", "shared"],
    server: ["city-sim-rules", "isometrica", "world-sync", "shared"],
  },
  // what is run of each but its npm test (test:earth is these again, with the
  // same files and terragen)
  MORE = {
    isometrica: ["test:traffic"],
    "city-sim-rules": ["test:core", "test:cities", "test:shares"],
  },
  args = process.argv.slice(2),
  keep = args.includes("--keep"),
  asked = args.filter((a) => a !== "--keep"),
  unknown = asked.filter((a) => !(a in MAY)),
  // the apps with no tests but in a browser: nothing here to run alone
  DRIVEN = ["city-sim", "lab"],
  // the packages and apps there are, each in the table or it is not tested
  untold = ["packages", "apps"]
    .flatMap((dir) => fs.readdirSync(path.join(ROOT, dir)))
    .filter((name) => !(name in MAY) && !DRIVEN.includes(name)),
  failed = 0;

if (unknown.length || untold.length) {
  console.error(
    "FAIL no row in tools/alone.mjs for " + unknown.concat(untold).join(", "),
  );
  process.exit(1);
}

function folder(name) {
  return (name === "server" ? "apps/" : "packages/") + name;
}

function manifest(name) {
  return JSON.parse(
    fs.readFileSync(path.join(ROOT, folder(name), "package.json"), "utf8"),
  );
}

// where a package not the repository's own is installed, for one of its own
function installed(name, dep) {
  var at = [path.join(ROOT, folder(name)), ROOT]
    .map((dir) => path.join(dir, "node_modules", dep))
    .find((dir) => fs.existsSync(dir));

  if (at === undefined)
    throw new Error(name + " declares " + dep + ", not installed: npm ci");

  return fs.realpathSync(at);
}

// name put into dir with what it declares, and those of the repository's too
function put(name, dir, done) {
  if (done.has(name)) return;
  done.add(name);

  var to = path.join(dir, folder(name)),
    m = manifest(name),
    deps = Object.keys(Object.assign({}, m.dependencies, m.devDependencies));

  fs.cpSync(path.join(ROOT, folder(name)), to, {
    recursive: true,
    filter: (file) =>
      !/^(node_modules|dist|out|\.wrangler|\.claude)$/.test(
        path.basename(file),
      ),
  });
  deps.forEach(function (dep) {
    var link = path.join(to, "node_modules", dep),
      own = dep in MAY;

    if (own && !MAY[name].includes(dep))
      throw new Error(name + " declares " + dep + ", which it may not import");
    fs.mkdirSync(path.dirname(link), { recursive: true });
    fs.symlinkSync(
      own ? path.join(dir, folder(dep)) : installed(name, dep),
      link,
      "junction",
    );
    if (own) put(dep, dir, done);
  });
}

// a script of a package's, in dir: how it ended, and what it said
function run(script, dir) {
  return new Promise(function (resolve) {
    var text = "",
      child = spawn("npm", ["run", script], {
        cwd: dir,
        shell: process.platform === "win32",
        env: Object.assign({}, process.env, {
          PATH:
            path.join(ROOT, "node_modules/.bin") +
            path.delimiter +
            process.env.PATH,
        }),
      });

    child.stdout.on("data", (d) => (text += d));
    child.stderr.on("data", (d) => (text += d));
    child.on("close", (code) => resolve({ code, text }));
  });
}

async function alone(name) {
  var dir = fs.realpathSync(
      fs.mkdtempSync(path.join(os.tmpdir(), "alone-" + name + "-")),
    ),
    with_ = new Set();

  try {
    put(name, dir, with_);
    with_.delete(name);
    for (var script of ["test"].concat(MORE[name] || [])) {
      var started = Date.now(),
        r = await run(script, path.join(dir, folder(name)));

      if (r.code !== 0) {
        failed++;
        console.log(r.text);
      }
      console.log(
        (r.code === 0 ? "ok   " : "FAIL ") +
          name +
          " " +
          script +
          ", with " +
          (Array.from(with_).join(", ") || "nothing") +
          "  " +
          ((Date.now() - started) / 1000).toFixed(1) +
          " s",
      );
    }
  } catch (e) {
    failed++;
    console.log("FAIL " + name + ": " + e.message);
  } finally {
    if (keep) console.log("     " + dir);
    else fs.rmSync(dir, { recursive: true, force: true });
  }
}

// (vitest takes every core itself: two at a time, the long ones first)
var queue = (asked.length ? asked : Object.keys(MAY)).sort(
  (a, b) => MAY[b].length - MAY[a].length,
);

await Promise.all(
  [0, 1].map(async function () {
    while (queue.length) await alone(queue.shift());
  }),
);
process.exit(failed ? 1 : 0);
