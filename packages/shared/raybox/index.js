/**
 * A ray against boxes: which of many axis-aligned boxes a ray meets
 * first, and how far along it (the slab test, no allocation). Boxes are a
 * typed array, six numbers each: x0, y0, z0, x1, y1, z1. A box may be cut
 * by planes (a roof's slopes): only what of it lies under each is there.
 *
 *   var i = cast(ray, boxes, n, out);  // ray: ox, oy, oz, dx, dy, dz
 *   // i: the box met first (-1: none), out[0] how far along the ray (in
 *   // lengths of d), out[1] the axis of the face met (0 x, 1 y, 2 z; 3 a
 *   // plane it is cut by)
 *
 *   cast(ray, boxes, n, out, within, planes, first);
 *   // planes: four numbers each, nx, ny, nz, d - the box is where
 *   // n . p <= d; box i's are planes first[i] to first[i + 1]
 *
 * A ray starting inside a box meets it at 0.
 */

/**
 * How far along the ray box i is met, or -1. out (optional): out[1] the
 * face's axis. planes, p0, p1 (optional): the planes it is cut by, from
 * plane p0 up to p1.
 */
export function meet(ray, boxes, i, out, planes, p0, p1) {
  var p = i * 6,
    near = 0,
    far = Infinity,
    axis = -1;

  for (var a = 0; a < 3; a++) {
    var o = ray[a],
      d = ray[3 + a],
      lo = boxes[p + a],
      hi = boxes[p + 3 + a];

    if (d === 0) {
      if (o < lo || o > hi) return -1;
      continue;
    }

    var t0 = (lo - o) / d,
      t1 = (hi - o) / d;

    if (t0 > t1) {
      var s = t0;

      t0 = t1;
      t1 = s;
    }
    if (t0 > near) {
      near = t0;
      axis = a;
    }
    if (t1 < far) far = t1;
    if (near > far) return -1;
  }

  if (planes !== undefined)
    for (var k = p0 * 4; k < p1 * 4; k += 4) {
      var along =
          planes[k] * ray[3] + planes[k + 1] * ray[4] + planes[k + 2] * ray[5],
        left =
          planes[k + 3] -
          planes[k] * ray[0] -
          planes[k + 1] * ray[1] -
          planes[k + 2] * ray[2];

      if (along === 0) {
        if (left < 0) return -1;
        continue;
      }

      var t = left / along;

      // into the half that is there, or out of it
      if (along < 0) {
        if (t > near) {
          near = t;
          axis = 3;
        }
      } else if (t < far) far = t;
      if (near > far) return -1;
    }
  if (out) out[1] = axis;

  return near;
}

/**
 * The first of boxes' n the ray meets, nearer than `within` (optional):
 * its number, or -1. out (optional): [how far along, the face's axis].
 * planes, first (optional): what the boxes are cut by (above).
 */
export function cast(ray, boxes, n, out, within, planes, first) {
  var best = -1,
    at = within === undefined ? Infinity : within,
    axis = -1,
    one = SCRATCH;

  for (var i = 0; i < n; i++) {
    var t =
      planes === undefined
        ? meet(ray, boxes, i, one)
        : meet(ray, boxes, i, one, planes, first[i], first[i + 1]);

    if (t < 0 || t >= at) continue;
    at = t;
    best = i;
    axis = one[1];
  }
  if (out && best >= 0) {
    out[0] = at;
    out[1] = axis;
  }

  return best;
}

var SCRATCH = [0, 0];
