/**
 * What stands on the ground as boxes, for a tap to pick what is drawn
 * (2D picked by the sprite: client/buildman pickBuilding): a building of
 * its generator's own model is that model's boxes (shared/gen houses), a
 * roof's under its slopes, in its place and turned as it stands; any other
 * its walls as high as its storeys, a pitched roof on a small low one
 * (view3d standin.js). Numbers only, for shared/raybox; a ray is the
 * contract's (x, y in tiles, heights in the ground's steps). See
 * docs/view.md (Picking).
 */
import { cast } from "shared/raybox";
import Terrain from "isometrica/core/terrain";
import Rotation from "isometrica/core/rotation";
import BuildingState from "isometrica/core/buildingstate";
import BuildingClassCode from "isometrica/data/classcode";
import BuildingCode from "isometrica/data/buildingcode";
import { housesOf, houseBoxes } from "isometrica/shared/gen/houses";
import { isCutAway } from "./pick";
import { MODELS, lookOf, storeys, roofOf, STOREY } from "./stands";

// the generators' units a tile (isobox TILE), tiles a step of the ground's
// height (the view's STEP), a stand-in's walls in from its lot's edge
// (view3d buildings.js INSET)
var TILE = 32,
  STEP = 0.25,
  INSET = 0.06,
  // what stands on a stand-in's flat roof, tiles
  FLAT = 0.14,
  // the tallest thing a ray may meet, steps over the ground it ends on,
  // and how far apart the tiles under a ray are asked for, tiles
  HIGHEST = 96,
  STRIDE = 0.125;

var CORNERS = [0, 0, 0, 0],
  SPAN = [0, 0],
  LOOKS = new Map();

// a look's boxes unturned, in tiles from its footprint's corner (x0, y0,
// up0, x1, y1, up1), and the planes each is cut by (planes first[i] to
// first[i + 1]: nx, ny, nup, d)
function lookSolids(look) {
  var houses = housesOf(look),
    key = houses
      .map(function (h) {
        return h.id + "@" + h.x + "," + h.y;
      })
      .join("|"),
    made = LOOKS.get(key);

  if (made !== undefined) return made;

  var boxes = [],
    planes = [],
    first = [];

  houses.forEach(function (h) {
    houseBoxes(h.id).forEach(function (b) {
      if (!b.color || (b.finish && b.finish.indoors) || !(b.z1 > 0)) return;
      first.push(planes.length / 4);
      boxes.push(
        b.x0 / TILE + h.x,
        b.y0 / TILE + h.y,
        Math.max(0, b.z0 / TILE),
        b.x1 / TILE + h.x,
        b.y1 / TILE + h.y,
        b.z1 / TILE,
      );
      // n . p <= d in the generator's units, p = (tiles - the house's
      // place) * TILE
      (b.cuts || []).forEach(function (c) {
        planes.push(
          c.n[0] * TILE,
          c.n[1] * TILE,
          c.n[2] * TILE,
          c.d + TILE * (c.n[0] * h.x + c.n[1] * h.y),
        );
      });
    });
  });
  first.push(planes.length / 4);
  made = {
    n: boxes.length / 6,
    boxes: Float32Array.from(boxes),
    planes: Float32Array.from(planes),
    first: Int32Array.from(first),
  };
  if (LOOKS.size > 256) LOOKS.clear();
  LOOKS.set(key, made);

  return made;
}

// the ground under a footprint, steps, into SPAN: its lowest corner, and
// what the view stands the building on - its own surface where it keeps
// one (core/surface), else the highest corner (view3d/buildings.js)
function spanOf(terrain, b, sx, sy) {
  var low = Infinity,
    high = -Infinity;

  for (var j = 0; j < sy; j++)
    for (var i = 0; i < sx; i++) {
      var c = terrain.tileCorners(Terrain.off(b.tile, i, j), CORNERS);

      low = Math.min(low, c[0], c[1], c[2], c[3]);
      high = Math.max(high, c[0], c[1], c[2], c[3]);
    }
  if (Array.isArray(b.surface)) high = Math.max.apply(null, b.surface);
  SPAN[0] = low;
  SPAN[1] = high;
}

/**
 * How high the lot of building b stands, steps: its own surface or the
 * highest corner of the ground under it - its concrete's top where the
 * ground slopes (what a mark round it lies on: view/outline.js).
 */
export function lotHeight(terrain, b) {
  spanOf(
    terrain,
    b,
    Rotation.sizeX(b.data, b.rotation),
    Rotation.sizeY(b.data, b.rotation),
  );

  return SPAN[1];
}

/** Whether building b is drawn standing: something a tap can land on. */
export function stands(b) {
  var state = b.getState();

  return (
    b.data.classCode !== BuildingClassCode.road &&
    b.data.classCode !== BuildingClassCode.tree &&
    b.data.variantOf !== BuildingCode.rubble &&
    (state === BuildingState.ready || state === BuildingState.burning)
  );
}

// a stand-in's walls and its roof - a gable either way on a square one,
// where the view's goes by a hair - and what cuts each
var LOCAL = new Float64Array(6),
  UNDER = new Float64Array(6),
  SOLID = new Float64Array(18),
  SLOPES = new Float64Array(16),
  FIRST = Int32Array.from([0, 0, 2, 4]),
  OUT = [0, 0];

// a gable's two slopes into SLOPES from plane p: its ridge `rise` over
// eaves at `eave`, the slopes across axis a (0 x, 1 y) of a side `side`
function gable(p, a, side, eave, rise) {
  var half = side / 2;

  SLOPES.fill(0, p * 4, p * 4 + 8);
  SLOPES[p * 4 + a] = 1 / half;
  SLOPES[p * 4 + 2] = 1 / rise;
  SLOPES[p * 4 + 3] = 2 + eave / rise;
  SLOPES[p * 4 + 4 + a] = -1 / half;
  SLOPES[p * 4 + 6] = 1 / rise;
  SLOPES[p * 4 + 7] = eave / rise;
}

/**
 * How far along a ray (the contract's: ox, oy, oh, dx, dy, dh) building b
 * is met, nearer than `within`, or -1. The ray is taken to the building:
 * from its footprint's corner, heights in tiles over what it stands on,
 * turned back as it is turned (the view turns a model (x, y) to
 * (y, X - x) a quarter turn: shared/mesh addTurned) - how far along is
 * the same.
 */
export function meetSolid(terrain, b, ray, within) {
  var data = b.data,
    sx = Rotation.sizeX(data, b.rotation),
    sy = Rotation.sizeY(data, b.rotation),
    u = ray[0] - Terrain.extractX(b.tile),
    v = ray[1] - Terrain.extractY(b.tile),
    r = LOCAL,
    under = -1,
    hit;

  spanOf(terrain, b, sx, sy);
  r[0] = u;
  r[1] = v;
  r[2] = (ray[2] - SPAN[1]) * STEP;
  r[3] = ray[3];
  r[4] = ray[4];
  r[5] = ray[5] * STEP;

  // the concrete it stands on where the ground under it slopes
  if (SPAN[0] < SPAN[1]) {
    UNDER[0] = UNDER[1] = 0;
    UNDER[2] = (SPAN[0] - SPAN[1]) * STEP - 0.05;
    UNDER[3] = sx;
    UNDER[4] = sy;
    UNDER[5] = 0;
    if (cast(r, UNDER, 1, OUT, within) === 0) within = under = OUT[0];
  }

  if (MODELS[data.buildingCode] === undefined) {
    var eave = storeys(data, b.level) * STOREY,
      rise = roofOf(data, b.level, sx, sy),
      n = 1;

    SOLID[0] = SOLID[1] = INSET;
    SOLID[2] = 0;
    SOLID[3] = sx - INSET;
    SOLID[4] = sy - INSET;
    // (a flat roof's parapet and the unit on it: standin.js)
    SOLID[5] = rise > 0 ? eave : eave + FLAT;
    if (rise > 0) {
      // a gable over the whole lot (its eaves overhang the walls), its
      // ridge along the longer side
      for (var k = 6; k < 18; k += 6) {
        SOLID[k] = SOLID[k + 1] = 0;
        SOLID[k + 2] = eave;
        SOLID[k + 3] = sx;
        SOLID[k + 4] = sy;
        SOLID[k + 5] = eave + rise;
      }
      if (sx >= sy) gable(0, 1, sy, eave, rise);
      if (sy >= sx) gable(sx === sy ? 2 : 0, 0, sx, eave, rise);
      n = sx === sy ? 3 : 2;
    }
    hit = cast(r, SOLID, n, OUT, within, SLOPES, FIRST);

    return hit < 0 ? under : OUT[0];
  }

  var t = Rotation.turns(b.rotation),
    X = data.sizeX,
    Y = data.sizeY,
    dx = ray[3],
    dy = ray[4];

  if (t === 1) {
    r[0] = X - v;
    r[1] = u;
    r[3] = -dy;
    r[4] = dx;
  } else if (t === 2) {
    r[0] = X - u;
    r[1] = Y - v;
    r[3] = -dx;
    r[4] = -dy;
  } else if (t === 3) {
    r[0] = v;
    r[1] = Y - u;
    r[3] = dy;
    r[4] = -dx;
  }

  var look = lookSolids(lookOf(b.look, b.tile, data.buildingCode));

  hit = cast(r, look.boxes, look.n, OUT, within, look.planes, look.first);

  return hit < 0 ? under : OUT[0];
}

var SEEN = [];

/**
 * The building a ray (the contract's: ox, oy, oh, dx, dy, dh) lands on
 * before it meets the ground at `ground` along it (shared/tileray's T, or
 * Infinity: it meets none), or null: the buildings standing on the tiles
 * the ray passes over on its way down, each as its boxes, the nearest met.
 *
 * @param core the world (terrain, buildingService)
 * @param [wanted] {function(building): boolean} which buildings count
 * @param [open] {?Object} where the world is cut open (View#cutAt): what
 *   stands on the rock cut away is not there
 */
export function castSolids(core, ray, ground, wanted, open) {
  var flat = Math.hypot(ray[3], ray[4]),
    down = -ray[5],
    end = ground === Infinity ? (down > 0 ? ray[2] / down : 0) : ground,
    // from where it is HIGHEST over where it ends
    from = down > 0 ? Math.max(0, end - HIGHEST / down) : 0,
    dt = flat > 0 ? STRIDE / flat : Infinity,
    best = null,
    at = ground,
    last = -1;

  function meet(b) {
    if (b === null || SEEN.indexOf(b) >= 0) return;
    SEEN.push(b);
    if (!stands(b) || (wanted && !wanted(b))) return;

    var hit = meetSolid(core.terrain, b, ray, at);

    if (hit >= 0) {
      at = hit;
      best = b;
    }
  }

  SEEN.length = 0;
  for (var t = from; t <= end; t += dt) {
    var tx = Math.floor(ray[0] + ray[3] * t),
      ty = Math.floor(ray[1] + ray[4] * t);

    if (tx < 0 || ty < 0 || tx > 0xffff || ty > 0xffff) continue;

    var tile = Terrain.convertToIndex(tx, ty);

    if (tile === last) continue;
    last = tile;

    var away =
      !!open &&
      isCutAway(open, tx, ty, core.terrain.tileCorners(tile, CORNERS));

    if (!away) meet(core.buildingService.get(tile));

    var under = core.terrain.hollows ? core.terrain.hollows.under(tile) : [];

    for (var i = 0; i < under.length; i++)
      // (a floor over the cut is gone with the hill)
      if (!away || Math.min.apply(null, under[i].floor) < open.h)
        meet(core.buildingService.get(under[i].cell));
  }
  SEEN.length = 0;

  return best;
}
