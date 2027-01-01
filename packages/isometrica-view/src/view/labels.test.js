import { describe, expect, it } from "vitest";
import BuildingState from "isometrica/core/buildingstate";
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
    },
    o,
  );
}

// (what the words are is the game's: city-sim-rules, worth.test.js)
var play = {
  wantOf: (b) => (b.wants !== undefined ? "no " + b.wants : null),
};

describe("words over buildings (2D serviceman refresh)", () => {
  it("a site: how far along, white", () => {
    expect(
      wordsOver(
        play,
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
        play,
        building({
          level: 2,
          upgrading: () => true,
          upgradeProgress: () => 0.4,
        }),
      ),
    ).toEqual({ text: "L3 40%", colour: PROGRESS });
  });

  it("coming down, on fire, a ruin: nothing", () => {
    expect(wordsOver(play, building({ demolishing: true }))).toBe(null);
    expect(
      wordsOver(play, building({ getState: () => BuildingState.burning })),
    ).toBe(null);
    expect(
      wordsOver(play, building({ getState: () => BuildingState.ruin })),
    ).toBe(null);
  });

  it("what it goes without, red", () => {
    var w = wordsOver(play, building({ wants: "water" }));

    expect(w).toEqual({ text: "no water", colour: WARNING });
  });
});
