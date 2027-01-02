// A trace of trace.mjs read: for the page's main thread and its workers, the
// tasks' durations and what the long ones are made of (V8's CPU profile in
// the trace, joined to the tasks by time).
//   node analyse.mjs <trace.json> [--worst=5] [--long=16]
import fs from "node:fs";

var file = process.argv[2],
  WORST = Number(
    (process.argv.find((a) => a.startsWith("--worst=")) || "--worst=5").slice(
      8,
    ),
  ),
  LONG = Number(
    (process.argv.find((a) => a.startsWith("--long=")) || "--long=16").slice(7),
  );
var events = JSON.parse(fs.readFileSync(file, "utf8")).traceEvents;

var threadName = new Map();
for (var e of events)
  if (e.ph === "M" && e.name === "thread_name")
    threadName.set(e.pid + ":" + e.tid, e.args.name);

// the page's process: the one whose main thread ran the most FunctionCall
var calls = new Map();
for (e of events)
  if (e.name === "FunctionCall" || e.name === "FireAnimationFrame")
    calls.set(e.pid, (calls.get(e.pid) || 0) + 1);
var pid = [...calls].sort((a, b) => b[1] - a[1])[0][0];
var threads = [...threadName].filter(
  (t) =>
    t[0].startsWith(pid + ":") && /CrRendererMain|DedicatedWorker/.test(t[1]),
);

// --- the CPU profiles of the trace, by the thread profiled
var profiles = new Map(); // id -> {pid, tid, start, nodes: Map, samples: [], times: []}
for (e of events) {
  if (e.name === "Profile")
    profiles.set(e.id + ":" + e.pid, {
      pid: e.pid,
      tid: e.tid,
      start: e.args.data.startTime,
      nodes: new Map(),
      samples: [],
      times: [],
      chunks: [],
    });
}
for (e of events) {
  if (e.name !== "ProfileChunk") continue;
  var p = profiles.get(e.id + ":" + e.pid);
  if (p) p.chunks.push(e);
}
for (p of profiles.values()) {
  p.chunks.sort((a, b) => a.ts - b.ts);
  var t = p.start;
  for (var c of p.chunks) {
    var d = c.args.data;
    if (d.cpuProfile && d.cpuProfile.nodes)
      for (var n of d.cpuProfile.nodes) p.nodes.set(n.id, n);
    var s = (d.cpuProfile && d.cpuProfile.samples) || [];
    for (var i = 0; i < s.length; i++) {
      t += d.timeDeltas[i];
      p.samples.push(s[i]);
      p.times.push(t);
    }
  }
}

var REPO = new URL("../../../", import.meta.url).pathname;
function where(cf) {
  var url = cf.url || "";
  var at =
    url.indexOf("/@fs/") >= 0
      ? url.slice(url.indexOf("/@fs/") + 4)
      : url.replace(/^https?:\/\/[^/]+/, "");
  at = at.replace(/\?.*$/, "");
  if (at.indexOf(REPO) === 0) at = at.slice(REPO.length);
  else if (at.indexOf("/src/") === 0) at = "apps/city-sim" + at;
  return at;
}
var GL =
  /^(buffer(Sub)?Data|tex(Sub)?Image[23]D|texStorage[23]D|draw(Elements|Arrays)(Instanced)?|drawRangeElements|useProgram|uniform\w+|bind\w+|clear\w*|get(Program|Shader)(Parameter|InfoLog)|linkProgram|compileShader|getUniformLocation|getActiveUniform|getActiveAttrib|getAttribLocation|create\w+|delete\w+|shaderSource|attachShader|vertexAttrib\w+|enableVertexAttribArray|disableVertexAttribArray|viewport|scissor|readPixels|finish|flush|getError|getParameter|getExtension|getContext|framebuffer\w+|renderbufferStorage\w*|generateMipmap|pixelStorei|activeTexture|blend\w+|depth\w+|stencil\w+|cullFace|frontFace|enable|disable|colorMask|polygonOffset|lineWidth|checkFramebufferStatus|invalidateFramebuffer|blitFramebuffer|drawBuffers|fenceSync|clientWaitSync|getSyncParameter|copyTex\w+|isContextLost|getShaderPrecisionFormat|getSupportedExtensions|texParameter[fi]|uniformBlockBinding|getUniformBlockIndex|transferToImageBitmap|commit)$/;
function kind(cf) {
  var name = cf.functionName,
    at = where(cf);
  if (name === "(idle)") return "idle";
  if (name === "(garbage collector)") return "GC";
  if (name === "(program)") return "(program): native, no script on the stack";
  if (name === "(root)") return "(root)";
  if (at === "")
    return GL.test(name)
      ? "GL calls (native; software GL inflates)"
      : "other natives (" + name + ")";
  if (/deps\/three/.test(at) || /node_modules\/three/.test(at))
    return "three.js script";
  if (/react/.test(at)) return "React";
  if (/node_modules|\/@vite|\/@id/.test(at)) return "other libraries";
  var m = at.match(/^(packages\/[^/]+(\/src\/[^/]+)?|apps\/[^/]+)/);
  return m ? m[1].replace("/src", "") : at;
}
function label(cf) {
  var at = where(cf);
  return (
    (cf.functionName || "(anonymous)") +
    "  " +
    (at === ""
      ? "(native)"
      : at.replace(/^.*node_modules\/\.vite\/deps\//, "") +
        ":" +
        (cf.lineNumber + 1))
  );
}

function fmt(ms) {
  return ms.toFixed(1).padStart(8);
}
function pct(a, q) {
  if (!a.length) return 0;
  var s = a.slice().sort((x, y) => x - y);
  return s[Math.min(s.length - 1, Math.floor(q * s.length))];
}

console.log("# " + file.replace(/^.*\//, ""));
for (var th of threads) {
  var key = th[0],
    tid = Number(key.split(":")[1]);
  var mine = events.filter(
    (e) => e.pid === pid && e.tid === tid && e.ph === "X",
  );
  var tasks = mine.filter((e) => e.name === "RunTask");
  if (!tasks.length)
    tasks = mine.filter((e) => e.name === "ThreadControllerImpl::RunTask");
  if (!tasks.length) continue;
  var first = Math.min(...mine.map((e) => e.ts)),
    last = Math.max(...mine.map((e) => e.ts + (e.dur || 0)));
  var span = (last - first) / 1000;
  // a task without the Commit in it: there the page's thread waits for the
  // GPU process to draw (software GL here), and runs nothing of its own
  var commits = mine
    .filter((e) => e.name === "Commit")
    .sort((a, b) => a.ts - b.ts);
  var waits = commits.reduce((a, e) => a + e.dur / 1000, 0);
  tasks.forEach(function (t) {
    t.wait = 0;
    for (var c of commits)
      if (c.ts >= t.ts && c.ts + c.dur <= t.ts + t.dur) t.wait += c.dur;
    t.raw = t.dur;
    t.dur = t.dur - t.wait;
  });
  function inCommit(ts) {
    for (var c of commits) if (ts >= c.ts && ts <= c.ts + c.dur) return true;
    return false;
  }
  var durs = tasks.map((e) => e.dur / 1000);
  var busy = durs.reduce((a, b) => a + b, 0);
  if (waits > 0)
    console.log(
      "\n   (" +
        Math.round(waits) +
        " ms of this thread's tasks is Commit - waiting for the GPU process, software GL - in " +
        commits.length +
        " commits, median " +
        pct(
          commits.map((c) => c.dur / 1000),
          0.5,
        ).toFixed(0) +
        " ms: taken out of every task below)",
    );
  var gcs = mine.filter((e) => e.name === "MinorGC" || e.name === "MajorGC");
  var prof = [...profiles.values()].find((p) => p.pid === pid && p.tid === tid);
  console.log(
    "\n## " +
      th[1] +
      " (tid " +
      tid +
      "): " +
      (span / 1000).toFixed(1) +
      " s traced, busy " +
      Math.round(busy) +
      " ms (" +
      Math.round((100 * busy) / span) +
      "%)",
  );
  console.log(
    "   tasks: " +
      tasks.length +
      "; over 16 ms: " +
      durs.filter((d) => d > 16).length +
      "; over 50 ms: " +
      durs.filter((d) => d > 50).length +
      "; over 100 ms: " +
      durs.filter((d) => d > 100).length +
      "; worst " +
      Math.max(...durs).toFixed(1) +
      " ms; over 8 ms: " +
      durs.filter((d) => d > 8).length +
      "; of those over 1 ms: median " +
      pct(
        durs.filter((d) => d > 1),
        0.5,
      ).toFixed(1) +
      ", p90 " +
      pct(
        durs.filter((d) => d > 1),
        0.9,
      ).toFixed(1) +
      ", p99 " +
      pct(
        durs.filter((d) => d > 1),
        0.99,
      ).toFixed(1),
  );
  console.log(
    "   collections on this thread: " +
      gcs.filter((g) => g.name === "MinorGC").length +
      " minor, " +
      gcs.filter((g) => g.name === "MajorGC").length +
      " major, " +
      gcs.reduce((a, g) => a + g.dur / 1000, 0).toFixed(1) +
      " ms in all, the longest " +
      (gcs.length ? Math.max(...gcs.map((g) => g.dur / 1000)) : 0).toFixed(1) +
      " ms",
  );
  if (!prof) {
    console.log("   (no CPU profile of this thread in the trace)");
    continue;
  }

  // samples: time each stands for = the gap to the next, capped
  n = prof.samples.length;
  var w = new Float64Array(n);
  for (i = 0; i < n; i++)
    w[i] =
      Math.min(i + 1 < n ? prof.times[i + 1] - prof.times[i] : 0, 5000) / 1000;

  function sumOver(pred) {
    var self = new Map(),
      kinds = new Map(),
      incl = new Map(),
      total = 0;
    for (var i = 0; i < n; i++) {
      if (!pred(prof.times[i]) || inCommit(prof.times[i])) continue;
      var node = prof.nodes.get(prof.samples[i]);
      if (!node) continue;
      var k = kind(node.callFrame);
      if (k === "idle" || k === "(root)") continue;
      total += w[i];
      kinds.set(k, (kinds.get(k) || 0) + w[i]);
      var l = label(node.callFrame);
      self.set(l, (self.get(l) || 0) + w[i]);
      var seen = new Set();
      for (
        var at = node;
        at;
        at = at.parent !== undefined ? prof.nodes.get(at.parent) : null
      ) {
        var il = label(at.callFrame);
        if (seen.has(il) || at.callFrame.functionName === "(root)") continue;
        seen.add(il);
        incl.set(il, (incl.get(il) || 0) + w[i]);
      }
    }
    return { self: self, kinds: kinds, incl: incl, total: total };
  }
  function show(title, s, nSelf, nIncl) {
    console.log(
      "\n   " + title + " - " + s.total.toFixed(0) + " ms of samples",
    );
    console.log("     by kind (self time)");
    [...s.kinds]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 14)
      .forEach((r) =>
        console.log(
          "     " +
            fmt(r[1]) +
            " ms " +
            String(Math.round((100 * r[1]) / s.total)).padStart(3) +
            "%  " +
            r[0],
        ),
      );
    if (nSelf) {
      console.log("     by function (self time)");
      [...s.self]
        .sort((a, b) => b[1] - a[1])
        .slice(0, nSelf)
        .forEach((r) => console.log("     " + fmt(r[1]) + " ms  " + r[0]));
    }
    if (nIncl) {
      console.log("     by function (with what it calls)");
      [...s.incl]
        .sort((a, b) => b[1] - a[1])
        .slice(0, nIncl)
        .forEach((r) => console.log("     " + fmt(r[1]) + " ms  " + r[0]));
    }
  }

  show(
    "all of it",
    sumOver(() => true),
    18,
    30,
  );

  var long = tasks
    .filter((e) => e.dur / 1000 > LONG)
    .sort((a, b) => a.ts - b.ts);
  if (long.length) {
    var inLong = function (t) {
      // (tasks in order, samples in order: but simple and sure)
      for (var j = 0; j < long.length; j++)
        if (t >= long[j].ts && t <= long[j].ts + long[j].raw) return true;
      return false;
    };
    show(
      "the " +
        long.length +
        " tasks over " +
        LONG +
        " ms together (" +
        Math.round(long.reduce((a, e) => a + e.dur / 1000, 0)) +
        " ms)",
      sumOver(inLong),
      14,
      24,
    );
  }
  var NOTABLE = [
    "FireAnimationFrame",
    "FunctionCall",
    "TimerFire",
    "EventDispatch",
    "HandlePostMessage",
    "MinorGC",
    "MajorGC",
    "v8.compile",
    "V8.CompileCode",
    "EvaluateScript",
    "UpdateLayoutTree",
    "Layout",
    "Paint",
    "PrePaint",
    "Commit",
    "Layerize",
    "RunMicrotasks",
    "v8.callFunction",
    "V8.DeoptimizeCode",
    "CompositeLayers",
    "UpdateLayer",
    "Decode Image",
    "ImageDecodeTask",
    "WebGLRenderingContextBase::DrawingBuffer",
    "ParseHTML",
  ];
  tasks
    .slice()
    .sort((a, b) => b.dur - a.dur)
    .slice(0, WORST)
    .forEach(function (task, k) {
      var inside = mine.filter(
        (e) =>
          e !== task &&
          e.name !== "Commit" &&
          e.ts >= task.ts &&
          e.ts + (e.dur || 0) <= task.ts + task.raw,
      );
      var by = new Map();
      inside.forEach((e) => {
        if (NOTABLE.indexOf(e.name) >= 0)
          by.set(e.name, (by.get(e.name) || 0) + e.dur / 1000);
      });
      var s = sumOver((t) => t >= task.ts && t <= task.ts + task.raw);
      console.log(
        "\n   worst task " +
          (k + 1) +
          ": " +
          (task.dur / 1000).toFixed(1) +
          " ms at +" +
          ((task.ts - first) / 1000).toFixed(0) +
          " ms  [" +
          [...by]
            .sort((a, b) => b[1] - a[1])
            .slice(0, 6)
            .map((r) => r[0] + " " + r[1].toFixed(1))
            .join(", ") +
          "]",
      );
      console.log(
        "     kinds: " +
          [...s.kinds]
            .sort((a, b) => b[1] - a[1])
            .slice(0, 6)
            .map(
              (r) =>
                r[0].replace(/ \(native; software GL inflates\)/, "") +
                " " +
                r[1].toFixed(1),
            )
            .join("; "),
      );
      console.log(
        "     with what it calls: " +
          [...s.incl]
            .sort((a, b) => b[1] - a[1])
            .slice(0, 12)
            .map(
              (r) =>
                r[0].replace(/ {2}.*\//, " ").replace(/\s+/g, " ") +
                " " +
                r[1].toFixed(1),
            )
            .join("; "),
      );
    });
}

// the frames' own record (trace.mjs), if there
var ff = file.replace(/\.json$/, ".frames.json");
if (fs.existsSync(ff)) {
  var f = JSON.parse(fs.readFileSync(ff, "utf8"));
  var gaps = [];
  for (i = 1; i < f.rows.length; i++)
    gaps.push(f.rows[i][0] - f.rows[i - 1][0]);
  console.log(
    "\n## frames (requestAnimationFrame to the next, wall ms - software GL decides): median " +
      pct(gaps, 0.5).toFixed(0) +
      ", p90 " +
      pct(gaps, 0.9).toFixed(0) +
      ", worst " +
      Math.max(...gaps).toFixed(0) +
      "; " +
      f.rows.length +
      " frames in " +
      f.ms +
      " ms",
  );
  console.log(
    "   the page's own work a frame by part, ms: median / p90 / worst / sum",
  );
  f.names.forEach(function (nm, j) {
    var col = f.rows.map((r) => r[j + 1]);
    console.log(
      "   " +
        nm.padEnd(16) +
        pct(col, 0.5).toFixed(2).padStart(8) +
        pct(col, 0.9).toFixed(2).padStart(8) +
        Math.max(...col)
          .toFixed(2)
          .padStart(8) +
        col
          .reduce((a, b) => a + b, 0)
          .toFixed(0)
          .padStart(8),
    );
  });
}
