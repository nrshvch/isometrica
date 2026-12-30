/**
 * Tunnels the core lets be dug, in ground of its own making: for what must not
 * be seen of one from over it.
 */
import Random from "shared/random";
import Terrain from "../../core/terrain";
import { weather } from "../../core/scree";
import ErrorCode from "../../core/errorcode";
import { pieceOf } from "./scenes.js";

var X = 48 * 600,
  Y = 48 * 500,
  roll = (x, y) =>
    60 + Math.round(9 * Math.sin((x - X) / 4) + 8 * Math.cos((y - Y) / 3));

/** Level, rolling, and with a cliff through it. */
export var OVER = {
  level: () => 60,
  rolling: roll,
  cliff: (x, y) => roll(x, y) + (x - X + ((y - Y) >> 2) > 24 ? 30 : 0),
};

function at(x, y) {
  return Terrain.convertToIndex(X + x, Y + y);
}

/**
 * A run of blocks x..x1, y..y1 with its floor at h dug in terrain, where
 * core/hollows check has nothing against it: whether it was.
 */
export function dig(terrain, x, x1, y, y1, h) {
  var blocks = [];

  for (var j = y; j < y1; j++)
    for (var i = x; i < x1; i++) blocks.push([Terrain.convertToIndex(i, j), h]);

  var plan = terrain.hollows.dig(blocks),
    after = terrain.hollowedBy(plan);

  if (
    after.hollows.check(after, after.hollows.tilesOf(plan)).error !==
    ErrorCode.NONE
  )
    return false;
  terrain.reshape(plan);

  return true;
}

/**
 * One scene of ground `over` by seed, pulled up and down first where `pulled`:
 * {was, is: a chunk of it before the tunnels and with them (scenes.js
 * pieceOf), by: whether a tile is within two of a way out}.
 */
export function overTunnels(over, seed, pulled) {
  var r = Random(seed),
    high = OVER[over];

  Terrain.useGround({ seed: 1, pointHeight: high, roughHeight: high });

  var terrain = new Terrain({}),
    store = terrain.hollows.store,
    n;

  for (n = 0; pulled && n < 2; n++) {
    var w = r.int(1, 3),
      px = r.int(12, 30),
      py = r.int(12, 30),
      plan = terrain.planMoves(
        Array.from({ length: w * w }, (_, k) =>
          at(px + (k % w), py + Math.floor(k / w)),
        ),
        [
          {
            by: r.int(-6, 9) || 3,
            corner: r.int(-1, 3),
            sharp: r.chance(0.7),
          },
        ],
      );

    if (plan !== null) terrain.modify(weather(terrain, plan, () => false));
  }

  var was = pieceOf(store, X, Y, 48, 48);

  for (n = 0; n < 60; n++) {
    var along = r.chance(0.5),
      x = r.int(8, 34),
      y = r.int(8, 34),
      far = r.int(2, 11),
      wide = r.int(1, 2),
      h = Math.min(...terrain.tileCorners(at(x, y), [])) - r.int(6, 11);

    if (
      h > 0 &&
      dig(
        terrain,
        X + x,
        X + x + (along ? far : wide),
        Y + y,
        Y + y + (along ? wide : far),
        h,
      ) &&
      r.chance(0.5)
    )
      break;
  }

  var outs = ways(store),
    is = pieceOf(store, X, Y, 48, 48);

  Terrain.useGround(null);

  return {
    was: was,
    is: is,
    store: store,
    dug: store.spans.keys,
    by: (i, j) =>
      outs.some((o) => Math.abs(o[0] - i) <= 2 && Math.abs(o[1] - j) <= 2),
  };
}

// the tiles tunnels come out to
function ways(store) {
  var out = [];

  store.spans.list().forEach(function (key) {
    var x = key % 65536,
      y = (key - x) / 65536,
      air = store.airOf(key);

    [
      [-1, 0, [0, 2], [1, 3]],
      [1, 0, [1, 3], [0, 2]],
      [0, -1, [0, 1], [2, 3]],
      [0, 1, [2, 3], [0, 1]],
    ].forEach(function (s) {
      var next = store.columnAt(x + s[0], y + s[1]).at.pop();

      if (
        air.some((a) => [0, 1].some((e) => a.ceiling[s[2][e]] > next[s[3][e]]))
      )
        out.push([x + s[0], y + s[1]]);
    });
  });

  return out;
}
