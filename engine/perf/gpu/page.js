/**
 * The GPU bench's page (npm run perf:gpu, engine/perf/gpu/run.mjs): the
 * bench's own scenes (../bench/scenes.js) drawn by the engine through the
 * bench's Config.gl (../bench/glsink.js) on a real WebGL2 context. The
 * method is measuring.md's (skill engine-perf): vsync overloaded - N frames
 * a rAF callback, N doubled until a callback spans the target - and
 * sustained = wall ÷ frames, never a CPU timer around GL calls; GPU ms by
 * timer query where there is one; then the engine's own loop left running
 * on still-10k, its wakeups and frames counted here and its processes' CPU
 * by the server.
 *
 * Talks to the server (server.mjs): /plan, /lease, /beat, /cpu, /result,
 * /fail, all with ?tag=<browser>&id=<this page's>.
 */
import Engine from "../../engine/main.js";
import GLSink from "../bench/glsink.js";
import { LAYERS, SCENES, atlas, build, pageKeys } from "../bench/scenes.js";

var params = new URLSearchParams(location.search),
  TAG = params.get("tag") || "browser",
  ID = Math.random().toString(36).slice(2, 10),
  statusLine = document.getElementById("status"),
  //the engine's clock while frames are timed: a 60 Hz frame's worth a
  //frame drawn, so everything moves as far as on a real frame (null: real)
  realDateNow = Date.now,
  simNow = null,
  //every rAF callback, counted and timed, the engine's too (its shim takes
  //window.requestAnimationFrame when the first Game is made)
  nativeRaf = window.requestAnimationFrame.bind(window),
  rafCalls = 0,
  rafBusy = 0,
  //what disturbed the run: focus lost, the page hidden
  disturbed = { blur: 0, hidden: 0 },
  measuring = false,
  lastBeat = 0;

Date.now = function () {
  return simNow === null ? realDateNow() : Math.floor(simNow);
};

window.requestAnimationFrame = function (callback) {
  return nativeRaf(function (t) {
    var t0 = performance.now();

    rafCalls++;
    callback(t);
    rafBusy += performance.now() - t0;
  });
};

window.addEventListener("blur", function () {
  if (measuring) disturbed.blur++;
});
document.addEventListener("visibilitychange", function () {
  if (document.visibilityState !== "visible" && measuring) disturbed.hidden++;
});

function status(text) {
  statusLine.textContent = TAG + ": " + text;
}

function url(route, extra) {
  return (
    "/" +
    route +
    "?tag=" +
    encodeURIComponent(TAG) +
    "&id=" +
    ID +
    (extra ? "&" + extra : "")
  );
}

async function post(route, body, extra) {
  var r = await fetch(url(route, extra), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body === undefined ? {} : body),
  });

  if (!r.ok) throw new Error(route + ": " + r.status + " " + (await r.text()));

  return r.json();
}

//the lease kept: at most every 2 s, not waited for
function beat(phase) {
  var now = performance.now();

  if (now - lastBeat < 2000) return;
  lastBeat = now;
  fetch(url("beat", "phase=" + encodeURIComponent(phase)), {
    method: "POST",
    keepalive: true,
  }).catch(function () {});
}

function nextFrame() {
  return new Promise(function (resolve) {
    nativeRaf(resolve);
  });
}

function sleep(ms) {
  return new Promise(function (resolve) {
    setTimeout(resolve, ms);
  });
}

function median(xs) {
  var s = xs.slice().sort(function (a, b) {
    return a - b;
  });

  return s.length === 0 ? null : s[s.length >> 1];
}

/* the context and what it is */

var CONTEXT = {
  alpha: false,
  antialias: false,
  depth: false,
  stencil: true,
  premultipliedAlpha: false,
  preserveDrawingBuffer: false,
  powerPreference: "high-performance",
};

function describe(gl) {
  var info = gl.getExtension("WEBGL_debug_renderer_info");

  return {
    vendor: gl.getParameter(gl.VENDOR),
    renderer: gl.getParameter(gl.RENDERER),
    unmaskedVendor: info ? gl.getParameter(info.UNMASKED_VENDOR_WEBGL) : null,
    unmaskedRenderer: info
      ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL)
      : null,
    version: gl.getParameter(gl.VERSION),
    timerQuery: gl.getExtension("EXT_disjoint_timer_query_webgl2") !== null,
    maxTextureSize: gl.getParameter(gl.MAX_TEXTURE_SIZE),
  };
}

//the browser's own ratio, before a scene sets its own (Bench activate)
var DPR = window.devicePixelRatio;

var SOFTWARE = /swiftshader|llvmpipe|softpipe|basic render|software/i;

/* a scene in a config: its canvas, context, sink and game */

var pictures = atlas();

function Bench(scene, flags) {
  var canvas = document.createElement("canvas");

  canvas.style.cssText =
    "position:fixed;left:0;top:0;width:" +
    scene.viewport[0] +
    "px;height:" +
    scene.viewport[1] +
    "px";
  document.body.appendChild(canvas);

  this.scene = scene;
  this.flags = flags;
  this.config = flags.length ? flags.join(",") : "base";
  this.canvas = canvas;
  this.gl = canvas.getContext("webgl2", CONTEXT);
  if (this.gl === null) throw new Error("no WebGL2 context");
  this.activate();
  this.sink = new GLSink(this.gl, canvas, pictures, {
    timer: true,
    pages: pageKeys(scene),
    halfFrom: scene.halfFrom,
  });
  this.activate();
  this.game = new Engine.Game();
  build(Engine, this.game, scene, pictures);
  //the engine's loop draws the first frame; the bench draws the rest
  this.game.run();
  this.game.pause();
}

//this one's Config and flags are the engine's, its canvas on top (as the
//bench's harness.mjs activate)
Bench.prototype.activate = function () {
  var Config = Engine.Config;

  Config.layersCount = LAYERS.count;
  Config.layerNames = LAYERS.names;
  Config.litLayersMask = LAYERS.litMask;
  Config.flatLayersMask = LAYERS.flatMask;
  Config.noLayerDepthSortingMask = LAYERS.noSortMask;
  Config.noLayerClearMask = 0;
  Config.cullMargin = 64;
  Config.gl = this.sink;
  Engine.Flags.only(this.flags);
  //the scene's device: devicePixelRatio is replaceable on the page (read
  //by the engine with devicePixels; the browser's own on a dpr-1 scene)
  window.devicePixelRatio = this.scene.dpr !== 1 ? this.scene.dpr : DPR;
  this.canvas.style.zIndex = "0";
  this.canvas.style.visibility = "visible";
};

Bench.prototype.hide = function () {
  this.canvas.style.visibility = "hidden";
};

//one frame, as the engine's loop draws it (game.js tick), on the bench's clock
Bench.prototype.frame = function () {
  var game = this.game;

  simNow += 1000 / 60;
  game.time.tick();
  game.scene.tick(game.time);
  game.graphics.render();
};

Bench.prototype.dispose = function () {
  var lose = this.gl.getExtension("WEBGL_lose_context");

  this.game.pause();
  if (lose) lose.loseContext();
  this.canvas.remove();
};

/* timing */

//callbacks rAF callbacks of n frames each: {wall, frames, busy, intervals}
async function drive(bench, n, callbacks, plan, phase) {
  var busy = 0,
    intervals = [],
    t0 = await nextFrame(),
    t = t0,
    prev = t0,
    i,
    k,
    b;

  for (i = 0; i < callbacks; i++) {
    bench.sink.gpuPoll();
    b = performance.now();
    for (k = 0; k < n; k++) bench.frame();
    busy += performance.now() - b;
    t = await nextFrame();
    intervals.push(t - prev);
    if (t - prev > plan.stallMs)
      throw new Error(
        "stalled: a rAF interval of " +
          Math.round(t - prev) +
          " ms (window hidden or covered?)",
      );
    if (document.visibilityState !== "visible")
      throw new Error("the page is hidden: no rAF to time");
    prev = t;
    beat(phase);
  }

  return { wall: t - t0, frames: callbacks * n, busy: busy, intervals };
}

//the most and the least sustained ms of the rounds apart
function spread(reps) {
  var xs = reps.map(function (x) {
    return x.sustainedMs;
  });

  return Math.max.apply(null, xs) - Math.min.apply(null, xs);
}

function round(x, d) {
  var m = Math.pow(10, d === undefined ? 3 : d);

  return x === null ? null : Math.round(x * m) / m;
}

//one scene: its configs calibrated, warmed, then timed in rounds - the
//configs interleaved, ABAB then BABA - then GPU-timed one by one
async function measureScene(scene, plan) {
  var configs =
      scene.dpr !== 1 && plan.device
        ? plan.configs.concat(plan.device)
        : (scene.zoom !== 1 || scene.pages) && plan.zoomed
          ? plan.configs.concat(plan.zoomed)
          : scene.motion === "pinch" && plan.pinch
            ? plan.configs.concat(plan.pinch)
            : plan.configs,
    benches = configs.map(function (flags) {
      return new Bench(scene, flags);
    }),
    out = benches.map(function (b) {
      return { config: b.config, reps: [] };
    }),
    i,
    j,
    r,
    w;

  try {
    for (i = 0; i < benches.length; i++) {
      var bench = benches[i],
        o = out[i],
        n = 1,
        interval = 0;

      benches.forEach(function (x) {
        x.hide();
      });
      bench.activate();
      //calibrated: doubled until a callback spans the target
      for (;;) {
        w = await drive(bench, n, plan.calibrateCallbacks,
          plan,
          scene.id + " calibrate",
        );
        interval = w.wall / plan.calibrateCallbacks;
        if (interval >= plan.targetMs || n >= plan.maxN) break;
        n *= 2;
      }
      o.n = n;
      o.calibratedMs = round(interval);
      o.floored = interval < plan.flooredMs;
      //warm-up, dropped
      o.warmupCallbacks = Math.max(
        plan.warmCallbacks,
        Math.ceil(plan.warmMs / interval),
      );
      await drive(bench, n, o.warmupCallbacks, plan, scene.id + " warm-up");
      o.callbacks = Math.max(10, Math.ceil(plan.windowMs / interval));
    }

    for (r = 0; r < plan.reps; r++)
      for (j = 0; j < benches.length; j++) {
        i = r % 2 === 0 ? j : benches.length - 1 - j;
        benches.forEach(function (x) {
          x.hide();
        });
        benches[i].activate();
        w = await drive(
          benches[i],
          out[i].n,
          out[i].callbacks,
          plan,
          scene.id + " " + (r + 1) + "/" + plan.reps,
        );
        out[i].reps.push({
          wallMs: round(w.wall),
          frames: w.frames,
          callbacks: out[i].callbacks,
          sustainedMs: round(w.wall / w.frames, 4),
          mainMs: round(w.busy / w.frames, 4),
          intervalMs: round(w.wall / out[i].callbacks),
          maxIntervalMs: round(Math.max.apply(null, w.intervals)),
        });
      }

    for (i = 0; i < benches.length; i++) {
      var b = benches[i],
        sink = b.sink,
        reps = out[i].reps,
        sustained = median(
          reps.map(function (x) {
            return x.sustainedMs;
          }),
        ),
        main = median(
          reps.map(function (x) {
            return x.mainMs;
          }),
        );

      out[i].sustainedMs = sustained;
      out[i].mainMs = main;
      out[i].hiddenMs = round(sustained - main, 4);
      out[i].spread = reps.length > 1 ? round(spread(reps) / sustained) : null;
      out[i].gpu = null;

      if (sink.timer === null) continue;
      benches.forEach(function (x) {
        x.hide();
      });
      b.activate();
      sink.gpuReset();
      sink.timing = true;
      await drive(
        b,
        out[i].n,
        Math.max(10, Math.ceil(plan.gpuWindowMs / out[i].calibratedMs)),
        plan,
        scene.id + " gpu",
      );
      sink.timing = false;
      //what is still out comes back frames later
      for (j = 0; j < plan.drainCallbacks && sink.pending.length > 0; j++) {
        await nextFrame();
        sink.gpuPoll();
      }
      var g = sink.gpu,
        f = g.frames;

      out[i].gpu = {
        frames: f,
        dropped: g.dropped,
        unanswered: sink.pending.length,
        clearMs: f ? round(g.ns[sink.CLEAR] / f / 1e6, 4) : null,
        spritesMs: f ? round(g.ns[sink.SPRITES] / f / 1e6, 4) : null,
        litMs: f ? round(g.ns[sink.LIT] / f / 1e6, 4) : null,
        totalMs: f ? round((g.ns[0] + g.ns[1] + g.ns[2]) / f / 1e6, 4) : null,
      };
    }
  } finally {
    benches.forEach(function (x) {
      x.dispose();
    });
  }

  return out;
}

//the display's refresh rate: rAF with nothing drawn
async function refreshRate(callbacks) {
  var xs = [],
    prev = await nextFrame(),
    t;

  for (var i = 0; i < callbacks; i++) {
    t = await nextFrame();
    xs.push(t - prev);
    prev = t;
  }

  var m = median(xs);

  return { medianIntervalMs: round(m), hz: round(1000 / m, 1) };
}

//the engine's own loop on a scene in a config, as a game runs it: its 30
//fps cap, the real clock and rAF (and its timers, wakeDue); the processes'
//CPU sampled by the server around it
async function idle(plan, id, flags) {
  var scene = SCENES.find(function (s) {
      return s.id === id;
    }),
    bench;

  simNow = null;
  bench = new Bench(scene, flags);
  try {
    bench.activate();
    bench.game.resume();
    status("idle: settling");
    await sleep(plan.idle.settleMs);

    status("idle: " + plan.idle.seconds + " s, hands off");
    var cpu0 = await post("cpu", {}, "mark=start"),
      r0 = rafCalls,
      b0 = rafBusy,
      f0 = bench.game.time.frame,
      w0 = bench.game.timerWakeups,
      t0 = performance.now();

    await sleep(plan.idle.seconds * 1000);

    var t1 = performance.now(),
      r1 = rafCalls,
      b1 = rafBusy,
      f1 = bench.game.time.frame,
      w1 = bench.game.timerWakeups,
      seconds = (t1 - t0) / 1000,
      cpu = await post("cpu", {}, "mark=end");

    return {
      scene: scene.id,
      config: bench.config,
      seconds: round(seconds),
      rafPerSecond: round((r1 - r0) / seconds, 2),
      timersPerSecond: round((w1 - w0) / seconds, 2),
      framesPerSecond: round((f1 - f0) / seconds, 2),
      mainMsPerSecond: round((b1 - b0) / seconds, 3),
      cpuStart: cpu0.at,
      cpu: cpu,
    };
  } finally {
    bench.dispose();
  }
}

async function main() {
  var started = new Date().toISOString(),
    plan,
    result;

  status("lease");
  await post("lease");
  plan = await (await fetch(url("plan"))).json();
  simNow = realDateNow();

  var probe = document.createElement("canvas").getContext("webgl2", CONTEXT);

  if (probe === null) throw new Error("no WebGL2 context");

  var context = describe(probe),
    lose = probe.getExtension("WEBGL_lose_context");

  if (lose) lose.loseContext();
  await post("hello", {
    userAgent: navigator.userAgent,
    context: context,
  });
  if (SOFTWARE.test(context.unmaskedRenderer || context.renderer))
    throw new Error(
      "software renderer: " + (context.unmaskedRenderer || context.renderer),
    );

  result = {
    tag: TAG,
    started: started,
    userAgent: navigator.userAgent,
    context: context,
    screen: {
      dpr: DPR,
      width: screen.width,
      height: screen.height,
      innerWidth: window.innerWidth,
      innerHeight: window.innerHeight,
    },
    focusedAtStart: document.hasFocus(),
    plan: plan,
    refresh: null,
    scenes: [],
    idle: [],
    disturbed: disturbed,
  };

  status("refresh rate");
  result.refresh = await refreshRate(plan.refreshCallbacks);

  measuring = true;
  for (var i = 0; i < plan.scenes.length; i++) {
    var scene = SCENES.find(function (s) {
      return s.id === plan.scenes[i];
    });

    if (!scene) throw new Error("no scene " + plan.scenes[i]);
    status(scene.id + " (" + (i + 1) + "/" + plan.scenes.length + ")");
    beat(scene.id);
    result.scenes.push({
      id: scene.id,
      params: scene,
      configs: await measureScene(scene, plan),
    });
  }

  for (var k = 0; k < plan.idle.runs.length; k++) {
    beat("idle " + plan.idle.runs[k][0]);
    result.idle.push(
      await idle(plan, plan.idle.runs[k][0], plan.idle.runs[k][1]),
    );
  }
  measuring = false;
  result.ended = new Date().toISOString();
  status("done");
  await post("result", result);
}

main().catch(function (e) {
  status("failed: " + e.message);
  post("fail", {
    error: String(e && e.message ? e.message : e),
    stack: e && e.stack ? String(e.stack) : null,
  }).catch(function () {});
});
