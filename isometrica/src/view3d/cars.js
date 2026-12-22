/**
 * The traffic on 3D: every car whose region is in view (view/traffic/cars,
 * the records 2D drew too) as its own body type's model - the generator's
 * boxes (shared/gen/vehicles TYPES) converted, every one at the one scale
 * the buildings and the roads have (a unit a 32nd of a tile) - an
 * InstancePool a type, its paint by its record on the painted boxes only;
 * on the road's surface (groundHeight), turned the way its driver heads,
 * pitched up a ramp. Read once a frame; written, and a frame asked, only
 * when one moved half a pixel or more (docs/view.md, The world to a view).
 */
import { BufferAttribute, Group, MeshLambertMaterial } from "three";
import { InstancePool, geometryOf } from "engine-three";
import { groundHeight } from "../view/traffic/cars";
import { TYPES, COLORS } from "../shared/gen/vehicles";
import { BRANDS } from "../shared/gen/brands";
import { STEP } from "./ground";
import { convert } from "./models";
import { linear } from "./sky";

// units a tile (shared/gen/vehicles TILE): the one scale of every car
export var UNITS = 32;

// the most of a type at first; doubled when more are in view
var CAPACITY = 64,
  // how far one moves on the screen before it is drawn again, CSS px
  MOVED_PX = 0.5,
  // the orbit distance past which a car is its simplified model, and twice
  // that its box
  FAR = 55,
  // how far over the road's surface the road itself lies (roads.js LIFT)
  ROAD = 0.02,
  // the paint a type's boxes are made with twice, to tell what is painted
  WHITE = [255, 255, 255],
  BLACK = [0, 0, 0];

/**
 * A body type's boxes (shared/gen/vehicles: l along it from the front, w
 * across from its right, z up; units) as isobox boxes: its front towards
 * +x, its left towards +y, its middle over the origin - what 2D's place()
 * drew going "x+". With its lamps' first flash (a cab's sign).
 */
export function boxesOf(name, paint) {
  var T = TYPES[name],
    L = T.length,
    W = T.width,
    list = T.build(paint, "");

  if (T.lamps) list = list.concat(T.lamps()[0]);
  return list.map(function (b) {
    return {
      x0: L / 2 - b.l1,
      x1: L / 2 - b.l0,
      y0: W / 2 - b.w1,
      y1: W / 2 - b.w0,
      z0: b.z0,
      z1: b.z1,
      color: b.color,
    };
  });
}

/**
 * A body type's models, [full, simplified, box] (models.js convert), in
 * tiles at the one scale: each with `paint`, a byte a vertex - how much of
 * its colour is the car's paint (255 the body, 0 glass and tyres, between
 * a shade of the paint) - its colours those it has unpainted.
 */
export function modelsOf(name) {
  var white = convert(boxesOf(name, WHITE)),
    black = convert(boxesOf(name, BLACK));

  return black.map(function (g, k) {
    var w = white[k],
      n = g.positions.length / 3,
      paint = new Uint8Array(n);

    if (w.positions.length === g.positions.length)
      for (var i = 0; i < n; i++)
        paint[i] = Math.max(
          w.colors[i * 3] - g.colors[i * 3],
          w.colors[i * 3 + 1] - g.colors[i * 3 + 1],
          w.colors[i * 3 + 2] - g.colors[i * 3 + 2],
        );
    g.paint = paint;
    return g;
  });
}

function geometriesOf(name) {
  return modelsOf(name).map(function (g) {
    var geometry = geometryOf(g);

    geometry.setAttribute("paint", new BufferAttribute(g.paint, 1, true));
    return geometry;
  });
}

export default function Vehicles() {
  this.material = new MeshLambertMaterial({
    color: 0xffffff,
    vertexColors: true,
  });
  painted(this.material);
  // every type's pool hangs here
  this.group = new Group();
  this.group.matrixAutoUpdate = false;
  // a body type's: {name, levels, pool, n} by name, made when first seen
  this.kinds = new Map();
  this.list = [];
  this.level = 0;
  // what was last drawn: x, y (tiles) and yaw of each, and how many
  this.drawn = new Float32Array(512 * 3);
  // each drawn car's place, x, y (tiles) and height (steps), for tests
  this.places = new Float32Array(512 * 3);
  this.count = -1;
}

// a vertex's colour its own plus the instance's paint as far as it is
// painted (modelsOf)
function painted(material) {
  material.onBeforeCompile = function (shader) {
    shader.vertexShader = shader.vertexShader
      .replace("void main() {", "attribute float paint;\nvoid main() {")
      .replace(
        "#include <color_vertex>",
        "#include <color_vertex>\n#ifdef USE_INSTANCING_COLOR\n" +
          "\tvColor.xyz = color.rgb + paint * instanceColor.xyz;\n" +
          "#endif",
      );
  };
  material.customProgramCacheKey = function () {
    return "view3d-car-paint";
  };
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
  });
  return true;
};

function kindOf(self, name) {
  var kind = self.kinds.get(name);

  if (kind === undefined) {
    kind = { name: name, levels: geometriesOf(name), pool: null, n: 0 };
    self.kinds.set(name, kind);
    self.list.push(kind);
    grow(self, kind, CAPACITY);
  }
  return kind;
}

function grow(self, kind, capacity) {
  var old = kind.pool;

  kind.pool = new InstancePool(
    kind.levels[self.level],
    self.material,
    capacity,
    { colours: true },
  );
  self.group.add(kind.pool.mesh);
  if (old !== null) {
    kind.pool.matrices.set(old.matrices);
    kind.pool.colours.set(old.colours);
    old.mesh.removeFromParent();
    old.mesh.dispose();
  }
}

// a car's paint (its record's colour: shared/gen/vehicles COLORS; a firm's
// van or lorry is white under its emblem), as linear light
var PAINT = new Map();

function colourOf(car) {
  var key = car.color,
    c = PAINT.get(key);

  if (c === undefined) {
    var rgb = COLORS[key] ||
      (BRANDS[key] ? COLORS.white : null) || [200, 200, 204];

    c = rgb.map(function (v) {
      return linear(v / 255);
    });
    PAINT.set(key, c);
  }
  return c;
}

// instance i of pool: at (x, y, z), turned yaw about y, its nose pitched up
// by pitch, sized - the matrix InstancePool.pose writes, pitched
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
    if (n * 3 >= drawn.length) {
      this.drawn = new Float32Array(drawn.length * 2);
      this.places = new Float32Array(drawn.length * 2);
      this.count = -1;
      return this.update(traffic, scale);
    }
    var o = n * 3;

    if (
      !moved &&
      (Math.abs(drawn[o] - d.x) * scale >= MOVED_PX ||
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
      kind = kindOf(this, TYPES[type.name] ? type.name : "sedan"),
      yaw = Math.atan2(-dr.hy, dr.hx),
      colour = colourOf(c),
      at = n * 3,
      k = kind.n++;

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
      ),
      back = groundHeight(root, dr.x - (ux / l) * half, dr.y - (uy / l) * half);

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
    n++;
  }
  for (i = 0; i < list.length; i++) {
    list[i].pool.commit(list[i].n);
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
