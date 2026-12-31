import { describe, expect, it } from "vitest";
import Terrain from "isometrica/core/terrain";
import BuildingState from "isometrica/core/buildingstate";
import BuildingClassCode from "isometrica/data/classcode";
import { castSolids, lotHeight, meetSolid, stands } from "./solids";
import { MODELS, STOREY, roofOf } from "./stands";

var T = Terrain.convertToIndex;

// flat ground at height h (steps)
function flat(h) {
  return {
    tileCorners: function (tile, out) {
      out[0] = out[1] = out[2] = out[3] = h;

      return out;
    },
  };
}

function building(o) {
  return Object.assign(
    {
      rotation: 0,
      level: 0,
      look: null,
      surface: null,
      getState: () => BuildingState.ready,
    },
    o,
  );
}

// a world of flat ground with buildings on their tiles
function world(h, list) {
  var at = new Map();

  list.forEach(function (b) {
    var sx = b.rotation & 1 ? b.data.sizeY : b.data.sizeX,
      sy = b.rotation & 1 ? b.data.sizeX : b.data.sizeY;

    for (var j = 0; j < sy; j++)
      for (var i = 0; i < sx; i++) at.set(b.tile + i + j * Terrain.dy, b);
  });

  return {
    terrain: flat(h),
    buildingService: {
      get: function (tile) {
        return at.get(tile) || null;
      },
    },
  };
}

var BLOCK = {
    buildingCode: 1,
    classCode: BuildingClassCode.house,
    sizeX: 2,
    sizeY: 1,
    compound: { storeys: 4 },
  },
  CROFT = Object.keys(MODELS).map(Number)[0];

// a ray from (x, y) at height up (steps) going by (dx, dy) a unit, down
// `down` steps a unit, and how far along it meets ground at height h
function ray(x, y, up, dx, dy, down, h) {
  return { ray: [x, y, up, dx, dy, -down], ground: (up - h) / down };
}

describe("what stands, as boxes for a tap (view/solids)", () => {
  it("a stand-in: its walls from the ground up its storeys, turned with it", () => {
    var b = building({ tile: T(10, 20), data: BLOCK }),
      // (and what stands on its flat roof)
      top = 3 + (4 * STOREY + 0.14) / 0.25,
      down = (x, y) => meetSolid(flat(3), b, [x, y, 40, 0, 0, -1]);

    // straight down on its flat roof: four storeys over the ground at 3
    expect(down(11, 20.5)).toBeCloseTo(40 - top, 5);
    // its walls a little inside its lot, nothing beside it
    expect(down(10.03, 20.5)).toBe(-1);
    expect(down(12.5, 20.5)).toBe(-1);
    expect(down(10.5, 21.5)).toBe(-1);
    // turned a quarter: one wide, two deep
    b.rotation = 1;
    expect(down(10.5, 21.5)).toBeCloseTo(40 - top, 5);
    expect(down(11.5, 20.5)).toBe(-1);
    // only nearer than asked
    expect(meetSolid(flat(3), b, [10.5, 21.5, 40, 0, 0, -1], 5)).toBe(-1);
  });

  it("a small low stand-in has a pitched roof: its ridge along the longer side", () => {
    var b = building({
        tile: T(10, 20),
        data: Object.assign({}, BLOCK, { compound: { storeys: 2 } }),
      }),
      eave = (2 * STOREY) / 0.25,
      rise = roofOf(b.data, 0, 2, 1) / 0.25,
      down = (x, y) => 40 - meetSolid(flat(0), b, [x, y, 40, 0, 0, -1]);

    expect(rise).toBeCloseTo((0.35 * 0.88) / 0.25, 6);
    // the ridge over the middle of the narrow side, the eaves at the
    // lot's edge (they overhang the walls)
    expect(down(11, 20.5)).toBeCloseTo(eave + rise, 5);
    expect(down(10.5, 20.5)).toBeCloseTo(eave + rise, 5);
    expect(down(11, 20.75)).toBeCloseTo(eave + rise / 2, 5);
    expect(down(11, 20.25)).toBeCloseTo(eave + rise / 2, 5);
    // level over the eaves beside the ridge: past the slope, not into a box
    expect(meetSolid(flat(0), b, [5, 20.1, eave + rise * 0.8, 1, 0, 0])).toBe(
      -1,
    );
    expect(
      meetSolid(flat(0), b, [5, 20.5, eave + rise * 0.8, 1, 0, 0]),
    ).toBeCloseTo(5, 5);
    // turned a quarter the ridge turns with it
    b.rotation = 1;
    expect(down(10.75, 21)).toBeCloseTo(eave + rise / 2, 5);
    expect(down(10.5, 21.5)).toBeCloseTo(eave + rise, 5);
  });

  it("a square one's gable goes either way: both count", () => {
    var b = building({
        tile: T(10, 20),
        data: Object.assign({}, BLOCK, { sizeX: 1, compound: { storeys: 2 } }),
      }),
      eave = (2 * STOREY) / 0.25,
      rise = roofOf(b.data, 0, 1, 1) / 0.25,
      down = (x, y) => 40 - meetSolid(flat(0), b, [x, y, 40, 0, 0, -1]);

    expect(down(10.5, 20.25)).toBeCloseTo(eave + rise, 5);
    expect(down(10.25, 20.5)).toBeCloseTo(eave + rise, 5);
    expect(down(10.25, 20.25)).toBeCloseTo(eave + rise / 2, 5);
  });

  it("the concrete under a building on a slope is the building's", () => {
    // ground falling a step a tile along x; it stands on the higher end
    var slope = {
        tileCorners: function (tile, out) {
          var x = Terrain.extractX(tile);

          out[0] = out[2] = 10 - (x - 10);
          out[1] = out[3] = 10 - (x + 1 - 10);

          return out;
        },
      },
      b = building({ tile: T(10, 20), data: BLOCK });

    // level, a quarter of a tile under its floor (at 10), into its low end
    expect(meetSolid(slope, b, [15, 20.5, 9, -1, 0, 0])).toBeCloseTo(3, 5);
    // under the concrete's foot (the low end's ground at 8): nothing
    expect(meetSolid(slope, b, [15, 20.5, 7.5, -1, 0, 0])).toBe(-1);
    // its lot stands at the ground's highest corner under it, or at its
    // own surface where it keeps one
    expect(lotHeight(slope, b)).toBe(10);
    expect(
      lotHeight(
        slope,
        building({ tile: T(10, 20), data: BLOCK, surface: [12] }),
      ),
    ).toBe(12);
  });

  it("a ray over the ground behind a building lands on the building", () => {
    var b = building({ tile: T(10, 20), data: BLOCK }),
      w = world(0, [b]),
      // down at 30 degrees along +y, over x = 11: it meets the ground
      // two tiles behind the building, and its wall on the way
      r = ray(11, 15, 16, 0, 1, 2, 0);

    expect(Math.floor(r.ray[1] + r.ground)).toBe(23);
    expect(castSolids(w, r.ray, r.ground)).toBe(b);
    // beside it: nothing
    r = ray(13.5, 15, 16, 0, 1, 2, 0);
    expect(castSolids(w, r.ray, r.ground)).toBe(null);
    // over its roof: the ground beyond is the ground's
    r = ray(11, 15, 40, 0, 1, 2, 0);
    expect(castSolids(w, r.ray, r.ground)).toBe(null);
  });

  it("the nearer of two in the ray's way, and only what is wanted", () => {
    var near = building({ tile: T(10, 20), data: BLOCK }),
      far = building({ tile: T(10, 22), data: BLOCK }),
      w = world(0, [near, far]),
      r = ray(11, 15, 16, 0, 1, 2, 0);

    expect(castSolids(w, r.ray, r.ground)).toBe(near);
    expect(castSolids(w, r.ray, r.ground, (b) => b !== near)).toBe(far);
  });

  it("cut open: not what stands on a floor over the cut", () => {
    var cell = (h) => Terrain.cellOf(T(10, 20), h + 16),
      low = building({ tile: cell(4), data: BLOCK, surface: [4, 4, 4, 4] }),
      high = building({
        tile: cell(12),
        data: BLOCK,
        surface: [12, 12, 12, 12],
      }),
      w = world(24, [low, high]),
      floor = (h) => ({ cell: cell(h), floor: [h, h, h, h] });

    w.terrain.hollows = { under: () => [floor(4), floor(12)] };

    var ray = [10.5, 20.5, 40, 0.001, 0, -1],
      cut = { x: 10.5, y: 20.5, r: 60, h: 6.2, floor: 4 };

    expect(castSolids(w, ray, 36, undefined, cut)).toBe(low);
  });

  it("a ray that meets no ground still lands on what stands in its way", () => {
    var b = building({ tile: T(10, 20), data: BLOCK }),
      w = world(0, [b]);

    expect(castSolids(w, [11, 15, 16, 0, 1, -2], Infinity)).toBe(b);
  });

  it("nothing of a site, a road, a tree or rubble", () => {
    var site = building({
      tile: 0,
      data: BLOCK,
      getState: () => BuildingState.underConstruction,
    });

    expect(stands(site)).toBe(false);
    expect(
      stands(
        building({
          tile: 0,
          data: Object.assign({}, BLOCK, {
            classCode: BuildingClassCode.road,
          }),
        }),
      ),
    ).toBe(false);
    expect(
      stands(
        building({
          tile: 0,
          data: Object.assign({}, BLOCK, {
            classCode: BuildingClassCode.tree,
          }),
        }),
      ),
    ).toBe(false);
    expect(stands(building({ tile: 0, data: BLOCK }))).toBe(true);
  });

  it("a modelled building: its model's own boxes, turned with it", () => {
    var data = Object.assign(
        { buildingCode: CROFT, classCode: BuildingClassCode.house },
        sizeOf(CROFT),
      ),
      N = 8,
      // what stands how high over each point of a grid on its lot, from
      // straight above, the lot seen unturned
      maps = [0, 1, 2, 3].map(function (turns) {
        var b = building({ tile: T(100, 200), data: data, rotation: turns }),
          sx = turns & 1 ? data.sizeY : data.sizeX,
          sy = turns & 1 ? data.sizeX : data.sizeY,
          map = [];

        for (var j = 0; j < data.sizeY * N; j++)
          for (var i = 0; i < data.sizeX * N; i++) {
            var lx = (i + 0.5) / N,
              ly = (j + 0.5) / N,
              // the model's (x, y) to (y, X - x) a quarter turn
              at = [
                [lx, ly],
                [ly, data.sizeX - lx],
                [data.sizeX - lx, data.sizeY - ly],
                [data.sizeY - ly, lx],
              ][turns],
              t = meetSolid(flat(2), b, [
                100 + at[0],
                200 + at[1],
                82,
                0,
                0,
                -1,
              ]);

            expect(at[0]).toBeLessThan(sx);
            expect(at[1]).toBeLessThan(sy);
            map.push(t < 0 ? 0 : (82 - 2 - t) * 0.25);
          }

        return map;
      });

    // the same thing each way it is turned
    maps.forEach(function (m) {
      m.forEach((h, k) => expect(h).toBeCloseTo(maps[0][k], 4));
    });

    var top = Math.max(...maps[0]),
      roofed = maps[0].filter((h) => h > 0.3).length / maps[0].length;

    // a house half a tile to four high on a part of its lot, the rest
    // its yard and field
    expect(top).toBeGreaterThan(0.4);
    expect(top).toBeLessThan(4);
    expect(roofed).toBeGreaterThan(0.05);
    expect(roofed).toBeLessThan(0.7);
    // its roof slopes: not one height over all of the house
    expect(
      new Set(maps[0].filter((h) => h > 0.3).map((h) => h.toFixed(2))).size,
    ).toBeGreaterThan(3);
  });
});

// the footprint a model's name says ("village-1x3")
function sizeOf(code) {
  var m = /(\d+)x(\d+)/.exec(MODELS[code].footprint);

  return { sizeX: +m[1], sizeY: +m[2] };
}
