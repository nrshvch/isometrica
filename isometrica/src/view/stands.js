/**
 * What stands on a lot, as numbers the view and the pick share: which
 * buildings are drawn as their generator's own models and the look each is
 * drawn as (the core's, or one picked by its tile), how many storeys a
 * stand-in stands, a storey's height. No view in it. See docs/view.md.
 */
import { levelled, storeysOf } from "../core/levels";
import { PARTS, lookFor } from "../shared/gen/houses";

// a storey in tiles (city-data.md, Units)
export var STOREY = 0.375;

// storeys where a building's row has none (lab/3d city.js): a box's worth
var GUESS = { house: 2, shop: 1.5, church: 4, townhall: 4 };

// the buildings drawn as their generator's own models (go3d step 09), by
// code: the looks one is drawn as (picked by its tile), and its site's
export var MODELS = {
  // the village's farms (data/houses), each drawn as the look the core
  // keeps on it or, none kept, one of its footprint's by its tile (lookOf):
  // the farmstead, the croft (the towns' commonest house; looks and site:
  // two of its looks by name, for the lab and the tests), the croft along
  // the street, the farm, the long farm, the wide farm
  4012: { footprint: "village-1x2" },
  4013: {
    footprint: "village-1x3",
    looks: ["houses/croft/field/white/thatch", "houses/croft/field/white/tile"],
    site: "houses/frame/croft/field/",
  },
  4531: { footprint: "village-3x1-side" },
  4022: { footprint: "village-2x2" },
  4023: { footprint: "village-2x3" },
  4032: { footprint: "village-3x2" },
};

// numbers that look random, the same for the same seed (2D's
// compoundbuilding seeded)
function seeded(s) {
  return function () {
    s = (s + 0x6d2b79f5) | 0;

    var t = Math.imul(s ^ (s >>> 15), 1 | s);

    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

var PICKED = new Map();

/**
 * The look a building of MODELS is drawn as: the one the core keeps on it
 * (2D picked one as it was put down and kept it) or, none kept or none of
 * the houses', one of its footprint's designs and options by its tile and
 * code - the same every time.
 */
export function lookOf(look, tile, code) {
  if (
    look &&
    look.tiles &&
    look.tiles.length > 0 &&
    look.tiles[0].parts &&
    PARTS[look.tiles[0].parts[0]] !== undefined
  )
    return look;

  var key = tile * 8192 + code,
    made = PICKED.get(key);

  if (made === undefined) {
    made = lookFor(MODELS[code].footprint, seeded(hash(tile, code)));
    if (PICKED.size > 4096) PICKED.clear();
    PICKED.set(key, made);
  }
  return made;
}

/** How many storeys a building stands, its level's (core/levels) or a guess. */
export function storeys(data, level) {
  if (data.compound) {
    if (levelled(data)) return storeysOf(data, level || 0);
    if (data.compound.storeys > 0) return data.compound.storeys;
  }

  return GUESS[data.compound && data.compound.gen] || 2;
}

/**
 * How high a stand-in's roof rises over its eaves, tiles: a small low
 * building's is pitched, a third of its narrower side between its walls
 * (view3d standin.js, buildings.js INSET 0.06); any other's flat, 0.
 */
export function roofOf(data, level, sx, sy) {
  return storeys(data, level) <= 3 && sx * sy <= 4
    ? 0.35 * (Math.min(sx, sy) - 0.12)
    : 0;
}

// a cheap hash of a tile, 0..2^16
export function hash(tile, code) {
  var h = Math.imul(tile ^ (code * 668265263), 1274126177);

  return (h ^ (h >>> 16)) & 0xffff;
}
