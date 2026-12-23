/**
 * Lines with a width on the screen, batched: every line of a layer in one
 * mesh, made from shared/strokes' typed arrays (two vertices a point, the
 * way across the line there, how far along, width, dash, colour). The
 * vertex shader moves each vertex along its `across` - which lies in the
 * surface the line is on, so the ribbon lies on the ground - by half of
 * what makes the line `width` scene units wide as seen face on at its
 * depth: so many pixels wide whichever way the line runs under the camera,
 * growing and shrinking with what it lies on. Thinner than a pixel it
 * stays a pixel and fades instead. A dash is cut by the way along the
 * line, in scene units. Colours are as given (sRGB, straight to the
 * canvas, blended as a 2D canvas blends).
 */
import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  Mesh,
  ShaderMaterial,
  Vector2,
} from "three";

// a line seen at a slant is foreshortened across; it is widened back, to
// this much at most (a line seen all but edge on)
var MOST = 3;

var VERTEX = [
    "attribute vec3 across;",
    "attribute vec4 params;",
    "attribute vec4 tint;",
    "uniform vec2 viewport;",
    "varying vec4 vTint;",
    "varying vec3 vDash;",
    "void main() {",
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
    "  float cover = min( 1.0, px );",
    "  float half_ = 0.5 * max( px, 1.0 ) / max( seen, facing / " +
      MOST.toFixed(1) +
      " );",
    "  gl_Position = projectionMatrix * ( mv + vec4( mat3( modelViewMatrix ) * way * ( half_ * reach ), 0.0 ) );",
    "  vTint = vec4( tint.rgb, tint.a * cover );",
    "  vDash = vec3( params.x, params.z, params.w );",
    "}",
  ].join("\n"),
  FRAGMENT = [
    "varying vec4 vTint;",
    "varying vec3 vDash;",
    "void main() {",
    "  float a = vTint.a;",
    "  if ( vDash.z > 0.0 ) {",
    "    float m = mod( vDash.x, vDash.z );",
    "    float e = max( fwidth( vDash.x ), 1e-6 );",
    "    a *= clamp( ( vDash.y - m ) / e + 0.5, 0.0, 1.0 );",
    "  }",
    "  if ( a <= 0.002 ) discard;",
    "  gl_FragColor = vec4( vTint.rgb, a );",
    "}",
  ].join("\n");

/**
 * @param {{depthTest?: boolean, renderOrder?: number}} [options] depthTest
 *   false: drawn over whatever stands in front of it
 */
export default function Lines(options) {
  options = options || {};
  this.viewport = new Vector2(1, 1);
  this.material = new ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms: { viewport: { value: this.viewport } },
    transparent: true,
    depthTest: options.depthTest !== false,
    depthWrite: false,
    side: DoubleSide,
  });
  this.mesh = new Mesh(new BufferGeometry(), this.material);
  this.mesh.frustumCulled = false;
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
 * How wide a line `width` scene units wide is drawn at a depth where a
 * unit is `facing` pixels face on, pixels, and how much of it is left
 * (under a pixel it stays a pixel, fainter): what the shader does, as
 * numbers, into out [pixels, cover].
 */
export function drawn(width, facing, out) {
  var px = width * facing;

  out[0] = Math.max(1, px);
  out[1] = Math.min(1, px);

  return out;
}
