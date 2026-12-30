/**
 * Why a save is not opened, in words for the player: whatever of it would be
 * lost or stand on nothing is a reason, for nothing is opened by half.
 * See packages/isometrica/.claude/skills/buildings/saves.md (What is not opened).
 */
import Terrain from "../terrain";
import { DUG, TOP } from "../../ground/spans.js";

/** What a save says it is; 2: the tunnels are the ground's own (src/ground). */
export var VERSION = 2;

// where a saved span's upper bound begins: tile, kind, the lower's five
var UPPER = 7;

/**
 * @param {?Object} data a whole save, as CityPersistence#snapshot, of any
 *        version, or a city alone
 * @returns {?string} null: it can be opened
 */
export function refusal(data) {
  var t = data && data.terrain;

  if (!t) return null;
  if (data.version > VERSION)
    return "This city was saved by a newer version of the game";
  // (before 2 the ground was kept as now but for its tunnels)
  if (t.hollows || (t.strange && !(data.version >= VERSION)))
    return "This city was saved by an older version of the game, and its tunnels can't be opened any more";
  if (t.strange || !agree(t, data.city || {})) return "This save is damaged";

  return null;
}

// whether every name is of some air dug with rock over it, every such air has
// one, and what stands down there has a floor
function agree(t, city) {
  var many = new Map(),
    cells = new Set();

  (t.spans || []).forEach(function (r) {
    if (r[1] === DUG && r[UPPER] !== TOP)
      many.set(r[0], (many.get(r[0]) || 0) + 1);
  });
  (t.names || []).forEach(function (r) {
    many.set(r[0], (many.get(r[0]) || 0) - 1);
    cells.add(Terrain.cellOf(r[0], r[1]));
  });

  return (
    Array.from(many.values()).every(function (n) {
      return n === 0;
    }) &&
    (city.buildings || []).every(function (b) {
      return !Terrain.isUnder(b.tile) || cells.has(b.tile);
    })
  );
}
