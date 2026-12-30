import { describe, expect, it } from "vitest";
import { makeEarth } from "../src/earth.js";
import { BLOCK, makeGround, workBlock } from "../src/ground.js";
import { block, hash } from "./pins.js";
import pins from "./pins.json" with { type: "json" };
import { pinned } from "./seed.js";

var pin = pins.seeds[1],
  places = Object.values(pin.places),
  // another seed's Earth made first, and this one with no seed asked for
  other = makeEarth({ seed: 2 }),
  earth = makeEarth();

pinned(1, earth);
pinned(2, other);

// a block by a point at a time, as the world asks
function byPoints(ground, at) {
  var out = new Int16Array(BLOCK * BLOCK);

  for (var k = 0; k < out.length; k++)
    out[k] = ground.pointHeight(
      at[0] * BLOCK + (k % BLOCK),
      at[1] * BLOCK + Math.floor(k / BLOCK),
    );

  return hash(out);
}

describe("the world players have", function () {
  it("is seed 1's, the one made with no seed", function () {
    expect(earth.seed).toBe(1);
  });

  it("is the same whatever is asked first", function () {
    var there = makeGround(earth),
      back = makeGround(earth);

    places.forEach((at) => expect(byPoints(there, at)).toBe(at[2]));
    places
      .slice()
      .reverse()
      .forEach(function (at) {
        // what else is asked, of another world too, leaves no trace
        other.raw(at[0] * BLOCK, at[1] * BLOCK);
        earth.raw(at[0] * BLOCK, at[1] * BLOCK);
        earth.water(at[0] * BLOCK, at[1] * BLOCK);
        block(other, at);
        expect(byPoints(back, at)).toBe(at[2]);
      });
  });

  it("is the same from a block handed in, and one next to it asked by turns", function () {
    var at = pin.places.mountain,
      ground = makeGround(earth),
      whole = workBlock(earth, at[0], at[1]),
      x = (at[0] + 1) * BLOCK,
      y = at[1] * BLOCK;

    ground.put(at[0], at[1], whole);
    for (var k = 0; k < BLOCK; k++) {
      expect(ground.pointHeight(x - 1, y + k)).toBe(whole[k * BLOCK + 63]);
      ground.pointHeight(x, y + k);
    }
    expect(byPoints(ground, at)).toBe(at[2]);
    expect(ground.counts).toEqual({ worked: 1, put: 1 });
  });

  it("is the same once a block was let go and is worked out again", function () {
    var ground = makeGround({
        seed: 1,
        height: (x, y) => ((x * 7 + y * 13) % 5) + 1,
      }),
      first = byPoints(ground, [3, 5]);

    for (var bx = 10; bx < 10 + 1100; bx++) ground.pointHeight(bx * BLOCK, 0);
    expect(ground.has(3, 5)).toBe(false);
    expect(byPoints(ground, [3, 5])).toBe(first);
  });
});
