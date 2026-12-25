/**
 * Where a tool is in what was dug: under a hill there is a tunnel's floor
 * and the hill's own top, and a tile alone does not say which. The height
 * the pointer met the ground at (pick) does, and from there the ground is
 * followed tile by tile (follow): the tools, their marks and the core's
 * tests then find it as those tiles' own (core/terrain aim).
 * See isometrica/docs/view.md (The ground in three axes).
 */
import Terrain from "../core/terrain";

//how far round what is picked the ground is followed, for its handles
var ROUND = 3,
  // how much the ground may rise from a tile to the next to go on, steps
  RISE = 6,
  STEPS = [-1, 1, -Terrain.dy, Terrain.dy];

/**
 * The ground dug under tiles and round them, followed from tile `start`,
 * `height` steps up: a Map of tile to its corners for Terrain#aim - only
 * where it is not the map's own - each level, at most a step from the next
 * where its bed can make it so. What is rock stands at the height it was
 * come to from, and is in `rock`.
 */
export function follow(terrain, tiles, start, height) {
  var aims = new Map(),
    rock = new Set(),
    levels = new Map(),
    queue = [start],
    x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity;

  if (terrain.dug.strokes.length === 0) return { aims: aims, rock: rock };
  tiles.concat([start]).forEach(function (t) {
    var x = Terrain.extractX(t),
      y = Terrain.extractY(t);

    x0 = Math.min(x0, x - ROUND);
    y0 = Math.min(y0, y - ROUND);
    x1 = Math.max(x1, x + ROUND);
    y1 = Math.max(y1, y + ROUND);
  });
  if (terrain.dug.near(x0, y0, x1 + 1, y1 + 1).length === 0)
    return { aims: aims, rock: rock };

  function settle(tile, from) {
    var level = terrain.levelAt(tile, from, RISE);

    if (level !== null && isNaN(level)) {
      rock.add(tile);
      level = Math.round(from);
    }
    if (level === null) {
      var c = terrain.mapCorners(tile);

      levels.set(tile, (c[0] + c[1] + c[2] + c[3]) / 4);
      return;
    }
    // a road goes down a tunnel a step a tile: the bed takes up the rest
    if (Math.abs(level - from) <= Terrain.BED_REACH - 2 && levels.size > 0)
      level = Math.round(Math.max(from - 1, Math.min(from + 1, level)));
    levels.set(tile, level);
    aims.set(tile, [level, level, level, level]);
  }

  settle(start, height);
  // the open ground first, rock from what is beside it last
  for (var pass = 0; pass < 2; pass++) {
    if (pass === 1) queue = Array.from(levels.keys());
    for (var i = 0; i < queue.length; i++) {
      if (pass === 0 && rock.has(queue[i])) continue;
      for (var k = 0; k < 4; k++) {
        var next = queue[i] + STEPS[k],
          x = Terrain.extractX(next),
          y = Terrain.extractY(next),
          from = levels.get(queue[i]);

        if (x < x0 || y < y0 || x > x1 || y > y1 || levels.has(next)) continue;
        if (pass === 0) {
          var l = terrain.levelAt(next, from, RISE);

          if (l !== null && isNaN(l)) continue;
        }
        settle(next, from);
        queue.push(next);
      }
    }
  }

  return { aims: aims, rock: rock };
}
