/**
 * Lines with a width on the screen, batched: every line of a layer in one
 * mesh, made from shared/strokes' typed arrays (two vertices a point, the
 * way across the line there, how far along, width, dash, colour). The
 * vertex shader moves each vertex along its `across` - which lies in the
 * surface the line is on, so the ribbon lies on the ground - by half of
 * what makes the line `width` scene units wide as seen face on at its
 * depth: so many pixels wide whichever way the line runs under the camera,
 * growing and shrinking with what it lies on. Thinner than a pixel it
 * stays a pixel and fades instead - or, with `least`, never thinner than
 * that many pixels and never fainter. A dash is cut by the way along the
 * line, in scene units. Colours are as given (sRGB, straight to the
 * canvas, blended as a 2D canvas blends), times `light` (linear, as a lit
 * surface's albedo is: white leaves them be).
 *
 * `pull`: tested against the depth so far from that many scene units
 * nearer the eye along the line of sight (the same pixel), so what a line
 * lies on never swallows it.
 *
 * `ground`: lines that lie on the ground under what stands on it. They go
 * in the opaque pass - give their mesh (or its group) an order after the
 * ground's and before everything else's - tested against the depth so far
 * (the ground's alone) from `pull` scene units nearer the eye, so the
 * relief never swallows a line lying on it, and writing none: whatever is
 * drawn after covers them where it stands in front of that ground.
 *
 * `lit`: the lines' material is a Lambert - lit by the scene's lights as
 * a surface of the line's colour with the batch's normals is, taking the
 * shadows cast on it (the mesh receives them) and the scene's fog - with
 * the ribbon and the dash put into it. Whatever else lights the surface
 * the lines lie on is taught to this material as to that one (its
 * onBeforeCompile: this one's runs first if chained after).
 */
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  CustomBlending,
  DoubleSide,
  Mesh,
  MeshLambertMaterial,
  OneFactor,
  OneMinusSrcAlphaFactor,
  ShaderMaterial,
  SrcAlphaFactor,
  Vector2,
} from "three";

// a line seen at a slant is foreshortened across; it is widened back, to
// this much at most (a line seen all but edge on)
var MOST = 3;

var VERTEX_PARS = [
    "attribute vec3 across;",
    "attribute vec4 params;",
    "attribute vec4 tint;",
    "uniform vec2 viewport;",
    "uniform float least;",
    "uniform float pull;",
    "varying vec4 vTint;",
    "varying vec3 vDash;",
  ].join("\n"),
  // the vertex moved across its line, in the eye's space: `at`
  RIBBON = [
    "  vec4 mv = modelViewMatrix * vec4( position, 1.0 );",
    "  vec4 clip = projectionMatrix * mv;",
    "  float reach = length( across );",
    "  vec3 way = across / max( reach, 1e-6 );",
    // pixels a scene unit, seen face on at this depth
    "  float facing = projectionMatrix[ 1 ][ 1 ] * viewport.y * 0.5 / max( clip.w, 1e-6 );",
    // and as a unit across the line is seen from here
    "  vec4 off = projectionMatrix * ( mv + vec4( mat3( modelViewMatrix ) * way, 0.0 ) );",
    "  float seen = length( ( off.xy / max( off.w, 1e-6 ) - clip.xy / max( clip.w, 1e-6 ) ) * viewport * 0.5 );",
    "  float px = params.y * facing;",
    "  float cover = least > 1.0 ? 1.0 : min( 1.0, px );",
    "  float half_ = 0.5 * max( px, least ) / max( seen, facing / " +
      MOST.toFixed(1) +
      " );",
    "  vec4 at = mv + vec4( mat3( modelViewMatrix ) * way * ( half_ * reach ), 0.0 );",
    // nearer the eye along its own line of sight: the same pixel
    "  at.xyz *= 1.0 - pull / max( length( at.xyz ), pull + 1e-3 );",
    "  vTint = vec4( tint.rgb, tint.a * cover );",
    "  vDash = vec3( params.x, params.z, params.w );",
  ].join("\n"),
  VERTEX = [
    VERTEX_PARS,
    "void main() {",
    RIBBON,
    "  gl_Position = projectionMatrix * at;",
    "}",
  ].join("\n"),
  // how much of the line is here: `a` (the dash cut by the way along)
  DASH = [
    "  float a = vTint.a;",
    "  if ( vDash.z > 0.0 ) {",
    "    float m = mod( vDash.x, vDash.z );",
    "    float e = max( fwidth( vDash.x ), 1e-6 );",
    "    a *= clamp( ( vDash.y - m ) / e + 0.5, 0.0, 1.0 );",
    "  }",
    "  if ( a <= 0.002 ) discard;",
  ].join("\n"),
  FRAGMENT = [
    "uniform vec3 light;",
    "varying vec4 vTint;",
    "varying vec3 vDash;",
    "void main() {",
    DASH,
    // lit as a surface of that colour, and no brighter than white
    "  vec3 c = light == vec3( 1.0 ) ? vTint.rgb : pow( min( pow( vTint.rgb, vec3( 2.2 ) ) * light, vec3( 1.0 ) ), vec3( 1.0 / 2.2 ) );",
    "  gl_FragColor = vec4( c, a );",
    "}",
  ].join("\n");

// three's Lambert with the ribbon for its vertex and the line's colour
// and dash for its surface (the colour as given is sRGB; a material's is
// linear). The normal is the batch's whichever way a ribbon's triangle
// winds.
function ribbon(shader, uniforms) {
  shader.uniforms.viewport = uniforms.viewport;
  shader.uniforms.least = uniforms.least;
  shader.uniforms.pull = uniforms.pull;
  shader.vertexShader = shader.vertexShader
    .replace("#include <common>", "#include <common>\n" + VERTEX_PARS)
    .replace(
      "#include <project_vertex>",
      RIBBON +
        "\n  vec4 mvPosition = at;\n  gl_Position = projectionMatrix * at;",
    );
  shader.fragmentShader = shader.fragmentShader
    .replace(
      "#include <common>",
      "#include <common>\nvarying vec4 vTint;\nvarying vec3 vDash;",
    )
    .replace(
      "#include <color_fragment>",
      DASH +
        "\n  diffuseColor = vec4( sRGBTransferEOTF( vec4( vTint.rgb, 1.0 ) ).rgb, a );",
    )
    .replace(
      "#include <normal_fragment_begin>",
      "#include <normal_fragment_begin>\n  normal = normalize( vNormal );",
    );
}

/**
 * @param {{depthTest?: boolean, renderOrder?: number, ground?: boolean,
 *   pull?: number, least?: number, lit?: boolean}} [options] depthTest
 *   false: drawn over whatever stands in front of it; ground, pull, least,
 *   lit: above
 */
export default function Lines(options) {
  options = options || {};
  this.viewport = new Vector2(1, 1);
  // what lights the lines (linear multipliers; white: as given)
  this.light = new Color(1, 1, 1);
  this.lit = options.lit === true;

  var uniforms = (this.uniforms = {
      viewport: { value: this.viewport },
      light: { value: this.light },
      least: { value: options.least > 1 ? options.least : 1 },
      pull: { value: options.pull || 0 },
    }),
    common = {
      transparent: !options.ground,
      depthTest: options.depthTest !== false,
      depthWrite: false,
      side: DoubleSide,
    };

  if (this.lit) {
    this.material = new MeshLambertMaterial(common);
    this.material.onBeforeCompile = function (shader) {
      ribbon(shader, uniforms);
    };
    this.material.customProgramCacheKey = function () {
      return "engine-lines-lit";
    };
  } else
    this.material = new ShaderMaterial(
      Object.assign(
        { vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: uniforms },
        common,
      ),
    );
  if (options.ground) {
    // blended though it is drawn among the opaque (the canvas's own
    // alpha left whole, as three's normal blending leaves it)
    this.material.blending = CustomBlending;
    this.material.blendSrc = SrcAlphaFactor;
    this.material.blendDst = OneMinusSrcAlphaFactor;
    this.material.blendSrcAlpha = OneFactor;
    this.material.blendDstAlpha = OneMinusSrcAlphaFactor;
  }
  this.mesh = new Mesh(new BufferGeometry(), this.material);
  this.mesh.frustumCulled = false;
  this.mesh.receiveShadow = this.lit;
  this.mesh.matrixAutoUpdate = false;
  this.mesh.renderOrder = options.renderOrder || 0;
  this.mesh.visible = false;
  // how many vertices its buffers have room for, and hold
  this.cap = 0;
  this.count = 0;
}

/** The canvas's size, CSS pixels: what a width is measured in. */
Lines.prototype.resize = function (width, height) {
  this.viewport.set(width, height);
};

function attribute(geometry, name, array, size, normalized) {
  var a = geometry.attributes[name];

  if (a === undefined || a.array.length !== array.length) {
    geometry.setAttribute(name, new BufferAttribute(array.slice(), size, normalized));
    return;
  }
  a.array.set(array);
  a.needsUpdate = true;
}

/** The lines to draw: a shared/strokes batch (copied; w may be reset). */
Lines.prototype.set = function (w) {
  var g = this.mesh.geometry;

  this.count = w.v;
  this.mesh.visible = w.i > 0;
  if (w.i === 0) return;
  if (w.cap !== this.cap) {
    // room changed: buffers of the new size
    g.dispose();
    g = this.mesh.geometry = new BufferGeometry();
    this.cap = w.cap;
  }
  attribute(g, "position", w.positions, 3, false);
  attribute(g, "across", w.across, 3, false);
  if (this.lit) attribute(g, "normal", w.normals, 3, false);
  attribute(g, "params", w.params, 4, false);
  attribute(g, "tint", w.colors, 4, true);
  if (g.index === null || g.index.array.length !== w.indices.length)
    g.setIndex(new BufferAttribute(w.indices.slice(), 1));
  else {
    g.index.array.set(w.indices);
    g.index.needsUpdate = true;
  }
  g.setDrawRange(0, w.i);
};

Lines.prototype.dispose = function () {
  this.mesh.geometry.dispose();
  this.material.dispose();
};

/**
 * How wide and how opaque a line of `width` scene units is drawn where a
 * scene unit is `facing` pixels: [px, alpha] into out - the shader's rule.
 * least (optional, over 1): never thinner than that, and never fainter.
 */
export function drawn(width, facing, out, least) {
  var px = width * facing,
    whole = least > 1;

  out[0] = Math.max(whole ? least : 1, px);
  out[1] = whole ? 1 : Math.min(1, px);

  return out;
}
