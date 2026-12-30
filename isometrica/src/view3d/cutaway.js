/**
 * The world cut open round somebody under the ground: the rock over a little
 * more than their floor is not drawn, nor what stands on it - what stands in
 * there is, whole - so a cave is seen into as a plan of it, from however far.
 * What is cut away is view/pick's rule (isCutAway), the same for a pick; here
 * it is for shaders: how high every tile round them is, in a texture, and the
 * place and height of the cut.
 *
 * Rock cut through shows as rock lying at the cut: whatever is seen of its
 * inside - the back of a cliff's skin or of a tunnel's wall, or the bottom
 * laid under it all - is drawn as the cut's surface where the look goes
 * through it. A material's shaders have it while the world is open only
 * (VIEW_CUT): closed, nothing of it is there to pay for.
 * See isometrica/docs/view.md (The world cut open).
 */
import {
  BufferAttribute,
  BufferGeometry,
  DataTexture,
  DoubleSide,
  FloatType,
  FrontSide,
  Group,
  Mesh,
  NearestFilter,
  RedFormat,
  Vector4,
} from "three";
import Terrain from "../core/terrain";
import { ORIGIN_GLSL } from "./space";
import { STEP } from "./chunkmesh";

// tiles the heights' texture holds a side, coming round; how far from who is
// in there the world is open, tiles; how high over their floor it is cut;
// how deep under that the bottom lies
var SIZE = 128,
  REACH = 60,
  OVER = 0.55,
  DEEP = 1;

/** What a material is of: the ground, told by its marks what of it is dug; as
 * it was drawn before (?ground=old) its skin and a hollow's; anything else. */
export var GROUND = "ground",
  SKIN = "skin",
  HOLLOW = "hollow",
  THING = "thing";

export default function Cutaway(terrain) {
  this.terrain = terrain;
  // where it is open: x, y, r tiles, h steps (view/pick castRay), floor the
  // steps of who is in there (view/level) - or null
  this.open = null;
  // whether heights round it are not known yet (gather)
  this.rough = false;
  this.materials = [];
  // the tile each texel is of, and its lowest corner, tiles
  this.of = new Int32Array(SIZE * SIZE).fill(-1);
  this.tops = new Float32Array(SIZE * SIZE);
  this.texture = new DataTexture(this.tops, SIZE, SIZE, RedFormat, FloatType);
  this.texture.minFilter = this.texture.magFilter = NearestFilter;
  this.uniforms = {
    // x, y, the cut's height, r - tiles
    cutAt: { value: new Vector4(0, 0, 0, REACH) },
    // how high what stands in there may reach, tiles
    cutOver: { value: 0 },
    cutTops: { value: this.texture },
  };
  this.bottom = null;
}

var C = [0, 0, 0, 0];

// the lowest corner of tile x, y, tiles - or null: not worked out yet, and
// not to be on this thread (view3d groundAt)
function topOf(terrain, x, y) {
  var made = Terrain.ground();

  if (made !== null && made.has && !made.has(x >> 6, y >> 6)) return null;
  terrain.tileCorners(Terrain.convertToIndex(x, y), C);

  return Math.min(C[0], C[1], C[2], C[3]) * STEP;
}

/** Tile x, y's ground is not as it was. */
Cutaway.prototype.stale = function (x, y) {
  this.of[(y & (SIZE - 1)) * SIZE + (x & (SIZE - 1))] = -1;
};

// every tile round x0, y0 in its texel: those that were not, looked up
function gather(self, x0, y0) {
  var changed = false;

  self.rough = false;

  for (var j = -SIZE / 2; j < SIZE / 2; j++)
    for (var i = -SIZE / 2; i < SIZE / 2; i++) {
      var x = x0 + i,
        y = y0 + j,
        k = (y & (SIZE - 1)) * SIZE + (x & (SIZE - 1)),
        tile = Terrain.convertToIndex(x, y);

      if (self.of[k] === tile && tile !== -1) continue;

      var top =
        x < 0 || y < 0 || x > 0xfffe || y > 0xfffe
          ? -1
          : topOf(self.terrain, x, y);

      self.of[k] = top === null ? -1 : tile;
      if (top === null) {
        self.rough = true;
        top = self.terrain.getRoughHeight(x, y) * STEP;
      }
      if (self.tops[k] !== top) {
        self.tops[k] = Math.fround(top);
        changed = true;
      }
    }
  if (changed) self.texture.needsUpdate = true;
}

/**
 * Open round x, y (tiles), whose floor is at `floor` and its ceiling at
 * `ceiling`, tiles - or closed: null. Whether the materials' shaders change.
 */
Cutaway.prototype.set = function (x, y, floor, ceiling) {
  var was = this.open !== null;

  if (x === null) this.open = null;
  else {
    this.open = {
      x: x,
      y: y,
      r: REACH,
      h: (floor + OVER) / STEP,
      floor: Math.round(floor / STEP),
    };
    this.uniforms.cutAt.value.set(x, y, floor + OVER, REACH);
    this.uniforms.cutOver.value = ceiling;
    gather(this, Math.floor(x), Math.floor(y));
    if (this.bottom !== null) {
      this.bottom.position.set(x, floor - DEEP, y);
      this.bottom.updateMatrix();
    }
  }
  if (was === (this.open !== null)) return false;
  this.shaders(!was);

  return true;
};

/** The materials' shaders with the cut in them, or without. */
Cutaway.prototype.shaders = function (on) {
  if (this.bottom !== null) this.bottom.visible = on;
  this.materials.forEach(function (m) {
    m[0].defines = m[0].defines || {};
    if (on) m[0].defines.VIEW_CUT = "";
    else delete m[0].defines.VIEW_CUT;
    if (m[1] !== THING) m[0].side = on ? DoubleSide : FrontSide;
    m[0].needsUpdate = true;
  });
};

/**
 * What is under all the rock that is open: a sheet seen from inside, as the
 * back of a wall is. material: the ground's; order: before the ground's.
 */
Cutaway.prototype.under = function (material, order) {
  var g = new BufferGeometry(),
    r = REACH * 4;

  g.setAttribute(
    "position",
    new BufferAttribute(
      Float32Array.from([-r, 0, -r, r, 0, -r, r, 0, r, -r, 0, r]),
      3,
    ),
  );
  g.setAttribute(
    "normal",
    new BufferAttribute(
      Float32Array.from([0, -1, 0, 0, -1, 0, 0, -1, 0, 0, -1, 0]),
      3,
    ),
  );
  g.setAttribute("color", new BufferAttribute(new Uint8Array(12), 3, true));
  // of dug rock (ground.js), looking down as a tunnel's ceiling does
  g.setAttribute(
    "mark",
    new BufferAttribute(new Uint8Array(16).fill(255), 4, true),
  );
  g.setIndex([0, 1, 2, 0, 2, 3]);
  this.bottom = new Mesh(g, material);
  // drawn before all else and not into the depth: whatever there is covers
  // it, however deep
  this.bottom.onBeforeRender = function () {
    material.depthWrite = false;
  };
  this.bottom.onAfterRender = function () {
    material.depthWrite = true;
  };
  this.bottom.matrixAutoUpdate = false;
  this.bottom.frustumCulled = false;
  this.bottom.visible = false;

  var first = new Group();

  first.renderOrder = order;
  first.add(this.bottom);

  return first;
};

/** material's shader (sky.js lit) told of the cut, by its kind. */
Cutaway.prototype.teach = function (material, kind) {
  this.materials.push([material, kind]);
};

/** The materials no longer there let go. */
Cutaway.prototype.dispose = function () {
  this.texture.dispose();
  if (this.bottom !== null) this.bottom.geometry.dispose();
  this.materials.length = 0;
};

/** GLSL for sky.js lit: what its vertex shader has beside, and its fragment's. */
export var CUT_VERTEX = {
  pars: "#ifdef VIEW_CUT\nuniform vec4 cutAt;\nvarying vec3 vCutAt;\n#endif\n",
  // the place from who is in there along the ground, its height over the sea
  at:
    "\n#ifdef VIEW_CUT\n\tvCutAt = skyP.xyz * length( modelMatrix[ 0 ].xyz ) + ( " +
    ORIGIN_GLSL +
    " - vec3( cutAt.x, 0.0, cutAt.y ) );\n#endif\n",
};

export function cutFragment(kind) {
  return {
    pars:
      "#ifdef VIEW_CUT\nuniform vec4 cutAt;\nuniform float cutOver;\n" +
      "uniform highp sampler2D cutTops;\nvarying vec3 vCutAt;\n" +
      // the share of the look from the eye that is past the cut, how much of
      // the rock's cut surface is here, whether this is in there
      "float cutPast = 0.0;\nbool cutRock = false, cutIn = false;\nvec2 cutHere = vec2( 0.0 );\n" +
      "float cutTop( vec2 p ) {\n" +
      "\tvec2 t = floor( p + cutAt.xy );\n" +
      "\tif ( length( t + 0.5 - cutAt.xy ) >= cutAt.w ) return -1e6;\n" +
      "\treturn texelFetch( cutTops, ivec2( t ) & " +
      (SIZE - 1) +
      ", 0 ).r;\n}\n#endif\n",
    // first of all: what is cut away is not there
    main:
      "\n#ifdef VIEW_CUT\n" +
      (kind === THING
        ? "\tfloat cutHigh = cutTop( vCutAt.xz );\n" +
          "\tif ( cutHigh > cutAt.z ) {\n" +
          "\t\tif ( vCutAt.y > min( cutOver, cutHigh - 0.02 ) ) discard;\n" +
          "\t\tcutIn = true;\n\t}\n"
        : "\tif ( vCutAt.y > cutAt.z + 0.01 && length( floor( vCutAt.xz + cutAt.xy ) + 0.5 - cutAt.xy ) < cutAt.w ) discard;\n" +
          "\tif ( !gl_FrontFacing ) {\n\t\tcutRock = true;\n" +
          "\t\tcutPast = clamp( ( vCutAt.y - cutAt.z ) / min( vFogRay.y, -1e-4 ), 0.0, 1.0 );\n" +
          "\t\tcutHere = vCutAt.xz - cutPast * vFogRay.xz * vec2( 1.0, -1.0 );\n\t}\n" +
          (kind === HOLLOW
            ? "\tcutIn = true;\n"
            : (kind === GROUND
                ? "\telse if ( vMark.x > 0.5 ) cutIn = true;\n"
                : "") +
              // a chunk's skirt (chunkmesh.js) hanging in the rock: a wall
              // faces ground lower than the cut, a tile on at the most
              "\telse if ( cutTop( vCutAt.xz ) > cutAt.z ) {\n" +
              "\t\tvec3 n = cross( dFdx( vCutAt ), dFdy( vCutAt ) );\n" +
              "\t\tvec2 out2 = n.xz * ( dot( n, vFogRay * vec3( 1.0, 1.0, -1.0 ) ) > 0.0 ? -1.0 : 1.0 );\n" +
              "\t\tvec2 side = abs( out2.x ) > abs( out2.y ) ? vec2( sign( out2.x ), 0.0 ) : vec2( 0.0, sign( out2.y ) );\n" +
              "\t\tif ( cutTop( vCutAt.xz + side ) > cutAt.z && cutTop( vCutAt.xz + out2 / max( length( out2 ), 1e-9 ) ) > cutAt.z ) discard;\n\t}\n")) +
      "#endif\n",
    // by lamps in there, whatever the hour and wherever the sun is
    light:
      "\n#ifdef VIEW_CUT\n" +
      "\tif ( cutRock ) skyLit = vec3( cutTop( cutHere ) > cutAt.z ? 0.62 : 0.3 );\n" +
      "\telse if ( cutIn ) skyLit = vec3( 0.7, 0.68, 0.64 ) + 0.3 * max( 0.0, dot( normal, normalize( ( viewMatrix * vec4( 0.35, 0.85, 0.25, 0.0 ) ).xyz ) ) );\n" +
      "#endif\n",
    fog: "#ifdef VIEW_CUT\n\tfogLen *= 1.0 - cutPast;\n#endif\n",
  };
}
