// view3d/roads: a road tile level across its width, joined as 2D joined it,
// its neighbours' asphalt, kerbs and pavements meeting at the edge (go3d
// step 09c).
import { describe, expect, it } from "vitest";
import { writer, finish } from "shared/mesh";
import { road, profile, pieceOf } from "./roads";

var KINDS = ["plain", "paved", "gravel", "cobble", "cobble-paved"],
  // a ramp's surface by its number (core/surface RAMP_TOPS), a step up
  RAMPS = {
    1: [1, 1, 0, 0],
    2: [1, 0, 1, 0],
    3: [0, 0, 1, 1],
    4: [0, 1, 0, 1],
  },
  FLAT = [0, 0, 0, 0],
  STEP = 0.25;

function none() {
  return null;
}

// the roads at a tile's sides: s a string of a surface or "-" each
function around(list) {
  return function (side) {
    return list[side] ? { surface: list[side], kind: "paved" } : null;
  };
}

describe("a road's piece (2D's Road.profile)", function () {
  it("joins only where it meets level along the edge", function () {
    // a road a step up at -x, one level at +x, a ramp's side at -y, a
    // ramp's foot at +y
    var p = profile(
      FLAT,
      around([[1, 1, 1, 1], RAMPS[2], FLAT, RAMPS[3]]),
      "plain",
      -1,
    );

    expect(p.name).toBe("gen/roads/plain/0011");
  });

  it("a ramp runs straight up its slope, whatever is beside it", function () {
    [1, 2, 3, 4].forEach(function (n) {
      expect(
        profile(RAMPS[n], around([FLAT, FLAT, FLAT, FLAT]), "paved", -1).name,
      ).toBe("gen/roads/paved/ramp" + n);
    });
  });

  it("a one-way straight has its arrow, a bend and a junction none", function () {
    expect(
      profile(FLAT, around([FLAT, null, FLAT, null]), "plain", 2).name,
    ).toBe("gen/roads/plain/oneway2/1010");
    expect(
      profile(FLAT, around([FLAT, FLAT, null, null]), "plain", 2).name,
    ).toBe("gen/roads/plain/1100");
    expect(profile(RAMPS[4], none, "plain", 2).name).toBe(
      "gen/roads/plain/oneway/ramp4",
    );
  });
});

// the tile's mesh: [[x, y, z, r, g, b] x 3] a triangle
function meshed(name, surface, open) {
  var w = writer(256, 512);

  road(w, 0, surface, surface, 0, 0, { name: name, open: open || 0 });

  var g = finish(w),
    out = [];

  for (var i = 0; i < g.indices.length; i += 3)
    out.push(
      [0, 1, 2].map(function (k) {
        var v = g.indices[i + k] * 3;

        return [
          g.positions[v],
          g.positions[v + 1],
          g.positions[v + 2],
          g.colors[v],
          g.colors[v + 1],
          g.colors[v + 2],
        ];
      }),
    );
  return out;
}

describe("a road tile's cross-section (step 09c)", function () {
  KINDS.forEach(function (kind) {
    [1, 2, 3, 4].forEach(function (n) {
      it(
        kind + " ramp " + n + ": level across its width, a step up along it",
        function () {
          var alongY = n === 1 || n === 3,
            // the surface's height by how far along the ramp, per layer
            // (colour and how high it stands over the road)
            seen = new Map(),
            lows = [],
            highs = [];

          meshed("gen/roads/" + kind + "/ramp" + n, RAMPS[n]).forEach(
            function (t) {
              // the tops: triangles not standing on edge
              var flat = t.every(function (p) {
                return Math.abs(p[1] - t[0][1]) < STEP + 0.1;
              });

              if (!flat) return;
              t.forEach(function (p) {
                var along = alongY ? p[2] : p[0],
                  across = alongY ? p[0] : p[2],
                  // the surface under this point: a step along the tile
                  under = (n === 1 || n === 2 ? 1 - along : along) * STEP,
                  over = Math.round((p[1] - under) * 1e4) / 1e4,
                  key = p.slice(3).join() + "/" + Math.round(along * 1e4);

                // every point of a layer at one place along the road is at one
                // height, wherever it is across it
                if (!seen.has(key)) seen.set(key, new Set());
                seen.get(key).add(over);
                expect(over).toBeGreaterThanOrEqual(0);
                expect(over).toBeLessThan(0.06);
                if (along < 1e-6) lows.push(p[1]);
                if (along > 1 - 1e-6) highs.push(p[1]);
                expect(across).toBeGreaterThanOrEqual(0);
              });
            },
          );
          expect(seen.size).toBeGreaterThan(0);
          // the road's ends a step apart
          expect(Math.abs(Math.min(...highs) - Math.min(...lows))).toBeCloseTo(
            STEP,
            5,
          );
        },
      );
    });
  });

  it("a flat piece is flat: every top at the road's height or a kerb over it", function () {
    meshed("gen/roads/paved/1010", [2, 2, 2, 2]).forEach(function (t) {
      t.forEach(function (p) {
        expect(p[1]).toBeGreaterThanOrEqual(2 * STEP);
        expect(p[1]).toBeLessThan(2 * STEP + 0.06);
      });
    });
  });
});

// what a piece shows along one side of its tile: [from, to, up, colour]
// runs across the edge, sorted and joined
function edgeOf(name, side) {
  var tops = pieceOf(name).tops,
    runs = [];

  for (var i = 0; i < tops.length; i += 9) {
    var u0 = tops[i],
      v0 = tops[i + 1],
      u1 = tops[i + 2],
      v1 = tops[i + 3],
      on =
        side === 0
          ? u0 === 0
          : side === 1
            ? v0 === 0
            : side === 2
              ? u1 === 1
              : v1 === 1;

    if (!on) continue;
    runs.push([
      side % 2 === 0 ? v0 : u0,
      side % 2 === 0 ? v1 : u1,
      tops[i + 4],
      tops[i + 5] + "," + tops[i + 6] + "," + tops[i + 7],
    ]);
  }
  runs.sort(function (a, b) {
    return a[0] - b[0];
  });

  var joined = [];

  runs.forEach(function (r) {
    var last = joined[joined.length - 1];

    if (last && last[1] === r[0] && last[2] === r[2] && last[3] === r[3])
      last[1] = r[1];
    else joined.push(r.slice());
  });
  return joined;
}

// where a piece's tops' corners lie along a side of the tile (0 -x, 1 -y,
// 2 +x, 3 +y), in units, sorted
function splitsOf(name, side) {
  var t = pieceOf(name).tops,
    at = side < 2 ? 0 : 1,
    out = new Set();

  for (var i = 0; i < t.length; i += 9) {
    var across = side % 2 === 0 ? [t[i], t[i + 2]] : [t[i + 1], t[i + 3]],
      along = side % 2 === 0 ? [t[i + 1], t[i + 3]] : [t[i], t[i + 2]];

    if (across[0] !== at && across[1] !== at) continue;
    out.add(along[0] * 32);
    out.add(along[1] * 32);
  }
  return Array.from(out).sort(function (a, b) {
    return a - b;
  });
}

describe("road tiles meet (step 09c)", function () {
  // every flat piece by its joins: straight, bend, T, cross, dead end
  var JOINS = [];

  for (var m = 1; m < 16; m++)
    JOINS.push([(m >> 3) & 1, (m >> 2) & 1, (m >> 1) & 1, m & 1].join(""));

  KINDS.forEach(function (kind) {
    it(
      kind + ": asphalt, kerbs and pavements go on across every joined edge",
      function () {
        var pairs = 0;

        for (var side = 0; side < 2; side++)
          JOINS.forEach(function (a) {
            if (a[side + 2] !== "1") return;
            // a's +x (or +y) side against b's -x (or -y), flat pieces and the
            // ramp that runs that way
            var others = JOINS.filter(function (b) {
              return b[side] === "1";
            })
              .map(function (b) {
                return "gen/roads/" + kind + "/" + b;
              })
              .concat([
                "gen/roads/" + kind + "/ramp" + (side === 0 ? 2 : 1),
                "gen/roads/" + kind + "/ramp" + (side === 0 ? 4 : 3),
              ]);

            others.forEach(function (b) {
              expect(edgeOf(b, side), a + " | " + b).toEqual(
                edgeOf("gen/roads/" + kind + "/" + a, side + 2),
              );
              // and split the edge at the same points: no T-junctions
              expect(splitsOf(b, side), a + " | " + b).toEqual(
                splitsOf("gen/roads/" + kind + "/" + a, side + 2),
              );
              pairs++;
            });
          });
        expect(pairs).toBeGreaterThan(100);
      },
    );
  });

  it("a pavement's end at the tile's edge is closed only where no street goes on", function () {
    function walls(open) {
      return meshed("gen/roads/paved/1010", FLAT, open).filter(function (t) {
        // standing on edge at x = 0 or x = 1
        return t.every(function (p) {
          return p[0] === t[0][0] && (p[0] === 0 || p[0] === 1);
        });
      }).length;
    }
    expect(walls(0)).toBe(0);
    expect(walls(1)).toBeGreaterThan(0);
    expect(walls(1 | 4)).toBe(walls(1) * 2);
  });

  it("a road on concrete has its top and its walls down to the ground", function () {
    var w = writer(256, 512);

    // level at 1 over ground falling to 0 at +y
    road(w, 0, [1, 1, 0, 0], [1, 1, 1, 1], 0, 0, {
      name: "gen/roads/plain/1010",
      open: 0,
    });

    var g = finish(w),
      low = Infinity;

    for (var i = 1; i < g.positions.length; i += 3)
      low = Math.min(low, g.positions[i]);
    expect(low).toBe(0);
    // more than the same road on the ground: the slab and three walls
    var w2 = writer(256, 512);

    road(w2, 0, [1, 1, 1, 1], [1, 1, 1, 1], 0, 0, {
      name: "gen/roads/plain/1010",
      open: 0,
    });
    expect(g.triangles - finish(w2).triangles).toBe(2 + 3 * 2);
  });

  it("no concrete wall between two raised roads, one where the road ends", function () {
    var level = [1, 1, 1, 1];

    // a road at +x as high, one at -y lower, none at -x and +y
    var p = profile(level, around([null, FLAT, level, null]), "plain", -1);

    expect(p.flush).toBe(1 << 2);
    // a ramp coming up to the edge is as high along it
    expect(
      profile(level, around([RAMPS[4], null, null, null]), "plain", -1).flush,
    ).toBe(1);
    expect(
      profile(level, around([RAMPS[2], null, null, null]), "plain", -1).flush,
    ).toBe(0);

    function count(flush) {
      var w = writer(256, 512);

      road(w, 0, FLAT, level, 0, 0, {
        name: "gen/roads/plain/1010",
        open: 0,
        flush: flush,
      });
      return finish(w).triangles;
    }
    // a wall is two triangles
    expect(count(0) - count(1 | 4)).toBe(4);
    expect(count(0) - count(15)).toBe(8);
  });
});
