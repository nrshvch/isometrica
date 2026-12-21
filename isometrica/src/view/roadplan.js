/**
 * How a run of road the player dragged is laid (2D's client/road Road.plan,
 * for any view's tools): every tile's surface (core/surface) chosen at once
 * so the run joins up the most - with itself and the roads there - and
 * takes the least concrete. A run across a slope is levelled along it, one
 * up the slope ramps up it, one onto a levelled road climbs up to it.
 * See the buildings skill (going-up.md, Surfaces).
 */
import Surface from "../core/surface";
import Terrain from "../core/terrain";

//from a tile to the next one at each side, -x, -y, +x, +y
var STEP = [-1, -Terrain.dy, 1, Terrain.dy];

var RAMP_TOPS = Surface.RAMP_TOPS;

//what laying a road with surface on tile takes: a corner's worth of concrete
//for each corner over the ground, and more for a ramp put up on concrete -
//a road follows the ground where it can
function cost(terrain, tile, surface) {
  var g = Surface.ground(terrain, tile),
    drops = 0;

  surface.forEach(function (h, k) {
    drops += h - g[k];
  });

  return drops + (drops > 0 && Surface.shapeOf(surface) > 0 ? 3 : 0);
}

/**
 * Every surface a new road on tile can have (Surface.fits) that stands on
 * the ground somewhere - flat at the top of the ground, or a ramp a step up,
 * on the ground as it is or on concrete - cheapest first.
 */
export function surfaces(terrain, tile) {
  var g = Surface.ground(terrain, tile),
    high = Math.max.apply(null, g),
    out = [];

  function add(surface) {
    if (
      Surface.fits(terrain, tile, surface) &&
      surface.some(function (h, k) {
        return h === g[k];
      })
    )
      out.push(surface);
  }

  add([high, high, high, high]);

  [high - 1, high].forEach(function (low) {
    for (var r = 1; r <= 4; r++)
      add(
        RAMP_TOPS[r].map(function (up) {
          return low + up;
        }),
      );
  });

  return out.sort(function (a, b) {
    return cost(terrain, tile, a) - cost(terrain, tile, b);
  });
}

/**
 * The surface of the road on tile as the world has it, or null with none:
 * its own, or the one it has on its own (Surface.natural).
 *
 * @param core {Object} the world (core/logic): its buildings and terrain
 */
export function surfaceAt(core, tile) {
  var b = core.buildingService.get(tile);

  if (b === null || b.data.classCode !== 1) return null;

  return Array.isArray(b.surface)
    ? b.surface
    : Surface.natural(core.terrain, tile);
}

/**
 * The surfaces of the roads going down on tiles, all of them at once (see
 * above). Worked out the same every time for the same run.
 *
 * @param terrain {Terrain}
 * @param before {function(number): number[]|null} the surface of the road
 *        there now, by tile (surfaceAt), which stays as it is
 * @param tiles {number[]} where roads would go down
 * @param [run] {number[]} every tile the player dragged over, the roads there
 *        included - joining those counts double
 * @returns {Object<number, number[]>} the surface of each new one, by tile
 */
export function plan(terrain, before, tiles, run) {
  var going = [],
    labels = Object.create(null),
    costs = Object.create(null),
    dragged = Object.create(null);

  (run || tiles).forEach(function (tile) {
    dragged[tile] = true;
  });

  tiles.forEach(function (tile) {
    if (before(tile) !== null || labels[tile] !== undefined) return;

    var options = surfaces(terrain, tile);

    if (options.length === 0) return;

    going.push(tile);
    labels[tile] = options;
    costs[tile] = options.map(function (surface) {
      return cost(terrain, tile, surface);
    });
  });

  //what a road joined up is worth, against a corner's worth of concrete -
  //twice that for one joined to a road the player dragged over
  var JOIN = 10;

  //how good surface option i is on tile, with the run laid as assigned
  function local(tile, i, assigned) {
    var surface = labels[tile][i],
      score = -costs[tile][i];

    for (var side = 0; side < 4; side++) {
      var next = tile + STEP[side],
        theirs =
          labels[next] !== undefined
            ? labels[next][assigned[next]]
            : before(next);

      if (Surface.meets(surface, side, theirs))
        score +=
          labels[next] === undefined && dragged[next] === true
            ? 2 * JOIN
            : JOIN;
    }

    return score;
  }

  function total(assigned) {
    var sum = 0;

    going.forEach(function (tile) {
      sum += local(tile, assigned[tile], assigned);
    });

    return sum;
  }

  //how good the run is about tiles: their own scores and those of the new
  //ones next to them, which their joins count with too
  function around(some, assigned) {
    var seen = Object.create(null),
      sum = 0;

    some.forEach(function (tile) {
      [tile]
        .concat(
          STEP.map(function (step) {
            return tile + step;
          }),
        )
        .forEach(function (t) {
          if (labels[t] === undefined || seen[t] === true) return;

          seen[t] = true;
          sum += local(t, assigned[t], assigned);
        });
    });

    return sum;
  }

  //from a first guess, the run is bettered a tile at a time, and two next to
  //each other at a time - a road that climbs onto a levelled one takes both
  //changing together - until nothing betters it
  function settle(assigned) {
    for (var pass = 0; pass < 50; pass++) {
      var changed = false;

      going.forEach(function (tile) {
        var was = assigned[tile],
          best = was,
          bestScore = around([tile], assigned);

        for (var i = 0; i < labels[tile].length; i++) {
          assigned[tile] = i;

          var score = around([tile], assigned);

          if (score > bestScore) {
            best = i;
            bestScore = score;
          }
        }

        assigned[tile] = best;
        if (best !== was) changed = true;
      });

      going.forEach(function (tile) {
        [2, 3].forEach(function (side) {
          var next = tile + STEP[side];

          if (labels[next] === undefined) return;

          var wasT = assigned[tile],
            wasN = assigned[next],
            best = [wasT, wasN],
            bestScore = around([tile, next], assigned);

          for (var i = 0; i < labels[tile].length; i++)
            for (var j = 0; j < labels[next].length; j++) {
              assigned[tile] = i;
              assigned[next] = j;

              var score = around([tile, next], assigned);

              if (score > bestScore) {
                best = [i, j];
                bestScore = score;
              }
            }

          assigned[tile] = best[0];
          assigned[next] = best[1];
          if (best[0] !== wasT || best[1] !== wasN) changed = true;
        });
      });

      if (!changed) break;
    }

    return assigned;
  }

  //first guesses: the cheapest of each; each the one that would join best
  //if the ones round it went along; and the whole run level at each height
  //it could be levelled at
  var guesses = [],
    heights = [];

  guesses.push(
    going.reduce(function (a, tile) {
      a[tile] = 0;
      return a;
    }, Object.create(null)),
  );

  guesses.push(
    going.reduce(function (a, tile) {
      var best = 0,
        bestScore = -Infinity;

      labels[tile].forEach(function (surface, i) {
        var score = -costs[tile][i];

        for (var side = 0; side < 4; side++) {
          var next = tile + STEP[side];

          if (labels[next] !== undefined) {
            if (
              labels[next].some(function (theirs) {
                return Surface.meets(surface, side, theirs);
              })
            )
              score += JOIN;
          } else if (Surface.meets(surface, side, before(next))) score += JOIN;
        }

        if (score > bestScore) {
          best = i;
          bestScore = score;
        }
      });

      a[tile] = best;
      return a;
    }, Object.create(null)),
  );

  going.forEach(function (tile) {
    labels[tile].forEach(function (surface) {
      if (Surface.shapeOf(surface) === 0 && heights.indexOf(surface[0]) === -1)
        heights.push(surface[0]);
    });
  });

  heights.sort(function (a, b) {
    return a - b;
  });

  heights.forEach(function (h) {
    guesses.push(
      going.reduce(function (a, tile) {
        var i = labels[tile].findIndex(function (surface) {
          return Surface.shapeOf(surface) === 0 && surface[0] === h;
        });

        a[tile] = i === -1 ? 0 : i;
        return a;
      }, Object.create(null)),
    );
  });

  var best = null,
    bestScore = -Infinity;

  guesses.forEach(function (guess) {
    var assigned = settle(guess),
      score = total(assigned);

    if (score > bestScore) {
      best = assigned;
      bestScore = score;
    }
  });

  var out = Object.create(null);

  going.forEach(function (tile) {
    out[tile] = labels[tile][best[tile]];
  });

  return out;
}
