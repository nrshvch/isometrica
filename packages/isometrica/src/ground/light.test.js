import { expect, it } from "vitest";
import { DIG, Ground, box, daylight } from "./index.js";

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
