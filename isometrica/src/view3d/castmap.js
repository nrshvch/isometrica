/**
 * The ground's own cast shadow: the ground chunks that have walls (a
 * cliff, its folds) drawn from the sun into a depth map of their own, by
 * the faces turned from it - what is lit is not in the map, so nothing
 * shades itself. The lit shaders read it as the relief's shadow (sky.js
 * skyGrounded): no cloud hides it, as it hides what things cast in the
 * sun's shadow map. Its box is that map's (view3d shine). See the
 * rendering skill, weather.md, The relief's shadow.
 */
import {
  BackSide,
  DepthTexture,
  LessEqualCompare,
  LinearFilter,
  Matrix4,
  MeshBasicMaterial,
  OrthographicCamera,
  UnsignedIntType,
  Vector3,
  WebGLRenderTarget,
} from "three";

// the layer the casting chunks are also on: the map's camera sees no other
export var CAST_LAYER = 1;

// what is looked up stands this far before its own depth, tiles, and (the
// ground) a second time this many of the map's texels off along its
// normal: a wall's foot in the corner of a fold is in the fold's shadow
// (sky.js skyGrounded)
// - and no further before its depth than DEEP texels: up close, a wall
// within BIAS of the next along the light was a lit line down the corner
var BIAS = 0.02,
  DEEP = 0.25,
  OFF = 1.5;

var HALF = new Matrix4().set(
    0.5,
    0,
    0,
    0.5,
    0,
    0.5,
    0,
    0.5,
    0,
    0,
    0.5,
    0.5,
    0,
    0,
    0,
    1,
  ),
  MOVE = new Matrix4(),
  AT = new Vector3(),
  TO = new Vector3();

/**
 * @param {Object} sky view3d/sky's (its uniforms skyGroundMap,
 *   skyGroundMatrix, skyGroundAt, skyGround are this map's to set)
 * @param {number} size texels across
 */
export default function CastMap(sky, size) {
  var depth = new DepthTexture(size, size, UnsignedIntType);

  // read through the sampler's own comparison, between four texels
  depth.compareFunction = LessEqualCompare;
  depth.minFilter = depth.magFilter = LinearFilter;
  this.size = size;
  this.target = new WebGLRenderTarget(size, size, {
    depthTexture: depth,
    depthBuffer: true,
    stencilBuffer: false,
    generateMipmaps: false,
  });
  this.camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  this.camera.layers.set(CAST_LAYER);
  this.material = new MeshBasicMaterial({ colorWrite: false, side: BackSide });
  this.uniforms = sky.uniforms;
  this.uniforms.skyGroundMap.value = depth;
  // how many chunks the last pass drew; whether there was one to draw;
  // how far the ground's second look-up stands off (fit)
  this.drawn = 0;
  this.any = false;
  this.off = 0;
  this.made = false;
}

/**
 * The map's box: the sun's shadow camera's own (light: the sun, with its
 * target, both placed; r: half the box's width, near and far along the
 * light; casts: how much of a shadow the light casts, 0..1 - sky.js).
 */
CastMap.prototype.fit = function (light, r, near, far, casts) {
  var c = this.camera,
    u = this.uniforms.skyGround.value;

  light.getWorldPosition(AT);
  light.target.getWorldPosition(TO);
  c.position.copy(AT);
  c.lookAt(TO);
  c.left = c.bottom = -r;
  c.right = c.top = r;
  c.near = near;
  c.far = far;
  c.updateProjectionMatrix();
  c.updateMatrixWorld();
  // places are taken from the light's target (skyGroundAt), so a float
  // holds them to far less than a texel, far out in the world too
  this.uniforms.skyGroundAt.value.copy(TO);
  this.uniforms.skyGroundMatrix.value
    .multiplyMatrices(HALF, c.projectionMatrix)
    .multiply(c.matrixWorldInverse)
    .multiply(MOVE.makeTranslation(TO.x, TO.y, TO.z));

  var texel = (2 * r) / this.size;

  this.off = OFF * texel;
  u[0] = this.any ? this.off : 0;
  u[1] = Math.min(BIAS, DEEP * texel) / (far - near);
  u[2] = casts;
};

/**
 * Draws the map: a pass before the frame's own (engine-three Stage).
 * any: whether a chunk is there to draw - with none (no cliff in the
 * view) the map is neither cleared nor read (skyGround's first 0: the
 * shaders' look-ups are skipped).
 */
CastMap.prototype.render = function (renderer, scene, any) {
  this.any = any;
  this.uniforms.skyGround.value[0] = any ? this.off : 0;
  // (but the first time: the depth texture is the renderer's to make,
  // and a shader's shadow sampler must have one to be drawn with at all)
  if (!any && this.made) {
    this.drawn = 0;

    return;
  }
  this.made = true;

  var over = scene.overrideMaterial,
    back = scene.background,
    auto = renderer.shadowMap.autoUpdate,
    before = renderer.info.render.calls;

  scene.overrideMaterial = this.material;
  scene.background = null;
  // (the sun's own shadow map is the frame's to draw, not this pass's)
  renderer.shadowMap.autoUpdate = false;
  renderer.setRenderTarget(this.target);
  renderer.render(scene, this.camera);
  renderer.setRenderTarget(null);
  renderer.shadowMap.autoUpdate = auto;
  scene.background = back;
  scene.overrideMaterial = over;
  this.drawn = renderer.info.render.calls - before;
};

CastMap.prototype.dispose = function () {
  this.uniforms.skyGroundMap.value = null;
  this.target.depthTexture.dispose();
  this.target.dispose();
  this.material.dispose();
};
