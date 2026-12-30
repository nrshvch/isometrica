import { describe, expect, it } from "vitest";
import { carving, leans } from "./pins.js";
import pins from "./pins.json" with { type: "json" };

describe("the cliffs", function () {
  it("lean as they did", function () {
    expect(leans()).toBe(pins.leans);
  });

  it("are carved as they were", function () {
    expect(carving()).toEqual(pins.carving);
  });
});
