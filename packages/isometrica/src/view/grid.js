/**
 * The grid over the ground as numbers, the same for every view: a line
 * as wide in the world as GRID_PX pixels at the view's nearest zoom, so
 * it scales with the ground when zooming out; blackish, half see-through;
 * gone where the tiles get small, before the lines could run together
 * into a wash. The view draws it by these (view3d/ground.js, in its
 * shader). See packages/isometrica/docs/view.md (Tools).
 */

/** The line's width at the nearest zoom, CSS pixels: the one constant. */
export var GRID_PX = 3;

/** How much of the ground a line covers up (half see-through), its colour
 * as painted (sRGB 0..1): blackish. */
export var GRID_COVER = 0.5,
  GRID_COLOUR = [0.05, 0.06, 0.07];
// by night the ground is as dark as the line: there it is drawn pale
export var GRID_NIGHT = [0.32, 0.36, 0.48];

/** The line's colour where the sky is `dark` (0 day .. 1 night), into out. */
export function ink(dark, out) {
  var k = Math.max(0, Math.min(1, dark));

  for (var i = 0; i < 3; i++)
    out[i] = GRID_COLOUR[i] * (1 - k) + GRID_NIGHT[i] * k;

  return out;
}

/** The grid is whole where a tile is GRID_NEAR pixels across or more and
 * gone where it is under GRID_FAR. */
export var GRID_NEAR = 8,
  GRID_FAR = 4;

/**
 * The line's width in tiles for a view whose nearest zoom shows a tile
 * scaleMax pixels across (the contract's caps().scaleMax).
 */
export function wide(scaleMax) {
  return GRID_PX / scaleMax;
}

/** The line's width in pixels at scale (pixels a tile across). */
export function pixels(scaleMax, scale) {
  return wide(scaleMax) * scale;
}

/** How much of the grid is left at scale, 0..1: fading out far off. */
export function shown(scale) {
  var k = Math.max(
    0,
    Math.min(1, (1 / scale - 1 / GRID_NEAR) / (1 / GRID_FAR - 1 / GRID_NEAR)),
  );

  return 1 - k * k * (3 - 2 * k);
}

/**
 * How much of a pixel `across` tiles wide, its middle d tiles from a
 * line's, the line (width tiles wide) covers, 0..1: the line's own share,
 * never widened to a whole pixel - a thin line far off is a faint one.
 */
export function coverage(d, width, across) {
  var half = width / 2;

  return Math.max(
    0,
    Math.min(
      1,
      (Math.min(d + across / 2, half) - Math.max(d - across / 2, -half)) /
        across,
    ),
  );
}

/**
 * How dark the grid makes a stretch of ground on the whole at scale, 0..1
 * (the lines' share of it both ways, as covered and as shown there): what
 * a wash would be.
 */
export function wash(scaleMax, scale) {
  var w = Math.min(1, wide(scaleMax));

  return GRID_COVER * shown(scale) * (1 - (1 - w) * (1 - w));
}
