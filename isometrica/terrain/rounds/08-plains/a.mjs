/**
 * Round 08, option A - "Mountain rims" (the Americas: the Andes, the
 * Rockies; gate 2: rebuilt, as the game's own belts already lay near the
 * coasts and A read as B): each continent gets one young cordillera along
 * one side of its coast - 300-2,000 tiles inland, the side its own - and
 * every other belt worn to low old ridges; hill country only near the
 * coasts, the interiors plains.
 */
import { makeEarth } from "./earth.mjs";
import { reshape, parts, PLAINS, WORN } from "./lib.mjs";
import { fbm, smoothstep } from "../../../src/terragen/lib.js";

var earth = makeEarth({
  O: PLAINS,
  post: (W) => {
    var n = W.macro.n,
      N = n * n,
      land = parts(W, W.h, 4),
      lab = Int32Array.from(land.lab),
      q = [],
      i;

    //the low coastal land joins the continent it touches (multi-source
    //fill over land from the cores over 4 steps)
    for (i = 0; i < N; i++) if (lab[i] >= 0) q.push(i);
    for (var k = 0; k < q.length; k++) {
      var c = q[k],
        cx = c % n;

      for (var nb of [c - 1, c + 1, c - n, c + n]) {
        if (nb < 0 || nb >= N || Math.abs((nb % n) - cx) > 1) continue;
        if (W.h[nb] > 0 && lab[nb] < 0) {
          lab[nb] = lab[c];
          q.push(nb);
        }
      }
    }

    //each continent's middle and the side its cordillera faces
    var L = land.parts.length,
      sx = new Float64Array(L),
      sy = new Float64Array(L),
      sn = new Float64Array(L);

    for (i = 0; i < N; i++)
      if (lab[i] >= 0) {
        var [x, y] = W.macro.at(i);

        sx[lab[i]] += x;
        sy[lab[i]] += y;
        sn[lab[i]]++;
      }

    var belt = new Float32Array(N);

    for (i = 0; i < N; i++) {
      belt[i] = W.belt[i] * WORN;

      var l = lab[i];

      if (l < 0 || sn[l] < 300) continue;

      var [px, py] = W.macro.at(i),
        dx = px - sx[l] / sn[l],
        dy = py - sy[l] / sn[l],
        dl = Math.hypot(dx, dy) || 1,
        a = W.seed * 1.7 + l * 2.39996,
        facing = (dx * Math.cos(a) + dy * Math.sin(a)) / dl,
        side =
          smoothstep(0.3, 0.7, facing) *
          (0.65 + 0.35 * fbm(W.seed + 85, px / 3000, py / 3000, 2)),
        d = W.coast[i] + 250 * fbm(W.seed + 87, px / 1200, py / 1200, 2),
        ridge = smoothstep(200, 700, d) * (1 - smoothstep(1200, 2300, d));

      belt[i] = Math.max(belt[i], 0.9 * side * ridge);
    }

    reshape(W, belt, {
      hills: (x, y, i) =>
        smoothstep(-0.25, 0.3, fbm(W.seed + 21, x / 7000, y / 7000, 4)) *
        (0.1 + 0.4 * (1 - smoothstep(1500, 4500, W.coast[i]))),
    });
  },
});

export default {
  ...earth,
  name: "A - mountain rims",
  replicates: "active margins: the Andes, the Rockies",
};
export var probe = earth.probe;
