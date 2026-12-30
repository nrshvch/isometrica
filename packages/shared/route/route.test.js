import { describe, expect, it } from "vitest";
import { Router } from "./index.js";

//a grid w x h of nodes y * w + x, four ways round; shut: nodes not to step on
function grid(w, h, shut) {
  return {
    next: function (n, out) {
      var x = n % w,
        y = (n - x) / w;

      if (x + 1 < w) out.push(n + 1);
      if (x > 0) out.push(n - 1);
      if (y + 1 < h) out.push(n + w);
      if (y > 0) out.push(n - w);
      if (shut)
        for (var i = out.length - 1; i >= 0; i--)
          if (shut.has(out[i])) out.splice(i, 1);

      return out;
    },
    cost: function () {
      return 1;
    },
    h: function (n, end) {
      return (
        Math.abs((n % w) - (end % w)) +
        Math.abs(Math.floor(n / w) - Math.floor(end / w))
      );
    },
  };
}

describe("Router find", function () {
  it("takes the cheapest way, both ends in it", function () {
    var out = Router().find(0, 24, grid(5, 5), []);

    expect(out[0]).toBe(0);
    expect(out[out.length - 1]).toBe(24);
    expect(out.length).toBe(9);
    for (var i = 1; i < out.length; i++)
      expect(grid(5, 5).h(out[i - 1], out[i])).toBe(1);
  });

  it("goes round what is shut", function () {
    //a wall down x = 2 but for its last row
    var shut = new Set([2, 7, 12, 17]),
      out = Router().find(0, 4, grid(5, 5, shut), []);

    expect(out.length).toBe(13);
    out.forEach(function (n) {
      expect(shut.has(n)).toBe(false);
    });
  });

  it("is just the start when it is the end", function () {
    expect(Router().find(7, 7, grid(5, 5), [1, 2])).toEqual([7]);
  });

  it("is empty when there is no way, or none within the limit", function () {
    var walled = grid(5, 5, new Set([2, 7, 12, 17, 22])),
      far = grid(50, 50);

    far.limit = 10;
    expect(Router().find(0, 4, walled, [])).toEqual([]);
    expect(Router().find(0, 2499, far, [])).toEqual([]);
  });

  it("weighs the costs it is given", function () {
    //the middle row is dear: the way goes round it
    var g = grid(3, 3);

    g.cost = function (a, b) {
      return a === 4 || b === 4 ? 10 : 1;
    };
    expect(Router().find(3, 5, g, [])).not.toContain(4);
  });

  it("is the same twice, a router used over again", function () {
    var r = Router(),
      g = grid(20, 20, new Set([45, 65, 85, 105])),
      a = r.find(0, 399, g, []).slice();

    r.find(399, 0, g, []);
    expect(r.find(0, 399, g, [])).toEqual(a);
  });
});

describe("Router toward", function () {
  it("steps to the neighbour nearest the end", function () {
    expect(Router().toward(0, 24, grid(5, 5), null)).toBe(1);
  });

  it("not to one it is told to avoid; -1 when all are", function () {
    var r = Router();

    expect(r.toward(0, 24, grid(5, 5), new Set([1]))).toBe(5);
    expect(r.toward(0, 24, grid(5, 5), new Set([1, 5]))).toBe(-1);
  });
});
