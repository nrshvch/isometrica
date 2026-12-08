/**
 * npm run perf:gpu - the engine's bench on a real GPU in every installed
 * browser (skill engine-perf §5, measuring.md "The GPU script"). One
 * command, no arguments, for the owner: builds the page, serves it, runs
 * Chrome, Edge, Firefox (and Safari on macOS) one after another, headed, in
 * temp profiles; writes engine/perf/runs/<date>-<machine>/ (env.json,
 * <browser>.json, REPORT.md), commits that folder and pushes it.
 *
 * For development only (a dev run is disturbed by definition):
 *   --quick            two scenes, short phases; written to the OS temp dir,
 *                      never committed
 *   --browsers=a,b     only these (chrome, edge, firefox, safari)
 *   --scenes=a,b       only these scenes
 *   --out=<dir>        written there (committed only under engine/perf/runs)
 *   --no-push          committed, not pushed
 *   --browser-arg=<x>  one more argument for the Chromium browsers (again
 *                      for more), e.g. --use-angle=swiftshader
 *   --phone            after the browsers, wait for a phone at the LAN URL
 */
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

var HERE = path.dirname(fileURLToPath(import.meta.url)),
  ROOT = path.resolve(HERE, "../../.."),
  RUNS = path.join(ROOT, "engine/perf/runs"),
  BUILD = path.join(os.tmpdir(), "isometrica-perf-gpu-page"),
  SOFTWARE = /swiftshader|llvmpipe|softpipe|basic render|software/i;

/* arguments */

var args = process.argv.slice(2),
  opt = { quick: false, push: true, browsers: null, scenes: null, out: null },
  browserArgs = [],
  phone = false;

args.forEach(function (a) {
  if (a === "--quick") opt.quick = true;
  else if (a === "--no-push") opt.push = false;
  else if (a === "--phone") phone = true;
  else if (a.indexOf("--browsers=") === 0) opt.browsers = a.slice(11).split(",");
  else if (a.indexOf("--scenes=") === 0) opt.scenes = a.slice(9).split(",");
  else if (a.indexOf("--out=") === 0) opt.out = path.resolve(a.slice(6));
  else if (a.indexOf("--browser-arg=") === 0) browserArgs.push(a.slice(14));
  else throw new Error("perf:gpu: what is " + a + "? (see the top of run.mjs)");
});

/* 1. what it needs */

if (!fs.existsSync(path.join(ROOT, "node_modules/vite"))) {
  console.log("perf:gpu: node_modules missing - npm ci");
  if (spawnSync("npm", ["ci"], { cwd: ROOT, stdio: "inherit", shell: true }).status !== 0)
    throw new Error("npm ci failed");
}

var { build } = await import("vite"),
  { SCENES } = await import("../bench/scenes.js"),
  browsers = await import("./browsers.mjs"),
  { start } = await import("./server.mjs"),
  { machine, machineName } = await import("./machine.mjs"),
  { writeReport } = await import("./report.mjs");

console.log("perf:gpu: building the page");
await build({
  configFile: false,
  root: HERE,
  base: "./",
  logLevel: "warn",
  build: {
    outDir: BUILD,
    emptyOutDir: true,
    target: "es2022",
    minify: false,
    reportCompressedSize: false,
  },
});

/* the plan the page follows */

var ids = SCENES.map(function (s) {
  return s.id;
});

if (opt.scenes)
  opt.scenes.forEach(function (id) {
    if (ids.indexOf(id) < 0)
      throw new Error("perf:gpu: no scene " + id + " - there are " + ids.join(", "));
  });

//the loop's levers, all on (engine/perf step 04)
var IDLE_FLAGS = ["animFrames", "wakeDue", "idleSkip"];

var PLAN = {
  scenes: opt.scenes || (opt.quick ? ["still-10k", "big-100k"] : ids),
  //the configs, interleaved per scene: the engine's flags off, and on
  //(engine/engine/flags.js; step 04's three)
  configs: [[], IDLE_FLAGS],
  //and on the zoomed scenes (zoom ≠ 1) and the sprite pages', the frame
  //enlarged onto the device's pixels - a texel's zoomed in, the page's CSS
  //pixels zoomed out (step 05f) - then with half sprites (steps 05e, 05f),
  //then by octaves (step 07)
  zoomed: [
    ["screenPixels"],
    ["screenPixels", "halfSprites"],
    ["screenPixels", "halfSprites", "octaveFrames"],
  ],
  //and on the pinch sweep, without and with any zoom (step 05c), and with
  //half sprites, without and with octaves (step 07)
  pinch: [
    ["screenPixels"],
    ["screenPixels", "pinchZoom"],
    ["screenPixels", "pinchZoom", "halfSprites"],
    ["screenPixels", "pinchZoom", "halfSprites", "octaveFrames"],
  ],
  //and on the scenes of a device's ratio (dpr ≠ 1), with any zoom, and
  //with half sprites, and by octaves
  device: [
    ["screenPixels", "pinchZoom"],
    ["screenPixels", "pinchZoom", "halfSprites"],
    ["screenPixels", "pinchZoom", "halfSprites", "octaveFrames"],
  ],
  //vsync overloaded: N doubled until a callback spans targetMs
  calibrateCallbacks: 4,
  targetMs: 50,
  flooredMs: 20,
  maxN: 1024,
  warmCallbacks: opt.quick ? 5 : 25,
  warmMs: opt.quick ? 300 : 1500,
  windowMs: opt.quick ? 600 : 2000,
  reps: opt.quick ? 2 : 3,
  gpuWindowMs: opt.quick ? 500 : 1500,
  drainCallbacks: 60,
  stallMs: 3000,
  refreshCallbacks: opt.quick ? 30 : 120,
  //the engine's own loop: each scene in each config, by turns
  idle: {
    runs: [
      ["still-10k", []],
      ["still-10k", IDLE_FLAGS],
      ["movers-10k-1k", []],
      ["movers-10k-1k", IDLE_FLAGS],
    ],
    settleMs: opt.quick ? 1000 : 3000,
    seconds: opt.quick ? 4 : 20,
  },
};

/* where it goes */

var host = machineName(),
  date = new Date().toISOString().slice(0, 10),
  out = opt.out;

if (out === null) {
  if (opt.quick)
    out = path.join(os.tmpdir(), "isometrica-perf-gpu-runs", date + "-" + host + "-quick");
  else {
    out = path.join(RUNS, date + "-" + host);
    for (var k = 2; fs.existsSync(out); k++)
      out = path.join(RUNS, date + "-" + host + "-" + k);
  }
}
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });

var inRepo = path.relative(RUNS, out).split(path.sep)[0] !== ".." && !opt.quick;

/* the run */

var found = browsers.find(),
  wanted = (opt.browsers || browsers.NAMES).filter(function (name) {
    if (browsers.NAMES.indexOf(name) < 0)
      throw new Error("perf:gpu: no browser " + name + " - " + browsers.NAMES.join(", "));
    return name !== "safari" || process.platform === "darwin";
  }),
  server = await start(BUILD, function () {
    return PLAN;
  }),
  current = null,
  started = new Date().toISOString(),
  env = machine(),
  timeoutMs = (opt.quick ? 8 : 40) * 60000;

env.run = {
  started: started,
  command: "npm run perf:gpu" + (args.length ? " -- " + args.join(" ") : ""),
  quick: opt.quick,
  commit: git(["rev-parse", "HEAD"]),
  branch: git(["rev-parse", "--abbrev-ref", "HEAD"]),
  plan: PLAN,
};
env.browsers = {};

process.on("SIGINT", function () {
  if (current) current.close();
  server.close();
  process.exit(130);
});

function git(a) {
  try {
    return execFileSync("git", a, { cwd: ROOT, encoding: "utf8" }).trim();
  } catch {
    return null;
  }
}

function minutes(t0, t1) {
  return Math.round(((t1 - t0) / 60000) * 100) / 100;
}

async function attempt(name, exe) {
  var t0 = Date.now(),
    killed = browsers.killOrphans(),
    launched,
    outcome,
    timer,
    lastScene = "";

  if (killed) console.log("  killed " + killed + " orphan process(es) of earlier runs");

  var waiting = server.expect(name, {
    idleMs: PLAN.idle.seconds * 1000,
    sample: function () {
      return browsers.sample(launched);
    },
    cpuBetween: browsers.cpuBetween,
  });

  try {
    launched = current = browsers.launch(
      name,
      exe,
      server.url(name),
      browserArgs,
      function (why) {
        server.cancel(name, why);
      },
    );
  } catch (e) {
    server.cancel(name, e.message);
  }
  timer = setInterval(function () {
    var phase = server.phase(name) || "",
      scene = phase.split(" ")[0];

    if (scene && scene !== lastScene) {
      lastScene = scene;
      console.log("  " + phase);
    }
  }, 1000);
  var hard = setTimeout(function () {
    server.cancel(name, "no result in " + timeoutMs / 60000 + " min");
  }, timeoutMs);

  outcome = await waiting;
  clearInterval(timer);
  clearTimeout(hard);
  if (launched) launched.close();
  current = null;

  var hello = outcome.hello || {},
    ctx = (outcome.result && outcome.result.context) || hello.context || {},
    rendererString = ctx.unmaskedRenderer || ctx.renderer || "";

  if (!outcome.error && SOFTWARE.test(rendererString))
    outcome = { error: "software renderer: " + rendererString, result: outcome.result };

  return {
    started: new Date(t0).toISOString(),
    ended: new Date().toISOString(),
    minutes: minutes(t0, Date.now()),
    args: launched ? launched.args : null,
    renderer: rendererString || null,
    error: outcome.error || null,
    stack: outcome.stack || null,
    result: outcome.result || null,
  };
}

console.log("perf:gpu: writing " + out);
for (var name of wanted) {
  var exe = found[name];

  if (!exe) {
    console.log(name + ": not installed");
    env.browsers[name] = { present: false };
    fs.writeFileSync(
      path.join(out, name + ".json"),
      JSON.stringify({ browser: name, outcome: "absent" }, null, 1) + "\n",
    );
    continue;
  }

  var ver = browsers.version(name, exe),
    attempts = [],
    a;

  console.log(name + " " + ver + ": " + exe);
  for (var n = 0; n < 2; n++) {
    a = await attempt(name, exe);
    attempts.push(a);
    console.log("  " + (a.error ? "FAILED: " + a.error : "ok") + " (" + a.minutes + " min)");
    if (!a.error) break;
  }

  var ok = !a.error,
    result = ok ? a.result : null,
    disturbed =
      result !== null && (result.disturbed.blur > 0 || result.disturbed.hidden > 0),
    record = {
      browser: name,
      exe: exe,
      version: ver,
      outcome: ok ? "ok" : "failed",
      disturbed: disturbed,
      attempts: attempts.map(function (x) {
        return {
          started: x.started,
          ended: x.ended,
          minutes: x.minutes,
          args: x.args,
          renderer: x.renderer,
          error: x.error,
          stack: x.stack,
        };
      }),
      result: result,
    };

  env.browsers[name] = {
    present: true,
    exe: exe,
    version: ver,
    renderer: a.renderer,
    userAgent: result ? result.userAgent : null,
    timerQuery: result ? result.context.timerQuery : null,
    refreshHz: result ? result.refresh.hz : null,
    dpr: result ? result.screen.dpr : null,
    screen: result ? result.screen : null,
  };
  fs.writeFileSync(
    path.join(out, name + (disturbed ? "-disturbed" : "") + ".json"),
    JSON.stringify(record, null, 1) + "\n",
  );
}

if (phone) {
  console.log("phone: open " + server.lan("phone") + " (waiting 10 min)");
  var p = await server.expect("phone", {
    idleMs: PLAN.idle.seconds * 1000,
    loadMs: 600000,
    sample: function () {
      return { at: Date.now(), procs: [] };
    },
    cpuBetween: browsers.cpuBetween,
  });

  fs.writeFileSync(
    path.join(out, "phone.json"),
    JSON.stringify(
      { browser: "phone", outcome: p.error ? "failed" : "ok", error: p.error || null, result: p.result || null },
      null,
      1,
    ) + "\n",
  );
}

server.close();
env.run.ended = new Date().toISOString();
fs.writeFileSync(path.join(out, "env.json"), JSON.stringify(env, null, 1) + "\n");
writeReport(out, RUNS);

/* committed and pushed */

var said = "not committed (" + (opt.quick ? "a --quick run" : "outside engine/perf/runs") + ")";

if (inRepo) {
  var rel = path.relative(ROOT, out).split(path.sep).join("/");

  git(["add", "--", rel]);
  if (git(["commit", "-m", "perf: GPU run on " + host, "--", rel]) === null)
    said = "the commit FAILED - commit " + rel + " by hand";
  else if (!opt.push) said = "committed, not pushed (--no-push)";
  else {
    //the GitHub remote, as status.mjs finds it (another may refuse a push)
    var remotes = (git(["remote"]) || "origin").split(/\s+/).filter(Boolean),
      remote =
        remotes.find(function (r) {
          return /github\.com/.test(git(["remote", "get-url", r]) || "");
        }) || remotes[0];

    said =
      git(["push", remote, "HEAD"]) === null
        ? "committed; the push FAILED - git push"
        : "committed and pushed to " + remote + "/" + env.run.branch;
  }
}

console.log("perf:gpu: " + path.join(out, "REPORT.md") + " - " + said);
