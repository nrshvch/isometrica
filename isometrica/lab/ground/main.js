/**
 * The ground page: a place on Terragen's Earth (?scene=, ./scenes.js), its
 * ground as the 3D view draws it with nothing growing or walking on it; ?shot= which of
 * its pictures, ?ground=old as it was drawn before go3d step 17. For npm run test:3d (tools/go3d) each is still once
 * __shoot(name) is through - no cloud, the world's clock stopped - and gives
 * the frame's counts; __numbers() the ground's (./numbers.js).
 * See isometrica/.claude/skills/lab/SKILL.md.
 */
import { useTerragen } from "../../src/terragen/index";
import { warm } from "../../src/view3d/remote";
import View3D from "../../src/view3d/view3d";
import { open } from "./world.js";
import { SCENES } from "./scenes.js";
import { numbers, triangles } from "./numbers.js";

var params = new URLSearchParams(location.search),
  scene = SCENES[params.get("scene") || "cliff"];

function frames(n) {
  return new Promise(function (resolve) {
    function next() {
      if (n-- <= 0) resolve();
      else requestAnimationFrame(next);
    }
    next();
  });
}

// all of what is in sight as it will stay: the chunks, what the worker has
// still to send (the relief's shadow is of it too) and that shadow - three
// frames on end, for one may ask for more
async function settled(view) {
  var far = view.ground.remote,
    draw = view.stage.render;

  // (none drawn meanwhile: most of a frame's time in software GL)
  view.stage.render = function () {};
  for (var still = 0; still < 3; await frames(1))
    still =
      view.progress() === 1 &&
      far.jobs.waiting + far.jobs.flying === 0 &&
      view.shade.idle()
        ? still + 1
        : 0;
  view.stage.render = draw;
}

function look(view, world, shot) {
  var c = shot.camera;

  view.setHours(false, shot.hour);
  view.setGrid(shot.grid === true);
  if (typeof c === "function") c = c(world);
  view.setCamera(
    Object.assign({}, c, { x: scene.at[0] + c.x, y: scene.at[1] + c.y }),
  );
}

function main() {
  // the worker's own Earth, made while the page makes its
  warm();
  useTerragen();

  var world = open(scene.at[0], scene.at[1]);

  if (scene.make) scene.make(world);

  var view = new View3D(world.core, { ground: params.get("ground") });

  view.sky.still = true;
  view.attach(document.getElementById("world"));
  view.trees.group.visible = view.animals.group.visible = false;
  look(
    view,
    world,
    scene.shots[params.get("shot") || Object.keys(scene.shots)[0]],
  );

  window.__view = view;
  window.__world = world;
  window.__shoot = async function (name) {
    look(view, world, scene.shots[name]);
    await settled(view);
    // no cloud (the light, set, brings them back), the sea's ripples where
    // they began
    view.sky.uniforms.skyCloud.value[0] = 0;
    view.ground.time.value = 0;
    view.dirty = true;
    await frames(2);

    return view.stage.info();
  };
  window.__numbers = function () {
    return numbers(view.ground, scene.at);
  };
  window.__triangles = function () {
    return triangles(view.ground, scene.at);
  };
  window.__ready = true;
}

main();
