/**
 * Round 06 - the crackle alone (V4), three ways (OPTIONS.md). Dry and
 * close. fire.mjs makes them; fitted.json is round 02's numbers.
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { burn, FIREPLACE } from "./fire.mjs";

var HERE = path.dirname(fileURLToPath(import.meta.url)),
  FITTED = {
    ...FIREPLACE,
    ...JSON.parse(fs.readFileSync(path.join(HERE, "fitted.json"))),
  },
  ALONE = { ...FITTED, flame: "puffs", flameLevel: 0, hiss: 0 };

export default {
  name: "fire",
  kind: "loop",
  dry: true,
  secs: 24,
  rms: 0.12,
  options: {
    A: {
      about:
        "the crackle alone: crackles, their runs, the sizzle under them - nothing else",
      make: (rnd, secs, rate) => burn(rnd, rate, secs, ALONE),
    },
    B: {
      about:
        "round 04's C with its puffs lifted out of the bass (300-1500 Hz) and quieter: a breath of flame as a big crack flares",
      make: (rnd, secs, rate) =>
        burn(rnd, rate, secs, {
          ...ALONE,
          flameLevel: 0.1,
          puffHz: [700, 1500],
          puffLow: 300,
        }),
    },
    C: {
      about:
        "the crackle alone, its heat flaring and calming over some seconds - twice as busy, then half",
      make: (rnd, secs, rate) =>
        burn(rnd, rate, secs, { ...ALONE, heat: 1, heatSecs: 12 }),
    },
  },
};
