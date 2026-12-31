import { describe, expect, it } from "vitest";
import { Quadtree } from "shared/spatial";
import Random from "shared/random";
import { Cover, Feed, Follower, Owners, Shares } from "./index.js";

//regions 24 across under a root of 2^8 of them, shares 16 regions across
var DEPTH = 8,
  tree = Quadtree(0, 0, 24 * Math.pow(2, DEPTH), DEPTH),
  shares = Shares(tree, 4);

function region(x, z) {
  return tree.key(x, z, DEPTH);
}

describe("Shares", function () {
  it("is the node up levels above a region, as the tree's parent is", function () {
    var r = region(37, 200),
      p = r;

    for (var i = 0; i < 4; i++) p = tree.parent(p);
    expect(shares.shareOf(r)).toBe(p);
    expect(shares.level).toBe(DEPTH - 4);
    expect(shares.across).toBe(16);
  });

  it("puts the 16 by 16 regions of a share in it, and no other", function () {
    var out = new Float64Array(256),
      s = shares.shareOf(region(40, 70)),
      n = shares.regionsOf(s, out),
      seen = new Set();

    expect(n).toBe(256);
    for (var i = 0; i < n; i++) {
      expect(shares.shareOf(out[i])).toBe(s);
      seen.add(out[i]);
    }
    expect(seen.size).toBe(256);
    expect(shares.shareOf(region(47, 79))).toBe(s);
    expect(shares.shareOf(region(48, 79))).not.toBe(s);
    expect(shares.shareOf(region(47, 80))).not.toBe(s);
  });

  it("gives every share an index of its own", function () {
    var seen = new Set();

    for (var x = 0; x < 256; x += 16)
      for (var z = 0; z < 256; z += 16)
        seen.add(shares.index(shares.shareOf(region(x, z))));
    expect(seen.size).toBe(256);
    expect(Math.max.apply(null, Array.from(seen))).toBeLessThan(256);
  });

  it("has none for what is no region", function () {
    expect(shares.shareOf(-1)).toBe(-1);
    expect(shares.shareOf(tree.parent(region(3, 3)))).toBe(-1);
  });

  it("goes up from the regions to the root, no further either way", function () {
    expect(Shares(tree, DEPTH).level).toBe(0);
    [-1, DEPTH + 1, undefined, NaN].forEach(function (up) {
      expect(function () {
        Shares(tree, up);
      }).toThrow(/up from 0/);
    });
  });

  it("is the regions themselves with up 0", function () {
    var same = Shares(tree, 0),
      r = region(9, 9);

    expect(same.shareOf(r)).toBe(r);
  });
});

describe("Cover", function () {
  it("covers a share while any of its regions is in reach", function () {
    var cover = Cover(shares, 2),
      a = region(15, 0),
      b = region(16, 0),
      c = region(14, 0),
      added = [],
      removed = [];

    cover.change(a, 0, 3);
    cover.change(c, 0, 2);
    cover.change(b, 0, 1);
    expect(cover.take(added, removed)).toBe(true);
    expect(added).toEqual([shares.shareOf(a)]);
    expect(removed).toEqual([]);
    expect(cover.count).toBe(1);

    added.length = 0;
    cover.change(a, 3, 1);
    expect(cover.take(added, removed)).toBe(false);
    cover.change(c, 2, 0);
    cover.change(b, 1, 2);
    expect(cover.take(added, removed)).toBe(true);
    expect(added).toEqual([shares.shareOf(b)]);
    expect(removed).toEqual([shares.shareOf(a)]);
    expect(cover.has(shares.shareOf(a))).toBe(false);
    expect(cover.has(shares.shareOf(b))).toBe(true);
  });

  it("says nothing of a share come and gone between takes", function () {
    var cover = Cover(shares, 2),
      added = [],
      removed = [];

    cover.change(region(100, 100), 0, 4);
    cover.change(region(100, 100), 4, 0);
    expect(cover.take(added, removed)).toBe(false);
    expect(added.length + removed.length).toBe(0);
  });

  it("is what looking at every region says, on random changes", function () {
    var random = Random(7),
      cover = Cover(shares, 2),
      levels = new Map(),
      covered = new Set(),
      added = [],
      removed = [];

    for (var step = 0; step < 4000; step++) {
      var r = region(random.int(0, 63), random.int(0, 63)),
        from = levels.get(r) || 0,
        to = random.int(0, 4);

      levels.set(r, to);
      cover.change(r, from, to);

      if (step % 37 === 0) {
        added.length = removed.length = 0;
        cover.take(added, removed);
        added.forEach(function (s) {
          expect(covered.has(s)).toBe(false);
          covered.add(s);
        });
        removed.forEach(function (s) {
          expect(covered.has(s)).toBe(true);
          covered.delete(s);
        });

        var plain = new Set();

        levels.forEach(function (l, k) {
          if (l >= 2) plain.add(shares.shareOf(k));
        });
        expect(Array.from(covered).sort()).toEqual(Array.from(plain).sort());
        expect(cover.count).toBe(plain.size);
      }
    }
  });
});

describe("Feed", function () {
  it("keeps the frames since its base, and is due a new one", function () {
    var feed = Feed(100);

    feed.rebase({ at: 1 });
    feed.push(new Uint8Array(60));
    expect(feed.due).toBe(false);
    feed.push(new Uint8Array(60));
    expect(feed.due).toBe(true);
    expect(feed.frames.length).toBe(2);
    expect(feed.bytes).toBe(120);

    feed.rebase({ at: 2 });
    expect(feed.base).toEqual({ at: 2 });
    expect(feed.frames.length).toBe(0);
    expect(feed.due).toBe(false);
  });
});

describe("Feed, its bytes", function () {
  it("is due past its most, not at it, and counts from its base", function () {
    var feed = Feed(100);

    feed.push(new Uint8Array(100));
    expect(feed.due).toBe(false);
    feed.push(new Uint8Array(1));
    expect(feed.due).toBe(true);
    feed.rebase({});
    expect(feed.bytes).toBe(0);
    feed.push(new Uint8Array(100));
    expect(feed.bytes).toBe(100);
    expect(feed.due).toBe(false);
  });

  it("holds a megabyte unless told", function () {
    var feed = Feed();

    feed.push(new Uint8Array(1 << 20));
    expect(feed.due).toBe(false);
    feed.push(new Uint8Array(1));
    expect(feed.due).toBe(true);
  });
});

describe("Follower", function () {
  it("plays what came delay ms after, in order", function () {
    var follow = Follower(100),
      played = [];

    follow.push("a", 0);
    follow.push("b", 30);
    follow.push("c", 250);
    expect(
      follow.take(99, function (x) {
        played.push(x);
      }),
    ).toBe(0);
    follow.take(130, function (x) {
      played.push(x);
    });
    expect(played).toEqual(["a", "b"]);
    expect(follow.waiting).toBe(1);
    follow.take(1000, function (x) {
      played.push(x);
    });
    expect(played).toEqual(["a", "b", "c"]);
  });

  it("plays at once with no delay, and keeps order over many", function () {
    var follow = Follower(0),
      out = [];

    for (var i = 0; i < 500; i++) {
      follow.push(i, i);
      if (i % 7 === 0)
        follow.take(i, function (x) {
          out.push(x);
        });
    }
    follow.take(500, function (x) {
      out.push(x);
    });
    expect(out).toEqual(
      Array.from({ length: 500 }, function (_, i) {
        return i;
      }),
    );
    follow.push(1, 0);
    follow.clear();
    expect(follow.waiting).toBe(0);
  });
});

describe("Follower, over a long while", function () {
  it("plays none early, however many it has let go of", function () {
    var follow = Follower(50),
      out = [];

    //one a ms, taken as they come: item i at i + 50, never before
    for (var now = 0; now < 1000; now++) {
      follow.push(now, now);
      follow.take(now, function (i) {
        out.push(now - i);
      });
      expect(follow.waiting).toBe(Math.min(now + 1, 50));
    }
    expect(out.length).toBe(950);
    expect(new Set(out)).toEqual(new Set([50]));
  });

  it("opened again, it plays what comes after at its own time", function () {
    var follow = Follower(50),
      out = [];

    function play(x) {
      out.push(x);
    }

    follow.push("old", 0);
    follow.push("older", 0);
    follow.take(50, play);
    follow.push("waits", 60);
    follow.clear();
    out.length = 0;
    follow.push("new", 100);
    expect(follow.take(149, play)).toBe(0);
    expect(follow.take(150, play)).toBe(1);
    expect(out).toEqual(["new"]);
  });
});

describe("Owners", function () {
  it("hands an agent on: one owner at every moment", function () {
    var o = Owners();

    expect(o.place(5, 1)).toBe(true);
    expect(o.place(5, 2)).toBe(false);
    expect(o.release(5, 2, 3)).toBe(false);
    expect(o.release(5, 1, 2)).toBe(true);
    expect(o.ownerOf(5)).toBe(2);
    expect(o.isMoving(5)).toBe(true);
    expect(o.release(5, 2, 3)).toBe(false);
    expect(o.remove(5, 2)).toBe(false);
    expect(o.adopt(5, 3)).toBe(false);
    expect(o.adopt(5, 2)).toBe(true);
    expect(o.moving).toBe(0);
    expect(o.remove(5, 2)).toBe(true);
    expect(o.ownerOf(5)).toBe(-1);
    expect(o.count).toBe(0);
  });

  it("never loses nor doubles one, on random walks over shares", function () {
    var random = Random(11),
      o = Owners(),
      //where each agent really is: [share, or -1 on its way, going to]
      truth = new Map(),
      names = 0;

    for (var step = 0; step < 20000; step++) {
      var roll = random.next();

      if (roll < 0.1 || truth.size === 0) {
        var n = ++names,
          s = random.int(0, 8);

        expect(o.place(n, s)).toBe(true);
        truth.set(n, { at: s, to: -1 });
        continue;
      }

      var keys = Array.from(truth.keys()),
        a = keys[random.int(0, keys.length - 1)],
        t = truth.get(a);

      if (t.to < 0 && roll < 0.6) {
        var to = random.int(0, 8);

        //a share that does not own it lets it go: refused
        expect(o.release(a, (t.at + 1) % 9, to)).toBe(false);
        expect(o.release(a, t.at, to)).toBe(true);
        t.to = to;
      } else if (t.to >= 0 && roll < 0.9) {
        expect(o.adopt(a, (t.to + 1) % 9)).toBe(false);
        expect(o.adopt(a, t.to)).toBe(true);
        t.at = t.to;
        t.to = -1;
      } else if (t.to < 0) {
        expect(o.remove(a, t.at)).toBe(true);
        truth.delete(a);
      }

      if (step % 101 === 0) {
        var moving = 0;

        truth.forEach(function (v, k) {
          expect(o.ownerOf(k)).toBe(v.to >= 0 ? v.to : v.at);
          if (v.to >= 0) moving++;
        });
        expect(o.count).toBe(truth.size);
        expect(o.moving).toBe(moving);
      }
    }
  });
});
