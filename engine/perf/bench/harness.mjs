/**
 * The engine run in Node for the bench: a fake clock (Date.now,
 * performance.now) and a fake requestAnimationFrame that fires at the
 * scene's display rate, so wakeups, frames and ticks per simulated second
 * are exact; and the few DOM stand-ins the engine touches (window, the
 * canvas). All of it here, none of it in the engine.
 *
 * A Run is one scene in one config (engine flags on): its own game, clock,
 * counting context and sink. Several live at once and take turns
 * (activate), so configs interleave in one process.
 */
import Engine from "../../engine/main.js";
import CountingGL from "./countinggl.js";
import GLSink from "./glsink.js";
import { LAYERS, build } from "./scenes.js";

var Config = Engine.Config,
  Counters = Engine.Counters,
  Flags = Engine.Flags,
  //the run whose clock and rAF are the page's just now
  current = null,
  //Date.now's whole milliseconds count from here (2025-12-01)
  EPOCH = 1764547200000,
  realNow = performance.now.bind(performance),
  installed = false;

function noop() {}

/** What the engine finds of a page in Node. Once, before any Game. */
export function install() {
  if (installed) return;
  installed = true;

  globalThis.window = globalThis;
  globalThis.addEventListener = noop;
  globalThis.requestAnimationFrame = function (callback) {
    current.queue.push(callback);

    return current.queue.length;
  };
  Date.now = function () {
    return EPOCH + Math.floor(current === null ? 0 : current.now);
  };
  Object.defineProperty(performance, "now", {
    configurable: true,
    writable: true,
    value: function () {
      return current === null ? 0 : current.now;
    },
  });
}

/** The real clock, in ms, for timing (U) - the page's is the fake one. */
export { realNow };

/**
 * @param scene from scenes.js
 * @param flags names of engine flags on in this config
 * @param pictures scenes.js atlas(), shared by the runs
 */
export function Run(scene, flags, pictures) {
  install();

  var canvas = {
    id: "",
    className: "",
    style: {},
    width: 0,
    height: 0,
    offsetWidth: scene.viewport[0],
    offsetHeight: scene.viewport[1],
    parentNode: null,
    addEventListener: noop,
  };

  this.scene = scene;
  this.flags = flags;
  this.config = flags.length ? flags.join(",") : "base";
  //the display: refreshes so far, and the time of the last
  this.refreshes = 0;
  this.now = 0;
  this.queue = [];
  this.waking = [];
  this.wakeups = 0;
  this.frames = 0;
  //while timing: real ms spent in the wakeups that drew a frame
  this.timing = false;
  this.spent = 0;
  this.canvas = canvas;
  this.gl = CountingGL(canvas, { rect: "rect", depth: "misc", depthAt: 2 });
  this.sink = null;

  this.activate();
  this.sink = new GLSink(this.gl, canvas, pictures);
  this.activate();
  this.game = new Engine.Game();
  this.built = build(Engine, this.game, scene, pictures);
  this.viewport = this.built.viewport;
  //starts the loop: the first frame is drawn there and then
  this.gl.bench.begin();
  this.game.run();
  this.gl.bench.end();
}

var p = Run.prototype;

/** This run's clock, rAF, Config and flags are the page's. */
p.activate = function () {
  current = this;
  Config.layersCount = LAYERS.count;
  Config.layerNames = LAYERS.names;
  Config.litLayersMask = LAYERS.litMask;
  Config.flatLayersMask = LAYERS.flatMask;
  Config.noLayerDepthSortingMask = LAYERS.noSortMask;
  Config.noLayerClearMask = 0;
  //as isometrica's (client/lighting.js)
  Config.cullMargin = 64;
  Config.gl = this.sink;
  Flags.only(this.flags);
};

/**
 * One refresh of the display: the time moves on to it and whatever asked
 * for a frame is woken, each wakeup by itself. after(drew) is called after
 * each, with the engine's Counters and the context's frame still as it
 * left them.
 */
p.refresh = function (after) {
  var queue = this.queue,
    game = this.game,
    gl = this.gl,
    frame,
    callback,
    i;

  this.refreshes++;
  this.now = (this.refreshes * 1000) / this.scene.hz;
  this.queue = this.waking;
  this.waking = queue;

  for (i = 0; i < queue.length; i++) {
    callback = queue[i];
    queue[i] = null;
    Counters.reset();
    gl.bench.begin();
    frame = game.time.frame;
    this.wakeups++;

    var t0 = this.timing ? realNow() : 0;

    callback(this.now);

    var drew = game.time.frame !== frame;

    if (drew && this.timing) this.spent += realNow() - t0;

    gl.bench.end();
    if (drew) this.frames++;
    else if (gl.bench.frame.calls !== 0)
      throw new Error("GL calls on a wakeup that drew nothing");
    if (after !== undefined) after(drew);
  }
  queue.length = 0;
};

/** Refreshes for seconds of simulated time. */
p.run = function (seconds, after) {
  var n = Math.round(seconds * this.scene.hz);

  for (var i = 0; i < n; i++) this.refresh(after);
};

/** Refreshes until frames more are drawn. */
p.draw = function (frames, after) {
  var until = this.frames + frames;

  while (this.frames < until) this.refresh(after);
};

/** The backing store's pixels: what every full-screen pass covers. */
p.backing = function () {
  return this.viewport.width * this.viewport.height;
};
