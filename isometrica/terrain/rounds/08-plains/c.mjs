/**
 * Round 08, option C - "Tablelands" (Africa, Australia, the Siberian and
 * Deccan plateaus): almost no young ranges - the world's two greatest
 * belts kept, for its snowy tops - the land in broad plains at two levels,
 * plateaus standing behind escarpments, old worn uplands as low hills.
 */
import { makeEarth } from "./earth.mjs";
import { reshape, parts, PLAINS } from "./lib.mjs";
import { fbm, smoothstep } from "../../../src/terragen/lib.js";

var earth = makeEarth({
  O: { ...PLAINS, escarpFrom: -0.15, escarpBack: 1200, riverFlow: 8 },
  post: (W) => {
    var B = parts(W, W.belt, 0.12),
      keep = new Set(
        [...B.parts]
          .sort((p, q) => q.sum - p.sum)
          .slice(0, 2)
          .map((p) => p.id),
      );

    reshape(
      W,
      W.belt.map((v, i) => (keep.has(B.lab[i]) ? v : v * 0.15)),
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
