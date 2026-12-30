import { describe, expect, it } from "vitest";
import Terrain from "../core/terrain";
import { CHANGE } from "../view/contract";
import { ACROSS, CHUNK, buffersOf, chunkOf, touched } from "./chunkmesh";
import { fieldOf } from "./fieldmesh";
import Ground from "./ground";

var at = Terrain.convertToIndex,
  // a chunk's corner, tiles, and the chunk's key
  X = CHUNK * 600,
  Y = CHUNK * 700,
  KEY = 700 * ACROSS + 600,
  colours = new Uint8Array((CHUNK + 2) * (CHUNK + 2) * 3),
  // ground.js: a chunk's state
  MESHED = 2,
  STALE = 4;

// a hill 24 steps high for 200 tiles from X - from on, the plain at 4: what
// stands there by cell, no trees
function world(built, from) {
  var core = {
    buildingService: {
      get: (cell) =>
        built && built.has(cell) ? { data: { classCode: 0 } } : null,
    },
    envService: { getTree: () => null, used: () => false },
  };

  core.terrain = new Terrain(core, (x) =>
    x >= X - (from || 20) && x <= X + 180 ? 24 : 4,
  );
  core.terrain.rock = () => 1;

  return core;
}

function dig(core, blocks) {
  var plan = core.terrain.hollows.dig(
    blocks.map(([x, y]) => [at(X + x, Y + y), 4]),
  );

  core.terrain.reshape(plan);

  return core.terrain.hollows.tilesOf(plan);
}

// how far the walls of what is dug stand off the tiles' lines, at most
function carved(g) {
  var most = 0;

  for (var v = 0; v < g.vertices; v++)
    if (g.marks[v * 4] > 0)
      [0, 2].forEach(function (k) {
        var p = g.positions[v * 3 + k];

        most = Math.max(most, Math.abs(p - Math.round(p)));
      });

  return most;
}

function same(a, b) {
  return ["positions", "normals", "colors", "indices", "marks"].every(
    function (k) {
      if (!a[k] || !b[k]) return !a[k] && !b[k];

      return a[k].length === b[k].length && a[k].every((v, i) => v === b[k][i]);
    },
  );
}

describe("fieldOf", function () {
  it("leaves flat ground to the tiles' mesh, and the noise's walls", function () {
    var core = world();

    expect(fieldOf(core, X, Y, 48, 48, colours)).toBe(null);
    expect(fieldOf(core, X - 48, Y, 48, 48, colours)).not.toBe(null);
    core.terrain.rock = () => null;
    expect(fieldOf(core, X - 48, Y, 48, 48, colours)).toBe(null);
    // but what is dug is drawn there too
    dig(core, [[-20, 5]]);
    expect(fieldOf(core, X - 48, Y, 48, 48, colours).marks).toBeDefined();
  });

  it("holds the walls round what stands on that floor, and by no other", function () {
    var room = [
        [10, 10],
        [11, 10],
        [10, 11],
        [11, 11],
      ],
      built = new Set(),
      core = world(built);

    dig(core, room);

    // (somewhere the rock's noise carves)
    expect(carved(fieldOf(core, X, Y, 48, 48, colours))).toBeGreaterThan(0.2);
    room.forEach(([x, y]) => built.add(at(X + x, Y + y)));
    expect(carved(fieldOf(core, X, Y, 48, 48, colours))).toBeGreaterThan(0.2);
    built.clear();
    room.forEach(([x, y]) =>
      built.add(core.terrain.hollows.under(at(X + x, Y + y))[0].cell),
    );
    expect(carved(fieldOf(core, X, Y, 48, 48, colours))).toBe(0);
  });

  it("casts by its walls, not by the next chunk's, and hangs no lower than the tiles' mesh", function () {
    // (the hill's wall a tile before this chunk: it is drawn as rock too)
    var core = world(null, 1),
      low = (g) =>
        g.positions.reduce((a, v, n) => (n % 3 === 1 ? Math.min(a, v) : a), 99),
      wall = chunkOf(core, KEY - 1).ground,
      near = chunkOf(core, KEY).ground,
      plain = chunkOf(core, KEY + 1).ground;

    expect(fieldOf(core, X, Y, 48, 48, colours)).not.toBe(null);
    expect(fieldOf(core, X + 48, Y, 48, 48, colours)).toBe(null);
    expect([wall.walls, wall.walled]).toEqual([0, wall.cast]);
    expect([near.walls, near.walled]).toEqual([near.cast, 0]);
    expect(low(near)).toBeCloseTo(low(plain));
    // a tunnel in it, and it casts again
    dig(core, [[10, 10]]);
    expect(chunkOf(core, KEY).ground.walled).toBeGreaterThan(0);
  });

  it("hands its marks on with a chunk's other buffers", function () {
    var core = world();

    dig(core, [[10, 10]]);

    var g = chunkOf(core, KEY).ground;

    expect(g.marks.length).toBe(g.vertices * 4);
    expect(buffersOf(g, [])).toContain(g.marks.buffer);
  });

  it("meets the tiles' mesh of the chunk beside it, height for height", function () {
    var core = world();

    // a hill's rolling top, dug into three tiles from the edge
    core.terrain.store.base = (x, y) =>
      40 + Math.round(4 * Math.sin(x / 5) + 3 * Math.cos(y / 4));
    dig(core, [
      [44, 20],
      [43, 20],
    ]);

    var dug = chunkOf(core, KEY).ground,
      plain = chunkOf(core, KEY + 1).ground;

    // the ground's points along the edge, [height, normal] by z
    function edge(g, x) {
      var out = [];

      for (var v = 0; v < g.skirt; v++)
        if (g.positions[v * 3] === x && g.normals[v * 3 + 1] > 0)
          out[g.positions[v * 3 + 2]] = [
            g.positions[v * 3 + 1],
            ...g.normals.slice(v * 3, v * 3 + 3),
          ];

      return out;
    }

    expect(dug.marks).toBeDefined();
    expect(plain.marks).toBeUndefined();
    expect(fieldOf(core, X + 48, Y, 48, 48, colours)).toBe(null);

    var ours = edge(dug, 48),
      theirs = edge(plain, 0);

    expect(ours.length).toBe(49);
    expect(ours.map((p) => p[0])).toEqual(theirs.map((p) => p[0]));
    // (their normals as the two meshes work them out: no line to be seen)
    ours.forEach(function (p, z) {
      [1, 2, 3].forEach((k) =>
        expect(Math.abs(p[k] - theirs[z][k]) / 32767).toBeLessThan(0.1),
      );
    });
  });

  it("the ground as it was keeps its hollows apart", function () {
    var core = world();

    dig(core, [[10, 10]]);

    var was = chunkOf(core, KEY, true),
      is = chunkOf(core, KEY);

    expect(was.hollows.triangles).toBeGreaterThan(0);
    expect(was.ground.marks).toBeUndefined();
    expect(is.hollows).toBe(null);
  });
});

describe("the chunks an edit of the ground marks stale", function () {
  // every chunk round the corner X, Y as it is drawn, but for its texels
  function meshes(core) {
    return [-1, 0].flatMap((j) =>
      [-1, 0].map((i) => chunkOf(core, KEY + j * ACROSS + i)),
    );
  }

  // the edits one by one, each {tiles} it changed: what was stale after it,
  // and the chunks not so that came out otherwise
  function told(core, edits) {
    var ground = new Ground(core),
      was = meshes(core),
      out = { stale: 0, odd: [] };

    edits.forEach(function (edit, step) {
      var tiles = edit(),
        is = meshes(core);

      is.forEach(function (c) {
        ground.state[c.key] = MESHED;
      });
      ground.read({
        count: tiles.length,
        tiles: tiles,
        kinds: tiles.map(() => CHANGE.GROUND),
      });
      is.forEach(function (c, k) {
        if (ground.state[c.key] & STALE) out.stale++;
        else if (!same(c.ground, was[k].ground)) out.odd.push([step, k]);
        // and none with anything dug in it is the worker's
        if (c.ground.marks && !touched(core, c.key))
          out.odd.push([step, k, "the worker's"]);
      });
      was = is;
    });
    ground.dispose();

    return out;
  }

  it("are all that come out otherwise: rooms dug and filled by an edge", function () {
    var core = world(),
      seed = 7,
      edits = [];

    function rnd(n) {
      seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff;

      return (seed >> 8) % n;
    }

    for (var n = 0; n < 25; n++) {
      var x = rnd(14) - 7,
        y = rnd(14) - 7;

      edits.push(dig.bind(null, core, [[x, y]]));
    }

    var r = told(core, edits);

    expect(r.odd).toEqual([]);
    // (and not every chunk by every edit)
    expect(r.stale).toBeGreaterThan(25);
    expect(r.stale).toBeLessThan(25 * 4);
  }, 60000);

  it("and those the daylight goes on into: a way in opened, shut, walled up", function () {
    // the cliff so many tiles from the chunks' edge, a tunnel from inside out
    for (var from of [1, 3, 5, 6, 7]) {
      var core = world(null, from),
        edits = [],
        mouth = at(X - from, Y + 9),
        before = at(X - from - 1, Y + 9);

      for (var x = 8; x >= -from; x--)
        edits.push(dig.bind(null, core, [[x, 9]]));
      edits.push(
        function () {
          var own = {};

          own[before] = [24, 24, 24, 24];
          core.terrain.store.apply({ own: own });

          return [before];
        },
        function () {
          var own = {};

          own[before] = null;
          core.terrain.store.apply({ own: own });

          return [before];
        },
        function () {
          var hollows = core.terrain.hollows;

          core.terrain.reshape(hollows.fill([hollows.under(mouth)[0].cell]));

          return [mouth];
        },
      );
      expect([from, told(core, edits).odd]).toEqual([from, []]);
    }
  }, 60000);
});
