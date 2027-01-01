/**
 * npm run test:shares - the world's shares, headless, with no server: a generated town's world
 * cut into shares (core/share, 384 tiles across), several of them run in
 * this thread by core/sharehub, and two clients (core/shareclient) looking
 * at different parts of it, subscribed to the shares their rings
 * (world-sync/interest) cover - commands from both, ground cleared over a
 * share's edge so that the bulldozers are handed from one share to the
 * next, a road built a tile beyond what one of them sees, another in a
 * share nobody looks at till one pans there, a frame lost on the way and a
 * share opened again mid-way. Checks every client's copy against the
 * shares' worlds, record by record to the byte; that every bulldozer is
 * owned by exactly one share at every frame; and that it comes out the same
 * twice. Exits 1 if not.
 *
 *   node tools/sharetest.mjs [--seconds=150] [--seed=3]
 *   node tools/sharetest.mjs --earth
 *
 * --earth: the towns of isometrica's fixtures/earth.js that say what is `shared` of them,
 * on the ground players stand on - the shares' too, as no server has it yet
 * (docs/restructure/PLAN.md) - each held to it.
 *
 * See packages/isometrica/.claude/skills/buildings/shares.md.
 */
import { createHash } from "node:crypto";
import { refuse, takes, whole } from "isometrica/tools/args";
import { loader } from "isometrica/tools/coreloader";
import { rulesIn } from "./rules.mjs";

var flag = function (name, dflt) {
    var a = process.argv.find(function (x) {
      return x.indexOf("--" + name + "=") === 0;
    });

    return a ? a.split("=")[1] : dflt;
  },
  seconds = +flag("seconds", 150),
  seed = +flag("seed", 3),
  earth = process.argv.includes("--earth");

takes(["--seconds=", "--seed=", "--earth"]);
if (earth && process.argv.length > 3)
  refuse("--earth has its own seeds, for 150 seconds");
whole("seconds", seconds, 1);
whole("seed", seed, 0);

//a frame of real time, ms; the game time a tick is worth
var FRAME = 50,
  TICK = 300000,
  //data/buildingcode
  ROAD = 4;

var failures = 0;

function check(ok, what) {
  console.log((ok ? "ok   " : "FAIL ") + what);
  if (!ok) failures++;
}

function hash(s) {
  return createHash("sha256").update(s).digest("hex").slice(0, 16);
}

var vite = await loader(),
  load = function (p) {
    return vite.ssrLoadModule(p);
  };

var Gen = (await load("/src/citygen/index.js")).default,
  Logic = (await load("/src/core/logic.js")).default,
  ShareMod = await load("/src/core/share.js"),
  ShareHub = (await load("/src/core/sharehub.js")).default,
  ShareClient = (await load("/src/core/shareclient.js")).default,
  Regions = await load("/src/core/persistence/regions.js"),
  ErrorCode = (await load("/src/core/errorcode.js")).default,
  Interest = await load("world-sync/interest"),
  Shares = await load("world-sync/shares"),
  //the game's economy, which every world here is on
  RULES = await rulesIn(vite);

var shareOfTile = ShareMod.shareOfTile,
  recordsOf = ShareMod.recordsOf,
  SIZE = 384;

//the town, opened once in a world of its own and saved: the world the
//shares are cut from (a save of today's shape, names and all)
function townSave(real, out) {
  var world = new Logic({
    rules: RULES,
    tick: TICK,
    saves: "sharetest",
    storage: memory(),
    initialCity: null,
    now: function () {
      return real;
    },
  });

  world.driveBy();
  world.start();
  world.persistence.open("sharetest0001", out.save);

  var city = world.cities.getCities()[0];

  city.resourcesModule.addResource("money", 10000000);

  var data = world.persistence.snapshot();

  world.pause();
  world.persistence.halt();

  return { data: data, world: world };
}

var T = null;

//a Storage kept in memory
function memory() {
  var items = new Map();

  return {
    getItem: function (k) {
      return items.has(k) ? items.get(k) : null;
    },
    setItem: function (k, v) {
      items.set(k, String(v));
    },
    removeItem: function (k) {
      items.delete(k);
    },
    key: function (i) {
      return Array.from(items.keys())[i] ?? null;
    },
    get length() {
      return items.size;
    },
  };
}

//a tile on column x, the first of ys, a road can be built on: dry, nothing
//on it, not too steep
function roadAt(world, x, ys) {
  for (var k = 0; k < ys.length; k++) {
    var t = T.convertToIndex(x, ys[k]);

    if (world.buildingService.test(ROAD, t, 0) === ErrorCode.NONE) return t;
  }

  throw new Error("nowhere for a road on column " + x);
}

//the tiles of a patch w by h from x, y with trees or stones and nothing
//built on them
function patch(world, x, y, w, h) {
  var out = [];

  for (var j = 0; j < h; j++)
    for (var i = 0; i < w; i++) {
      var t = T.convertToIndex(x + i, y + j);

      if (
        world.buildingService.get(t) === null &&
        world.envService.hasScenery(t)
      )
        out.push(t);
    }

  return out;
}

/**
 * The whole run: what came of it, as text to compare twice, and the checks'
 * numbers.
 */
function run(made) {
  var real = Date.UTC(2026, 0, 1),
    elapsed = 0,
    now = function () {
      return real + elapsed;
    },
    town = townSave(real, made),
    world = town.world;

  T = world.terrain.constructor;

  var cityTile = town.data.city.tile,
    hx = T.extractX(cityTile),
    hy = T.extractY(cityTile),
    home = shareOfTile(cityTile),
    x0 = Math.floor(hx / SIZE) * SIZE,
    y0 = Math.floor(hy / SIZE) * SIZE,
    rows = [],
    ys = [],
    y;

  for (y = y0; y < y0 + SIZE; y++) rows.push(y);
  rows.sort(function (p, q) {
    return Math.abs(p - hy) - Math.abs(q - hy) || p - q;
  });
  for (y = hy - 150; y <= hy + 150; y++) ys.push(y);
  ys.sort(function (p, q) {
    return Math.abs(p - hy) - Math.abs(q - hy) || p - q;
  });

  //wooded ground over the town's share's west edge, or its east: the two
  //patches 12 by 5 over it with the most trees and stones on both sides
  //(what clearing takes away) - clearing them sends bulldozers over it
  var best = [],
    edge = -1;

  [x0, x0 + SIZE].forEach(function (x) {
    for (var k = 0; k + 5 <= SIZE; k += 3) {
      var r = y0 + k,
        tiles = patch(world, x - 6, r, 12, 5),
        left = 0,
        right = 0;

      tiles.forEach(function (t) {
        if (T.extractX(t) < x) left++;
        else right++;
      });
      best.push({ x: x, y: r, tiles: tiles, score: Math.min(left, right) });
    }
  });
  best.sort(function (p, q) {
    return q.score - p.score || p.x - q.x || p.y - q.y;
  });
  edge = best[0].x;
  best = best.filter(function (b) {
    return b.x === edge;
  });

  var across = best[0].tiles,
    wide = best.find(function (b) {
      return Math.abs(b.y - best[0].y) >= 6;
    }).tiles;

  var edgeY = T.extractY(across[0]) + 2,
    //the two shares the edge is between, and one further east nobody
    //looks at at first
    west = shareOfTile(T.convertToIndex(edge - 1, edgeY)),
    farX = x0 + 2 * SIZE + 40,
    farTile = roadAt(world, farX, ys),
    far = shareOfTile(farTile),
    //a road a tile beyond A's view
    roadA = roadAt(world, hx + 22, ys.slice(0, 30));

  var hub = new ShareHub(
    { rules: RULES, tick: TICK, saves: "sharetest", catchUp: true },
    now,
  );

  hub.open(town.data);

  //the clients: each with its own rings over the regions, its shares the
  //ones they cover (world-sync/shares Cover), its messages carried a frame on
  var partition = {
    within: function (a, b, c, e, out) {
      return Regions.TREE.within(a, b, c, e, Regions.TREE.depth, out);
    },
    bounds: Regions.TREE.bounds,
  };

  //every frame sent to them, as it goes out
  var sent = createHash("sha256");

  function client(name, box) {
    var inbox = [],
      outbox = [],
      c = {
        name: name,
        box: box,
        interest: Interest.Interest(partition, {
          rings: {
            view: { enter: 0, leave: 0 },
            near: { enter: 24, leave: 36 },
            coarse: { enter: 72, leave: 96 },
          },
          hold: 2000,
        }),
        cover: Shares.Cover(ShareMod.SHARES, Interest.COARSE),
        inbox: inbox,
        outbox: outbox,
        dropNext: false,
        dropped: 0,
        answers: [],
      };

    c.observer = c.interest.observer();
    c.shares = new ShareClient(
      { rules: RULES, tick: TICK, saves: "sharetest", catchUp: true },
      function (m) {
        outbox.push(m);
      },
    );
    c.who = hub.connect(function (m) {
      if (m.type === "frame") sent.update(new Uint8Array(m.bytes));
      inbox.push(m);
    });

    return c;
  }

  var A = client("A", [hx - 20, hy - 20, hx + 20, hy + 20]),
    B = client("B", [edge - 30, edgeY - 15, edge + 10, edgeY + 15]),
    clients = [A, B],
    added = [],
    removed = [];

  function look(c, t) {
    c.interest.look(c.observer, c.box[0], c.box[1], c.box[2], c.box[3]);

    var n = c.interest.update(t),
      ch = c.interest.changes;

    for (var i = 0; i < n; i++) c.cover.change(ch.key[i], ch.from[i], ch.to[i]);
    added.length = removed.length = 0;
    if (c.cover.take(added, removed)) c.shares.subscribe(added, removed);
  }

  function carry(c) {
    var t = elapsed,
      m;

    while ((m = c.outbox.shift()) !== undefined) hub.receive(c.who, m);
    while ((m = c.inbox.shift()) !== undefined) {
      if (m.type === "frame" && c.dropNext) {
        c.dropNext = false;
        c.dropped++;
        continue;
      }
      c.shares.receive(m, t);
    }
    c.shares.tick(t);
  }

  function send(c, command, at) {
    c.shares.command(command, function (result) {
      c.answers.push(at + " " + command.type + " " + summary(result));
    });
  }

  var plan = [
      [3, B, { type: "clear", tiles: across }],
      [4, A, { type: "build", code: ROAD, tile: roadA, rotation: 0 }],
      [6, B, { type: "clear", tiles: wide }],
      [9, A, { type: "build", code: ROAD, tile: farTile, rotation: 0 }],
    ],
    frames = Math.round((seconds * 1000) / FRAME),
    worst = { doubled: 0, wrong: 0, lost: 0 },
    crossed = new Map(),
    seenA = { road: false, far: false, farBefore: false },
    i;

  for (var f = 0; f <= frames; f++) {
    var second = (f * FRAME) / 1000;

    plan.forEach(function (p) {
      if (p[0] === second) send(p[1], p[2], p[0]);
    });

    //A pans east to the share nobody looked at, a minute in
    if (second === 60) {
      var fx = T.extractX(farTile),
        fy = T.extractY(farTile);

      seenA.farBefore = A.shares.copy(far) !== null;
      A.box = [fx - 30, fy - 20, fx - 2, fy + 20];
    }
    //a frame of the town's share lost on the way to B; the town's share
    //opened again (a new base for every copy)
    if (second === 20) B.dropNext = true;
    if (second === 45) hub.shares.get(home).feed.due = true;

    clients.forEach(function (c) {
      look(c, elapsed);
      carry(c);
    });

    elapsed += FRAME;
    hub.run(FRAME);

    var seen = hub.audit();

    worst.doubled = Math.max(worst.doubled, seen.doubled.length);
    worst.wrong = Math.max(worst.wrong, seen.wrong.length);
    worst.lost = Math.max(worst.lost, seen.owned - seen.dozers);
    hub.shares.forEach(function (share) {
      share.dozers().forEach(function (name) {
        var s = crossed.get(name) || new Set();

        s.add(share.key);
        crossed.set(name, s);
      });
    });

    if (!seenA.road) {
      var copy = A.shares.copy(home);

      seenA.road = copy !== null && copy.buildingService.get(roadA) !== null;
    }
  }

  //the last frames delivered and played
  for (i = 0; i < 3; i++)
    clients.forEach(function (c) {
      carry(c);
      elapsed += 1000;
      c.shares.tick(elapsed + 10000);
    });

  var farCopy = A.shares.copy(far);

  seenA.far = farCopy !== null && farCopy.buildingService.get(farTile) !== null;

  //every client's copy of every share it has, against the share
  var compared = 0,
    same = 0,
    regions = 0,
    off = [],
    diverged = 0,
    dropped = 0;

  clients.forEach(function (c) {
    c.shares.copies.forEach(function (copy, key) {
      var ours = recordsOf(copy.world),
        theirs = recordsOf(hub.shares.get(key).world),
        ok = ours.size === theirs.size;

      theirs.forEach(function (bytes, k) {
        var mine = ours.get(k);

        regions++;
        if (mine === undefined || Buffer.compare(mine, bytes) !== 0) ok = false;
      });
      compared++;
      if (ok) same++;
      else off.push(c.name + ":" + key);
      diverged += copy.mirror.diverged;
      dropped += copy.mirror.dropped;
    });
  });

  var multi = 0;

  crossed.forEach(function (s) {
    if (s.size > 1) multi++;
  });

  var audit = hub.audit(),
    waiting = 0,
    dozers = 0,
    all = [];

  hub.keys().forEach(function (key) {
    var share = hub.shares.get(key);

    waiting += share.world.works.waitingCount();
    dozers += share.world.works.count();
    recordsOf(share.world).forEach(function (bytes, k) {
      all.push(key + "/" + k + ":" + Buffer.from(bytes).toString("base64"));
    });
  });

  var out = {
    shares: hub.keys().length,
    home: home,
    west: west,
    far: far,
    subscribed: clients.map(function (c) {
      return c.name + " " + Array.from(c.shares.copies.keys()).join(",");
    }),
    handed: hub.handed,
    multi: multi,
    worst: worst,
    audit: audit,
    waiting: waiting,
    dozers: dozers,
    compared: compared,
    same: same,
    regions: regions,
    off: off,
    diverged: diverged,
    dropped: dropped,
    resyncs: B.shares.resyncs,
    lost: B.dropped,
    opened: A.shares.opened + B.shares.opened,
    seenA: seenA,
    answers: A.answers.concat(B.answers),
    bytes: A.shares.bytes + B.shares.bytes,
    state: hash(all.join("\n")),
    frames: sent.digest("hex").slice(0, 16),
  };

  hub.close();
  clients.forEach(function (c) {
    c.shares.close();
  });

  return out;
}

function summary(r) {
  if (r === null || r === undefined) return "-";
  if (Array.isArray(r.cleared)) return r.cleared.length + " tiles";
  if (r.error !== undefined) return "error " + r.error;
  if (r.id !== undefined) return "ok";
  return "?";
}

//a generated town in shares, twice, and checked; was(what, hash): why what it
//came to is not what it was, or ""
function shared(name, made, was) {
  var t0 = performance.now(),
    a = run(made),
    took = performance.now() - t0,
    b = run(made);

  console.log(
    name +
      a.shares +
      " shares open (" +
      a.subscribed.join("; ") +
      "), " +
      seconds +
      " s in " +
      Math.round(took) +
      " ms; answers: " +
      a.answers.join(", "),
  );
  check(
    a.compared > 0 && a.same === a.compared && a.diverged === 0,
    "every client's copy is its share's world: " +
      a.same +
      " of " +
      a.compared +
      " copies, " +
      a.regions +
      " region records to the byte" +
      (a.off.length ? " (off: " + a.off.join(", ") + ")" : "") +
      ", digests off " +
      a.diverged +
      ", " +
      Math.round(a.bytes / 1024) +
      " KB of frames",
  );
  check(
    a.handed >= 2 && a.multi >= 1,
    "bulldozers handed over a share's edge: " +
      a.handed +
      " times, " +
      a.multi +
      " of them worked in more than one share",
  );
  check(
    a.worst.doubled === 0 &&
      a.worst.wrong === 0 &&
      a.worst.lost === 0 &&
      a.audit.moving === 0,
    "every bulldozer owned by exactly one share at every frame (doubled " +
      a.worst.doubled +
      ", in a share not its owner " +
      a.worst.wrong +
      ", lost " +
      a.worst.lost +
      ")",
  );
  check(
    a.dozers === 0 && a.waiting === 0,
    "the ground over the edge cleared, every bulldozer done (" +
      a.dozers +
      " out, " +
      a.waiting +
      " tiles waiting)",
  );
  check(
    a.seenA.road,
    "a road built a tile beyond what A sees is in A's copy (its share subscribed by its rings)",
  );
  check(
    !a.seenA.farBefore && a.seenA.far,
    "a road built where nobody looked is in A's copy once A pans there (subscribed then)",
  );
  check(
    a.lost === 1 && a.resyncs === 1 && a.opened >= 5,
    "a frame lost: B's copy asked for the base again (" +
      a.resyncs +
      " resync), " +
      a.opened +
      " bases opened in all (a share opened again on the way)",
  );
  check(
    JSON.stringify(a) === JSON.stringify(b),
    "the same twice: the shares' records " + a.state + " / " + b.state,
  );
  if (was !== null) {
    var other = was("shared", a.state) || was("sent", a.frames);

    check(other === "", "what it was before" + (other ? ": " + other : ""));
  }
}

try {
  if (!earth)
    shared("", Gen({ size: "town", seed: seed, near: [31979, 27187] }), null);
  else {
    var Earth = await load("/fixtures/earth.js");

    for (let [name, place] of Object.entries(Earth.PLACES))
      if (place.shared !== undefined)
        shared(name + ": ", Earth.cityOn(place), function (what, is) {
          return Earth.pinned(place, what, is);
        });
  }
} catch (e) {
  console.error(e);
  failures++;
}

await vite.close();
if (failures > 0) {
  console.log(failures + " failed");
  process.exit(1);
}
console.log("all good");
