/**
 * A catalogue code's picture on the 3D view (View#thumbnail): its model
 * where it has one (buildings.js MODELS, the look its first), else its
 * stand-in, unturned at level 0, rendered once offscreen by the view's own
 * renderer from the side 2D's catalogue showed it (the unturned view: its
 * front, -y, towards the eye, without perspective as 2D painted it), the
 * model filling the picture as 2D's did its card, smoothed (four samples
 * a pixel, twice the card's pixels), and kept as an image URL by code.
 */
import {
  Color,
  DirectionalLight,
  HemisphereLight,
  Mesh,
  MeshLambertMaterial,
  OrthographicCamera,
  Scene,
  SRGBColorSpace,
  Vector3,
  WebGLRenderTarget,
} from "three";
import { geometryOf } from "engine/three";
import { Left, mirror } from "./space";
import { writer, finish, addTurned } from "shared/mesh";
import BuildingData from "isometrica/data/buildings";
import BuildingClassCode from "isometrica/data/classcode";
import { building, MODELS, lookOf } from "./buildings";
import { lookModels } from "./models";
import { nameOf, plain, plant } from "./treemesh";
import { plantModel } from "./plantmodels";

// pixels a side (a card shows it at about half that, CSS px); how much of
// the picture's side the model fills
var SIZE = 256,
  FILL = 0.9;

/**
 * The camera that looks at geometry positions (3 each, n of them) from
 * `from` and frames them: an orthographic one whose square holds every
 * vertex, the model FILL of its side, centred.
 */
export function framed(positions, n, from) {
  var camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 1000),
    v = new Vector3(),
    x0 = Infinity,
    x1 = -Infinity,
    y0 = Infinity,
    y1 = -Infinity;

  camera.position.copy(from);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld(true);
  for (var i = 0; i < n; i++) {
    v.set(positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]);
    v.applyMatrix4(camera.matrixWorldInverse);
    x0 = Math.min(x0, v.x);
    x1 = Math.max(x1, v.x);
    y0 = Math.min(y0, v.y);
    y1 = Math.max(y1, v.y);
  }

  var half = Math.max(x1 - x0, y1 - y0) / 2 / FILL,
    cx = (x0 + x1) / 2,
    cy = (y0 + y1) / 2;

  camera.left = cx - half;
  camera.right = cx + half;
  camera.bottom = cy - half;
  camera.top = cy + half;
  camera.updateProjectionMatrix();
  return camera;
}

/**
 * What a code's picture is of: its model (buildings.js MODELS, the look
 * lookOf gives it with none kept) or its stand-in, unturned at level 0,
 * its footprint's middle at the origin - shared/mesh geometry; null for
 * none (a road, no such code).
 */
export function meshFor(code) {
  var data = BuildingData[code];

  if (!data || data.classCode === BuildingClassCode.road) return null;

  var w = writer(1024, 2048),
    sx = data.sizeX,
    sy = data.sizeY,
    tree = nameOf(+code);

  if (tree !== undefined) {
    plant(w, plantModel(tree, 0), 0, 0, 0, 0, 0, 0, 0);
    // its colours alone: the picture's material knows nothing more of it
    plain(w, 0, false);
  } else if (MODELS[code] !== undefined)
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
  return finish(w);
}

/** The picture of code by renderer, a PNG data URL (null: none to draw). */
export function render(renderer, code) {
  var mesh = meshFor(code);

  if (mesh === null) return null;

  var data = BuildingData[code],
    sx = data.sizeX,
    sy = data.sizeY,
    h = 0;

  for (var i = 0; i < mesh.vertices; i++)
    h = Math.max(h, mesh.positions[i * 3 + 1]);

  var geometry = geometryOf(mesh),
    material = new MeshLambertMaterial({ vertexColors: true }),
    scene = new Scene(),
    // the model in the world's own axes, under the mirror (space.js)
    world = Left(),
    sun = new DirectionalLight(0xffffff, 1.6),
    target = new WebGLRenderTarget(SIZE, SIZE, {
      colorSpace: SRGBColorSpace,
      samples: 4,
    }),
    reach = Math.max(sx, sy, h) * 4 + 4,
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

  // the vertices as the scene has them (through the mirror), framed
  var seen = new Float32Array(mesh.vertices * 3),
    at = new Vector3();

  for (var q = 0; q < mesh.vertices; q++) {
    mirror(
      at.set(
        mesh.positions[q * 3],
        mesh.positions[q * 3 + 1],
        mesh.positions[q * 3 + 2],
      ),
    );
    seen[q * 3] = at.x;
    seen[q * 3 + 1] = at.y;
    seen[q * 3 + 2] = at.z;
  }

  var camera = framed(
    seen,
    mesh.vertices,
    mirror(new Vector3(-reach * 1.4, reach * 1.1, -reach * 1.4)),
  );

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
