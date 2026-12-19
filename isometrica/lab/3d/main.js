/**
 * The 3D lab page. ?scene=<name>, and ?still=1&t=<seconds> freezes it at a
 * deterministic frame and sets window.__ready (tests/go3d). Without still it
 * runs on the engine's loop (Game): the world's own tickers are not used, only
 * its clock and its frame pacing - the 2D renderer is never started.
 */
import Game from "engine/game.js";
import { Stage } from "engine-three";
import { SCENES } from "./scenes.js";

var params = new URLSearchParams(location.search),
  still = params.get("still") === "1",
  seconds = parseFloat(params.get("t") || "0"),
  name = params.get("scene") || "box",
  canvas = document.getElementById("stage"),
  width = parseInt(params.get("w") || "640", 10),
  height = parseInt(params.get("h") || "400", 10),
  stage = new Stage({
    canvas: canvas,
    width: width,
    height: height,
    pixelRatio: window.devicePixelRatio,
    shadows: true,
  }),
  update = SCENES[name](stage);

canvas.style.width = width + "px";
canvas.style.height = height + "px";

// for tests: the last frame's counts, and the errors the page threw
window.__stage = stage;

if (still) {
  update(seconds);
  stage.render();
  window.__info = stage.info();
  window.__ready = true;
} else {
  var game = new Game();

  // the engine's loop calls graphics.render each frame; there is no viewport
  // here, so it is the stage's
  game.graphics.render = function () {
    update(game.time.time / 1000);
    stage.render();
    window.__info = stage.info();
  };
  game.run();
  // the engine draws only the frames asked for (idle skip): this scene moves
  game.requestFrames("3d", 30);
  window.__ready = true;
}
