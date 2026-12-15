/**
 * Round 08, option B - "Open plains" (the East European plain, the Kazakh
 * steppe, the Urals): each continent keeps its one greatest young belt
 * whole - a Himalaya or an Alps, wherever it runs - its other belts worn
 * to low old ranges (foothills, no massif); upland patches here and there;
 * the lowlands open and nearly flat (downs 2, knobs 1).
 */
import { makeEarth } from "./earth.mjs";
import { reshape, parts, PLAINS } from "./lib.mjs";
import { fbm, smoothstep } from "../../../src/terragen/lib.js";

var earth = makeEarth({
  O: { ...PLAINS, downs: 2, knobs: 1, riverFlow: 3 },
  post: (W) => {
    var B = parts(W, W.belt, 0.12),
      //continents split at their low necks (land over 4 steps)
      land = parts(W, W.h, 4),
      best = new Map();

    //per landmass, the belt part with the most mountain in it
    for (var i = 0; i < W.belt.length; i++) {
      var b = B.lab[i],
        l = land.lab[i];

      if (b < 0 || l < 0) continue;

      var cur = best.get(l);

      if (cur === undefined || B.parts[b].sum > B.parts[cur].sum)
        best.set(l, b);
    }

    var keep = new Set(best.values());

    reshape(
      W,
      W.belt.map((v, i) => (keep.has(B.lab[i]) ? v : v * 0.15)),
      {
        //uplands in patches (~a fifth of the land), lower elsewhere
        hills: (x, y) =>
          0.15 *
            smoothstep(-0.25, 0.3, fbm(W.seed + 21, x / 7000, y / 7000, 4)) +
          0.5 * smoothstep(0.2, 0.45, fbm(W.seed + 25, x / 4000, y / 4000, 3)),
      },
    );
  },
});

export default {
  ...earth,
  name: "B - open plains",
  replicates:
    "the East European plain and the Urals; one collision belt a continent",
};
export var probe = earth.probe;
