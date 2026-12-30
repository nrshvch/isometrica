import { expect, it } from "vitest";
import { DIG, Ground, box, slab } from "./index.js";
import { daylight } from "./light.js";

it("daylight fades from a mouth and is never none", function () {
  // a tunnel into a cliff at x 100
  var g = new Ground((x) => (x > 100 ? 80 : 40));

  g.apply(g.plan([[DIG, box(101, 120, 50, 51, 40, 46)]]));

  var day = daylight(g);

  expect(day(100, 50, 0)).toBe(1);
  expect(day(105, 50, 1)).toBe(1);
  expect(day(101, 50, 0)).toBe(1);
  expect(day(102, 50, 0)).toBeCloseTo(0.8);
  expect(day(104, 50, 0)).toBeCloseTo(0.512);
  for (var x = 107; x < 120; x++) expect(day(x, 50, 0)).toBe(0.35);
  // open over it, it has the sky's
  g.apply(g.plan([[DIG, box(110, 111, 50, 51, 40, 99)]]));
  day = daylight(g);
  expect(day(110, 50, 0)).toBe(1);
  expect(day(112, 50, 0)).toBeCloseTo(0.8);
});

it("light comes through an opening of four steps at both ends, not less", function () {
  [
    [4, 0.8],
    [3, 0.35],
  ].forEach(function ([high, light]) {
    // a hall behind a mouth so high
    var g = new Ground((x) => (x > 100 ? 80 : 40));

    g.apply(
      g.plan([
        [DIG, box(101, 102, 50, 51, 40, 40 + high)],
        [DIG, box(102, 110, 50, 51, 40, 46)],
      ]),
    );
    expect(daylight(g)(102, 50, 0)).toBeCloseTo(light);
    // the mouth's own air is as high: nor does that have any
    expect(daylight(g)(101, 50, 0)).toBe(high === 4 ? 1 : 0.35);
  });

  // a ceiling that comes down to one end of the way through
  var g = new Ground((x) => (x > 100 ? 80 : 40));

  g.apply(g.plan([[DIG, slab(101, 50, [40, 40, 40, 40], [46, 46, 43, 46])]]));
  expect(daylight(g)(101, 50, 0)).toBe(0.35);
});

it("the open air is looked for six tiles off, the last of them past the least light", function () {
  var g = new Ground((x) => (x > 100 ? 80 : 40)),
    asked = [];

  g.apply(g.plan([[DIG, box(101, 140, 50, 51, 40, 46)]]));

  var day = daylight({
    columnAt: function (x, y) {
      asked.push(Math.abs(x - 105) + Math.abs(y - 50));

      return g.columnAt(x, y);
    },
  });

  expect(day(105, 50, 0)).toBeCloseTo(0.4096);
  expect(day(106, 50, 0)).toBe(0.35);
  asked = [];
  expect(day(120, 50, 0)).toBe(0.35);
  expect(Math.max(...asked)).toBe(15 + 6);
  expect(Math.min(...asked)).toBe(15 - 6);
});

it("light comes in from every side by the edge the two tiles share", function () {
  [
    [-1, 0, [0, 2]],
    [0, -1, [0, 1]],
    [1, 0, [1, 3]],
    [0, 1, [2, 3]],
  ].forEach(function ([dx, dy, near]) {
    // rock, a low tile beside a way in, both open enough at that edge alone
    var g = new Ground(() => 80),
      far = [0, 1, 2, 3].map((k) => !near.includes(k)),
      low = far.map((is) => (is ? 40 : 44)),
      out = [((50 + dy) << 16) ^ (100 + dx)];

    g.apply({ own: { [out]: low } });
    g.apply(
      g.plan([
        [
          DIG,
          slab(
            100,
            50,
            [40, 40, 40, 40],
            far.map((is) => (is ? 43 : 48)),
          ),
        ],
      ]),
    );
    expect(daylight(g)(100, 50, 0), [dx, dy].join()).toBe(1);
  });
});
