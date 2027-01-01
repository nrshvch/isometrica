/**
 * What is lit round a building looked at: its lot, and the tiles it reaches if
 * the game says it reaches any (play reachOf: a water tower).
 */
import { expect, it } from "vitest";
import Logic from "isometrica/core/logic";
import Terrain from "isometrica/core/terrain";
import Tools from "./tools";

var TOWER = 11,
  FARM = 4012,
  WATERED = [1, 2, 3];

it("a tower's reach is shown of a tower alone", function () {
  var world = new Logic({ initialCity: null, storage: null }),
    lit = [],
    tools = new Tools({
      core: world,
      view: {
        highlight: (tiles) => lit.push(tiles),
        unhighlight: () => {},
      },
      play: {
        reachOf: (code) => (code === TOWER ? 6 : 0),
        watered: () => WATERED,
        costOf: () => 0,
      },
    }),
    put = (code, x) =>
      world.sites.restore({
        code: code,
        tile: Terrain.convertToIndex(48 * 600 + x, 48 * 700),
      }),
    look = function (building, noReach) {
      lit.length = 0;
      tools.inspect(building, noReach);

      return lit.map((tiles) => (tiles === WATERED ? "reach" : tiles.length));
    },
    tower = put(TOWER, 0);

  expect(look(tower)).toEqual(["reach", 4]);
  expect(look(tower, true)).toEqual([4]);
  expect(look(put(FARM, 4))).toEqual([2]);
  tools.dispose();
});
