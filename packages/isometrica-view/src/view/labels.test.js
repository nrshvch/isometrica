import { describe, expect, it } from "vitest";
import BuildingState from "isometrica/core/buildingstate";
import ServiceCode from "isometrica/core/servicecode";
import { wordsOver, WARNING, PROGRESS } from "./labels";

function building(o) {
  return Object.assign(
    {
      demolishing: false,
      level: 0,
      data: {},
      getState: () => BuildingState.ready,
      getProgress: () => 1,
      upgrading: () => false,
      upgradeProgress: () => 0,
      getCity: () => null,
      jobs: () => 0,
    },
    o,
  );
}

var city = {
  missing: (b) => (b.wants === undefined ? null : b.wants),
  roadService: { cutOff: () => null },
  population: { isShortOfJobs: () => false },
};

describe("words over buildings (2D serviceman refresh)", () => {
  it("a site: how far along, white", () => {
    expect(
      wordsOver(
        city,
        building({
          getState: () => BuildingState.underConstruction,
          getProgress: () => 0.409,
        }),
      ),
    ).toEqual({ text: "40%", colour: PROGRESS });
  });

  it("a storey more going up: its level before it", () => {
    expect(
      wordsOver(
        city,
        building({
          level: 2,
          upgrading: () => true,
          upgradeProgress: () => 0.4,
        }),
      ),
    ).toEqual({ text: "L3 40%", colour: PROGRESS });
  });

  it("coming down, on fire, a ruin: nothing", () => {
    expect(wordsOver(city, building({ demolishing: true }))).toBe(null);
    expect(
      wordsOver(city, building({ getState: () => BuildingState.burning })),
    ).toBe(null);
    expect(
      wordsOver(city, building({ getState: () => BuildingState.ruin })),
    ).toBe(null);
  });

  it("what it goes without, red", () => {
    var w = wordsOver(city, building({ wants: ServiceCode.water }));

    expect(w).toEqual({ text: "no water", colour: WARNING });
  });
});
