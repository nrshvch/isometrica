/**
 * The farms' animals and the wild bears as models, no three: shared/gen/animals' boxes for a
 * kind in a pose (blocky, as 2D painted them) made one closed model
 * (shared/boxmodel), in tiles at the buildings' and the cars' one scale, its
 * nose towards +x, standing on y = 0 about its middle. herdModel is a herd
 * in one geometry that the vertex shader poses and colours (a pool a herd:
 * view3d/animals.js); animalModel one kind in one pose, whole (the lab). See the generators skill, models.md.
 */
import { KINDS as GEN, POSES } from "isometrica/shared/gen/animals";
import { model } from "shared/boxmodel";
import { linear as toLinear } from "./sky";

// units a tile (shared/gen/animals TILE)
export var UNITS = 32;

/** The kinds modelled (view/herds KINDS, in its order). */
export var KINDS = ["cow", "brown", "sheep", "black", "polar", "bear"];

// a face narrower than this is left out (a patch a tenth of a unit proud
// of the body is its face alone), units
var SLIVER = 0.25;

function linear(c) {
  return Math.round(toLinear(c / 255) * 255);
}

/**
 * The herds drawn, each one pool: its kinds are one shape in two coats - a
 * bear's one, for a brown one has a hump and a polar one none.
 */
export var HERDS = {
  cows: ["cow", "brown"],
  sheep: ["sheep", "black"],
  polar: ["polar"],
  bear: ["bear"],
};

var MADE = new Map();

// boxes of kind K (the generator's: l from the nose back, w across, z up)
// as one closed model in tiles, the nose towards +x (the cars' way)
function modelOf(K, boxes) {
  var n = boxes.length,
    o = {
      n: n,
      bounds: new Float32Array(n * 6),
      colors: new Uint8Array(n * 3),
      cutFirst: new Uint32Array(n + 1),
      planes: new Float32Array(0),
      floor: -1,
      scale: 1 / UNITS,
      sliver: SLIVER,
    };

  boxes.forEach(function (b, i) {
    // l from the nose back, w across, z up: the nose towards +x (cars)
    o.bounds.set(
      [
        K.length / 2 - b.l1,
        b.z0,
        K.width / 2 - b.w1,
        K.length / 2 - b.l0,
        b.z1,
        K.width / 2 - b.w0,
      ],
      i * 6,
    );
    o.colors.set(b.color.map(linear), i * 3);
  });
  return model(o);
}

/**
 * A kind in a pose (POSES' number): {positions, normals, colors, indices,
 * vertices, triangles, bounds} (shared/mesh's arrays).
 */
export function animalModel(kind, pose) {
  var key = kind + "/" + pose,
    made = MADE.get(key);

  if (made !== undefined) return made;
  made = modelOf(GEN[kind], GEN[kind].build(POSES[pose]));

  var p = made.positions,
    bounds = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];

  for (var i = 0; i < p.length; i++) {
    bounds[i % 3] = Math.min(bounds[i % 3], p[i]);
    bounds[3 + (i % 3)] = Math.max(bounds[3 + (i % 3)], p[i]);
  }
  made.bounds = bounds;
  MADE.set(key, made);
  return made;
}

function same(a, b) {
  return (
    a.l0 === b.l0 &&
    a.l1 === b.l1 &&
    a.w0 === b.w0 &&
    a.w1 === b.w1 &&
    a.z0 === b.z0 &&
    a.z1 === b.z1
  );
}

// The parts of a kind that move apart from one another between poses, by
// comparing the generator's boxes pose with pose: [{poses: a list of
// boxes a pose, or null where the part is not there}]. The body (the same
// in all), each leg (a box of its own stepping), the neck (grazing only)
// and the head (what follows it, lowered grazing).
function partsOf(K) {
  var lists = POSES.map(function (pose) {
      return K.build(pose);
    }),
    stand = lists[0],
    graze = lists[POSES.indexOf("graze")],
    extra = graze.length - stand.length,
    head = 0,
    body = [],
    parts = [];

  // grazing, the boxes are the same up to the neck (or the head)
  while (head < stand.length && same(stand[head], graze[head])) head++;
  for (var i = 0; i < head; i++) {
    var still = lists.every(function (l) {
      return same(l[i], stand[i]);
    });

    if (still) body.push(i);
    else
      parts.push({
        poses: lists.map(
          (function (i) {
            return function (l) {
              return [l[i]];
            };
          })(i),
        ),
      });
  }
  parts.unshift({
    poses: lists.map(function (l) {
      return body.map(function (i) {
        return l[i];
      });
    }),
  });
  if (extra > 0)
    parts.push({
      poses: lists.map(function (l) {
        return l === graze ? l.slice(head, head + extra) : null;
      }),
    });
  parts.push({
    poses: lists.map(function (l) {
      return l.slice(l === graze ? head + extra : head);
    }),
  });
  return parts;
}

/**
 * A herd (HERDS' name) as one geometry for every kind and pose of it:
 * shared/mesh's arrays standing, and a vertex's way from there to each
 * other pose (to1, to2, to3: POSES 1-3, three numbers each) and its colour
 * on the herd's second kind (colorsb) - view3d/animals.js' shader adds the
 * one and mixes the other by instance. Each part that moves on its own is
 * a closed model of its own, so its vertices are the same in every pose;
 * a part not there in a pose (the neck, but grazing) is shut to a point
 * inside the body.
 */
export function herdModel(herd) {
  var made = MADE.get(herd);

  if (made !== undefined) return made;

  var kinds = HERDS[herd].map(function (k) {
      return GEN[k];
    }),
    K = kinds[0],
    coats = kinds.map(partsOf),
    parts = [],
    vertices = 0,
    indices = 0;

  coats[0].forEach(function (part, pi) {
    var at = part.poses.findIndex(function (l) {
        return l !== null;
      }),
      first = modelOf(K, part.poses[at]),
      // where a part that is not there is shut: within its far end, which
      // is in the body
      hide = null;

    if (part.poses[0] === null) {
      var b = part.poses[at][0];

      hide = [
        K.length / 2 - (b.l1 - 0.2),
        (b.z0 + b.z1) / 2,
        K.width / 2 - (b.w0 + b.w1) / 2,
      ].map(function (v) {
        return v / UNITS;
      });
    }

    var poses = part.poses.map(function (l) {
        if (l === null) return null;

        var m = modelOf(K, l);

        if (m.vertices !== first.vertices)
          throw new Error("animalmodels: a part's shape changes with its pose");
        return m;
      }),
      other = modelOf(
        kinds[kinds.length - 1],
        coats[coats.length - 1][pi].poses[at],
      );

    if (other.vertices !== first.vertices)
      throw new Error("animalmodels: a herd's kinds are not one shape");
    parts.push({ first: first, poses: poses, hide: hide, other: other });
    vertices += first.vertices;
    indices += first.indices.length;
  });

  var out = {
      positions: new Float32Array(vertices * 3),
      normals: new Int8Array(vertices * 3),
      colors: new Uint8Array(vertices * 3),
      colorsb: new Uint8Array(vertices * 3),
      to1: new Float32Array(vertices * 3),
      to2: new Float32Array(vertices * 3),
      to3: new Float32Array(vertices * 3),
      indices: new Uint16Array(indices),
      vertices: vertices,
      triangles: indices / 3,
    },
    to = [null, out.to1, out.to2, out.to3],
    v = 0,
    n = 0;

  parts.forEach(function (part) {
    var m = part.first,
      count = m.vertices * 3,
      i;

    out.normals.set(m.normals.subarray(0, count), v * 3);
    out.colors.set(m.colors.subarray(0, count), v * 3);
    out.colorsb.set(part.other.colors.subarray(0, count), v * 3);
    for (i = 0; i < count; i++) {
      var stand = part.hide ? part.hide[i % 3] : part.poses[0].positions[i];

      out.positions[v * 3 + i] = stand;
      for (var k = 1; k < POSES.length; k++)
        to[k][v * 3 + i] =
          (part.poses[k] ? part.poses[k].positions[i] : stand) - stand;
    }
    for (i = 0; i < m.indices.length; i++) out.indices[n++] = m.indices[i] + v;
    v += m.vertices;
  });
  MADE.set(herd, out);
  return out;
}
