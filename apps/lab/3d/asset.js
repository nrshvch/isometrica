/**
 * One converted asset alone, orbitable - the seed of the asset viewer (go3d
 * step 09): ?scene=asset&code=<code>&level=0|1|2&look=<n>&stage=1|2 (a site
 * going up). The game's own models (packages/isometrica-view/src/view3d/models.js), material, detail
 * and light; a patch of ground under it.
 */
import {
  Color,
  DirectionalLight,
  HemisphereLight,
  Mesh,
  MeshLambertMaterial,
  PlaneGeometry,
} from "three";
import { Orbit, geometryOf } from "engine/three";
import { MODELS } from "isometrica-view/view3d/buildings";
import { houseModels } from "isometrica-view/view3d/models";
import { withDetail } from "isometrica-view/view3d/detail";

/** The models of an asset by the page's parameters: [geometry, size]. */
export function assetOf(params) {
  var code = params.get("code") || "4013",
    made = MODELS[code] || MODELS[4013],
    level = Math.max(0, Math.min(2, +(params.get("level") || 0))),
    stage = params.get("stage"),
    name = stage
      ? made.site + stage
      : made.looks[+(params.get("look") || 0) % made.looks.length];

  return houseModels(name)[level];
}

export function asset(stage, params) {
  // the model in the world's own axes, under the stage's mirror
  // (packages/isometrica-view/src/view3d/space.js): its sides as in the game
  var scene = stage.world,
    g = assetOf(params),
    b = g.bounds,
    material = withDetail(new MeshLambertMaterial({ vertexColors: true })),
    mesh = new Mesh(geometryOf(g), material),
    ground = new Mesh(
      new PlaneGeometry(12, 12),
      new MeshLambertMaterial({ color: 0x6b8c4a }),
    ),
    sun = new DirectionalLight(0xffffff, 1.6),
    sky = new HemisphereLight(0xdce8f4, 0x5a5040, 1.4),
    cx = (b[0] + b[3]) / 2,
    cz = (b[2] + b[5]) / 2,
    orbit = new Orbit({
      left: true,
      x: params.get("x") ? +params.get("x") : cx,
      y: 0.3,
      z: params.get("z") ? +params.get("z") : cz,
      yaw: +(params.get("yaw") || 35),
      tilt: +(params.get("tilt") || 35),
      distance: +(params.get("d") || 6),
      minDistance: 1,
      minTilt: 5,
    });

  stage.scene.background = new Color(0xaec8dc);
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(cx, -0.001, cz);
  ground.receiveShadow = true;
  mesh.castShadow = mesh.receiveShadow = true;
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.01;
  sun.position.set(cx - 4.5, 10, cz + 3);
  sun.target.position.set(cx, 0, cz);
  var c = sun.shadow.camera;

  c.left = c.bottom = -4;
  c.right = c.top = 4;
  c.near = 1;
  c.far = 30;
  scene.add(ground, mesh, sun, sun.target, sky);

  function place() {
    orbit.apply(stage.camera);
  }
  place();

  function update() {}

  update.orbit = orbit;
  update.place = place;
  update.facts = {
    triangles: g.triangles,
    vertices: g.vertices,
    bytes:
      g.positions.byteLength +
      g.normals.byteLength +
      g.colors.byteLength +
      g.details.byteLength +
      g.indices.byteLength,
  };
  update.readout = function () {
    var f = update.facts;

    return f.triangles + " triangles, " + f.bytes + " bytes";
  };
  return update;
}
