/**
 * Round 08, option B - "One range and uplands" (Eurasia: the Himalaya or
 * the Alps, the Urals, the Central Russian and Volga uplands between the
 * plains): each continent keeps its one greatest young belt whole,
 * wherever it runs - inland or by a coast - its other belts worn to low
 * old ridges; hill country in coherent upland regions, plains between.
 */
import { makeEarth } from "./earth.mjs";
import { reshape, parts, PLAINS, WORN } from "./lib.mjs";
import { fbm, smoothstep } from "../../../src/terragen/lib.js";

var earth = makeEarth({
  O: PLAINS,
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
      W.belt.map((v, i) => (keep.has(B.lab[i]) ? v : v * WORN)),
      {
        //upland regions (gate 1): hill country in coherent patches of a few
        //thousand tiles (~a quarter of the land), plains between
        hills: (x, y) =>
          0.1 *
            smoothstep(-0.25, 0.3, fbm(W.seed + 21, x / 7000, y / 7000, 4)) +
          0.75 * smoothstep(0.15, 0.4, fbm(W.seed + 25, x / 6000, y / 6000, 3)),
      },
    );
  },
});

export default {
  ...earth,
  name: "B - one range and uplands",
  replicates:
    "Eurasia: one collision belt a continent, the Urals, the Russian uplands",
};
export var probe = earth.probe;
