/**
 * Round 08, option A - "Mountain rims" (the Americas' Cordillera, the
 * Andes): young ranges only where a continent meets the ocean - the belts
 * within ~2,500 tiles of the coast kept, those deep inland worn to low old
 * ranges (Urals, Appalachians: foothills, no massif); hill country near
 * the coasts and the ranges, the interiors plains.
 */
import { makeEarth } from "./earth.mjs";
import { reshape, PLAINS } from "./lib.mjs";
import { fbm, smoothstep } from "../../../src/terragen/lib.js";

var earth = makeEarth({
  O: { ...PLAINS, riverFlow: 5 },
  post: (W) => {
    var rim = (i) => 1 - smoothstep(1500, 3500, W.coast[i]);

    reshape(
      W,
      W.belt.map((v, i) => v * (0.15 + 0.85 * rim(i))),
      {
        hills: (x, y, i) =>
          smoothstep(-0.25, 0.3, fbm(W.seed + 21, x / 7000, y / 7000, 4)) *
          (0.15 + 0.45 * (1 - smoothstep(1500, 5000, W.coast[i]))),
      },
    );
  },
});

export default {
  ...earth,
  name: "A - mountain rims",
  replicates: "active margins: the Cordillera, the Andes",
};
export var probe = earth.probe;
