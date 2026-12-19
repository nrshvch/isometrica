/** Round 08 - a bench: BELT, HILLK, FOOT, DOWNS, KNOBS, RILLS, BENCH from env. */
import { makeEarth } from "./earth.mjs";
import { reshape } from "./lib.mjs";

var env = (k, d) =>
    globalThis.process.env[k] ? +globalThis.process.env[k] : d,
  earth = makeEarth({
    O: {
      downs: env("DOWNS", 20),
      knobs: env("KNOBS", 5),
      rills: env("RILLS", 3.5),
      benches: env("BENCH", 3),
    },
    post: (W) =>
      reshape(
        W,
        W.belt.map((v) => v * env("BELT", 1)),
        {
          hillK: env("HILLK", 1),
          foot: env("FOOT", 2.5),
        },
      ),
  });

export default { ...earth, name: "x" };
export var probe = earth.probe;
