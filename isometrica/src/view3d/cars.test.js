// view3d/cars: every car at one scale, its own body type's model (go3d
// step 09c: "the cars for some reason have different scales").
import { describe, expect, it } from "vitest";
import Vehicles, { modelsOf, UNITS } from "./cars";
import { TYPES } from "../shared/gen/vehicles";

var STREET = Object.keys(TYPES).filter(function (n) {
  return TYPES[n].street !== false;
});

describe("the cars' models (step 09c)", function () {
  STREET.forEach(function (name) {
    it(name + ": its generator's size at a 32nd of a tile a unit", function () {
      var T = TYPES[name],
        g = modelsOf(name)[0],
        b = g.bounds,
        long = (b[3] - b[0]) * UNITS,
        wide = (b[5] - b[2]) * UNITS;

      // the body's length and width, and no more over them than bumpers,
      // tyres and mirrors stand out (a unit and a half at most)
      expect(long).toBeGreaterThanOrEqual(T.length - 1e-3);
      expect(long).toBeLessThanOrEqual(T.length + 1.5);
      expect(wide).toBeGreaterThanOrEqual(T.width - 1e-3);
      expect(wide).toBeLessThanOrEqual(T.width + 1.5);
      // about its middle, standing on the road
      expect(Math.abs(b[0] + b[3]) * UNITS).toBeLessThan(1.5);
      expect(Math.abs(b[2] + b[5]) * UNITS).toBeLessThan(1e-3);
      expect(b[1]).toBeCloseTo(0, 5);
    });

    it(
      name + ": painted where its body is, not its glass and tyres",
      function () {
        var paint = modelsOf(name)[0].paint,
          full = 0,
          none = 0;

        for (var i = 0; i < paint.length; i++) {
          if (paint[i] === 255) full++;
          if (paint[i] === 0) none++;
        }
        expect(full).toBeGreaterThan(0);
        expect(none).toBeGreaterThan(0);
      },
    );
  });

  it("two body types of one length are not one model stretched", function () {
    var a = modelsOf("sedan")[0],
      b = modelsOf("van")[0];

    // a van stands higher than a saloon: its own boxes
    expect(b.bounds[4]).toBeGreaterThan(a.bounds[4] * 1.2);
  });
});

describe("the cars drawn (step 09c)", function () {
  it("every instance of every type has the scale 1 on each axis", function () {
    var flat = {
        surface: function () {
          return [3, 3, 4, 4];
        },
      },
      traffic = {
        agents: STREET.map(function (name, i) {
          return {
            asleep: false,
            slot: 0,
            color: "red",
            type: { name: name, length: TYPES[name].length / UNITS },
            driver: {
              x: 10 + i,
              y: 20,
              hx: i % 2 ? 0.6 : 0,
              hy: i % 2 ? 0.8 : 1,
            },
          };
        }),
        regions: { made: new Set([7]) },
        store: { cols: { region: [7] } },
        root: {
          core: { terrain: null },
          roadman: {
            anyRoad: function () {
              return flat;
            },
          },
        },
      },
      v = new Vehicles();

    expect(v.update(traffic, 50)).toBe(true);
    expect(v.count).toBe(STREET.length);

    var scales = v.scales();

    expect(Object.keys(scales).sort()).toEqual(STREET.slice().sort());
    Object.keys(scales).forEach(function (name) {
      expect(scales[name][0]).toBeCloseTo(1, 5);
      expect(scales[name][1]).toBeCloseTo(1, 5);
    });
    // each where its driver is
    var at = [0, 0, 0];

    traffic.agents.forEach(function (car, i) {
      v.at(i, at);
      expect(at[0]).toBe(Math.fround(car.driver.x));
      expect(at[1]).toBe(Math.fround(car.driver.y));
    });
  });
});
