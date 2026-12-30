/**
 * Ground dug, heaped and shaped at random, for the tests: a scene is {land,
 * ops}, plain numbers from tile X, Y on, so that one that fails can be written
 * down. Two chunks along x, the edge between them through the middle of it.
 */
import Random from "shared/random";
import { DIG, Ground, ball, box } from "../src/index.js";
import { pieceOf } from "./scenes.js";

export var X = 48 * 600,
  Y = 48 * 500;

/** Level; a cliff; rolling, walls all over; a slope. */
export var LANDS = [
  () => 60,
  (x, y) => (x - X + ((y - Y) >> 2) > 40 ? 90 : 60),
  (x, y) =>
    60 + Math.round(9 * Math.sin((x - X) / 4) + 8 * Math.cos((y - Y) / 3)),
  (x, y) => 60 + Math.floor((x - X) / 3) + ((y - Y) >> 3),
];

/**
 * Tunnels as the game digs them: runs of blocks a tile across, flat, six steps
 * high or two storeys, floors a storey apart - whatever leaves rock over the
 * middle of every tile and is open or shut along the whole of an edge.
 */
export function tunnels(seed) {
  var r = Random(seed),
    land = seed % LANDS.length,
    g = new Ground(LANDS[land]),
    first = r.int(36, 66),
    ops = [];

  for (var n = 0; n < 40 && ops.length < 5; n++) {
    var along = r.chance(0.5),
      x = r.int(38, 50),
      y = r.int(14, 26),
      far = r.int(2, 11),
      wide = r.int(1, 2),
      floor = first + 8 * r.int(0, 2),
      op = [
        DIG,
        "box",
        [
          x,
          x + (along ? far : wide),
          y,
          y + (along ? wide : far),
          floor,
          floor + (r.chance(0.8) ? 6 : 14),
        ],
      ],
      after = g.after(planOf(g, op));

    if (!stands(after)) continue;
    g = after;
    ops.push(op);
  }

  return { land: land, ops: ops };
}

// whether all that is dug has a roof, and shares with what is beside it none of
// its edge or four steps at both ends
function stands(g) {
  return g.spans.list().every(function (key) {
    var x = key % 65536,
      y = (key - x) / 65536,
      at = g.columnAt(x, y).at;

    if (at.length < 3) return false;

    return [
      [-1, 0, [0, 2], [1, 3]],
      [1, 0, [1, 3], [0, 2]],
      [0, -1, [0, 1], [2, 3]],
      [0, 1, [2, 3], [0, 1]],
    ].every(function (s) {
      var next = g.columnAt(x + s[0], y + s[1]).at;

      for (var e = 0; e < at.length - 1; e += 2)
        for (var f = 0; f < next.length; f += 2) {
          var by = [0, 1].map(function (n) {
            return (
              Math.min(
                at[e + 1][s[2][n]],
                f + 1 < next.length ? next[f + 1][s[3][n]] : Infinity,
              ) - Math.max(at[e][s[2][n]], next[f][s[3][n]])
            );
          });

          if (Math.max(...by) > 0 && Math.min(...by) < 4) return false;
        }

      return true;
    });
  });
}

function planOf(g, op) {
  var v = op[2];

  return g.plan([
    [
      op[0],
      op[1] === "box"
        ? box(X + v[0], X + v[1], Y + v[2], Y + v[3], v[4], v[5])
        : ball(X + v[0], Y + v[1], v[2], v[3]),
    ],
  ]);
}

/**
 * A scene's two chunks. shape(ground, op): its ground pulled, by the rules of
 * whoever pulls it; none here.
 */
export function meshOf(scene, shape) {
  var g = new Ground(LANDS[scene.land]);

  scene.ops.forEach(function (op) {
    if (op[0] === "shape") shape(g, op);
    else g.apply(planOf(g, op));
  });

  return [0, 48].map((dx) => pieceOf(g, X + dx, Y, 48, 48));
}
