/**
 * Round 04 - round 02's fire A, its crackle as it was, its flames three
 * ways (OPTIONS.md). Dry and close. fire.mjs makes them; fitted.json is
 * round 02's numbers.
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { burn, FIREPLACE } from "./fire.mjs";

var HERE = path.dirname(fileURLToPath(import.meta.url)),
  FITTED = {
    ...FIREPLACE,
    ...JSON.parse(fs.readFileSync(path.join(HERE, "fitted.json"))),
  };

export default {
  name: "fire",
  kind: "loop",
  dry: true,
  secs: 24,
  rms: 0.12,
  options: {
    A: {
      about: "round 02's A, its flames at half (-6 dB), as asked",
      make: (rnd, secs, rate) =>
        burn(rnd, rate, secs, { ...FITTED, flameLevel: 0.5 }),
    },
    B: {
      about:
        "the flames a quarter as loud and flapping, not blowing: Farnell's lapping; the hiss halved",
      make: (rnd, secs, rate) =>
        burn(rnd, rate, secs, {
          ...FITTED,
          flame: "lap",
          flameLevel: 0.25,
          hiss: FITTED.hiss * 0.5,
        }),
    },
    C: {
      about:
        "no flame bed: only soft low puffs as the wood's gas catches, and no hiss - the crackle and sizzle alone between",
      make: (rnd, secs, rate) =>
        burn(rnd, rate, secs, {
          ...FITTED,
          flame: "puffs",
          flameLevel: 0.25,
          hiss: 0,
        }),
    },
  },
};
