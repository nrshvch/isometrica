/**
 * The traffic on 3D: every car whose region is in view (view/traffic/cars,
 * the records 2D draws too) a box stand-in in one InstancePool - sized by
 * its body type, on the road's surface (groundHeight), turned the way its
 * driver heads; buses, cars stood at the kerb and the world's own called
 * out in other colours. Read once a frame; written, and a frame asked, only
 * when one moved half a pixel or more (docs/view.md, The world to a view).
 */
import { BoxGeometry, MeshLambertMaterial } from "three";
import { InstancePool } from "engine-three";
import { groundHeight, SHUTTLE } from "../view/traffic/cars";
import { STEP } from "./ground";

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
  CAR_HEIGHT = 0.15,
  // colours: a car driving, one stood at the kerb, a bus, a fire engine,
  // the police called out
  DRIVING = [0.86, 0.87, 0.9],
  PARKED = [0.42, 0.44, 0.48],
  BUS = [0.95, 0.75, 0.2],
  FIRE = [0.85, 0.18, 0.15],
  POLICE = [0.2, 0.35, 0.85],
  // the most at first; doubled when more are in view
  CAPACITY = 512,
  // how far one moves on the screen before it is drawn again, CSS px
  MOVED_PX = 0.5;

export default function Vehicles() {
  var geometry = new BoxGeometry(1, 1, 1);

  // standing on its base
  geometry.translate(0, 0.5, 0);
  this.geometry = geometry;
  this.material = new MeshLambertMaterial({ color: 0xffffff });
  this.pool = null;
  // what was last drawn: x, y (tiles) and yaw of each, and how many
  this.drawn = null;
  this.count = 0;
  grow(this, CAPACITY);
}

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

function colourOf(car) {
  if (car.responder !== -1)
    return car.type.name === "firetruck" ? FIRE : POLICE;
  if (car.traffic === SHUTTLE) return BUS;
  return car.driver.parked ? PARKED : DRIVING;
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
    pool.pose(
      n,
      dr.x + 0.5,
      groundHeight(root, dr.x, dr.y) * STEP,
      dr.y + 0.5,
      yaw,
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
