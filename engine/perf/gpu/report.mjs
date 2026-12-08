/**
 * REPORT.md of a GPU run, generated from its JSON - numbers copied, never
 * typed (measuring.md, "REPORT.md"). Called by run.mjs; again by hand:
 *
 *   node engine/perf/gpu/report.mjs <run dir>
 *
 * The short version answers the questions queued in engine/perf/STATE.md;
 * the ones it knows how to answer are in ANSWERS - a step that queues a new
 * GPU question adds its answer here.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

var HERE = path.dirname(fileURLToPath(import.meta.url)),
  PERF = path.resolve(HERE, ".."),
  CHROMIUM = ["chrome", "edge"];

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

function fmt(x, d) {
  if (x === null || x === undefined || Number.isNaN(x)) return "-";

  return Number(x).toFixed(d === undefined ? 2 : d);
}

function pct(x) {
  return x === null || x === undefined ? "-" : Math.round(x * 100) + "%";
}

function table(head, rows) {
  return [
    "| " + head.join(" | ") + " |",
    "| " +
      head
        .map(function () {
          return "---";
        })
        .join(" | ") +
      " |",
  ]
    .concat(
      rows.map(function (r) {
        return "| " + r.join(" | ") + " |";
      }),
    )
    .join("\n");
}

//the run's browsers: [{name, file, record}] - disturbed ones included, marked
function load(dir) {
  return fs
    .readdirSync(dir)
    .filter(function (f) {
      return /\.json$/.test(f) && f !== "env.json";
    })
    .sort()
    .map(function (f) {
      return { file: f, record: readJson(path.join(dir, f)) };
    });
}

//the rows of a browser: [{scene, config, ...}]
function rows(record) {
  var out = [];

  if (!record.result) return out;
  record.result.scenes.forEach(function (s) {
    s.configs.forEach(function (c) {
      out.push(Object.assign({ scene: s.id }, c));
    });
  });

  return out;
}

//C: per drawn frame, from the bench's baseline
function counts() {
  var file = path.join(PERF, "baseline.json"),
    out = {};

  if (!fs.existsSync(file)) return out;
  var b = readJson(file);

  Object.keys(b.scenes).forEach(function (id) {
    var s = b.scenes[id];

    out[id] = {
      mpxShaded: s.gl.pixelsShaded / s.frames / 1e6,
      cover: s.overdraw ? s.overdraw.overdrawFragments / s.overdraw.covered : null,
      zRejectable: s.overdraw
        ? s.overdraw.zRejectable / s.overdraw.overdrawFragments
        : null,
    };
  });

  return out;
}

function queued() {
  var file = path.join(PERF, "STATE.md");

  if (!fs.existsSync(file)) return [];
  var text = fs.readFileSync(file, "utf8"),
    at = text.indexOf("## GPU questions queued");

  if (at < 0) return [];
  var section = text.slice(at).split("\n").slice(1),
    end = section.findIndex(function (l) {
      return l.indexOf("## ") === 0;
    });

  return (end < 0 ? section : section.slice(0, end))
    .join("\n")
    .split(/\n(?=- )/)
    .map(function (q) {
      return q.replace(/^- /, "").replace(/\s+/g, " ").trim();
    })
    .filter(Boolean);
}

function flags(r) {
  var f = [];

  if (r.floored) f.push("VSYNC-FLOORED");
  if (r.sustainedMs > 0 && r.hiddenMs / r.sustainedMs < 0.05) f.push("HIDDEN≈0");
  if (r.spread !== null && r.spread > 0.1) f.push("SPREAD>10%");

  return f.join(" ");
}

/* the answers to the queued questions */

var ANSWERS = [
  //the G baseline: sustained ms a frame per scene, each browser
  function baseline(ok) {
    var scenes = [];

    ok.forEach(function (b) {
      rows(b.record).forEach(function (r) {
        if (r.config === "base" && scenes.indexOf(r.scene) < 0) scenes.push(r.scene);
      });
    });
    if (scenes.length === 0) return "**G baseline**: no browser finished - none.";

    return (
      "**G baseline** - sustained ms a frame (GPU ms by timer query in brackets, where there is one), config base:\n\n" +
      table(
        ["scene"].concat(
          ok.map(function (b) {
            return b.record.browser;
          }),
        ),
        scenes.map(function (id) {
          return [id].concat(
            ok.map(function (b) {
              var r = rows(b.record).find(function (x) {
                return x.scene === id && x.config === "base";
              });

              if (!r) return "-";

              return (
                fmt(r.sustainedMs) +
                (r.gpu && r.gpu.totalMs !== null ? " (" + fmt(r.gpu.totalMs) + ")" : "") +
                (r.floored ? " floored" : "")
              );
            }),
          );
        }),
      )
    );
  },

  //zoomed, the frame enlarged onto the device's pixels (screenPixels, steps
  //05, 05f) and by octaves (octaveFrames, steps 07, 08): frame and GPU ms
  //of the zoom and pages scenes, base and each config the plan ran
  function screenPixels(ok) {
    var lines = [],
      configs = [];

    ok.forEach(function (b) {
      rows(b.record).forEach(function (r) {
        if (r.config.indexOf("screenPixels") === 0 && configs.indexOf(r.config) < 0)
          configs.push(r.config);
      });
    });

    function ms(x) {
      return x
        ? fmt(x.sustainedMs) +
            (x.gpu && x.gpu.totalMs !== null ? " (" + fmt(x.gpu.totalMs) + ")" : "") +
            (x.floored ? " floored" : "")
        : "-";
    }

    ok.forEach(function (b) {
      var all = rows(b.record),
        scenes = [];

      all.forEach(function (r) {
        if (configs.indexOf(r.config) >= 0 && scenes.indexOf(r.scene) < 0) scenes.push(r.scene);
      });
      scenes.forEach(function (id) {
        function of(config) {
          return all.find(function (x) {
            return x.scene === id && x.config === config;
          });
        }

        lines.push([b.record.browser, id, ms(of("base"))].concat(configs.map(function (c) {
          return ms(of(c));
        })));
      });
    });
    if (lines.length === 0)
      return "**Zoomed out on the page's pixels**: no zoom scene ran with screenPixels.";

    return (
      "**Zoomed out on the page's pixels** (screenPixels: a texel's frame zoomed in, the page's CSS pixels zoomed out, enlarged onto the device's; + pinchZoom: any zoom; + octaveFrames: by octaves, from u 2 a sprite's colour the mean of the texels a pixel covers) - sustained ms a frame (GPU ms by timer query in brackets):\n\n" +
      table(["browser", "scene", "base"].concat(configs), lines)
    );
  },

  //does the counted overdraw show as sprite-pass GPU ms?
  function overdraw(ok, c) {
    var timed = ok.filter(function (b) {
        return rows(b.record).some(function (r) {
          return r.gpu && r.gpu.frames > 0;
        });
      }),
      lines = [];

    if (timed.length === 0)
      return "**Overdraw as sprite-pass GPU ms**: unanswered - no browser here has a GPU timer query.";

    timed.forEach(function (b) {
      var byScene = {};

      rows(b.record).forEach(function (r) {
        if (r.config === "base" && r.gpu && r.gpu.frames > 0) byScene[r.scene] = r;
      });

      var base = byScene["still-10k"];

      Object.keys(byScene).forEach(function (id) {
        var r = byScene[id],
          k = c[id] || {},
          g = r.gpu;

        lines.push([
          b.record.browser,
          id,
          fmt(k.mpxShaded),
          fmt(k.cover),
          pct(k.zRejectable),
          fmt(g.spritesMs, 3),
          fmt(g.litMs, 3),
          pct(g.totalMs ? g.spritesMs / g.totalMs : null),
          pct(r.sustainedMs ? g.spritesMs / r.sustainedMs : null),
          base && base.gpu.spritesMs && c["still-10k"]
            ? "×" +
              fmt(g.spritesMs / base.gpu.spritesMs) +
              " vs ×" +
              fmt(k.mpxShaded / c["still-10k"].mpxShaded)
            : "-",
        ]);
      });
    });

    return (
      "**Overdraw as sprite-pass GPU ms** - the counted pixels shaded, cover and z-rejectable (C, baseline.json) beside the sprite passes' and the lit pass's GPU ms, the sprite passes' share of the GPU frame and of the sustained frame, and how the sprite ms and the shaded pixels grow against still-10k:\n\n" +
      table(
        [
          "browser",
          "scene",
          "Mpx shaded (C)",
          "cover (C)",
          "z-rej (C)",
          "sprites GPU ms",
          "lit GPU ms",
          "sprites / GPU",
          "sprites / sustained",
          "sprites ms vs Mpx, ×still-10k",
        ],
        lines,
      )
    );
  },
];

/* the sections */

function machineSection(env) {
  var gpus = Array.isArray(env.gpus)
      ? env.gpus
          .map(function (g) {
            return (
              g.name +
              (g.driver ? " (driver " + g.driver + ")" : "") +
              (g.display ? ", " + g.display : "") +
              (g.refreshHz ? " @ " + g.refreshHz + " Hz" : "")
            );
          })
          .join("; ")
      : JSON.stringify(env.gpus),
    thermal = Array.isArray(env.thermal)
      ? env.thermal
          .map(function (z) {
            return z.zone + " " + z.celsius + " °C";
          })
          .join(", ") || "none given"
      : env.thermal && env.thermal.unavailable
        ? env.thermal.unavailable
        : JSON.stringify(env.thermal);

  return [
    "- OS: " + env.os.type + " " + env.os.release + " (" + env.os.version + ", " + env.os.arch + ")",
    "- CPU: " + env.cpu.model + ", " + env.cpu.logical + " logical; " + env.memoryGB + " GB",
    "- GPU: " + gpus,
    "- Power: " +
      (env.power.source || JSON.stringify(env.power)) +
      (env.power.chargePercent !== undefined ? " (" + env.power.chargePercent + "%)" : ""),
    "- Thermal: " + thermal,
    "- Browsers: " +
      Object.keys(env.browsers)
        .map(function (n) {
          var b = env.browsers[n];

          return b.present
            ? n +
                " " +
                b.version +
                " - " +
                (b.renderer || "no renderer") +
                "; refresh " +
                fmt(b.refreshHz, 1) +
                " Hz (measured), dpr " +
                b.dpr
            : n + " absent";
        })
        .join("; "),
    "- Commit " + env.run.commit + " on " + env.run.branch + ", Node " + env.node,
  ].join("\n");
}

function runsSection(all) {
  return table(
    ["browser", "version", "outcome", "attempts", "start", "end", "min", "disturbed", "error"],
    all.map(function (b) {
      var r = b.record,
        at = r.attempts || [],
        first = at[0],
        last = at[at.length - 1];

      return [
        r.browser,
        r.version || "-",
        r.outcome,
        String(at.length),
        first ? first.started : "-",
        last ? last.ended : "-",
        fmt(
          at.reduce(function (s, x) {
            return s + x.minutes;
          }, 0),
        ),
        r.disturbed ? "yes (" + b.file + ")" : r.outcome === "ok" ? "no" : "-",
        at
          .filter(function (x) {
            return x.error;
          })
          .map(function (x) {
            return x.error.replace(/\|/g, "/");
          })
          .join("; ") || "-",
      ];
    }),
  );
}

function sanitySection(all, ok) {
  var lines = [],
    floored = [],
    hidden = [],
    dropped = 0,
    gpuFrames = 0,
    warm = [];

  all.forEach(function (b) {
    var r = b.record;

    if (r.outcome === "absent") return;
    lines.push(
      "- " +
        r.browser +
        ": renderer " +
        ((r.attempts[r.attempts.length - 1] || {}).renderer || "unknown") +
        (r.outcome === "ok" ? " - not software" : " - " + r.outcome),
    );
  });
  ok.forEach(function (b) {
    rows(b.record).forEach(function (r) {
      var tag = b.record.browser + " " + r.scene + (r.config === "base" ? "" : " [" + r.config + "]");

      if (r.floored) floored.push(tag);
      if (r.sustainedMs > 0 && r.hiddenMs / r.sustainedMs < 0.05) hidden.push(tag);
      if (r.gpu) {
        dropped += r.gpu.dropped;
        gpuFrames += r.gpu.frames;
      }
      warm.push(r.warmupCallbacks);
    });
  });
  if (warm.length)
    lines.push(
      "- Warm-up dropped: " +
        Math.min.apply(null, warm) +
        "-" +
        Math.max.apply(null, warm) +
        " callbacks a scene and config, after calibration",
    );
  lines.push("- VSYNC-FLOORED rows (upper bounds, not costs): " + (floored.join(", ") || "none"));
  lines.push(
    "- hidden ≈ 0 (sustained within 5% of main-thread busy - the GPU's part not seen; a red flag, not a result): " +
      (hidden.join(", ") || "none"),
  );
  lines.push("- GPU frames timed " + gpuFrames + ", dropped as disjoint " + dropped);
  ok.forEach(function (b) {
    if (CHROMIUM.indexOf(b.record.browser) < 0) return;
    var spreads = rows(b.record)
      .map(function (r) {
        return r.spread;
      })
      .filter(function (x) {
        return x !== null;
      });

    if (spreads.length)
      lines.push(
        "- " +
          b.record.browser +
          " spread of the rounds, the largest: " +
          pct(Math.max.apply(null, spreads)) +
          (Math.max.apply(null, spreads) > 0.1 ? " - over ~10%: rank nothing inside it" : " - within ~10%"),
      );
  });

  return lines.join("\n");
}

function tablesSection(ok) {
  var parts = [];

  ok.forEach(function (b) {
    var r = b.record.result;

    parts.push(
      "### " +
        b.record.browser +
        "\n\n" +
        table(
          [
            "scene",
            "config",
            "N",
            "ms/callback",
            "sustained ms",
            "main ms",
            "hidden ms",
            "GPU ms (clear / sprites / lit)",
            "spread",
            "flags",
          ],
          rows(b.record).map(function (x) {
            return [
              x.scene,
              x.config,
              String(x.n),
              fmt(x.calibratedMs, 1),
              fmt(x.sustainedMs, 3),
              fmt(x.mainMs, 3),
              fmt(x.hiddenMs, 3),
              x.gpu && x.gpu.frames
                ? fmt(x.gpu.totalMs, 3) +
                  " (" +
                  fmt(x.gpu.clearMs, 3) +
                  " / " +
                  fmt(x.gpu.spritesMs, 3) +
                  " / " +
                  fmt(x.gpu.litMs, 3) +
                  ")"
                : x.gpu
                  ? "none back"
                  : "no timer",
              pct(x.spread),
              flags(x),
            ];
          }),
        ),
    );

    //one idle run (step 03's records), or one a scene and config
    [].concat(r.idle || []).forEach(function (i) {
      var cpu = i.cpu;

      parts.push(
        "The engine's own loop, " +
          i.scene +
          " [" +
          (i.config || "base") +
          "], " +
          fmt(i.seconds, 1) +
          " s): rAF " +
          fmt(i.rafPerSecond, 1) +
          "/s, timers " +
          fmt(i.timersPerSecond, 1) +
          "/s, frames " +
          fmt(i.framesPerSecond, 1) +
          "/s, main thread " +
          fmt(i.mainMsPerSecond, 1) +
          " ms/s; process CPU s/s " +
          (cpu && cpu.perSecond
            ? "browser " +
              fmt(cpu.perSecond.browser, 3) +
              ", gpu " +
              fmt(cpu.perSecond.gpu, 3) +
              ", renderer " +
              fmt(cpu.perSecond.renderer, 3) +
              ", other " +
              fmt(cpu.perSecond.other, 3) +
              ", total " +
              fmt(cpu.total, 3) +
              " (" +
              cpu.processes +
              " processes over " +
              fmt(cpu.seconds, 1) +
              " s)"
            : (cpu && cpu.unmeasured) || "unmeasured") +
          ".",
      );
    });
  });

  return parts.join("\n\n");
}

//the last run of this machine before dir, under runs
function previous(dir, runs, machine) {
  if (!fs.existsSync(runs)) return null;
  var here = path.resolve(dir),
    names = fs
      .readdirSync(runs)
      .filter(function (d) {
        var p = path.join(runs, d);

        return (
          path.resolve(p) !== here &&
          d.slice(11).indexOf(machine) === 0 &&
          fs.existsSync(path.join(p, "env.json")) &&
          (path.dirname(here) !== path.resolve(runs) || d < path.basename(here))
        );
      })
      .sort();

  return names.length ? path.join(runs, names[names.length - 1]) : null;
}

function againstSection(dir, runs, env, ok) {
  var prev = previous(dir, runs, env.machine);

  if (prev === null) return "None: no earlier run of " + env.machine + " in engine/perf/runs.";

  var lines = [];

  ok.forEach(function (b) {
    var file = path.join(prev, b.record.browser + ".json");

    if (!fs.existsSync(file)) return;
    var before = rows(readJson(file));

    rows(b.record).forEach(function (r) {
      var p = before.find(function (x) {
        return x.scene === r.scene && x.config === r.config;
      });

      if (p)
        lines.push([
          b.record.browser,
          r.scene,
          r.config,
          fmt(p.sustainedMs, 3),
          fmt(r.sustainedMs, 3),
          "×" + fmt(r.sustainedMs / p.sustainedMs),
          p.gpu && r.gpu ? fmt(p.gpu.totalMs, 3) + " → " + fmt(r.gpu.totalMs, 3) : "-",
        ]);
    });
  });

  return (
    "Against " +
    path.basename(prev) +
    " (sustained ms; inside ~10% is noise):\n\n" +
    (lines.length
      ? table(["browser", "scene", "config", "before", "now", "Δ", "GPU ms"], lines)
      : "nothing in common.")
  );
}

function caveats(env, all) {
  var c = [];

  if (env.run.quick)
    c.push("A --quick development run: two scenes, short windows - disturbed by definition, never used.");
  all.forEach(function (b) {
    var r = b.record;

    if (r.outcome === "ok" && r.result && !r.result.context.timerQuery)
      c.push(r.browser + " has no EXT_disjoint_timer_query_webgl2: its G is sustained frame time and process CPU only.");
    if (r.disturbed)
      c.push(
        r.browser +
          " was disturbed (focus lost " +
          r.result.disturbed.blur +
          "×, hidden " +
          r.result.disturbed.hidden +
          "×): kept as " +
          b.file +
          ", not used.",
      );
  });
  c.push(
    "Motion scenes move a 60 Hz frame's worth each frame drawn (the page's clock), however many frames a callback draws; still-10k-h120's rate only matters in Node - here it is still-10k at the display's rate.",
  );
  c.push(
    "Process CPU: two samples of the browser's process tree around the still phase (on Windows a CIM query of ~0.7 s, its middle taken as the time); a process gone before the second sample is not counted.",
  );
  c.push("Main-thread ms is the JS that records the frames (a CPU timer); the GPU's part is only in sustained and the timer queries.");

  return c
    .map(function (x) {
      return "- " + x;
    })
    .join("\n");
}

/** Writes dir/REPORT.md from dir's env.json and <browser>.json. */
export function writeReport(dir, runs) {
  var env = readJson(path.join(dir, "env.json")),
    all = load(dir),
    ok = all.filter(function (b) {
      return b.record.outcome === "ok" && !b.record.disturbed;
    }),
    c = counts(),
    questions = queued(),
    md = [];

  md.push("# GPU run - " + env.machine + ", " + env.run.started.slice(0, 10));
  md.push(
    "`" +
      env.run.command +
      "`, " +
      env.run.started +
      " - " +
      env.run.ended +
      ". Generated by engine/perf/gpu/report.mjs from the JSON beside it.",
  );
  md.push("## Short version");
  md.push(
    "Queued in STATE.md:\n\n" +
      (questions.length
        ? questions
            .map(function (q) {
              return "- " + q;
            })
            .join("\n")
        : "- none"),
  );
  ANSWERS.forEach(function (answer) {
    md.push(answer(ok, c));
  });
  md.push("## Machine");
  md.push(machineSection(env));
  md.push("## Runs");
  md.push(runsSection(all));
  md.push("## Sanity");
  md.push(sanitySection(all, ok));
  md.push("## Tables");
  md.push(
    "Per scene and config: N frames a rAF callback, ms a callback at that N, sustained = wall ÷ frames (median of the rounds), main-thread ms a frame, hidden = sustained − main, GPU ms a frame by timer query, the rounds' spread.\n\n" +
      (tablesSection(ok) || "No browser finished."),
  );
  md.push("## Against the last run on this machine");
  md.push(againstSection(dir, runs || path.join(PERF, "runs"), env, ok));
  md.push("## Caveats");
  md.push(caveats(env, all));

  fs.writeFileSync(path.join(dir, "REPORT.md"), md.join("\n\n") + "\n");
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (!process.argv[2]) throw new Error("report.mjs <run dir>");
  writeReport(path.resolve(process.argv[2]));
  console.log(path.join(path.resolve(process.argv[2]), "REPORT.md"));
}
