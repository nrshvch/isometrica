/**
 * The view contract: what the world and a game ask of a view of the world -
 * today's 2D one (client/view2d) or the 3D one (view3d). Types and
 * constants only; the design is isometrica/docs/view.md.
 *
 * Units: x, y along the tiles, tile (i, j) spanning i..i+1, j..j+1 (grid
 * point (i, j) at x i, y j); h in the ground's steps; angles in degrees;
 * screen points in CSS pixels from the canvas's top left.
 */

/**
 * Where the camera looks from, as either view shows it.
 *
 * @typedef {Object} Camera
 * @property {number} x the point turned about and kept mid-screen, tiles
 * @property {number} y
 * @property {number} h how high that point rides, steps (the view's to
 *   choose: set it and it is ignored)
 * @property {number} yaw the way the eye stands off the point: at
 *   (x + sin yaw, y + cos yaw) seen from above, degrees 0..360
 * @property {number} tilt the eye's angle over the ground, 90 straight down
 * @property {number} scale CSS pixels a tile spans across the screen at x, y
 */

/**
 * What a view can show; setCamera snaps to it, getCamera tells what it did.
 *
 * @typedef {Object} Caps
 * @property {number} yawStep 0 any yaw, else only multiples of it off yaw0
 * @property {number} yaw0
 * @property {number} tiltMin
 * @property {number} tiltMax
 * @property {boolean} tiltSteps true when only tiltMin and tiltMax are shown
 * @property {number} scaleMin
 * @property {number} scaleMax
 */

/**
 * How a highlight looks: CSS colours, a width in CSS pixels; outline
 * traces the set's border (client/tileoutline) rather than every tile.
 *
 * @typedef {Object} Style
 * @property {string} [fill]
 * @property {string} [border]
 * @property {number} [width]
 * @property {number[]} [dash]
 * @property {boolean} [outline]
 * @property {boolean} [underwater] on the ground under the water
 */

/**
 * Pointer gestures the view did not use for the camera, in CSS pixels:
 * plain functions, one handler at a time (setInput), no emitter.
 *
 * @typedef {Object} Input
 * @property {function(number, number): void} [click]
 * @property {function(number, number): void} [doubleTap]
 * @property {function(number, number): ?boolean} [dragStart] true: the
 *   drag is the Input's (a selection held), the camera does not pan
 * @property {function(number, number, number, number): void} [drag] x, y,
 *   and the move since the last, dx, dy
 * @property {function(number, number): void} [dragEnd]
 * @property {function(number, number): void} [move]
 * @property {function(): void} [camera] the camera moved (a frame at most):
 *   read it with getCamera then
 */

/**
 * A view. Nothing here is called per frame by the world but `ray` and
 * `toScreen` (picking, anchors); the view reads the world's Feed and the
 * moving records once a frame itself.
 *
 * @typedef {Object} View
 * @property {function(HTMLElement): void} attach draws into the element,
 *   kept its size
 * @property {function(): void} detach
 * @property {function(): number} progress 0..1: what is on screen drawn
 *   as it should be (city-sim's splash)
 * @property {function(Camera): Camera} getCamera into out
 * @property {function(Object): void} setCamera any of x, y, yaw, tilt,
 *   scale; snapped to caps(); x, y take h from the ground
 * @property {function(): Caps} caps
 * @property {function(number, number, number, Float64Array): Float64Array}
 *   toScreen x, y, h into out: screen x, y, and depth (larger further)
 * @property {function(number, number, Float64Array): Float64Array} ray the
 *   ray under a screen point into out: ox, oy, oh, dx, dy, dh, from over
 *   the ground and down into it (view/pick casts it)
 * @property {function(Float64Array): Float64Array} footprint the tiles it
 *   wants streamed: x0, y0, x1, y1
 * @property {function((Int32Array|number[]), Style): number} highlight
 *   tiles (core/terrain indexes) shown so; a token
 * @property {function(number): void} unhighlight
 * @property {function(?Input): void} setInput
 * @property {function(number): Promise<string>} thumbnail a catalogue
 *   code's picture, an image URL
 * @property {function(number): number} probe what it holds for a tile now
 *   (SHOWS flags): for tests, never for rules
 * @property {string} kind "2d" or "3d"
 */

// what probe() says a view holds for a tile
export var SHOWS = {
  GROUND: 1,
  BUILDING: 2,
  ROAD: 4,
  HIGHLIGHT: 8,
};

// what a Feed row says changed on a tile
export var CHANGE = {
  BUILDING: 1,
  GROUND: 2,
  SCENERY: 3,
};

// every View method, for conforms()
export var METHODS = [
  "attach",
  "detach",
  "progress",
  "getCamera",
  "setCamera",
  "caps",
  "toScreen",
  "ray",
  "footprint",
  "highlight",
  "unhighlight",
  "setInput",
  "thumbnail",
  "probe",
];

/** A camera record to fill (getCamera's out). */
export function camera() {
  return { x: 0, y: 0, h: 0, yaw: 0, tilt: 0, scale: 0 };
}

/**
 * The methods view lacks - none if it keeps the contract.
 *
 * @returns {string[]}
 */
export function conforms(view) {
  return METHODS.filter(function (m) {
    return typeof view[m] !== "function";
  });
}
