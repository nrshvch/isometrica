// view3d/treemesh: a chunk's plants and stones put down (go3d step 12): what
// the world grows, what people planted, what a blast knocked down, by cell.
import { describe, expect, it } from "vitest";
import { writer } from "shared/mesh";
import BuildingClassCode from "../data/classcode";
import Terrain from "../core/terrain";
import TREES from "../data/trees";
import { plantModel } from "./plantmodels";
import { ACROSS, CHUNK } from "./chunkmesh";
import { nameOf, plantedAt, rockOf, SPLIT, treesOf, UNIT } from "./treemesh";

var CX = 417,
  CY = 300,
  KEY = CY * ACROSS + CX,
  OAK = codeOf("oak"),
  SPRUCE = codeOf("spruce"),
  W = writer(1 << 12, 1 << 13),
  N = [0];

function codeOf(kind) {
  return TREES.TREES.find(function (t) {
    return t.kind === kind;
  }).code;
}

function tile(i, j) {
  return Terrain.convertToIndex(CX * CHUNK + i, CY * CHUNK + j);
}

// a flat world (ground at a tile up) with these on it, by tile
function world(trees, rocks, built) {
  return {
    terrain: { tileCorners: (t, out) => (out.fill(4), out) },
    envService: {
      getTree: (t) => (trees && trees[t] !== undefined ? trees[t] : null),
      getRock: (t) => (rocks && rocks[t] !== undefined ? rocks[t] : null),
    },
    buildingService: { get: (t) => (built && built[t]) || null },
  };
}

function planted(code, look) {
  return {
    look: look,
    rotation: 0,
    data: { classCode: BuildingClassCode.tree, buildingCode: code },
  };
}

function box(g) {
  var b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];

  for (var v = 0; v < g.positions.length; v++) {
    b[v % 3] = Math.min(b[v % 3], g.positions[v] * UNIT);
    b[(v % 3) + 3] = Math.max(b[(v % 3) + 3], g.positions[v] * UNIT);
  }
  return b;
}

describe("a chunk's plants", function () {
  it("none is no mesh at all", function () {
    expect(treesOf(world(), KEY, 2, W, N)).toBe(null);
    expect(N[0]).toBe(0);
  });

  it("trees, stones and planted trees each their model on their tile", function () {
    var w = world(
        { [tile(3, 5)]: OAK },
        { [tile(20, 5)]: 0 },
        { [tile(40, 5)]: planted(SPRUCE) },
      ),
      g = treesOf(w, KEY, 2, W, N);

    expect(N[0]).toBe(3);
    expect(g.triangles).toBe(
      plantModel(nameOf(OAK), 2).triangles +
        plantModel(rockOf(0), 2).triangles +
        plantModel(nameOf(SPRUCE), 2).triangles,
    );

    var b = box(g);

    expect(b[0]).toBeGreaterThan(2.7);
    expect(b[3]).toBeLessThan(41.3);
    expect(b[1]).toBeGreaterThan(0.9);
    expect(b[1]).toBeLessThan(1.01);
  });

  it("one knocked down lies the way it fell, on the ground, at every level", function () {
    var w = world(null, null, {
      [tile(10, 10)]: planted(0, {
        fallen: { code: OAK, world: true, way: "x+" },
      }),
    });

    [0, 1, 2].forEach(function (k) {
      var b = box(treesOf(w, KEY, k, W, N)),
        tall = plantModel(nameOf(OAK), 0).bounds[4];

      expect(N[0]).toBe(1);
      // its crown to +x, as long as it was tall, no higher than it is wide
      expect(b[3]).toBeGreaterThan(10.5 + tall * 0.9);
      expect(b[0]).toBeGreaterThan(10);
      expect(b[4]).toBeLessThan(1 + tall);
    });
  });

  it("leaves out what someone else draws", function () {
    var w = world({ [tile(3, 5)]: OAK, [tile(4, 5)]: OAK });

    treesOf(w, KEY, 0, W, N, { has: (t) => t === tile(4, 5) });
    expect(N[0]).toBe(1);
  });

  it("the nearest level holds each cell at two levels and what it casts", function () {
    var trees = {},
      n = SPLIT * SPLIT,
      m = [0, 1, 2].map((k) => plantModel(nameOf(OAK), k).triangles * 3);

    // one in the first cell, two in the last
    trees[tile(1, 1)] = trees[tile(47, 47)] = trees[tile(46, 46)] = OAK;

    var g = treesOf(world(trees), KEY, 0, W, N),
      size = (c) => g.cells[c + 1] - g.cells[c];

    expect(g.cells.length).toBe(n * 3 + 1);
    expect(g.cells[n * 3]).toBe(g.indices.length);
    [0, 1, 2].forEach(function (lot) {
      expect(size(lot * n)).toBe(m[lot]);
      expect(size(lot * n + 1)).toBe(0);
      expect(size(lot * n + n - 1)).toBe(2 * m[lot]);
    });
    g = treesOf(world(trees), KEY, 1, W, N);
    expect(g.cast).toBe(3 * m[1]);
    expect(g.indices.length - g.cast).toBe(3 * m[2]);
  });

  it("a ghost of one stands on its tile, from the place given", function () {
    var w = writer(1 << 12, 1 << 13);

    expect(
      plantedAt(w, world().terrain, OAK, null, tile(3, 5), 0, 20016, 14400),
    ).toBe(true);
    expect(w.t).toBe(plantModel(nameOf(OAK), 0).triangles * 3);
    expect(
      plantedAt(w, world().terrain, 99999, null, tile(3, 5), 0, 0, 0),
    ).toBe(false);
  });
});
