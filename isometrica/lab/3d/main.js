/**
 * The 3D lab page. ?scene=<name>, and ?still=1&t=<seconds> freezes it at a
 * deterministic frame and sets window.__ready (tests/go3d). Without still it
 * runs on the engine's loop (Game) - the world's own tickers are not used,
 * only its clock and frame pacing, the 2D renderer never started - or, with
 * ?loop=raf (the city's default), on requestAnimationFrame, uncapped by the
 * engine's 30 fps, so the readout shows whether a GPU holds its rate.
 */
import Game from "engine/game.js";
import { Stage } from "engine-three";
import { SCENES } from "./scenes.js";

var params = new URLSearchParams(location.search),
  still = params.get("still") === "1",
  seconds = parseFloat(params.get("t") || "0"),
  name = params.get("scene") || "box",
  loop =
    params.get("loop") ||
    (name === "city" || name === "detail" ? "raf" : "engine"),
  canvas = document.getElementById("stage"),
  // a fixed size for tests, the window for looking
  fill = !still && !params.get("w"),
  width = fill ? window.innerWidth : parseInt(params.get("w") || "640", 10),
  height = fill ? window.innerHeight : parseInt(params.get("h") || "400", 10),
  stage = new Stage({
    canvas: canvas,
    width: width,
    height: height,
    pixelRatio: window.devicePixelRatio,
    shadows: true,
  }),
  update = SCENES[name](stage, params);

canvas.style.width = width + "px";
canvas.style.height = height + "px";

// for tests and measuring: the stage, the last frame's counts, what the
// scene says about itself
window.__stage = stage;
window.__facts = update.facts || null;
// how many chunks show each level (the detail scene), "" without levels
window.__levels = function () {
  return update.levels ? update.levels() : "";
};

// n frames with what moves moving: the least JS ms of the scene's update
// and of three's render() call (CPU side: GL work is not waited for)
window.__bench = function (n) {
  var u = Infinity,
    r = Infinity,
    t = seconds;

  for (var i = 0; i < n; i++) {
    var a = performance.now();

    t += 1 / 30;
    update(t);
    var b = performance.now();

    stage.render();
    var c = performance.now();

    u = Math.min(u, b - a);
    r = Math.min(r, c - b);
  }

  return { updateMs: u, renderMs: r, info: stage.info() };
};

// one building changed n times, as its layout has to: the least JS ms of
// the change and of the render that uploads it, and the bytes it uploads
window.__edit = function (how, n) {
  var e = Infinity,
    r = Infinity,
    bytes = 0;

  for (var i = 0; i < n; i++) {
    var a = performance.now();

    bytes = update.edit((i * 97) % update.facts.buildings, how);
    var b = performance.now();

    stage.render();
    var c = performance.now();

    e = Math.min(e, b - a);
    r = Math.min(r, c - b);
  }

  return { editMs: e, renderMs: r, bytes: bytes };
};

// the readout: frame time over the last 2 s, draw calls, triangles
function Readout() {
  var div = document.createElement("div"),
    since = performance.now(),
    frames = 0,
    lastAt = 0,
    gaps = 0;

  div.style.cssText =
    "position:fixed;left:8px;top:8px;padding:6px 8px;background:#000a;" +
    "color:#fff;font:12px/1.4 monospace;white-space:pre;pointer-events:none";
  document.body.appendChild(div);

  return function frame() {
    var now = performance.now();

    if (lastAt) gaps += now - lastAt;
    lastAt = now;
    frames++;
    if (now - since < 2000) return;

    var info = stage.info(),
      f = update.facts,
      ms = gaps / Math.max(1, frames - 1);

    div.textContent =
      ms.toFixed(1) +
      " ms a frame (" +
      (1000 / ms).toFixed(0) +
      " fps), last 2 s\n" +
      info.calls +
      " draw calls, " +
      (info.triangles / 1000).toFixed(0) +
      "k triangles" +
      (f && f.size !== undefined
        ? "\n" +
          f.size +
          " x" +
          f.x +
          ", " +
          f.layout +
          ", " +
          f.buildings +
          " buildings, " +
          f.cars +
          " cars"
        : "") +
      (update.readout ? "\n" + update.readout() : "") +
      "\ndrag: turn, shift/right drag: pan, wheel: zoom";
    since = now;
    frames = 0;
    gaps = 0;
  };
}

if (still) {
  update(seconds);
  stage.render();
  window.__info = stage.info();
  window.__ready = true;
} else {
  var readout = Readout(),
    game = null;

  window.addEventListener("resize", function () {
    if (!fill) return;
    stage.resize(window.innerWidth, window.innerHeight);
    canvas.style.width = window.innerWidth + "px";
    canvas.style.height = window.innerHeight + "px";
  });
  // a scene's keys (the detail scene's levels: 0-3, a)
  if (update.key)
    window.addEventListener("keydown", function (e) {
      update.key(e.key);
      if (game) game.requestFrame("3d");
    });
  if (update.orbit)
    update.orbit.attach(canvas, function () {
      update.place();
      if (game) game.requestFrame("3d");
    });

  var draw = function (s) {
    update(s);
    stage.render();
    window.__info = stage.info();
    readout();
  };

  if (loop === "raf") {
    var start = performance.now(),
      tick = function (now) {
        draw((now - start) / 1000);
        requestAnimationFrame(tick);
      };

    requestAnimationFrame(tick);
  } else {
    game = new Game();
    // the engine's loop calls graphics.render each frame; there is no
    // viewport here, so it is the stage's
    game.graphics.render = function () {
      draw(game.time.time / 1000);
    };
    game.run();
    // the engine draws only the frames asked for (idle skip): this scene moves
    game.requestFrames("3d", 30);
  }
  window.__ready = true;
}
