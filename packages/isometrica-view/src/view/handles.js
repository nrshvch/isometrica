/**
 * A selection's handles, the same for every tool: each lies on the plane of
 * the picked tile it is beside, that tile's own height and tilt gone on -
 * whatever ground is there, a cliff's top or what is under one - and is
 * taken hold of where it is drawn. See packages/isometrica-view/docs/view.md (Tools).
 */
import Terrain from "isometrica/core/terrain";

// how near a small tile's middle on the screen still is on it, px
var NEAR_MIDDLE = 11;

/** The corners of the tile dx, dy off one of corners c, on its plane. */
export function beyond(c, dx, dy) {
  var h = (c[0] + c[1] + c[2] + c[3]) / 4,
    gx = (c[1] - c[0] + c[3] - c[2]) / 2,
    gy = (c[2] - c[0] + c[3] - c[1]) / 2;

  return [0, 1, 2, 3].map(function (k) {
    return h + gx * (dx + (k & 1) - 0.5) + gy * (dy + (k >> 1) - 0.5);
  });
}

/**
 * Every handle of selection sel: {tile, by (the picked tile it is beside),
 * top (its corners), marker (Style.markers: an arrow the way it pulls or,
 * pulling more than one way, a square), options (Selection#grab)}.
 *
 * @param topOf {function(number): number[]} a picked tile's corners as it is
 *        shown, steps
 */
export function handlesOf(sel, topOf) {
  return sel.handleList().flatMap(function (h) {
    var o = h.options[0],
      by = Terrain.convertToIndex(
        Terrain.extractX(h.tile) - o.dx,
        Terrain.extractY(h.tile) - o.dy,
      );

    // off the world's edge
    if (!sel.contains(Terrain.extractX(by), Terrain.extractY(by))) return [];

    return {
      tile: h.tile,
      by: by,
      top: beyond(topOf(by), o.dx, o.dy),
      marker:
        h.options.length === 1 && (o.dx === 0 || o.dy === 0) ? [o.dx, o.dy] : 0,
      options: h.options,
    };
  });
}

/** The handles as a highlight: its tiles, and what of its style they make. */
export function handleMarks(handles) {
  return {
    tiles: handles.map(function (h) {
      return h.tile;
    }),
    style: {
      markers: handles.map(function (h) {
        return h.marker;
      }),
      tops: handles.map(function (h) {
        return h.top;
      }),
    },
  };
}

/**
 * The one of list ({tile, top}) that screen point sx, sy is on as it is
 * drawn, over everything - or the nearest small one's middle is by: {at (it),
 * off (px from it, 0: on it)}, or null.
 */
export function touched(view, list, sx, sy) {
  var found = null,
    P = [0, 0, 0];

  list.forEach(function (one) {
    var x = Terrain.extractX(one.tile),
      y = Terrain.extractY(one.tile),
      s = [0, 1, 3, 2].map(function (k) {
        return Array.from(
          view.toScreen(x + (k & 1), y + (k >> 1), one.top[k], P),
        );
      }),
      inside = false;

    for (var i = 0, j = 3; i < 4; j = i++)
      if (
        s[i][1] > sy !== s[j][1] > sy &&
        sx <
          ((s[j][0] - s[i][0]) * (sy - s[i][1])) / (s[j][1] - s[i][1]) + s[i][0]
      )
        inside = !inside;

    var off = inside
      ? 0
      : Math.hypot(
          (s[0][0] + s[1][0] + s[2][0] + s[3][0]) / 4 - sx,
          (s[0][1] + s[1][1] + s[2][1] + s[3][1]) / 4 - sy,
        );

    if (off < (found === null ? NEAR_MIDDLE : found.off))
      found = { at: one, off: off };
  });

  return found;
}
