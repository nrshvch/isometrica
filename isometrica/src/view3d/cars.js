/**
 * The traffic on 3D: every car whose region is in view (view/traffic/cars,
 * the records 2D draws too) a box stand-in in one InstancePool - sized by
 * its body type, on the road's surface (groundHeight), turned the way its
 * driver heads; buses, cars stood at the kerb and the world's own called
 * out in other colours. Read once a frame; written, and a frame asked, only
 * when one moved half a pixel or more (docs/view.md, The world to a view).
 */
import { BoxGeometry, MeshLambertMaterial } from "three";
import { InstancePool, geometryOf } from "engine-three";
import { groundHeight, SHUTTLE } from "../view/traffic/cars";
import { TYPES, COLORS } from "../shared/gen/vehicles";
import { BRANDS } from "../shared/gen/brands";
import { STEP } from "./ground";
import { convert } from "./models";

// how tall a body type stands, tiles (its length and width are the
// generator's: shared/gen/vehicles); anything not named a car's
var HEIGHT = {
    van: 0.2,
    pickup: 0.18,
    truck: 0.26,
    lorry: 0.3,
    bus: 0.3,
    firetruck: 0.28,
  },
  CAR_HEIGHT = 0.2,
  // colours: a bus, a fire engine, the police called out
  BUS = [0.95, 0.75, 0.2],
  FIRE = [0.85, 0.18, 0.15],
  POLICE = [0.2, 0.35, 0.85],
  // the most at first; doubled when more are in view
  CAPACITY = 512,
  // how far one moves on the screen before it is drawn again, CSS px
  MOVED_PX = 0.5,
  // the orbit distance past which a car is its box (the far level)
  FAR = 55,
  // the body's own colour in the model: the instance's colour goes there
  BODY = [255, 255, 255];

// the saloon of shared/gen/vehicles (l along it from the front, w across,
// z up; units) as a model a unit long and wide, its front towards +x, its
// middle at the origin: [full, simplified] (models.js convert)
function sedan() {
  var T = TYPES.sedan,
    L = T.length,
    Wd = T.width,
    boxes = T.build(BODY).map(function (b) {
      // front (l 0) to +x: x = L - l
      return {
        x0: L - b.l1,
        x1: L - b.l0,
        y0: b.w0,
        y1: b.w1,
        z0: b.z0,
        z1: b.z1,
        color: b.color,
      };
    }),
    levels = convert(boxes),
    top = 0;

  boxes.forEach(function (b) {
    top = Math.max(top, b.z1);
  });
  return levels.slice(0, 2).map(function (g) {
    var p = g.positions;

    // to a unit footprint about the middle, a unit tall
    for (var i = 0; i < p.length; i += 3) {
      p[i] = (p[i] * 32) / L - 0.5;
      p[i + 1] = (p[i + 1] * 32) / top;
      p[i + 2] = (p[i + 2] * 32) / Wd - 0.5;
    }
    // the normals of a model squashed: near enough at these proportions
    return geometryOf(g);
  });
}

export default function Vehicles() {
  var box = new BoxGeometry(1, 1, 1),
    models = sedan();

  // standing on its base
  box.translate(0, 0.5, 0);
  // near: the saloon; far: its simplified level, then a box
  this.levels = [models[0], models[1], box];
  this.geometry = models[0];
  this.level = 0;
  this.material = new MeshLambertMaterial({
    color: 0xffffff,
    vertexColors: true,
  });
  bodyColour(this.material);
  this.pool = null;
  // what was last drawn: x, y (tiles) and yaw of each, and how many
  this.drawn = null;
  this.count = 0;
  grow(this, CAPACITY);
}

// the instance's colour on the body only (the model's white), the rest
// (glass, tyres, lamps) its own
function bodyColour(material) {
  material.onBeforeCompile = function (shader) {
    shader.vertexShader = shader.vertexShader.replace(
      "#include <color_vertex>",
      "#include <color_vertex>\n#ifdef USE_INSTANCING_COLOR\n" +
        "\tvColor.xyz = all(greaterThan(color.rgb, vec3(0.99))) ? instanceColor.xyz : color.rgb;\n" +
        "#endif",
    );
  };
  material.customProgramCacheKey = function () {
    return "view3d-car-body";
  };
}

/** The level cars are drawn at for an orbit distance: 0, 1 or 2 (a box). */
Vehicles.prototype.levelFor = function (distance) {
  return distance > FAR * 2 ? 2 : distance > FAR ? 1 : 0;
};

/** Cars drawn at level k from now (the pool's geometry swapped). */
Vehicles.prototype.setLevel = function (k) {
  if (k === this.level) return false;
  this.level = k;
  this.geometry = this.levels[k];
  this.pool.mesh.geometry = this.geometry;
  return true;
};

function grow(self, capacity) {
  var old = self.pool;

  self.pool = new InstancePool(self.geometry, self.material, capacity, {
    colours: true,
  });
  self.drawn = new Float32Array(capacity * 3);
  self.count = -1;
  if (old !== null) {
    if (old.mesh.parent) old.mesh.parent.add(self.pool.mesh);
    old.mesh.removeFromParent();
    old.mesh.dispose();
  }
}

// a car's paint (its record's colour: shared/gen/vehicles COLORS or a
// firm's), as linear light; the world's own called out as before
var PAINT = new Map();

function paintOf(key) {
  var c = PAINT.get(key);

  if (c === undefined) {
    var rgb = COLORS[key] ||
      (BRANDS[key] && BRANDS[key].main) || [200, 200, 204];

    c = rgb.map(function (v) {
      return Math.pow(v / 255, 2.2);
    });
    PAINT.set(key, c);
  }
  return c;
}

function colourOf(car) {
  if (car.responder !== -1)
    return car.type.name === "firetruck" ? FIRE : POLICE;
  if (car.traffic === SHUTTLE) return BUS;
  return paintOf(car.color);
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
 * The cars of `traffic` whose regions are in view into the pool, if any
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
      grow(this, (drawn.length / 3) * 2);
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

  var pool = this.pool;

  n = 0;
  for (i = 0; i < agents.length; i++) {
    var c = agents[i],
      dr = c.driver;

    if (c.asleep || dr === null || !made.has(region[c.slot])) continue;

    var type = c.type,
      yaw = Math.atan2(-dr.hy, dr.hx),
      colour = colourOf(c),
      at = n * 3;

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

    pose(
      pool,
      n,
      dr.x + 0.5,
      ((front + back) / 2) * STEP,
      dr.y + 0.5,
      yaw,
      Math.atan2((front - back) * STEP, type.length),
      type.length,
      HEIGHT[type.name] || CAR_HEIGHT,
      type.width,
    );
    pool.colour(n, colour[0], colour[1], colour[2]);
    n++;
  }
  pool.commit(n);
  this.count = n;

  return true;
};

/** Instance i's place, tiles (x, y), for tests: into out. */
Vehicles.prototype.at = function (i, out) {
  var m = this.pool.matrices,
    o = i * 16;

  out[0] = m[o + 12] - 0.5;
  out[1] = m[o + 14] - 0.5;
  out[2] = m[o + 13] / STEP;

  return out;
};

Vehicles.prototype.dispose = function () {
  this.pool.mesh.removeFromParent();
  this.pool.dispose();
  this.geometry.dispose();
  this.material.dispose();
};
