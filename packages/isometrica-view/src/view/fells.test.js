import { describe, expect, it } from "vitest";
import Events from "shared/events";
import Fells, {
  DUE,
  FALL_MS,
  GOING,
  GO_MS,
  HELD,
  LANDS,
  LIE_MS,
  SHAKE,
  SHUDDER_MS,
  WAYS,
  wayOf,
} from "./fells";
import Puffs from "./puffs";
import Ambient from "isometrica/core/ambient";
import Buildings from "isometrica/core/buildings";
import Terrain from "isometrica/core/terrain";
import Works from "isometrica/core/works";
import BuildingClassCode from "isometrica/data/classcode";
import BuildingCode from "isometrica/data/buildingcode";
import TREES from "isometrica/data/trees";

var OAK = codeOf("oak"),
  STUMP = codeOf("stump"),
  TILE = Terrain.convertToIndex(100, 200);

function codeOf(kind) {
  return TREES.TREES.find(function (t) {
    return t.kind === kind;
  }).code;
}

// a core of what the fells ask of it: `had` what stands by tile, `comes`
// the tiles a bulldozer is on its way to
function world(had) {
  var core = {
    comes: new Set(),
    built: new Map(),
    envService: {
      had: (tile) => had[tile] || { tree: null, rock: null },
    },
    buildings: {},
    buildingService: { get: (tile) => core.built.get(tile) || null },
    terrain: { beingCleared: () => false },
    works: { view: null, waits: (tile) => core.comes.has(tile) },
  };

  return core;
}

function fells(core) {
  return new Fells(core, new Puffs(), () => 0);
}

function clear(core, tile) {
  core.comes.add(tile);
  Events.fire(core.envService, Ambient.events.sceneryRemove, tile);
  Events.fire(core.terrain, Terrain.events.tileCleared, tile);
}

function state(f, tile) {
  return f.rows.cols.state[f.rows.slot(f.on.get(tile))];
}

function run(f, from, to, seen) {
  for (var t = from; t < to; t += 20) f.step(t + 20, 20, seen || (() => true));
}

function pose(f, tile) {
  return f.pose(f.rows.slot(f.on.get(tile)), [0, 0, 0]);
}

describe("trees taken away (2D's client/felling, clearworks, explosion)", function () {
  it("2D's times: a shudder, over, lying, gone", function () {
    expect([SHUDDER_MS, FALL_MS, LIE_MS, GO_MS]).toEqual([260, 700, 1300, 600]);
    expect(SHAKE).toBe(1 / 32);
  });

  it("a tree stands till the blade gets there, shudders, goes over, lies and fades, dust as it lands", function () {
    var core = world({ [TILE]: { tree: OAK, rock: null } }),
      f = fells(core);

    clear(core, TILE);
    run(f, 0, 3000);
    expect(f.has(TILE)).toBe(true);
    expect(state(f, TILE)).toBe(HELD);
    expect(f.puffs.rows.count).toBe(0);

    core.works.view.reaching(TILE, Works.HEADINGS.indexOf("x+"));
    core.comes.delete(TILE);
    expect(state(f, TILE)).toBe(GOING);
    expect(f.rows.cols.way[f.rows.slot(f.on.get(TILE))]).toBe(0);

    run(f, 3000, 3100);
    expect(pose(f, TILE)[0]).toBe(0);
    expect(Math.abs(pose(f, TILE)[1])).toBe(SHAKE);
    // a quarter of the way at half its time
    run(f, 3100, 3000 + SHUDDER_MS + FALL_MS / 2);
    expect(pose(f, TILE)[0]).toBeCloseTo(Math.PI / 8, 1);
    expect(f.puffs.rows.count).toBe(0);
    run(f, 3000 + SHUDDER_MS + FALL_MS / 2, 3000 + LANDS + 20);
    expect(pose(f, TILE)[0]).toBeCloseTo(Math.PI / 2, 5);
    expect(pose(f, TILE)[2]).toBe(0);
    expect(f.puffs.rows.count).toBe(5);
    run(f, 3000 + LANDS + 20, 3000 + LANDS + LIE_MS + GO_MS / 2);
    expect(pose(f, TILE)[2]).toBeGreaterThan(0.4);
    expect(pose(f, TILE)[2]).toBeLessThan(0.6);
    run(f, 3000 + LANDS + LIE_MS + GO_MS / 2, 3040 + LANDS + LIE_MS + GO_MS);
    expect(f.has(TILE)).toBe(false);
  });

  it("stones and stumps do not go over: held, then gone in the dust", function () {
    var other = Terrain.convertToIndex(101, 200),
      core = world({
        [TILE]: { tree: null, rock: 0 },
        [other]: { tree: STUMP, rock: null },
      }),
      f = fells(core);

    [TILE, other].forEach(function (tile) {
      clear(core, tile);
      f.step(20, 20, () => true);
      expect(state(f, tile)).toBe(HELD);
      core.works.view.reaching(tile, 0);
      expect(f.has(tile)).toBe(false);
      core.works.view.reached(tile);
    });
    expect(f.puffs.rows.count).toBe(18);
  });

  it("one nobody comes to any more is let go of; one out of sight is just gone", function () {
    var core = world({ [TILE]: { tree: OAK, rock: null } }),
      f = fells(core);

    clear(core, TILE);
    run(f, 0, 100);
    core.comes.delete(TILE);
    run(f, 100, 700);
    expect(f.has(TILE)).toBe(false);

    clear(core, TILE);
    core.works.view.reaching(TILE, 0);
    f.step(720, 20, () => false);
    expect(f.has(TILE)).toBe(false);
  });

  it("nothing is held where no bulldozer comes (a house built in a wood)", function () {
    var core = world({ [TILE]: { tree: OAK, rock: null } }),
      f = fells(core);

    Events.fire(core.envService, Ambient.events.sceneryRemove, TILE);
    expect(f.has(TILE)).toBe(false);
  });

  it("a blast knocks trees over the later the further, and they stay down, the chunk's own again", function () {
    var core = world({}),
      f = fells(core),
      far = Terrain.convertToIndex(102, 200),
      heap = Terrain.convertToIndex(99, 200);

    function rubble(tile, look) {
      var b = {
        tile: tile,
        look: look,
        data: {
          classCode: BuildingClassCode.tree,
          variantOf: BuildingCode.rubble,
        },
      };

      core.built.set(tile, b);
      Events.fire(core.buildings, Buildings.events.buildingBuilt, {
        building: b,
      });
    }

    rubble(heap, { of: 1 });
    rubble(TILE, { fallen: { code: OAK, world: true, way: "x+" } });
    rubble(far, { fallen: { code: OAK, world: true, way: "x+" } });
    f.step(20, 20, () => true);
    expect([state(f, TILE), state(f, far)]).toEqual([DUE, DUE]);
    expect(f.tiles.sort()).toEqual([TILE, far].sort());
    f.tiles.length = 0;
    // the fuse, the way to the first, a tile more each: 144 ms
    run(f, 20, 880);
    expect([state(f, TILE), state(f, far)]).toEqual([GOING, DUE]);
    run(f, 880, 880 + 2 * 144);
    expect(state(f, far)).toBe(GOING);
    run(f, 1168, 1168 + LANDS);
    expect([f.has(TILE), f.has(far)]).toEqual([false, false]);
    expect(f.tiles.sort()).toEqual([TILE, far].sort());
  });

  it("a heading aslant: along the tiles, one way or the other of it", function () {
    Works.HEADINGS.forEach(function (h, i) {
      var ways = [WAYS[wayOf(i, 4)], WAYS[wayOf(i, 5)]];

      if (h.length === 2) expect(ways).toEqual([h, h]);
      else expect(ways.sort()).toEqual([h.slice(0, 2), h.slice(2)].sort());
    });
  });

  it("lets go of the works when it is put away", function () {
    var core = world({}),
      f = fells(core);

    expect(core.works.view).toBe(f.view);
    f.dispose();
    expect(core.works.view).toBe(null);
  });
});
