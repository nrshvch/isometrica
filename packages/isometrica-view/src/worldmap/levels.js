/**
 * The map's levels, coarse to fine: tiles a texel (step), texels a tile of
 * the map (size). Where the world's map was made ahead (worlds/) the first
 * MADE come from its files; where not, all are worked out as looked at, in
 * tiles small enough to show soon.
 */
import { WORLD } from "./sample";

export var MADE = [
  { step: 128, size: 512 },
  { step: 32, size: 1024 },
  { step: 16, size: 1024 },
];

var FINE = [8, 4, 2, 1].map(small);

function small(step) {
  return { step: step, size: 256 };
}

export function levelsOf(made) {
  return (made ? MADE : [256, 64, 32, 16].map(small)).concat(FINE);
}

/** How many tiles of the map a level is each way. */
export function across(level) {
  return WORLD / (level.step * level.size);
}

export function nameOf(level, i, j) {
  return level.step + "-" + level.size + "-" + i + "-" + j;
}
