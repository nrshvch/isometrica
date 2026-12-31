/**
 * 2D's frame as numbers, the same for every view: what 2D drew over the
 * world - a line's width, a dash, a word's size - it measured in the
 * pixels of its frame at zoom 1, where a tile's edge was FRAME_TILE
 * pixels face on. A view draws them that share of a tile, so they are 2D's
 * size where a tile is as big as 2D's and scale with the ground as the
 * grid does (view/grid.js). See packages/isometrica-view/docs/view.md (Marks).
 */

/** Frame pixels a tile's edge spans face on (2D's tileSize: 32 root 2). */
export var FRAME_TILE = 32 * Math.SQRT2;

/**
 * Frame pixels a tile's edge was long on 2D's screen (32 across, 16 up):
 * what a dash's lengths, measured along the line, are a share of.
 */
export var FRAME_EDGE = Math.sqrt(32 * 32 + 16 * 16);

/** 2D's zooms: the furthest, the one it opened at, the nearest. */
export var ZOOM_MIN = 0.5,
  ZOOM_MAX = 2;

/** A width of px frame pixels, in tiles (seen face on). */
export function wide(px) {
  return px / FRAME_TILE;
}

/** A length of px frame pixels along a line on the ground, in tiles. */
export function along(px) {
  return px / FRAME_EDGE;
}

/** 2D's zoom a view is at where a tile spans `scale` pixels (the contract's). */
export function zoom(scale) {
  return scale / FRAME_TILE;
}

/** px frame pixels on a screen where a tile spans `scale` pixels. */
export function pixels(px, scale) {
  return px * zoom(scale);
}

/**
 * The zoom words are drawn at: the ground's, but never smaller or larger
 * than 2D drew them (its zooms ended at ZOOM_MIN and ZOOM_MAX; a 3D view
 * goes on past both).
 */
export function wordZoom(scale) {
  return Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, zoom(scale)));
}
