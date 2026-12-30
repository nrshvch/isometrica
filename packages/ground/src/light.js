/**
 * How much daylight comes into what is dug: the open air has it all, a tunnel
 * less by every tile further in, and never none. Air goes on from tile to tile
 * where two stretches of it share enough of the edge between them.
 */

// what a tile further in has of the last one's, the least there is, and how
// many tiles in the open air is looked for
var FADES = 0.8,
  LEAST = 0.35,
  DEEP = 6,
  // the least height of air shared, at both ends of the edge, steps
  HEAD = 4,
  // the sides -x, -y, +x, +y: the way there, our corners and theirs
  SIDES = [
    [-1, 0, [0, 2], [1, 3]],
    [0, -1, [0, 1], [2, 3]],
    [1, 0, [1, 3], [0, 2]],
    [0, 1, [2, 3], [0, 1]],
  ];

/**
 * @param {Object} ground store.js Ground, as it is while this is asked
 * @returns {function(number, number, number): number} the daylight, 0..1, in
 *          the nth stretch of air from below on tile x, y (mesh.js day)
 */
export function daylight(ground) {
  var had = new Map(),
    columns = new Map();

  function column(x, y) {
    var key = y * 65536 + x,
      c = columns.get(key);

    if (c === undefined) columns.set(key, (c = ground.columnAt(x, y).at));

    return c;
  }

  function name(x, y, n) {
    return (y * 65536 + x) * 256 + n;
  }

  return function (x, y, n) {
    // (off the world's edge)
    if (x < 0 || y < 0 || x > 0xffff || y > 0xffff) return 1;
    if (n * 2 === column(x, y).length - 1) return 1;

    var key = name(x, y, n),
      out = had.get(key);

    if (out !== undefined) return out;
    out = LEAST;

    var seen = new Set([key]),
      now = [[x, y, n]];

    for (var far = 1; far <= DEEP && now.length > 0 && out === LEAST; far++) {
      var next = [];

      now.forEach(function (o) {
        SIDES.forEach(function (s) {
          var tx = o[0] + s[0],
            ty = o[1] + s[1];

          if (tx < 0 || ty < 0 || tx > 0xffff || ty > 0xffff) return;

          var mine = column(o[0], o[1]),
            at = column(tx, ty);

          for (var i = 0; i < at.length; i += 2) {
            if (!shared(mine, o[2] * 2, s[2], at, i, s[3])) continue;
            if (i === at.length - 1)
              out = Math.max(out, Math.pow(FADES, far - 1));
            else if (!seen.has(name(tx, ty, i / 2))) {
              seen.add(name(tx, ty, i / 2));
              next.push([tx, ty, i / 2]);
            }
          }
        });
      });
      now = next;
    }
    had.set(key, out);

    return out;
  };
}

// whether air over surface a of one and over surface b of the next meet
function shared(one, a, ours, next, b, theirs) {
  return [0, 1].every(function (e) {
    var lo = Math.max(one[a][ours[e]], next[b][theirs[e]]),
      hi = Math.min(
        a + 1 < one.length ? one[a + 1][ours[e]] : Infinity,
        b + 1 < next.length ? next[b + 1][theirs[e]] : Infinity,
      );

    return hi - lo >= HEAD;
  });
}
