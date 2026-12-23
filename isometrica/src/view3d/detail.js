/**
 * Texture detail on the converted models (models.js): a Lambert material
 * taught to read each vertex's detail (u, v, cell, period: shared/boxmodel)
 * and tint its colour by the atlas cell texel there - brick courses, slates,
 * thatch, boards - lighter or darker as isobox's materials say, with the
 * same texels as a bump (the light catching joints), fading out with
 * distance. Cell 0 (and a mesh without details) is plain colour. A cell
 * from ROWS up is a field's rows, drawn by the share of each pixel they
 * cover (models.js rowsCell; the generators skill, models.md).
 */
import { DataTexture, NearestFilter, RedFormat, UnsignedByteType } from "three";
import { atlas, cellOf, CELL, COLS, ROWS, ROWS_GAP } from "./models";

var texture = null;

/** The atlas as a texture, made once. */
export function detailTexture() {
  if (texture === null) {
    var a = atlas();

    texture = new DataTexture(
      a.data,
      a.width,
      a.height,
      RedFormat,
      UnsignedByteType,
    );
    texture.magFilter = texture.minFilter = NearestFilter;
    texture.generateMipmaps = false;
    texture.needsUpdate = true;
  }
  return texture;
}

// how far the detail shows, world units from the eye: whole, then gone
var NEAR = 18,
  FAR = 45,
  // how much the texels bend the light
  BUMP = 0.12,
  // how strongly the texels tint (isobox's own: 1)
  STRENGTH = 0.55;

/**
 * material (a MeshLambertMaterial with vertex colours) reads details;
 * whatever onBeforeCompile it had (the fog's) runs first.
 */
export function withDetail(material) {
  var before = material.onBeforeCompile,
    key = material.customProgramCacheKey;

  material.onBeforeCompile = function (shader, renderer) {
    if (before) before.call(this, shader, renderer);
    shader.uniforms.detailMap = { value: detailTexture() };
    shader.vertexShader = shader.vertexShader
      .replace(
        "void main() {",
        "attribute vec4 detail;\nvarying vec4 vDetail;\nvarying float vDetailFade;\nvoid main() {",
      )
      .replace(
        "#include <project_vertex>",
        "#include <project_vertex>\n\tvDetail = detail;\n" +
          "\tvDetailFade = 1.0 - smoothstep(" +
          NEAR.toFixed(1) +
          ", " +
          FAR.toFixed(1) +
          ", length(mvPosition.xyz));",
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "void main() {",
        "uniform sampler2D detailMap;\nvarying vec4 vDetail;\nvarying float vDetailFade;\n" +
          "float detailAt(vec2 t, float cell) {\n" +
          "\tivec2 o = ivec2(int(mod(cell, " +
          COLS.toFixed(1) +
          ")) * " +
          CELL +
          ", int(floor(cell / " +
          COLS.toFixed(1) +
          ")) * " +
          CELL +
          ");\n" +
          "\tvec2 w = vec2(mod(t.x, " +
          CELL.toFixed(1) +
          "), mod(t.y, max(mod(vDetail.w, 1024.0), 1.0)));\n" +
          "\treturn texelFetch(detailMap, o + ivec2(w), 0).r - 0.502;\n" +
          "}\nvoid main() {",
      )
      .replace(
        "#include <color_fragment>",
        "#include <color_fragment>\n" +
          "\tfloat dCell = floor(vDetail.z + 0.5);\n" +
          "\tvec2 dUV = vDetail.xy / 8.0;\n" +
          "\tfloat dK = 0.0, dU = 0.0, dV = 0.0;\n" +
          // a field's rows (models.js rowsCell): the share of the pixel
          // the rows cover, exactly, while they are pixels apart, going
          // to their mean as they close up - never rows finer than a pixel
          "\tif (dCell > " +
          (ROWS - 0.5).toFixed(1) +
          ") {\n" +
          "\t\tfloat rC = dCell - " +
          ROWS.toFixed(1) +
          ";\n" +
          "\t\tfloat rDir = step(2047.5, rC);\n" +
          "\t\trC -= rDir * 2048.0;\n" +
          "\t\tfloat rDuty = floor(rC / 128.0) / 16.0;\n" +
          "\t\tfloat rT = (mix(vDetail.y, vDetail.x, rDir) / 8.0 - mod(rC, 128.0) / 16.0) / (max(mod(vDetail.w, 1024.0), 1.0) / 64.0);\n" +
          "\t\tfloat rW = max(fwidth(rT), 1e-4);\n" +
          "\t\tfloat rA = rT - 0.5 * rW, rB = rT + 0.5 * rW;\n" +
          "\t\tfloat rCov = (floor(rB) * rDuty + min(fract(rB), rDuty) - floor(rA) * rDuty - min(fract(rA), rDuty)) / rW;\n" +
          "\t\trCov = mix(clamp(rCov, 0.0, 1.0), rDuty, smoothstep(0.5, 1.0, rW));\n" +
          "\t\tdiffuseColor.rgb *= mix(" +
          ROWS_GAP.toFixed(3) +
          ", 1.0, rCov);\n" +
          // and on them the straw's own texels, as on rows that are boxes
          "\t\tdCell = " +
          cellOf("thatch", 0).toFixed(1) +
          ";\n" +
          "\t}\n" +
          "\tif (dCell > 0.5 && vDetailFade > 0.0) {\n" +
          "\t\tdK = detailAt(dUV, dCell);\n" +
          "\t\tdU = detailAt(dUV + vec2(1.0, 0.0), dCell) - dK;\n" +
          "\t\tdV = detailAt(dUV + vec2(0.0, 1.0), dCell) - dK;\n" +
          "\t\tdK *= vDetailFade * " +
          STRENGTH.toFixed(2) +
          ";\n" +
          "\t\tdiffuseColor.rgb = dK > 0.0 ? mix(diffuseColor.rgb, vec3(1.0), dK) : diffuseColor.rgb * (1.0 + dK);\n" +
          "\t}",
      )
      .replace(
        "#include <normal_fragment_maps>",
        "#include <normal_fragment_maps>\n" +
          "\tif (dCell > 0.5 && vDetailFade > 0.0) {\n" +
          "\t\tvec3 dp1 = dFdx(-vViewPosition), dp2 = dFdy(-vViewPosition);\n" +
          "\t\tvec2 du1 = dFdx(dUV), du2 = dFdy(dUV);\n" +
          "\t\tvec3 p2 = cross(dp2, normal), p1 = cross(normal, dp1);\n" +
          "\t\tvec3 dT = p2 * du1.x + p1 * du2.x, dB = p2 * du1.y + p1 * du2.y;\n" +
          "\t\tfloat dS = inversesqrt(max(max(dot(dT, dT), dot(dB, dB)), 1e-12));\n" +
          "\t\tnormal = normalize(normal - " +
          BUMP.toFixed(2) +
          " * vDetailFade * (dU * dT + dV * dB) * dS);\n" +
          "\t}",
      );
  };
  material.customProgramCacheKey = function () {
    return (key ? key.call(this) : "") + "-detail";
  };
  return material;
}
