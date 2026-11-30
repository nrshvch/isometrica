import { test } from "vitest";
import { Quadtree } from "../spatial/index.js";
import { Cover, Follower, Owners, Shares } from "./index.js";

//the regions of a world 4096 across (24 tiles each), shares 16 across; an
//observer's rings over 400 regions, 20 of them changing a pan's step; 2000
//agents, 50 of them crossing a share's edge a step; 20 frames a second
//played behind
var DEPTH = 12,
  tree = Quadtree(0, 0, 24 * Math.pow(2, DEPTH), DEPTH),
  shares = Shares(tree, 4),
  AGENTS = 2000,
  CROSSING = 50;

test("shares", async function ({ bench }) {
  var regions = new Float64Array(400),
    i;

  for (i = 0; i < 400; i++)
    regions[i] = tree.key(2000 + (i % 20), 1500 + Math.floor(i / 20), DEPTH);

  var cover = Cover(shares, 2),
    added = [],
    removed = [],
    pan = 0;

  //the same changes worked out by looking at every region, as a Set
  var plainLevels = new Map();

  var owners = Owners(AGENTS),
    at = new Float64Array(AGENTS),
    step = 0;

  for (i = 0; i < AGENTS; i++) {
    at[i] = i % 64;
    owners.place(i + 1, at[i]);
  }

  var follow = Follower(100),
    frame = new Uint8Array(300),
    now = 0,
    played = 0,
    play = function () {
      played++;
    };

  //a pan's step: 20 of the 400 regions in reach go out of it or come in
  var plainSet = new Set();

  for (i = 0; i < 400; i++) {
    cover.change(regions[i], 0, 3);
    plainLevels.set(regions[i], 3);
  }
  cover.take(added, removed);

  await bench.compare(
    bench(
      "Cover: 20 of 400 regions' levels changed, shares come and gone",
      function () {
        var k = pan++,
          lvl = k & 1 ? 3 : 0;

        for (var j = 0; j < 20; j++) {
          var r = regions[((k >> 1) * 20 + j) % 400];

          cover.change(r, 3 - lvl, lvl);
        }
        added.length = removed.length = 0;
        cover.take(added, removed);
      },
    ),
    bench(
      "the plain way: every region's share into a Set, against the last",
      function () {
        var k = pan++,
          lvl = k & 1 ? 3 : 0,
          set = new Set();

        for (var j = 0; j < 20; j++)
          plainLevels.set(regions[((k >> 1) * 20 + j) % 400], lvl);
        plainLevels.forEach(function (l, key) {
          if (l >= 2) set.add(shares.shareOf(key));
        });
        added.length = removed.length = 0;
        set.forEach(function (sh) {
          if (!plainSet.has(sh)) added.push(sh);
        });
        plainSet.forEach(function (sh) {
          if (!set.has(sh)) removed.push(sh);
        });
        plainSet = set;
      },
    ),
  );

  await bench.compare(
    bench("Owners: 50 agents handed over a step", function () {
      step++;
      for (var j = 0; j < CROSSING; j++) {
        var a = ((step * CROSSING + j) % AGENTS) + 1,
          from = at[a - 1],
          to = (from + 1) % 64;

        owners.release(a, from, to);
        owners.adopt(a, to);
        at[a - 1] = to;
      }
    }),
    bench("Follower: a frame in, those due played", function () {
      now += 50;
      follow.push(frame, now);
      follow.take(now, play);
    }),
  );

  if (played < 0) throw new Error("never");
});
