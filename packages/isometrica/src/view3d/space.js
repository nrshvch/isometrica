/**
 * The one mapping from the world to three's space (go3d 10e). The world's
 * own axes - x and y along the tiles, y a quarter turn anticlockwise of x
 * seen from above, h up in steps (view/contract; 2D's engine drew them
 * left-handed: +x up and to the right of the screen, +y up and to the
 * left) - are written everywhere as (x, h * STEP, y): the scene's
 * numbers, left-handed. three is right-handed, so the scene hangs under
 * one mirror at its root (engine-three left.js, Stage's `world`) and
 * nothing in it is flipped by hand. What meets three outside the scene
 * graph reads this file: the camera (Orbit `left`), a point onto the
 * screen (place), a ray or the eye back (tiles), a frustum (MIRROR), a
 * shader's modelMatrix (ORIGIN_GLSL, FLIP_GLSL). See docs/view.md, Units.
 */
import { STEP } from "./chunkmesh";

export { Left, MIRROR, mirror, ORIGIN_GLSL, FLIP_GLSL } from "engine-three";

/** The world's x, y (tiles) and h (steps) in three's space, into out (Vector3). */
export function place(x, y, h, out) {
  return out.set(x, h * STEP, -y);
}

/**
 * A point or a way of three's space (Vector3) in the world's: x, y in
 * tiles and h in steps into out[o..o+2].
 */
export function tiles(v, out, o) {
  o = o || 0;
  out[o] = v.x;
  out[o + 1] = -v.z;
  out[o + 2] = v.y / STEP;

  return out;
}
