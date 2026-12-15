import { describe, expect, it } from "vitest";
import Random from "../random/index.js";
import { Frontier } from "./index.js";

describe("Frontier", function () {
  it("takes the best first at temperature 0", function () {
    var f = Frontier(10, Math.random, 0);

    f.offer(3, 1);
    f.offer(7, 5);
    f.offer(1, 2);

    expect(f.size).toBe(3);
    expect([f.take(), f.take(), f.take(), f.take()]).toEqual([7, 1, 3, -1]);
    expect(f.size).toBe(0);
  });

  it("replaces an offer and skips a dropped one", function () {
    var f = Frontier(10, Math.random, 0);

    f.offer(2, 9);
    f.offer(4, 5);
    f.offer(2, 1);
    f.offer(5, 3);
    f.drop(4);

    expect(f.has(4)).toBe(false);
    expect(f.score(2)).toBe(1);
    expect(f.size).toBe(2);
    expect([f.take(), f.take(), f.take()]).toEqual([5, 2, -1]);
  });

  it("draws in proportion to exp(score / temperature)", function () {
    var random = Random(7),
      wins = 0,
      runs = 4000;

    for (var k = 0; k < runs; k++) {
      var f = Frontier(2, random.next, 1);

      f.offer(0, Math.log(3));
      f.offer(1, 0);
      if (f.take() === 0) wins++;
    }

    //3 : 1
    expect(wins / runs).toBeGreaterThan(0.72);
    expect(wins / runs).toBeLessThan(0.78);
  });

  it("is the same for the same seed", function () {
    function run() {
      var random = Random(11),
        f = Frontier(100, random.next, 2),
        out = [];

      for (var i = 0; i < 100; i++) f.offer(i, i % 7);
      for (i = 0; i < 20; i++) out.push(f.take());

      return out;
    }

    expect(run()).toEqual(run());
  });

  it("clears", function () {
    var f = Frontier(4, Math.random, 0);

    f.offer(0, 1);
    f.offer(1, 2);
    f.clear();

    expect(f.size).toBe(0);
    expect(f.take()).toBe(-1);
    f.offer(0, 1);
    expect(f.take()).toBe(0);
  });
});
