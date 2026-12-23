import { describe, expect, it } from "vitest";
import {
  model,
  bySize,
  largest,
  clusters,
  hulls,
  area,
  fallen,
  inside,
  pressed,
  seen,
  tinted,
} from "./index.js";

function boxes(list, cuts) {
  var n = list.length,
    o = {
      n: n,
      bounds: new Float32Array(n * 6),
      colors: new Uint8Array(n * 3),
      cutFirst: new Uint32Array(n + 1),
      planes: new Float32Array(0),
    },
    planes = [];

  list.forEach(function (b, i) {
    o.bounds.set(b.slice(0, 6), i * 6);
    o.colors.set(b[6] || [i * 40, 100, 100], i * 3);
    o.cutFirst[i] = planes.length / 4;
    ((cuts && cuts[i]) || []).forEach(function (p) {
      planes.push.apply(planes, p);
    });
  });
  o.cutFirst[n] = planes.length / 4;
  o.planes = Float32Array.from(planes);
  return o;
}

// the volume a closed surface holds (divergence theorem) and its area
function measure(g) {
  var p = g.positions,
    idx = g.indices,
    vol = 0,
    surf = 0;

  for (var t = 0; t < idx.length; t += 3) {
    var a = idx[t] * 3,
      b = idx[t + 1] * 3,
      c = idx[t + 2] * 3,
      ux = p[b] - p[a],
      uy = p[b + 1] - p[a + 1],
      uz = p[b + 2] - p[a + 2],
      vx = p[c] - p[a],
      vy = p[c + 1] - p[a + 1],
      vz = p[c + 2] - p[a + 2],
      nx = uy * vz - uz * vy,
      ny = uz * vx - ux * vz,
      nz = ux * vy - uy * vx;

    surf += Math.hypot(nx, ny, nz) / 2;
    vol += (p[a] * nx + p[a + 1] * ny + p[a + 2] * nz) / 6;
  }
  return { volume: vol, area: surf };
}

describe("model", function () {
  it("a box is 12 triangles, closed, outward", function () {
    var g = model(boxes([[0, 0, 0, 1, 2, 3]]));

    expect(g.triangles).toBe(12);
    var m = measure(g);

    expect(m.volume).toBeCloseTo(6, 5);
    expect(m.area).toBeCloseTo(22, 5);
  });

  it("drops faces where two boxes meet", function () {
    var g = model(
        boxes([
          [0, 0, 0, 1, 1, 1],
          [1, 0, 0, 2, 1, 1],
        ]),
      ),
      m = measure(g);

    expect(m.area).toBeCloseTo(10, 5);
    expect(m.volume).toBeCloseTo(2, 5);
  });

  it("exact: drops what is inside another, the union closed", function () {
    var o = boxes([
      [0, 0, 0, 4, 1, 4],
      [1, 0, 1, 3, 2, 3],
    ]);

    o.exact = true;
    var g = model(o),
      m = measure(g);

    // a slab with a block through it: 16 + 4 + the block's 4 over it
    expect(m.volume).toBeCloseTo(16 + 4, 5);
    expect(m.area).toBeCloseTo(2 * 16 + 4 * 4 + 4 * 2 * 1, 5);
  });

  it("not exact: a face partly inside another stays whole", function () {
    var g = model(
      boxes([
        [0, 0, 0, 4, 1, 4],
        [1, 0, 1, 3, 2, 3],
      ]),
    );

    // the slab's faces whole, the block's sides whole through it; only
    // its bottom, on the slab's bottom plane, cut out of the slab's
    expect(g.triangles).toBeLessThan(40);
  });

  it("keeps the later of two faces on one plane", function () {
    var g = model(
        boxes([
          [0, 0, 0, 2, 1, 2, [10, 10, 10]],
          [0, 0.5, 0, 1, 1, 1, [200, 0, 0]],
        ]),
      ),
      red = 0,
      top = 0;

    for (var v = 0; v < g.vertices; v++)
      if (g.normals[v * 3 + 1] > 100) {
        top++;
        if (g.colors[v * 3] === 200) red++;
      }
    expect(red).toBe(4);
    // the slab's top less the red square: pieces round it
    expect(top).toBeGreaterThan(4);
    expect(measure(g).volume).toBeCloseTo(4, 5);
  });

  it("cuts a box by planes: a gable", function () {
    // a 2 x 1 x 1 box under two slopes meeting at x 1, y 2
    var g = model(
        boxes(
          [[0, 0, 0, 2, 2, 1]],
          [
            [
              [-1, 1, 0, 1],
              [1, 1, 0, 3],
            ],
          ],
        ),
      ),
      m = measure(g);

    expect(m.volume).toBeCloseTo(2 * 1 * 1 + 1 * 1, 5);
    expect(g.triangles).toBe(2 + 2 * 3 + 2 * 2 + 2 * 2);
  });

  it("leaves out faces looking down on the floor", function () {
    var o = boxes([[0, 0, 0, 1, 1, 1]]);

    o.floor = 0;
    var g = model(o);

    expect(g.triangles).toBe(10);
    for (var v = 0; v < g.vertices; v++)
      expect(g.normals[v * 3 + 1]).toBeGreaterThan(-100);
  });

  it("scales, keeps bounds, and is the same twice", function () {
    var o = boxes([
      [0, 0, 0, 32, 12, 32],
      [4, 12, 4, 20, 20, 20],
    ]);

    o.scale = 1 / 32;
    var a = model(o),
      b = model(o);

    expect(Array.from(a.bounds)).toEqual([0, 0, 0, 1, 20 / 32, 1]);
    expect(a.positions).toEqual(b.positions);
    expect(a.indices).toEqual(b.indices);
    expect(a.details).toEqual(b.details);
  });

  it("gives each face its cell and a wall's v from its base", function () {
    var o = boxes([[0, 3, 0, 8, 15, 8]]);

    o.cells = Int16Array.from([1, 2, 3]);
    o.bases = Float32Array.from([3]);
    o.periods = Int16Array.from([12]);
    var g = model(o);

    for (var v = 0; v < g.vertices; v++) {
      var ny = g.normals[v * 3 + 1],
        cell = g.details[v * 4 + 2];

      if (Math.abs(ny) > 100) expect(cell).toBe(1);
      else {
        expect(cell).toBe(2);
        expect(g.details[v * 4 + 3]).toBe(12);
        expect([0, 96]).toContain(g.details[v * 4 + 1]);
      }
    }
  });

  it("a blob is closed and inside its box", function () {
    var o = boxes([]);

    o.blobs = Float32Array.from([0, 0, 0, 2, 2, 2]);
    o.blobColors = Uint8Array.from([0, 200, 0]);
    var g = model(o),
      m = measure(g);

    expect(g.triangles).toBe(20);
    expect(m.volume).toBeGreaterThan(1);
    expect(m.volume).toBeLessThan(8);
    for (var i = 0; i < 6; i++)
      expect(g.bounds[i]).toBeCloseTo([0, 0, 0, 2, 2, 2][i] * 1, 0);
  });
});

describe("masks", function () {
  var b = Float32Array.from([
    0, 0, 0, 10, 10, 10, 0, 0, 0, 10, 0.1, 10, 0, 0, 0, 1, 1, 1,
  ]);

  it("bySize keeps what is thick and big", function () {
    expect(Array.from(bySize(b, 3, 0.5, 5, null, new Uint8Array(3)))).toEqual([
      1, 0, 0,
    ]);
  });

  it("largest keeps the k biggest", function () {
    expect(Array.from(largest(b, 3, 2, null, new Uint8Array(3)))).toEqual([
      1, 1, 0,
    ]);
  });

  it("clusters what touches in like colours, and hulls them", function () {
    var bounds = Float32Array.from([
        0, 0, 0, 1, 1, 1, 1, 0, 0, 2, 1, 1, 5, 0, 0, 6, 1, 1, 2, 0, 0, 3, 1, 1,
      ]),
      colors = Uint8Array.from([0, 200, 0, 0, 210, 0, 0, 200, 0, 200, 0, 0]),
      ids = new Int32Array(4),
      n = clusters(bounds, colors, 4, [1, 1, 1, 1], 0.01, 30, ids);

    expect(n).toBe(3);
    expect(ids[0]).toBe(ids[1]);
    expect(ids[2]).not.toBe(ids[0]);
    expect(ids[3]).not.toBe(ids[1]);
    var h = hulls(bounds, colors, 4, ids, n);

    expect(Array.from(h.bounds.subarray(0, 6))).toEqual([0, 0, 0, 2, 1, 1]);
    expect(h.colors[1]).toBe(205);
  });

  it("area is signed by the normal", function () {
    expect(area([0, 0, 0, 1, 0, 0, 1, 1, 0], 0, 0, 1)).toBeCloseTo(0.5);
  });

  it("sliver: a board on a wall is its face alone, a thick box whole", function () {
    var wall = [0, 0, 0, 10, 10, 2],
      board = [2, 2, -0.2, 3, 8, 0],
      o = boxes([wall, board]),
      whole = model(o).triangles;

    o.sliver = 0.35;

    var g = model(o);

    // the board's four edges (8 triangles) gone, its face and the wall kept
    expect(whole - g.triangles).toBe(8);
    expect(g.triangles).toBe(12 + 2);
    // nothing of a box with no narrow face is lost
    o = boxes([wall]);
    o.sliver = 0.35;
    expect(model(o).triangles).toBe(12);
  });

  it("tops: a top's period where given, 32 where not; walls keep theirs", function () {
    var o = boxes([[0, 0, 0, 4, 2, 4]]);

    o.cells = Int16Array.from([5, 6, 7]);
    o.bases = new Float32Array(1);
    o.periods = Int16Array.from([12]);

    function periods(g) {
      var by = {};

      for (var v = 0; v < g.vertices; v++)
        by[g.details[v * 4 + 2]] = g.details[v * 4 + 3];
      return by;
    }
    expect(periods(model(o))).toEqual({ 5: 32, 6: 12 });
    o.tops = Int16Array.from([166]);
    expect(periods(model(o))).toEqual({ 5: 166, 6: 12 });
  });

  it("least and fine: what is left of a face too small or too thin is not drawn", function () {
    // a wall, a rail 0.3 thick along it (its sides 6 x 0.3) and a small
    // block (faces 0.5 x 0.5)
    var o = boxes([
        [0, 0, 0, 10, 10, 2],
        [2, 12, 0, 8, 12.3, 3],
        [20, 0, 0, 20.5, 0.5, 0.5],
      ]),
      whole = model(o).triangles;

    expect(whole).toBe(36);
    // thinner than 0.4 (area over length): the rail's long narrow faces
    // go (its top and bottom 6 x 3 stay), and the block's ends are small
    o.fine = 0.4;
    expect(model(o).triangles).toBe(12 + 4);
    // under one unit squared: the rail's ends (0.3 x 3) and the block
    o.fine = 0;
    o.least = 1;
    expect(model(o).triangles).toBe(12 + 8);
  });

  it("fallen: boxes laid flat in the lot, piled, the same twice; inside cuts", function () {
    var o = boxes([
        [0, 0, 0, 30, 1, 30],
        [5, 1, 5, 25, 14, 22],
        [4, 14, 4, 26, 20, 23],
        [28, 1, 2, 29, 9, 3],
      ]),
      opt = { lot: [0, 0, 30, 30], seed: 7, flat: 2, floor: 1 },
      f = fallen(o.bounds, o.colors, o.n, null, opt),
      again = fallen(o.bounds, o.colors, o.n, null, opt);

    expect(f.n).toBe(4);
    expect(Array.from(f.bounds)).toEqual(Array.from(again.bounds));
    // the ground stays; the rest lie in the lot, lower than they stood
    expect(Array.from(f.bounds.subarray(0, 6))).toEqual([0, 0, 0, 30, 1, 30]);
    for (var i = 1; i < f.n; i++) {
      var k = i * 6;

      expect(f.bounds[k]).toBeGreaterThanOrEqual(0);
      expect(f.bounds[k + 2]).toBeGreaterThanOrEqual(0);
      expect(f.bounds[k + 3]).toBeLessThanOrEqual(30 + 1e-4);
      expect(f.bounds[k + 5]).toBeLessThanOrEqual(30 + 1e-4);
      expect(f.bounds[k + 1]).toBeGreaterThanOrEqual(1);
      expect(f.bounds[k + 4]).toBeLessThan(8);
    }
    // lowest first: the roof last, on the walls it came down on, not in them
    expect(f.bounds[3 * 6 + 1]).toBeGreaterThanOrEqual(f.bounds[1 * 6 + 4]);
    expect(model(Object.assign(boxes([]), f)).triangles).toBeGreaterThan(0);

    var part = inside(f.bounds, f.colors, f.n, [0, 0, 0, 15, 99, 30]);

    expect(part.n).toBeGreaterThan(0);
    for (i = 0; i < part.n; i++)
      expect(part.bounds[i * 6 + 3]).toBeLessThanOrEqual(15);
  });
});

describe("pressed", function () {
  // a wall, and on its +x face: a frame, a pane on the frame, a shutter;
  // a step too deep to be paint; a band going round the wall; on its -z
  // face a beam
  var wall = [0, 0, 0, 4, 10, 20],
    frame = [4, 3, 5, 4.25, 7, 9],
    pane = [4.25, 3.5, 5.5, 4.35, 6.5, 8.5],
    shutter = [4, 3, 9.5, 4.35, 7, 11],
    step = [4, 0, 12, 5.4, 1, 16],
    band = [-0.25, 0, -0.25, 4.25, 0.8, 20.25],
    beam = [1, 0, -0.15, 1.7, 10, 0],
    list = [wall, frame, pane, shutter, step, band, beam],
    o = boxes(list);

  it("moves what lies on a wall into the wall's plane, in its order", function () {
    var count = new Int32Array(1),
      b = pressed(o.bounds, o.n, 0.65, null, 0.05, count);

    expect(count[0]).toBe(4);
    // the frame, the pane on it and the shutter end at the wall's face
    [1, 2, 3].forEach(function (i) {
      expect(b[i * 6 + 3]).toBeCloseTo(4, 5);
      expect(b[i * 6]).toBeCloseTo(3.95, 5);
      // across and up as they were
      expect(Array.from(b.subarray(i * 6 + 1, i * 6 + 3))).toEqual(
        list[i].slice(1, 3),
      );
    });
    // the beam on the face looking down z
    expect(b[6 * 6 + 2]).toBeCloseTo(0, 5);
    expect(b[6 * 6 + 5]).toBeCloseTo(0.05, 5);
    // too deep, or not within the face: as they were
    expect(Array.from(b.subarray(24, 30))).toEqual(
      Array.from(o.bounds.subarray(24, 30)),
    );
    expect(Array.from(b.subarray(30, 36))).toEqual(
      Array.from(o.bounds.subarray(30, 36)),
    );
    expect(Array.from(b.subarray(0, 6))).toEqual(wall);
  });

  it("the model then has them as paint: nothing stands out of the wall", function () {
    var p = Object.assign({}, o, {
        bounds: pressed(o.bounds, o.n, 0.65),
        keep: Uint8Array.from([1, 1, 1, 1, 0, 0, 0]),
      }),
      g = model(p),
      seen = new Set();

    // every vertex within the wall
    for (var v = 0; v < g.vertices; v++) {
      expect(g.positions[v * 3]).toBeLessThanOrEqual(4 + 1e-5);
      if (Math.abs(g.positions[v * 3] - 4) < 1e-5 && g.normals[v * 3] > 100)
        seen.add(g.colors[v * 3]);
    }
    // on the wall's face the wall, the frame, the pane and the shutter
    // each show, one plane
    expect(seen.size).toBe(4);
    // and the face's area is the wall's: each piece once, none twice
    var m = measure(g);

    expect(m.volume).toBeCloseTo(4 * 10 * 20, 2);
  });

  it("leaves boxes a mask rules out, and thin hosts", function () {
    var mask = Uint8Array.from([1, 0, 1, 1, 1, 1, 1]),
      b = pressed(o.bounds, o.n, 0.65, mask);

    expect(Array.from(b.subarray(6, 12))).toEqual(
      Array.from(Float32Array.from(frame)),
    );
    // a door's frame reaching a little under the wall is pressed; a
    // board mostly off the face is not
    var doors = boxes([
        [0, 1, 0, 4, 10, 20],
        [4, 0.2, 5, 4.25, 4, 8],
        [4, 8, 19, 4.25, 9, 24],
      ]),
      d = pressed(doors.bounds, 3, 0.65);

    expect(d[6 + 3]).toBeCloseTo(4, 5);
    expect(d[12 + 3]).toBeCloseTo(4.25, 5);
    // a plate on a plate is not pressed into it
    var two = boxes([
        [0, 0, 0, 0.5, 4, 4],
        [0.5, 1, 1, 0.7, 2, 2],
      ]),
      c = pressed(two.bounds, 2, 0.65);

    expect(Array.from(c)).toEqual(Array.from(two.bounds));
  });
});

describe("seen", function () {
  // a lawn, a house on it, a window and a sill on the house, a fence rail
  // and a flower on the lawn, a far-off post (y up)
  var B = Float32Array.from([
      0, 0, 0, 32, 1, 64, 4, 1, 4, 26, 12, 22, 10, 4, 3.75, 13.5, 8, 4, 10, 3.4,
      3.4, 13.5, 4, 4, 0, 3, 40, 32, 3.5, 40.5, 5, 1, 50, 6, 2, 51, 100, 0, 100,
      101, 6, 101,
    ]),
    C = Uint8Array.from([
      120, 170, 90, 240, 236, 226, 70, 110, 160, 236, 232, 222, 110, 80, 50,
      220, 40, 40, 110, 80, 50,
    ]),
    N = 7;

  function at(scale) {
    return Array.from(
      seen(B, C, N, null, scale, 3, 0.7, 0.5, new Uint8Array(N)),
    );
  }

  it("near, all but the sill in the wall's own colour and the flower show", function () {
    expect(at(1.5)).toEqual([1, 1, 1, 0, 1, 0, 1]);
  });

  it("far off, the lawn and the house are left: what is small or fine is gone", function () {
    expect(at(0.33)).toEqual([1, 1, 0, 0, 0, 0, 0]);
  });

  it("says what each is on, and a wall takes the colour of the window dropped from it", function () {
    var hosts = new Int32Array(N),
      shows = seen(B, C, N, null, 0.33, 3, 0.7, 0.5, new Uint8Array(N), hosts),
      out = tinted(B, C, N, null, shows, hosts, new Uint8Array(N * 3));

    // what is behind each: the bigger box it touches - the house for the
    // lawn, the window and the sill, the lawn for the flower
    expect(Array.from(hosts)).toEqual([1, -1, 1, 1, -1, 0, -1]);
    // the window (14 of the house's 1352 of sides and top) and the sill
    // (1.4) mixed into the wall
    var share = (14 + 3.5 * 0.4) / 1352,
      mixed = (14 * 70 + 1.4 * 236) / 15.4;

    expect(out[3]).toBe(Math.round(240 * (1 - share) + mixed * share));
    // nothing dropped on it: as it was
    expect(Array.from(out.subarray(18, 21))).toEqual([110, 80, 50]);
    // and with all kept, every colour as it was
    expect(
      Array.from(
        tinted(
          B,
          C,
          N,
          null,
          new Uint8Array(N).fill(1),
          hosts,
          new Uint8Array(N * 3),
        ),
      ),
    ).toEqual(Array.from(C));
  });

  it("the same face shows sooner the further its colour is from what it lies on", function () {
    var c = Uint8Array.from(C),
      r = new Uint8Array(N);

    // the window, 14 units squared, at 0.6 px a unit: 5 px squared
    expect(seen(B, c, N, null, 0.6, 3, 0.7, 0.5, r)[2]).toBe(1);
    c.set([236, 232, 222], 6);
    expect(seen(B, c, N, null, 0.6, 3, 0.7, 0.5, r)[2]).toBe(0);
  });

  it("asks only about the mask's boxes, which may stand against any", function () {
    var mask = Uint8Array.from([0, 0, 1, 1, 0, 0, 0]);

    expect(
      Array.from(seen(B, C, N, mask, 1.5, 3, 0.7, 0.5, new Uint8Array(N))),
    ).toEqual([0, 0, 1, 0, 0, 0, 0]);
  });
});
