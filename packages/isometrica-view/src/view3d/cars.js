/**
 * The traffic on 3D: every car whose region is in view (traffic/cars,
 * the records 2D drew too) as its own body type's model (carmodels.js: one
 * lofted body, its glass, lamps and livery a texture on it, wheels and
 * what else has depth as geometry), every one at the one scale the
 * buildings and the roads have (a unit a 32nd of a tile) - an InstancePool
 * a type, its paint and its look (a firm's livery) by its record; on the
 * road's surface (groundHeight), turned the way its driver heads, pitched
 * up a ramp. Read once a frame; written, and a frame asked, only when one
 * moved half a pixel or more (docs/view.md, The world to a view).
 */
import {
  BufferAttribute,
  DataTexture,
  DynamicDrawUsage,
  Group,
  InstancedBufferAttribute,
  LinearFilter,
  LinearMipmapLinearFilter,
  MeshLambertMaterial,
  RGBAFormat,
  UnsignedByteType,
} from "three";
import { InstancePool, geometryOf } from "engine/three";
import { groundHeight } from "isometrica/traffic/cars";
import { COLORS } from "isometrica/shared/gen/vehicles";
import { BRANDS } from "isometrica/shared/gen/brands";
import { STEP } from "./ground";
import { atlas, modelsOf, looksOf, NAMES } from "./carmodels";

export { modelsOf };

// units a tile (shared/gen/vehicles TILE): the one scale of every car
export var UNITS = 32;

// the most of a type at first; doubled when more are in view
var CAPACITY = 64,
  // how far one moves on the screen before it is drawn again, CSS px
  MOVED_PX = 0.5,
  // the orbit distance past which a car is its simplified model, and twice
  // that its far one
  FAR = 55,
  // how far over the road's surface the road itself lies (roads.js LIFT)
  ROAD = 0.02;

var TEXTURE = null;

/** The models' atlas (carmodels atlas()) as a texture, made once. */
export function carTexture() {
  if (TEXTURE === null) {
    var a = atlas();

    TEXTURE = new DataTexture(
      a.data,
      a.width,
      a.height,
      RGBAFormat,
      UnsignedByteType,
    );
    // a texel is about a pixel at the nearest zoom: smooth both ways
    TEXTURE.magFilter = LinearFilter;
    TEXTURE.minFilter = LinearMipmapLinearFilter;
    TEXTURE.generateMipmaps = true;
    TEXTURE.needsUpdate = true;
  }
  return TEXTURE;
}

/**
 * The cars' material: the atlas's texel under each fragment, its colour
 * the texel's plus its alpha times the instance's paint (both as painted,
 * sRGB), the texel a look further up the atlas where the vertex has a
 * shift (carmodels: a firm's livery).
 */
export function carMaterial() {
  var material = new MeshLambertMaterial({
    color: 0xffffff,
    map: carTexture(),
  });

  material.onBeforeCompile = function (shader) {
    shader.vertexShader = shader.vertexShader
      .replace(
        "void main() {",
        "attribute float shift;\nattribute float look;\nvarying float vGone;\nvoid main() {",
      )
      .replace(
        "#include <uv_vertex>",
        "#include <uv_vertex>\n\tfloat carLook = floor( look + 0.0005 );\n" +
          "\tvGone = look - carLook;\n\tvMapUv.y += shift * carLook;",
      );
    shader.fragmentShader = shader.fragmentShader
      .replace("void main() {", "varying float vGone;\nvoid main() {")
      // a car leaving dissolves a pixel at a time (2D's dither): the more
      // of it gone, the more of a 4 x 4 pattern's pixels left out
      .replace(
        "#include <map_fragment>",
        "if ( vGone > 0.0 ) {\n" +
          "\t\tvec2 carCell = mod( floor( gl_FragCoord.xy ), 4.0 );\n" +
          "\t\tfloat carStep = fract( dot( carCell, vec2( 0.3125, 0.6875 ) ) + carCell.x * carCell.y * 0.25 );\n" +
          "\t\tif ( carStep < vGone ) discard;\n\t}",
      )
      .replace(
        "#include <color_fragment>",
        "vec4 carTexel = texture2D( map, vMapUv );\n" +
          "\tvec3 carPaint = vec3( 1.0 );\n" +
          "#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA )\n" +
          "\tcarPaint = vColor.rgb;\n#endif\n" +
          "\tdiffuseColor.rgb = sRGBTransferEOTF( vec4( carTexel.rgb + carTexel.a * carPaint, 1.0 ) ).rgb;",
      );
  };
  material.customProgramCacheKey = function () {
    return "view3d-car-texture-4";
  };
  return material;
}

/** A type's levels as geometries the material draws (uv, shift). */
export function geometriesOf(name) {
  return modelsOf(name).map(function (g) {
    var geometry = geometryOf(g);

    geometry.setAttribute("shift", new BufferAttribute(g.shifts, 1));
    return geometry;
  });
}

export default function Vehicles() {
  this.material = carMaterial();
  // every type's pool hangs here
  this.group = new Group();
  this.group.matrixAutoUpdate = false;
  // a body type's: {name, levels, pool, looks, n} by name, made when first
  // seen
  this.kinds = new Map();
  this.list = [];
  this.level = 0;
  // what was last drawn: x, y (tiles) and yaw of each, and how many
  this.drawn = new Float32Array(512 * 3);
  // each drawn car's place, x, y (tiles) and height (steps), for tests
  this.places = new Float32Array(512 * 3);
  this.count = -1;
}

/** The level cars are drawn at for an orbit distance: 0, 1 or 2 (a box). */
Vehicles.prototype.levelFor = function (distance) {
  return distance > FAR * 2 ? 2 : distance > FAR ? 1 : 0;
};

/** Cars drawn at level k from now (the pools' geometries swapped). */
Vehicles.prototype.setLevel = function (k) {
  if (k === this.level) return false;
  this.level = k;
  this.list.forEach(function (kind) {
    kind.pool.mesh.geometry = kind.levels[k];
    kind.pool.mesh.castShadow = k < 2;
  });
  return true;
};

// @hot every frame, a car
function kindOf(self, name) {
  var kind = self.kinds.get(name);

  // alloc: a type's first car
  if (kind === undefined) {
    kind = {
      name: name,
      levels: geometriesOf(name),
      keys: looksOf(name),
      pool: null,
      looks: null,
      n: 0,
    };
    self.kinds.set(name, kind);
    self.list.push(kind);
    grow(self, kind, CAPACITY);
  }
  return kind;
}

function grow(self, kind, capacity) {
  var looks = new InstancedBufferAttribute(new Float32Array(capacity), 1);

  if (kind.pool === null) {
    kind.pool = new InstancePool(
      kind.levels[self.level],
      self.material,
      capacity,
      // in the sun's shadows like the buildings and the trees; the far
      // model, a few pixels, throws none
      { colours: true, castShadow: self.level < 2, receiveShadow: true },
    );
    self.group.add(kind.pool.mesh);
  } else {
    looks.array.set(kind.looks.array);
    kind.pool = kind.pool.grown(capacity);
  }
  looks.setUsage(DynamicDrawUsage);
  // each instance's look, on every level's geometry
  kind.looks = looks;
  kind.levels.forEach(function (g) {
    g.setAttribute("look", looks);
  });
}

// a car's paint as painted, 0..1 (its record's colour: shared/gen/vehicles
// COLORS; a firm's truck goes in the firm's colour, as its van would were
// it not white under the emblem - the texture's own white)
var PAINT = new Map();

// @hot every frame, a car
function colourOf(car) {
  var key = car.color,
    c = PAINT.get(key);

  // alloc: a colour's first car
  if (c === undefined) {
    var rgb = COLORS[key] ||
      (BRANDS[key] && BRANDS[key].main) || [200, 200, 204];

    c = rgb.map(function (v) {
      return v / 255;
    });
    PAINT.set(key, c);
  }
  return c;
}

// instance i of pool: at (x, y, z), turned yaw about y, its nose pitched up
// by pitch, sized - the matrix InstancePool.pose writes, pitched
// @hot every frame, a car
function pose(pool, i, x, y, z, yaw, pitch, sx, sy, sz) {
  var m = pool.matrices,
    o = i * 16,
    c = Math.cos(yaw),
    s = Math.sin(yaw),
    cp = Math.cos(pitch),
    sp = Math.sin(pitch);

  m[o] = c * cp * sx;
  m[o + 1] = sp * sx;
  m[o + 2] = -s * cp * sx;
  m[o + 3] = 0;
  m[o + 4] = -c * sp * sy;
  m[o + 5] = cp * sy;
  m[o + 6] = s * sp * sy;
  m[o + 7] = 0;
  m[o + 8] = s * sz;
  m[o + 9] = 0;
  m[o + 10] = c * sz;
  m[o + 11] = 0;
  m[o + 12] = x;
  m[o + 13] = y;
  m[o + 14] = z;
  m[o + 15] = 1;
}

/**
 * The cars of `traffic` whose regions are in view into their pools, if any
 * moved by MOVED_PX at scale (CSS px a tile): true when it was written.
 * @hot every frame, every car
 */
Vehicles.prototype.update = function (traffic, scale) {
  var agents = traffic.agents,
    made = traffic.regions.made,
    region = traffic.store.cols.region,
    root = traffic.root,
    drawn = this.drawn,
    n = 0,
    moved = false,
    i;

  // first how many, and whether any moved enough to be drawn again
  for (i = 0; i < agents.length; i++) {
    var car = agents[i],
      d = car.driver;

    if (car.asleep || d === null || !made.has(region[car.slot])) continue;
    // alloc: more cars than ever before, doubled
    if (n * 3 >= drawn.length) {
      this.drawn = new Float32Array(drawn.length * 2);
      this.places = new Float32Array(drawn.length * 2);
      this.count = -1;
      return this.update(traffic, scale);
    }
    var o = n * 3;

    if (
      !moved &&
      // one fading is drawn again as it goes
      (car.opacity < 1 ||
        Math.abs(drawn[o] - d.x) * scale >= MOVED_PX ||
        Math.abs(drawn[o + 1] - d.y) * scale >= MOVED_PX ||
        Math.abs(drawn[o + 2] - Math.atan2(-d.hy, d.hx)) >= 0.05)
    )
      moved = true;
    n++;
  }
  if (!moved && n === this.count) return false;

  var places = this.places,
    list = this.list;

  for (i = 0; i < list.length; i++) list[i].n = 0;
  n = 0;
  for (i = 0; i < agents.length; i++) {
    var c = agents[i],
      dr = c.driver;

    if (c.asleep || dr === null || !made.has(region[c.slot])) continue;

    var type = c.type,
      kind = kindOf(this, NAMES.indexOf(type.name) >= 0 ? type.name : "sedan"),
      look = kind.keys.indexOf(c.color),
      yaw = Math.atan2(-dr.hy, dr.hx),
      colour = colourOf(c),
      at = n * 3,
      k = kind.n++;

    // cold: more of a type than ever before, doubled
    if (k >= kind.pool.capacity) grow(this, kind, kind.pool.capacity * 2);
    drawn[at] = dr.x;
    drawn[at + 1] = dr.y;
    drawn[at + 2] = yaw;
    // the road's slope under it, nose to tail
    var half = type.length / 2,
      ux = dr.hx,
      uy = dr.hy,
      l = Math.hypot(ux, uy) || 1,
      front = groundHeight(
        root,
        dr.x + (ux / l) * half,
        dr.y + (uy / l) * half,
        dr.tile(),
      ),
      back = groundHeight(
        root,
        dr.x - (ux / l) * half,
        dr.y - (uy / l) * half,
        dr.tile(),
      );

    places[at] = dr.x;
    places[at + 1] = dr.y;
    places[at + 2] = (front + back) / 2;
    // every car at the one scale: its model is in tiles already
    pose(
      kind.pool,
      k,
      dr.x + 0.5,
      ((front + back) / 2) * STEP + ROAD,
      dr.y + 0.5,
      yaw,
      Math.atan2((front - back) * STEP, type.length),
      1,
      1,
      1,
    );
    kind.pool.colour(k, colour[0], colour[1], colour[2]);
    // its livery, and in the fraction how much of it is gone (fading)
    kind.looks.array[k] =
      (look < 0 ? 0 : look) + (c.opacity < 1 ? (1 - c.opacity) * 0.999 : 0);
    n++;
  }
  for (i = 0; i < list.length; i++) {
    list[i].pool.commit(list[i].n);
    list[i].looks.needsUpdate = true;
    list[i].pool.mesh.visible = list[i].n > 0;
  }
  this.count = n;

  return true;
};

/** Drawn car i's place, tiles (x, y) and steps, for tests: into out. */
Vehicles.prototype.at = function (i, out) {
  out[0] = this.places[i * 3];
  out[1] = this.places[i * 3 + 1];
  out[2] = this.places[i * 3 + 2];

  return out;
};

/**
 * The scale each car is drawn at, for tests: the length of each instance's
 * three axes, by type - {name: [min, max]}. One scale: every one 1.
 */
Vehicles.prototype.scales = function () {
  var out = {};

  this.list.forEach(function (kind) {
    var m = kind.pool.matrices,
      lo = Infinity,
      hi = -Infinity;

    for (var i = 0; i < kind.n; i++)
      for (var a = 0; a < 3; a++) {
        var o = i * 16 + a * 4,
          s = Math.hypot(m[o], m[o + 1], m[o + 2]);

        lo = Math.min(lo, s);
        hi = Math.max(hi, s);
      }
    if (kind.n > 0) out[kind.name] = [lo, hi];
  });
  return out;
};

Vehicles.prototype.dispose = function () {
  this.group.removeFromParent();
  this.list.forEach(function (kind) {
    kind.pool.dispose();
    kind.levels.forEach(function (g) {
      g.dispose();
    });
  });
  this.material.dispose();
};
