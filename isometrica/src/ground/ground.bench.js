import { test } from "vitest";
import Terrain from "../core/terrain";
import { makeEarth } from "../terragen/earth.js";
import { makeGround } from "../terragen/ground.js";
import { solidOf } from "../view3d/solidmesh";
import { DIG, Ground, ball, box, meshOf } from "./index.js";
import { colours } from "./fixtures/scenes.js";

// a chunk of the world with a cliff through it
var X = 35136,
  Y = 32880,
  base = makeGround(makeEarth()),
  by = { seed: base.seed, colours: colours };

Terrain.useGround(base);

function at(x, y) {
  return Terrain.convertToIndex(X + x, Y + y);
}

function dug(edits) {
  var g = new Ground(base.pointHeight);

  g.apply(g.plan(edits));

  return g;
}

var today = new Terrain({}),
  plain = new Ground(base.pointHeight),
  tunnel = dug([[DIG, box(X, X + 20, Y + 8, Y + 10, 33, 39)]]),
  rooms = dug(
    [0, 1, 2, 3, 4, 5].map((n) => [
      DIG,
      box(X + 2, X + 27, Y + 3 + n * 7, Y + 5 + n * 7, 20, 26),
    ]),
  ),
  owned = new Terrain({}),
  own = {};

for (var i = 0; i < 500; i++) {
  var tile = at((i % 24) * 2, Math.floor(i / 24) * 2);

  own[tile] = today.tileCorners(tile, []).map((h) => h + 2);
}
owned.own = own;
owned.owned = 500;

var shaped = new Ground(base.pointHeight);

shaped.apply({ own: own });

function mesh(ground) {
  return () => meshOf(ground, X, Y, 48, 48, by);
}

test("the store", async function ({ bench }) {
  var a = box(X, X + 1, Y + 20, Y + 21, 20, 26),
    b = ball(X + 20, Y + 20, 40, 3),
    c = ball(X + 20, Y + 20, 40, 8),
    plan = rooms.plan([[DIG, a]]),
    tiles = Array.from({ length: 2304 }, (_, n) =>
      at(n % 48, Math.floor(n / 48)),
    );

  await bench.compare(
    bench("a tile planned, among 300 dug", () => rooms.plan([[DIG, a]])),
    bench("a ball of 3 planned", () => rooms.plan([[DIG, b]])),
    bench("a ball of 8 planned", () => rooms.plan([[DIG, c]])),
    bench("after a plan, a tile asked", () =>
      rooms.after(plan).surfacesOf(tiles[0]),
    ),
    bench("a chunk's tiles asked, nothing dug", function () {
      for (var n = 0; n < 2304; n++) plain.surfacesOf(tiles[n]);
    }),
    bench("a chunk's tiles asked, 300 dug", function () {
      for (var n = 0; n < 2304; n++) rooms.surfacesOf(tiles[n]);
    }),
  );
});

test("a chunk with a cliff", async function ({ bench }) {
  await bench.compare(
    bench("today's (solidmesh), untouched", () =>
      solidOf(today, X, Y, 48, 48, colours),
    ),
    bench("untouched", mesh(plain)),
    bench("a tunnel in it", mesh(tunnel)),
    bench("300 tiles dug", mesh(rooms)),
    bench("today's, 500 tiles on corners of their own", () =>
      solidOf(owned, X, Y, 48, 48, colours),
    ),
    bench("500 tiles on corners of their own", mesh(shaped)),
  );
});
