/**
 * npm run perf - the engine's bench (skill engine-perf §5, measuring.md):
 * every scene (scenes.js) driven in Node on a fake clock (harness.mjs)
 * through the bench's Config.gl (glsink.js) against the counting context
 * (countinggl.js). One table of exact counts (C), frame hashes (V) and
 * upstream CPU (U), and a diff against engine/perf/baseline.json.
 *
 *   node engine/perf/bench/run.mjs [--scene=a,b] [--flags=x,y]... [--update] [--check]
 *
 * --scene   only these scenes
 * --flags   a config with these engine flags on (engine/engine/flags.js),
 *           run beside the base config, interleaved; may be given again
 * --update  rewrite the baseline from this run (base config, every scene)
 * --check   counts and hashes against the baseline only - no U, exit 1 if
 *           any differs (npm run perf:check)
 *
 * Always, last: the idle loop's differential test - every scene drawn
 * always (DRAWN) beside idle (IDLE), refresh by refresh: each frame the
 * idle one skips must hash as the last one it drew; exit 1 if not.
 *
 * Per scene: WARM s of simulated time, then COUNT s counted - wakeups,
 * frames and ticks per second; per drawn frame the engine's counters, the
 * context's counts, a hash and the picture's (countinggl: as it reaches the
 * page); overdraw on the first frame counted. A config is diffed against
 * the base, and against the config one flag less if there is one. Then,
 * against the context made inert: bytes allocated per frame (heapUsed
 * after a gc(), over ALLOC_FRAMES, the semi-space made big enough for no
 * scavenge in between - one seen voids the window; the least of
 * ALLOC_WINDOWS), and U: the min over
 * U_RUNS runs of U_FRAMES frames each, µs a frame.
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { PerformanceObserver } from "node:perf_hooks";
import { fileURLToPath } from "node:url";

var HERE = path.dirname(fileURLToPath(import.meta.url)),
  BASELINE = path.resolve(HERE, "../baseline.json"),
  WARM = 1,
  COUNT = 2,
  ALLOC_FRAMES = 30,
  ALLOC_WINDOWS = 4,
  U_RUNS = 16,
  U_FRAMES = 8;

//gc() and a semi-space no frame fills: run again with them if not given
if (typeof globalThis.gc !== "function") {
  var again = spawnSync(
    process.execPath,
    [
      "--expose-gc",
      "--min-semi-space-size=256",
      "--max-semi-space-size=256",
    ].concat(process.argv.slice(1)),
    { stdio: "inherit" },
  );

  process.exit(again.status === null ? 1 : again.status);
}

var { default: Engine } = await import("../../engine/main.js"),
  { FIELDS } = await import("./countinggl.js"),
  { SCENES, atlas } = await import("./scenes.js"),
  { Run, realNow } = await import("./harness.mjs");

var Counters = Engine.Counters,
  OVERDRAW = [
    "overdrawPasses",
    "overdrawFragments",
    "covered",
    "coveredMore",
    "maxLayers",
    "zRejectable",
  ],
  TOTALS = FIELDS.filter(function (f) {
    return OVERDRAW.indexOf(f) < 0;
  });

/* arguments */

var args = process.argv.slice(2),
  update = args.indexOf("--update") >= 0,
  check = args.indexOf("--check") >= 0,
  only = null,
  configs = [[]];

args.forEach(function (a) {
  if (a.indexOf("--scene=") === 0) only = a.slice(8).split(",");
  else if (a.indexOf("--flags=") === 0)
    configs.push(a.slice(8).split(",").filter(Boolean));
  else if (a !== "--update" && a !== "--check")
    throw new Error("run.mjs: what is " + a + "? (see the top of the file)");
});

var scenes = SCENES.filter(function (s) {
  return only === null || only.indexOf(s.id) >= 0;
});

if (only !== null && scenes.length !== only.length)
  throw new Error(
    "run.mjs: no scene " +
      only
        .filter(function (id) {
          return !SCENES.some(function (s) {
            return s.id === id;
          });
        })
        .join(", ") +
      " - there are " +
      SCENES.map(function (s) {
        return s.id;
      }).join(", "),
  );
if (update && (only !== null || configs.length > 1))
  throw new Error("run.mjs: --update takes every scene in the base config");

/* measuring */

function zeros(names) {
  var o = {};

  names.forEach(function (n) {
    o[n] = 0;
  });

  return o;
}

//C and V: COUNT s counted, after WARM s
function counts(run) {
  var gl = run.gl,
    frame = gl.bench.frame,
    engine = zeros(Counters.names),
    totals = zeros(TOTALS),
    hashes = [],
    pictures = [],
    overdraw = null,
    wakeups,
    frames;

  run.activate();
  gl.bench.mode = "count";
  run.run(WARM);

  wakeups = run.wakeups;
  frames = run.frames;
  var timers = run.timerWakeups;
  gl.bench.overdraw = true;
  run.run(COUNT, function (drew) {
    var i;

    if (!drew) return;
    for (i = 0; i < Counters.names.length; i++)
      engine[Counters.names[i]] += Counters.counts[i];
    for (i = 0; i < TOTALS.length; i++) totals[TOTALS[i]] += frame[TOTALS[i]];
    hashes.push(frame.hash);
    pictures.push(frame.picture);
    if (gl.bench.overdraw) {
      overdraw = {};
      OVERDRAW.forEach(function (f) {
        overdraw[f] = frame[f];
      });
      gl.bench.overdraw = false;
    }
  });

  return {
    seconds: COUNT,
    wakeups: run.wakeups - wakeups,
    timers: run.timerWakeups - timers,
    frames: run.frames - frames,
    backing: run.backing(),
    //a scene with pages: the model's (pages.js) - slots and their area at
    //the end, and since the scene started bytes uploaded, variants made,
    //full ones let go of and painted again, pictures painted at half scale
    pages: run.sink.model !== null ? Object.assign({}, run.sink.model.counts) : null,
    engine: engine,
    gl: totals,
    overdraw: overdraw,
    hashes: hashes,
    pictures: pictures,
  };
}

function heapUsed() {
  return process.memoryUsage().heapUsed;
}

//the gc entries observed come in on a timer's turn, not before
function settled() {
  return new Promise(function (resolve) {
    setTimeout(resolve, 20);
  });
}

//bytes allocated a frame drawn, against the inert context
async function allocation(run) {
  var gcs = 0,
    observer = new PerformanceObserver(function (list) {
      gcs += list.getEntries().length;
    }),
    overhead = Infinity,
    best = Infinity,
    seen,
    h0,
    h1,
    i;

  run.activate();
  run.gl.bench.mode = "inert";
  run.draw(10);

  observer.observe({ entryTypes: ["gc"] });
  //what reading heapUsed itself allocates
  for (i = 0; i < 5; i++) {
    h0 = heapUsed();
    h1 = heapUsed();
    overhead = Math.min(overhead, h1 - h0);
  }
  //the least of a few windows: compiling (code, feedback) only adds
  for (i = 0; i < ALLOC_WINDOWS; i++) {
    globalThis.gc();
    //the forced gc's own entry comes in too: wait for it before counting
    await settled();
    seen = gcs;
    h0 = heapUsed();
    run.draw(ALLOC_FRAMES);
    h1 = heapUsed();
    await settled();
    if (gcs === seen)
      best = Math.min(best, (h1 - h0 - overhead) / ALLOC_FRAMES);
  }
  observer.disconnect();

  return best === Infinity ? null : best;
}

//U: µs a frame, min of U_RUNS, the scene's configs interleaved
function upstream(runs) {
  var best = runs.map(function () {
      return Infinity;
    }),
    r,
    k,
    run;

  for (r = 0; r < U_RUNS; r++) {
    for (var j = 0; j < runs.length; j++) {
      //ABAB..., then BABA..., so drift lands on both
      k = r % 2 === 0 ? j : runs.length - 1 - j;
      run = runs[k];
      run.activate();
      run.gl.bench.mode = "inert";
      globalThis.gc();
      run.timing = true;
      run.spent = 0;
      run.draw(U_FRAMES);
      run.timing = false;
      best[k] = Math.min(best[k], (run.spent / U_FRAMES) * 1000);
    }
  }

  return best;
}

/* the table */

function per(total, frames) {
  return frames === 0 ? 0 : total / frames;
}

function fmt(x, digits) {
  if (x === null || x === undefined || Number.isNaN(x)) return "-";
  if (Number.isInteger(x)) return x.toLocaleString("en-US").replace(/,/g, " ");

  return x.toFixed(digits === undefined ? 1 : digits);
}

var COLUMNS = [
  ["scene", (r) => r.scene],
  ["config", (r) => r.config],
  ["wake/s", (r) => fmt(r.wakeups / r.seconds)],
  ["timer/s", (r) => fmt(r.timers / r.seconds)],
  ["frames/s", (r) => fmt(r.frames / r.seconds)],
  ["ticks/s", (r) => fmt(r.engine.ticks / r.seconds)],
  ["inval", (r) => fmt(per(r.engine.invalidations, r.frames))],
  ["cull", (r) => fmt(per(r.engine.cullVisits, r.frames))],
  ["refresh", (r) => fmt(per(r.engine.slotsRefreshed, r.frames))],
  ["sorted", (r) => fmt(per(r.engine.sorted, r.frames))],
  ["collect", (r) => fmt(per(r.engine.collects, r.frames))],
  ["draws", (r) => fmt(per(r.gl.draws, r.frames))],
  ["switch", (r) => fmt(per(switches(r.gl), r.frames))],
  ["KB up", (r) => fmt(per(r.gl.bytesUploaded, r.frames) / 1024)],
  ["Mpx shaded", (r) => fmt(per(r.gl.pixelsShaded, r.frames) / 1e6, 2)],
  //by pass: cleared, the sprites' quads, full-screen passes (the lit one)
  ["Mpx clear", (r) => fmt(per(r.gl.clearedPixels, r.frames) / 1e6, 2)],
  ["Mpx quads", (r) => fmt(per(r.gl.quadPixels, r.frames) / 1e6, 2)],
  ["Mpx full", (r) => fmt(per(r.gl.fullPixels, r.frames) / 1e6, 2)],
  //the frame enlarged onto the canvas (pinchZoom, zoomed in)
  ["Mpx blit", (r) => fmt(per(r.gl.blitPixels, r.frames) / 1e6, 2)],
  ["Mpx backing", (r) => fmt(r.backing / 1e6, 2)],
  //storage made again: textures, renderbuffers, the canvas' size
  ["realloc", (r) => fmt(per(r.gl.reallocs, r.frames), 2)],
  //texture fetches, as glsink's programs say (a filtered sample one)
  ["Mtex", (r) => fmt(per(r.gl.fetches, r.frames) / 1e6, 2)],
  //a scene with pages (pages.js): slots and area (Kpx) at the end; KB
  //uploaded to them, variants made, pictures painted at half scale for
  //them, full ones let go of and painted again since it started
  ["slots", (r) => fmt(r.pages ? r.pages.slots : null)],
  ["area Kpx", (r) => fmt(r.pages ? r.pages.area / 1000 : null)],
  ["page KB", (r) => fmt(r.pages ? r.pages.bytes / 1024 : null)],
  ["variants", (r) => fmt(r.pages ? r.pages.made : null)],
  ["half paints", (r) => fmt(r.pages ? r.pages.halfPaints : null)],
  ["let go", (r) => fmt(r.pages ? r.pages.letGone : null)],
  ["again", (r) => fmt(r.pages ? r.pages.repainted : null)],
  [
    "cover",
    (r) =>
      fmt(
        r.overdraw && r.overdraw.covered
          ? r.overdraw.overdrawFragments / r.overdraw.covered
          : null,
        2,
      ),
  ],
  [
    "z-rej %",
    (r) =>
      fmt(
        r.overdraw && r.overdraw.overdrawFragments
          ? (100 * r.overdraw.zRejectable) / r.overdraw.overdrawFragments
          : null,
      ),
  ],
  ["B/frame", (r) => fmt(r.alloc === null ? null : Math.round(r.alloc))],
  ["U µs", (r) => fmt(r.u === undefined ? null : Math.round(r.u))],
];

function switches(gl) {
  return (
    gl.programSwitches +
    gl.textureSwitches +
    gl.bufferSwitches +
    gl.framebufferSwitches +
    gl.vaoSwitches
  );
}

function table(rows) {
  var cells = rows.map(function (r) {
      return COLUMNS.map(function (c) {
        return String(c[1](r));
      });
    }),
    head = COLUMNS.map(function (c) {
      return c[0];
    }),
    widths = head.map(function (h, i) {
      return Math.max(
        h.length,
        ...cells.map(function (row) {
          return row[i].length;
        }),
      );
    });

  function line(row) {
    return (
      "| " +
      row
        .map(function (c, i) {
          return i < 2 ? c.padEnd(widths[i]) : c.padStart(widths[i]);
        })
        .join(" | ") +
      " |"
    );
  }

  return [line(head), line(widths.map((w) => "-".repeat(w)))]
    .concat(cells.map(line))
    .join("\n");
}

/* against the baseline, or against the base config */

//what differs in the counts and hashes of b from a: a list of lines
function differences(a, b) {
  var out = [];

  ["wakeups", "timers", "frames", "backing"].forEach(function (k) {
    if (a[k] !== b[k]) out.push(k + " " + a[k] + " → " + b[k]);
  });
  ["engine", "gl", "overdraw", "pages"].forEach(function (group) {
    var x = a[group] || {},
      y = b[group] || {};

    Object.keys(Object.assign({}, x, y)).forEach(function (k) {
      if (x[k] !== y[k]) out.push(group + "." + k + " " + x[k] + " → " + y[k]);
    });
  });

  var n = Math.max(a.hashes.length, b.hashes.length);

  var at = firstDiffering(a.hashes, b.hashes, n);

  if (at >= 0) {
    out.push("hashes differ from frame " + at + " of " + n);
    //and the picture as it reaches the page (countinggl picture)?
    if (a.pictures && b.pictures) {
      at = firstDiffering(a.pictures, b.pictures, n);
      out.push(at >= 0 ? "pictures differ from frame " + at : "pictures equal");
    }
  }

  return out;
}

function firstDiffering(a, b, n) {
  for (var i = 0; i < n; i++) if (a[i] !== b[i]) return i;

  return -1;
}

function ratio(base, now) {
  if (!base || !now) return "";

  var x = now / base;

  return (
    "U " +
    x.toFixed(2) +
    "×" +
    (Math.abs(x - 1) <= 0.1 ? " (noise: inside ±10%)" : "")
  );
}

/* the differential test: idle against always drawn */

var DRAWN = ["animFrames", "wakeDue"],
  IDLE = ["animFrames", "wakeDue", "idleSkip"];

//both configs refresh by refresh, WARM + COUNT s after two frames each:
//{frames: drawn always, skipped: of them not by idle, wrong: the first
//refresh where idle's last frame hashed otherwise, or -1, idleFrames}
function differential(scene) {
  var a = new Run(scene, DRAWN, pictures),
    b = new Run(scene, IDLE, pictures),
    out = { frames: 0, skipped: 0, wrong: -1, idleFrames: 0 },
    hashA,
    hashB,
    drewA,
    drewB,
    n = Math.round((WARM + COUNT) * scene.hz);

  //past the first frame's uploads: a frame of the same picture hashes the
  //same from then on
  a.activate();
  a.draw(2);
  b.activate();
  b.draw(2);
  hashA = a.gl.bench.frame.hash;
  hashB = b.gl.bench.frame.hash;

  for (var r = 0; r < n; r++) {
    drewA = drewB = false;
    a.activate();
    a.gl.bench.mode = "count";
    a.refresh(function (drew) {
      if (!drew) return;
      drewA = true;
      hashA = a.gl.bench.frame.hash;
    });
    b.activate();
    b.gl.bench.mode = "count";
    b.refresh(function (drew) {
      if (!drew) return;
      drewB = true;
      hashB = b.gl.bench.frame.hash;
    });
    if (drewB) out.idleFrames++;
    if (!drewA) continue;
    out.frames++;
    if (!drewB) out.skipped++;
    if (hashA !== hashB && out.wrong < 0) out.wrong = r;
  }

  return out;
}

/* the run */

var diffFailed = false,
  pictures = atlas(),
  results = [],
  t0 = realNow();

for (var s of scenes) {
  var runs = configs.map(function (flags) {
      return new Run(s, flags, pictures);
    }),
    measured = [];

  for (var run of runs) {
    var m = counts(run);

    m.scene = s.id;
    m.config = run.config;
    m.alloc = check ? undefined : await allocation(run);
    measured.push(m);
  }
  if (!check)
    upstream(runs).forEach(function (u, k) {
      measured[k].u = u;
    });
  results = results.concat(measured);
  runs.length = 0;
  globalThis.gc();
}

var seconds = ((realNow() - t0) / 1000).toFixed(1);

console.log(table(results));
console.log(
  "\nper drawn frame unless /s; " +
    COUNT +
    " s simulated after " +
    WARM +
    " s; cover and z-rej: the first frame counted, rect coverage (an upper bound); U: min of " +
    U_RUNS +
    " runs of " +
    U_FRAMES +
    " frames, inert context",
);

var baseline = fs.existsSync(BASELINE)
    ? JSON.parse(fs.readFileSync(BASELINE, "utf8"))
    : null,
  failed = false;

if (update) {
  var out = {
    about:
      "npm run perf's baseline (engine/perf/bench/run.mjs): counts and hashes exact, alloc and U for reference. Rewritten by npm run perf -- --update.",
    scenes: {},
  };

  results.forEach(function (r) {
    var s = SCENES.find(function (x) {
        return x.id === r.scene;
      }),
      entry = Object.assign({ params: s }, r);

    delete entry.scene;
    delete entry.config;
    out.scenes[r.scene] = entry;
  });
  fs.writeFileSync(BASELINE, JSON.stringify(out, null, 1) + "\n");
  console.log("\nbaseline written: " + path.relative(process.cwd(), BASELINE));
} else {
  console.log(
    "\nagainst " +
      (baseline ? path.relative(process.cwd(), BASELINE) : "no baseline") +
      ":",
  );
  results.forEach(function (r) {
    var base;

    if (r.config === "base") {
      base = baseline && baseline.scenes[r.scene];
      if (!base) {
        console.log("  " + r.scene + ": not in the baseline");
        failed = true;
        return;
      }
    } else
      base = results.find(function (x) {
        return x.scene === r.scene && x.config === "base";
      });

    var diff = differences(base, r),
      label =
        r.scene + (r.config === "base" ? "" : " [" + r.config + " vs base]");

    if (r.config === "base" && diff.length) failed = true;
    console.log(
      "  " +
        label +
        ": " +
        (diff.length ? diff.join("; ") : "counts and hashes equal") +
        (check ? "" : "; " + ratio(base.u, r.u)),
    );

    //and against the config one flag less, if run
    var flags = r.config === "base" ? [] : r.config.split(","),
      less = results.find(function (x) {
        var xs = x.config === "base" ? [] : x.config.split(",");

        return (
          x.scene === r.scene &&
          xs.length === flags.length - 1 &&
          xs.length > 0 &&
          xs.every(function (f) {
            return flags.indexOf(f) >= 0;
          })
        );
      });

    if (less)
      console.log(
        "  " +
          r.scene +
          " [" +
          r.config +
          " vs " +
          less.config +
          "]: " +
          (differences(less, r).join("; ") || "counts and hashes equal"),
      );
  });
}

console.log(
  "\ndifferential, " +
    IDLE.join(",") +
    " against " +
    DRAWN.join(",") +
    " - frames drawn always; of them skipped idle, each to hash as idle's last; idle's own:",
);
scenes.forEach(function (s) {
  var d = differential(s);

  if (d.wrong >= 0) diffFailed = true;
  console.log(
    "  " +
      s.id +
      ": " +
      (d.wrong < 0 ? "ok" : "FAIL at refresh " + d.wrong) +
      " - " +
      d.frames +
      " drawn, " +
      d.skipped +
      " skipped, idle drew " +
      d.idleFrames,
  );
  globalThis.gc();
});

console.log("\n" + seconds + " s");
process.exit((check && failed) || diffFailed ? 1 : 0);
