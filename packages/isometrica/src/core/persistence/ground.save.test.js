import { describe, expect, it } from "vitest";
import Terrain from "../terrain";
import CityStore from "./citystore";
import CityPersistence from "./citypersistence";
import { assemble, decode, empty, encode, rowOf, split } from "./regions";
import { VERSION, refusal } from "./refusal";
import { byShare } from "../share";

var ID = "groundsave01",
  DIG = [0, 4, 4, 4, 4, -32768, 10, 10, 10, 10, -32768],
  // a tile and one a save has under 0
  T = 70000,
  FAR = Terrain.convertToIndex(3, 40000);

function memory() {
  var rows = new Map();

  return {
    rows: rows,
    getItem: (k) => (rows.has(k) ? rows.get(k) : null),
    setItem: (k, v) => rows.set(k, String(v)),
    removeItem: (k) => rows.delete(k),
  };
}

function save(terrain, more) {
  return Object.assign(
    {
      version: VERSION,
      id: ID,
      savedAt: 1,
      time: 0,
      terrain: Object.assign({ points: [], cleared: [], bare: [] }, terrain),
      city: {
        name: "Old",
        tile: T,
        population: { residents: {}, joining: 0 },
        buildings: [],
      },
      works: null,
    },
    more,
  );
}

describe("the ground in a region's save", () => {
  it("comes back, and is a record by itself", () => {
    [
      { own: [[5, 30, 30, 31, -4]] },
      {
        lean: [
          [3, 0, -2, 1, 0],
          [T, 2, 2, 0, -1],
        ],
      },
      { spans: [[FAR].concat(DIG)], names: [[FAR, 20]] },
      { sides: [[T, 8, -2, 1, 16]] },
    ].forEach((part) => {
      var p = Object.assign(empty(), part);

      expect(decode(encode(p))).toEqual(p);
    });
    expect(encode(empty())).toBe(null);
  });

  it("comes apart by region and together again, a tile's rows from below", () => {
    var over = DIG.map((h) => (h > 0 ? h + 8 : h)),
      data = save({
        points: [[T, 9]],
        own: [[5, 30, 30, 31, -4]],
        spans: [[T].concat(DIG), [T].concat(over), [FAR].concat(DIG)],
        names: [
          [T, 20],
          [T, 16],
          [FAR, 20],
        ],
      }),
      parts = split(data),
      whole = assemble(
        parts.header,
        Array.from(parts.regions.values(), (p) => decode(encode(p))),
      );

    expect(parts.regions.size).toBe(3);
    expect(whole.terrain).toEqual(data.terrain);
    expect(refusal(whole)).toBe(null);
  });
});

describe("a save there is no opening", () => {
  var HOLLOW = [T, 20, 4, 4, 4, 4, 10, 10, 10, 10];

  it("is one with tunnels of before, of a newer game, or that is not whole", () => {
    expect(refusal(save({}))).toBe(null);
    // what a city starts on, and one of before with nothing dug
    expect(refusal({ version: 1, terrain: { points: [[T, 3]] } })).toBe(null);
    expect(refusal({ city: {} })).toBe(null);
    expect(refusal(null)).toBe(null);

    expect(refusal(save({ hollows: [HOLLOW] }, { version: 1 }))).toMatch(
      /older version/,
    );
    expect(refusal(save({}, { version: VERSION + 1 }))).toMatch(/newer/);
    // a name of no air, air of no name, a house on a floor there is none of
    expect(refusal(save({ names: [[T, 20]] }))).toMatch(/damaged/);
    expect(refusal(save({ spans: [[T].concat(DIG)] }))).toMatch(/damaged/);

    var housed = save({});

    housed.city.buildings.push({ id: 1, tile: Terrain.cellOf(T, 20) });
    expect(refusal(housed)).toMatch(/damaged/);
  });

  // played last, by its own address or none: another is opened under another
  // id, and nothing written over it
  function asks(storage, id) {
    var world = {
        realNow: () => 5,
        name: () => 1,
      },
      store = new CityStore(storage, "t"),
      p = new CityPersistence(world, store, null, {
        city: { name: "Start" },
      }),
      was = new Map(storage.rows),
      opened = p.pick(id, false);

    expect(p.refused).toMatch(/older version/);
    expect(opened.data).toBe(null);
    expect(opened.saved).toBe(false);
    expect(opened.id).not.toBe(ID);
    expect(storage.rows).toEqual(was);
  }

  it("one row of before is left as it is, land with nothing on it instead", () => {
    var storage = memory(),
      store = new CityStore(storage, "t");

    store.write(ID, save({ hollows: [HOLLOW] }, { version: 1 }), "Old");
    store.setActiveCityId(ID);
    // (as it came: taken apart its tunnels would be lost)
    expect(store.byRegion(ID)).toBe(false);
    asks(storage, ID);
    asks(storage, null);
  });

  it("so is one by region, known by the kind of its record", () => {
    var storage = memory(),
      store = new CityStore(storage, "t"),
      bytes = encode(Object.assign(empty(), { sides: [[T, 1, 2, 3, 4]] })),
      kinds = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);

    store.write(ID, save({ sides: [[T, 1, 2, 3, 4]] }, { version: 1 }), "Old");
    store.setActiveCityId(ID);
    // a record of kind 17 made one of 13, what the hollows were
    for (var i = 24; i < bytes.length && kinds.getUint8(i) !== 17; i++);
    kinds.setUint8(i, 13);
    expect(decode(bytes).strange).toEqual([13]);

    for (var key of storage.rows.keys())
      if (key.indexOf("t.region.") === 0)
        storage.rows.set(key, rowOf(1, bytes));
    asks(storage, ID);
    asks(storage, null);
  });

  it("is not cut into shares without its tunnels, but thrown back", () => {
    var old = save({ hollows: [HOLLOW] }, { version: 1 });

    expect(() => byShare(old)).toThrow(/older version/);
    expect(byShare(save({ own: [[T, 30, 30, 31, -4]] })).shares.size).toBe(1);
  });

  it("a hole open to the sky has no name, and wants none", () => {
    var open = DIG.slice(0, 6).concat([32767, 32767, 32767, 32767, 32767]);

    expect(refusal(save({ spans: [[T].concat(open)] }))).toBe(null);
    expect(
      refusal(save({ spans: [[T].concat(open)], names: [[T, 20]] })),
    ).toMatch(/damaged/);
  });
});
