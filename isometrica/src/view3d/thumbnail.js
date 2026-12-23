/**
 * A catalogue code's picture on the 3D view (View#thumbnail): its model
 * where it has one (buildings.js MODELS, the look its first), else its
 * stand-in, unturned at level 0, rendered once offscreen by the view's own
 * renderer from the side 2D's catalogue showed it (the unturned view: its
 * front, -y, towards the eye), and kept as an image URL by code.
 */
import {
  Color,
  DirectionalLight,
  HemisphereLight,
  Mesh,
  MeshLambertMaterial,
  PerspectiveCamera,
  Scene,
  SRGBColorSpace,
  WebGLRenderTarget,
} from "three";
import { geometryOf } from "engine-three";
import { Left, mirror } from "./space";
import { writer, finish, addTurned } from "shared/mesh";
import BuildingData from "../data/buildings";
import BuildingClassCode from "../data/classcode";
import { building, storeys, STOREY, MODELS, lookOf } from "./buildings";
import { lookModels } from "./models";

// pixels a side
var SIZE = 128;

/** The picture of code by renderer, a PNG data URL (null: none to draw). */
export function render(renderer, code) {
  var data = BuildingData[code];

  if (!data || data.classCode === BuildingClassCode.road) return null;

  var w = writer(1024, 2048),
    sx = data.sizeX,
    sy = data.sizeY,
    h = storeys(data, 0) * STOREY + 0.6,
    made = MODELS[code];

  if (made !== undefined)
    addTurned(
      w,
      lookModels(lookOf(null, 0, code), 0)[0],
      -sx / 2,
      0,
      -sy / 2,
      0,
      sx,
      sy,
    );
  else building(w, 0, data, 0, -sx / 2, -sy / 2, sx, sy, 0, code & 0xffff, 0);

  var mesh = finish(w);

  // a model's own height
  if (made !== undefined) {
    h = 0;
    for (var i = 0; i < mesh.vertices; i++)
      h = Math.max(h, mesh.positions[i * 3 + 1]);
  }

  var geometry = geometryOf(mesh),
    material = new MeshLambertMaterial({ vertexColors: true }),
    scene = new Scene(),
    // the model in the world's own axes, under the mirror (space.js)
    world = Left(),
    sun = new DirectionalLight(0xffffff, 1.6),
    camera = new PerspectiveCamera(30, 1, 0.1, 100),
    target = new WebGLRenderTarget(SIZE, SIZE, {
      colorSpace: SRGBColorSpace,
    }),
    reach = Math.max(sx, sy, h) * 1.25 + 1,
    pixels = new Uint8Array(SIZE * SIZE * 4),
    canvas = document.createElement("canvas"),
    ctx;

  scene.background = new Color(0xdfe8ef);
  // seen from 2D's unturned side, the eye over the corner where x and y
  // are least, lit from its left: both in the world's own axes, the sun
  // under the mirror, the eye through it (space.js)
  sun.position.set(-0.3, 1, 0.45);
  scene.add(new HemisphereLight(0xdce8f4, 0x5a5040, 1.4), world);
  world.add(new Mesh(geometry, material), sun);
  mirror(camera.position.set(-reach * 1.4, reach * 1.1, -reach * 1.4));
  camera.lookAt(0, h / 2.5, 0);

  var was = renderer.getRenderTarget();

  renderer.setRenderTarget(target);
  renderer.render(scene, camera);
  renderer.readRenderTargetPixels(target, 0, 0, SIZE, SIZE, pixels);
  renderer.setRenderTarget(was);

  canvas.width = canvas.height = SIZE;
  ctx = canvas.getContext("2d");

  var image = ctx.createImageData(SIZE, SIZE);

  // GL's rows go up, the canvas's down
  for (var y = 0; y < SIZE; y++)
    image.data.set(
      pixels.subarray((SIZE - 1 - y) * SIZE * 4, (SIZE - y) * SIZE * 4),
      y * SIZE * 4,
    );
  ctx.putImageData(image, 0, 0);

  geometry.dispose();
  material.dispose();
  target.dispose();

  return canvas.toDataURL("image/png");
}
