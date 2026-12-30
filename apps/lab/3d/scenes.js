/**
 * The 3D lab's scenes, by name: each fills a Stage's scene and camera (the
 * page's URL parameters handed in) and returns update(seconds) for what moves. The test harness
 * (packages/isometrica/tools/go3d/scenes.mjs) lists them too - a step adds a line to each.
 */
import {
  BoxGeometry,
  PlaneGeometry,
  Mesh,
  MeshStandardMaterial,
  DirectionalLight,
  HemisphereLight,
  Color,
} from "three";
import { city } from "./city.js";
import { detail } from "./detail.js";
import { round1 } from "./round1/index.js";
import { asset } from "./asset.js";

// the first scene: a lit box on a ground plane
function box(stage, colour) {
  var scene = stage.scene,
    camera = stage.camera,
    ground = new Mesh(
      new PlaneGeometry(12, 12),
      new MeshStandardMaterial({ color: 0x6f8f5a }),
    ),
    cube = new Mesh(
      new BoxGeometry(2, 2, 2),
      new MeshStandardMaterial({ color: colour }),
    ),
    sun = new DirectionalLight(0xfff2dd, 2.5),
    sky = new HemisphereLight(0xbfd8ff, 0x445533, 0.8);

  scene.background = new Color(0x9ec5e8);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  cube.position.y = 1;
  cube.castShadow = true;
  sun.position.set(5, 8, 4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  scene.add(ground, cube, sky, sun);
  camera.position.set(6, 5, 7);
  camera.lookAt(0, 1, 0);

  return function update(seconds) {
    cube.rotation.y = seconds * 0.5;
  };
}

export var SCENES = {
  box: function (stage) {
    return box(stage, 0xc0502f);
  },
  city: city,
  detail: detail,
  // art round 01 (go3d/rounds/01-block): not a test scene, no golden
  round1: round1,
  // one converted asset alone (step 09): &code=&level=&look=&stage=
  asset: asset,
};
