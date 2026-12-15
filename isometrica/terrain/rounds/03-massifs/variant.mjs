/* global process */
// option A with massif options from env MASSIF (JSON): a bench for tuning
// a.mjs with massif options from env MASSIF (JSON)
import { makeWorld, heightOf } from "../02-cliffs/world.mjs";
import { massif, DEFAULTS } from "./massif.mjs";
import { smoothstep } from "../01-world-shape/lib.mjs";
var X = JSON.parse(process.env.MASSIF || "{}"),
  D = { ...DEFAULTS, ...X, gully: { ...DEFAULTS.gully, ...(X.gully || {}) } };
var W = makeWorld({
    apart: true,
    even: true,
    continents: 5,
    land: +(globalThis.process?.env.LAND ?? 0.24),
    grow: +(globalThis.process?.env.GROW ?? 0.2),
    gap: +(globalThis.process?.env.GAP ?? 6),
    cratonsWithin: 21000,
    cratonsApart: 8500,
    beltLift: 10,
  }),
  O = {
    shore: 4,
    coastWarp: 160,
    coves: true,
    shoreVary: true,
    cliffFrom: +(globalThis.process?.env.CLIFF ?? 0.12),
    bigWarp: +(globalThis.process?.env.BIGWARP ?? 800),
    valleys: +(globalThis.process?.env.VALLEYS ?? 5),
    shoreSlope: +(process.env.SHORE ?? 2),
    islands: 90,
    escarpFrom: 0.25,
    escarpVary: true,
    mesaWithin: 17000,
    massif: (x, y, m, wet) =>
      massif(W.seed, x, y, smoothstep(0.15, 0.6, m), D) * (1 - 0.4 * wet),
  };
export default {
  name: "variant",
  built: W.built,
  height: (x, y) => heightOf(W, O, x, y),
};
