/**
 * Buildings drawn see-through round a selection (view/fade.js has the
 * numbers, 2D's buildman fadeAround): the opacity of each tile's building
 * in a small texture over the tiles round the selection, read by the
 * buildings' material a fragment - by the tile it stands on. With nothing
 * faded the material is opaque as ever.
 */
import {
  ClampToEdgeWrapping,
  DataTexture,
  NearestFilter,
  RedFormat,
  UnsignedByteType,
  Vector4,
} from "three";
import Terrain from "isometrica/core/terrain";
import { ORIGIN_GLSL } from "./space";

// the most tiles the texture spans a side (a selection's box and the
// fade's radius round it; what is further is not faded)
var MOST = 256;

export default function Fade() {
  this.box = new Vector4(0, 0, 1, 1);
  this.texture = null;
  this.uniforms = {
    fadeMap: { value: null },
    fadeBox: { value: this.box },
    fadeOn: { value: 0 },
  };
  this.materials = [];
  // tile -> opacity, as last set
  this.map = new Map();
  this.set(null);
}

/**
 * material (a Lambert of the buildings' kind) taught to fade: whatever
 * onBeforeCompile it had runs first.
 */
Fade.prototype.teach = function (material) {
  var before = material.onBeforeCompile,
    key = material.customProgramCacheKey,
    u = this.uniforms;

  material.onBeforeCompile = function (shader, renderer) {
    if (before) before.call(this, shader, renderer);
    shader.uniforms.fadeMap = u.fadeMap;
    shader.uniforms.fadeBox = u.fadeBox;
    shader.uniforms.fadeOn = u.fadeOn;
    shader.vertexShader = shader.vertexShader
      .replace(
        "void main() {",
        "uniform vec4 fadeBox;\nvarying vec2 vFadeAt;\nvoid main() {",
      )
      .replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\n" +
          "\tvec4 fadeP = vec4( position, 1.0 );\n" +
          "#ifdef USE_INSTANCING\n\tfadeP = instanceMatrix * fadeP;\n#endif\n" +
          // the place in the world's own axes, from the box's corner: whole
          // numbers taken off each other first, exact however far out
          "\tvFadeAt = fadeP.xz + ( " +
          ORIGIN_GLSL +
          ".xz - fadeBox.xy );",
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "void main() {",
        "uniform sampler2D fadeMap;\nuniform vec4 fadeBox;\nuniform float fadeOn;\n" +
          "varying vec2 vFadeAt;\nvoid main() {",
      )
      .replace(
        "#include <color_fragment>",
        "#include <color_fragment>\n" +
          "\tif ( fadeOn > 0.5 && vFadeAt.x >= 0.0 && vFadeAt.y >= 0.0 && " +
          "vFadeAt.x < fadeBox.z && vFadeAt.y < fadeBox.w )\n" +
          "\t\tdiffuseColor.a *= texelFetch( fadeMap, ivec2( floor( vFadeAt ) ), 0 ).r;",
      );
  };
  material.customProgramCacheKey = function () {
    return (key ? key.call(this) : "") + "-fade";
  };
  this.materials.push(material);

  return material;
};

/**
 * What fades: a Map from a tile to the opacity its building is drawn at
 * (view/fade fadeAround), or null or empty for nothing.
 */
Fade.prototype.set = function (map) {
  var on = map !== null && map !== undefined && map.size > 0,
    was = this.uniforms.fadeOn.value > 0.5,
    self = this;

  this.map = on ? map : new Map();
  this.uniforms.fadeOn.value = on ? 1 : 0;
  if (on !== was)
    this.materials.forEach(function (m) {
      m.transparent = on;
      m.needsUpdate = true;
    });
  if (!on) return;

  var x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity;

  map.forEach(function (o, tile) {
    var x = Terrain.extractX(tile),
      y = Terrain.extractY(tile);

    x0 = Math.min(x0, x);
    y0 = Math.min(y0, y);
    x1 = Math.max(x1, x);
    y1 = Math.max(y1, y);
  });

  var w = Math.min(MOST, x1 - x0 + 1),
    h = Math.min(MOST, y1 - y0 + 1),
    data = new Uint8Array(w * h).fill(255);

  map.forEach(function (o, tile) {
    var x = Terrain.extractX(tile) - x0,
      y = Terrain.extractY(tile) - y0;

    if (x < w && y < h) data[x + y * w] = Math.round(o * 255);
  });
  if (this.texture !== null) this.texture.dispose();
  this.texture = new DataTexture(data, w, h, RedFormat, UnsignedByteType);
  this.texture.magFilter = this.texture.minFilter = NearestFilter;
  this.texture.wrapS = this.texture.wrapT = ClampToEdgeWrapping;
  this.texture.generateMipmaps = false;
  this.texture.needsUpdate = true;
  this.uniforms.fadeMap.value = this.texture;
  self.box.set(x0, y0, w, h);
};

/** The opacity the building on tile is drawn at now. */
Fade.prototype.at = function (tile) {
  var o = this.map.get(tile);

  return o === undefined ? 1 : o;
};

Fade.prototype.dispose = function () {
  if (this.texture !== null) this.texture.dispose();
};
