/**
 * Round 08, option C - "Tablelands" (Africa, Australia, the Siberian and
 * Deccan plateaus): almost no young ranges - the world's two greatest
 * belts kept, for its snowy tops - the land in broad plains at two levels,
 * plateaus standing behind escarpments, old worn uplands as low hills.
 */
import { makeEarth } from "./earth.mjs";
import { reshape, parts, PLAINS, WORN } from "./lib.mjs";
import { fbm, smoothstep } from "../../../src/terragen/lib.js";

var earth = makeEarth({
  O: { ...PLAINS, escarpFrom: -0.15, escarpBack: 1200 },
  post: (W) => {
    var B = parts(W, W.belt, 0.12),
      keep = new Set(
        [...B.parts]
          .sort((p, q) => q.sum - p.sum)
          .slice(0, 2)
          .map((p) => p.id),
      );

    //the scarps' line (gate 1: a ruler over 500+ tiles): how far inland
    //read off with embayments and spurs at 1,500 and 500 tiles, so the
    //plateau's edge wanders, notched, with outliers before it
    for (var i = 0; i < W.coast.length; i++) {
      var [x, y] = W.macro.at(i);

      if (W.coast[i] > 0)
        W.coast[i] = Math.max(
          1,
          W.coast[i] +
            600 * fbm(W.seed + 81, x / 1500, y / 1500, 3) +
            250 * fbm(W.seed + 83, x / 500, y / 500, 2),
        );
    }

    reshape(
      W,
      W.belt.map((v, i) => (keep.has(B.lab[i]) ? v : v * WORN)),
      {
        hills: (x, y) =>
          0.35 *
          smoothstep(-0.25, 0.3, fbm(W.seed + 21, x / 7000, y / 7000, 4)),
      },
    );
  },
});

export default {
  ...earth,
  name: "C - tablelands",
  replicates: "shields and plateaus: Africa, Australia, the Deccan",
};
export var probe = earth.probe;
