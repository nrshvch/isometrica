/* global console */
import { afterEach, describe, expect, it, vi } from "vitest";
import Random from "shared/random";
import FREE, { citiesOf, worldOn } from "../fixtures/freerules";
import Mirror from "isometrica/core/mirror";
import Server from "isometrica/core/server";
import Terrain from "isometrica/core/terrain";

var X = 35100,
  Y = 40000,
  // a hill 24 steps over the plain, walls round it
  high = (x, y) =>
    x >= X + 8 && x <= X + 28 && y >= Y + 6 && y <= Y + 24 ? 30 : 6;

function at(x, y) {
  return Terrain.convertToIndex(X + x, Y + y);
}

function world() {
  var rows = new Map(),
    w = worldOn(FREE)({
      tick: 300000,
      saves: "mirror",
      storage: {
        getItem: (k) => rows.get(k) ?? null,
        setItem: (k, v) => rows.set(k, v),
        removeItem: (k) => rows.delete(k),
      },
      initialCity: null,
      now: () => 1e12,
    });

  w.driveBy();
  w.start();
  w.persistence.put({
    id: "mirror000001",
    data: {
      city: { name: "", tile: at(0, 0), resources: { money: 1e12 } },
    },
    saved: false,
    now: 1e12,
    regions: [],
  });

  return w;
}

// what a player's page sends: a tunnel dug on, its floors moved, some of it
// filled, the ground pulled by it and over it
function command(random, terrain) {
  var under = terrain.hollows.all().map((o) => o.cell),
    kind = random.int(0, 5);

  if (kind < 2) {
    var y = random.int(6, 23),
      x = random.int(8, 20),
      h = random.pick([6, 6, 14, 10]);

    return {
      type: "dig",
      blocks: Array.from({ length: random.int(1, 8) }, (_, n) => [
        at(x + n, y),
        h,
      ]),
    };
  }
  if (kind === 2 && under.length > 0)
    return { type: "fill", cells: [random.pick(under)] };
  if (kind === 3 && under.length > 0)
    return {
      type: "terraform",
      tiles: [random.pick(under)],
      direction: random.pick([1, -1]),
    };

  return {
    type: "terraform",
    tiles: [at(random.int(2, 30), random.int(2, 28))],
    direction: 1,
    moves: [
      {
        by: random.pick([1, -1]) * random.int(1, 12),
        corner: random.int(-1, 3),
        sharp: random.chance(0.6),
      },
    ],
  };
}

describe("a copy of a world whose ground is dug and shaped", () => {
  afterEach(() => Terrain.useGround(null));

  it("is the server's after every command, and says when it is not", () => {
    Terrain.useGround({ seed: 1, pointHeight: high, roughHeight: high });

    var random = Random(5),
      server = new Server(world()),
      theirs = server.world,
      ours = world(),
      mirror = new Mirror(ours, false),
      city = citiesOf(theirs).getCities()[0].id(),
      done = 0,
      most = 0;

    function play() {
      if (server.flush() !== null)
        expect(mirror.apply(server.writer.copy())).toBe(true);
    }

    for (var n = 0; n < 250; n++) {
      var c = Object.assign({ city: city }, command(random, theirs.terrain)),
        r = server.receive(JSON.stringify(c), n);

      if (!r.error) done++;
      // (the digest goes with a tick)
      server.run(1000);
      play();
      most = Math.max(most, theirs.terrain.hollows.size());
      expect(ours.terrain.digest()).toEqual(theirs.terrain.digest());
    }
    expect(ours.terrain.save()).toEqual(theirs.terrain.save());
    expect(mirror.diverged).toBe(0);
    expect(done).toBeGreaterThan(120);
    expect(most).toBeGreaterThan(20);
    expect(theirs.terrain.save().own.length).toBeGreaterThan(20);
    expect(theirs.terrain.save().lean.length).toBeGreaterThan(5);

    // a copy opened from its save has the same
    var again = new Terrain({});

    again.load(JSON.parse(JSON.stringify(theirs.terrain.save())));
    expect(again.digest()).toEqual(theirs.terrain.digest());

    // a step of one grid point gone another way is noticed
    var warned = vi.spyOn(console, "warn").mockImplementation(() => {});

    ours.terrain.store.apply({ points: { [at(60, 60)]: 7 } });
    server.run(1000);
    play();
    expect(mirror.diverged).toBe(1);
    warned.mockRestore();
    theirs.pause();
    ours.pause();
  });
});
