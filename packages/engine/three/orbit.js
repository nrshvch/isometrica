/**
 * The orbit: a camera round a point on the ground as plain numbers - yaw,
 * tilt above the horizon (capped), distance - applied to a three.js camera.
 * attach() drives it by pointer: drag to turn, right or shift drag to pan,
 * the wheel to zoom. With `left` the numbers are a left-handed scene's
 * (left.js: z anticlockwise of x seen from above) and the camera is put at
 * their mirror in three's space; what is "as seen" (pan, a drag's turn)
 * goes the same way on the screen either way.
 * See .claude/skills/go3d/SKILL.md, section 7.
 */
import { Vector3 } from "three";
import { mod } from "shared/scalar";
import { mirror } from "./left";

var RAD = Math.PI / 180;

/**
 * @param {{x?: number, y?: number, z?: number, yaw?: number, tilt?: number,
 *   distance?: number, minTilt?: number, maxTilt?: number,
 *   minDistance?: number, maxDistance?: number, left?: boolean}} [o] angles
 *   in degrees
 */
export default function Orbit(o) {
  o = o || {};
  // -1: a left-handed scene's numbers, mirrored in z onto the camera
  this.hand = o.left ? -1 : 1;
  this.x = o.x || 0;
  this.y = o.y || 0;
  this.z = o.z || 0;
  this.minTilt = o.minTilt === undefined ? 30 : o.minTilt;
  this.maxTilt = o.maxTilt === undefined ? 90 : o.maxTilt;
  this.minDistance = o.minDistance || 2;
  this.maxDistance = o.maxDistance || 2000;
  this.yaw = o.yaw || 0;
  this.tilt = 0;
  this.distance = 0;
  this.turn(0, o.tilt === undefined ? 45 : o.tilt);
  this.zoom(o.distance || 50);
}

/** Turns by dyaw and tilts by dtilt degrees, the tilt kept in its caps. */
Orbit.prototype.turn = function (dyaw, dtilt) {
  this.yaw = mod(this.yaw + dyaw, 360);
  this.tilt = Math.min(this.maxTilt, Math.max(this.minTilt, this.tilt + dtilt));
};

/** To `distance`, kept between the least and the most. */
Orbit.prototype.zoom = function (distance) {
  this.distance = Math.min(
    this.maxDistance,
    Math.max(this.minDistance, distance),
  );
};

/** Moves the point looked at by (right, ahead) as seen from the camera. */
Orbit.prototype.pan = function (right, ahead) {
  var s = Math.sin(this.yaw * RAD),
    c = Math.cos(this.yaw * RAD);

  right *= this.hand;
  this.x += right * c - ahead * s;
  this.z += -right * s - ahead * c;
};

/**
 * A turn as seen: the ground round the point looked at by dyaw degrees,
 * clockwise on the screen from above, in either hand (a mirror turns the
 * sense of a turn and of right round, as pan's) - and dtilt.
 */
Orbit.prototype.swing = function (dyaw, dtilt) {
  this.turn(dyaw * this.hand, dtilt);
};

/** Where the camera is in the scene's own axes, into out [x, y, z]. */
Orbit.prototype.eye = function (out) {
  var t = this.tilt * RAD,
    y = this.yaw * RAD,
    flat = Math.cos(t) * this.distance;

  out[0] = this.x + flat * Math.sin(y);
  out[1] = this.y + Math.sin(t) * this.distance;
  out[2] = this.z + flat * Math.cos(y);

  return out;
};

var EYE = [0, 0, 0],
  AT = new Vector3();

/** Puts a three.js camera where the orbit says, near and far to suit. */
Orbit.prototype.apply = function (camera) {
  var t = this.tilt * RAD,
    y = this.yaw * RAD,
    left = this.hand < 0;

  this.eye(EYE);
  camera.position.set(EYE[0], EYE[1], EYE[2]);
  // the camera's own up, not the world's: straight down it is still defined
  camera.up.set(
    -Math.sin(y) * Math.sin(t),
    Math.cos(t),
    -Math.cos(y) * Math.sin(t),
  );
  AT.set(this.x, this.y, this.z);
  // a left-handed scene's numbers to three's (left.js), the one mapping
  if (left) {
    mirror(camera.position);
    mirror(camera.up);
    mirror(AT);
  }
  camera.lookAt(AT);
  camera.near = Math.max(0.1, this.distance / 100);
  camera.far = this.distance * 6;
  camera.updateProjectionMatrix();
};

/**
 * Drives it from pointer and wheel events on element; changed() after each
 * move. Returns a function that stops it.
 */
Orbit.prototype.attach = function (element, changed) {
  var self = this,
    last = null,
    panning = false;

  function down(e) {
    last = [e.clientX, e.clientY];
    panning = e.button === 2 || e.shiftKey;
    element.setPointerCapture(e.pointerId);
  }
  function move(e) {
    if (last === null) return;
    var dx = e.clientX - last[0],
      dy = e.clientY - last[1],
      k = self.distance / 600;

    last = [e.clientX, e.clientY];
    if (panning) self.pan(-dx * k, dy * k);
    else self.swing(-dx * 0.3, dy * 0.2);
    changed();
  }
  function up() {
    last = null;
  }
  function wheel(e) {
    e.preventDefault();
    self.zoom(self.distance * Math.exp(e.deltaY * 0.001));
    changed();
  }
  function menu(e) {
    e.preventDefault();
  }

  element.addEventListener("pointerdown", down);
  element.addEventListener("pointermove", move);
  element.addEventListener("pointerup", up);
  element.addEventListener("wheel", wheel, { passive: false });
  element.addEventListener("contextmenu", menu);

  return function () {
    element.removeEventListener("pointerdown", down);
    element.removeEventListener("pointermove", move);
    element.removeEventListener("pointerup", up);
    element.removeEventListener("wheel", wheel);
    element.removeEventListener("contextmenu", menu);
  };
};
