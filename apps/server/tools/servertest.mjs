/**
 * The world on the server, tried: the game built and served with its world's
 * server beside it, on this machine (wrangler dev --local, as dev:shares; a
 * storage of its own, gone after), and two pages on ?server=on, each a fresh
 * profile on the same city - each builds a road, and sees the other's; once both
 * have gone, a third page finds both, kept by the share; then a client from
 * node clears ground over the edge of two shares. Exits 1 if not. Whatever is
 * waited for is waited for so long and no longer: it fails, it does not hang.
 *
 *   node tools/servertest.mjs [http://localhost:8787] [--seed=9] [--edge=<city>]
 *
 * With an address: against the server there (`npm run dev:shares`), whose
 * storage is kept - so another town every time, unless --seed. --edge: the part
 * from node alone, on a city the pages made there before.
 *
 * The page stands on Terragen's Earth, the server on the core's noise
 * (docs/restructure/PLAN.md): the roads here are put where both would have one,
 * and that they part anywhere else is a check of its own, known to be wrong.
 *
 * See apps/server/.claude/skills/server.
 */
/* global world3d */
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import { createServer } from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { takes, whole } from "isometrica/tools/args";
import { flag, launch, seeded } from "isometrica/tools/world/page";
import { loader } from "isometrica/tools/coreloader";
import { worldOptions } from "city-sim-rules";
import { rulesIn } from "city-sim-rules/tools/rules";

takes(["--seed=", "--edge="], true);

var here = path.dirname(fileURLToPath(import.meta.url)),
  given = process.argv.slice(2).find((a) => a[0] !== "-"),
  //only the part from node, on a city the pages made before
  edgeOnly = flag("edge", ""),
  seed = Number(flag("seed", given ? String(Date.now() % 1e9) : "9")),
  url = (given || "").replace(/\/$/, ""),
  //data/buildingcode
  ROAD = 4,
  //how long an answer may take, s: a page drawing in software on a busy
  //runner is seconds a frame, and hears the server between them
  ANSWER = 60,
  failures = 0,
  vite = null,
  server = null;

whole("seed", seed, 0);
if (edgeOnly && !given) {
  console.error("FAIL --edge is a city of a server running: its address too");
  process.exit(1);
}

function check(ok, what) {
  console.log((ok ? "ok   " : "FAIL ") + what);
  if (!ok) failures++;
}

//a check known to fail, and why: green while it does; it holding is red, for
//this then to be made a check like the others
function known(ok, what, why) {
  if (ok) check(false, what + ": put right - known() here is to go");
  else console.log("ok   known wrong: " + what + " - " + why);
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

//what of promise, or an error saying what did not come in seconds
function within(seconds, what, promise) {
  var timer;

  return Promise.race([
    promise,
    new Promise(function (_, reject) {
      timer = setTimeout(function () {
        reject(new Error("no " + what + " in " + seconds + " s"));
      }, seconds * 1000);
    }),
  ]).finally(() => clearTimeout(timer));
}

//a port nobody has
function freePort() {
  return new Promise(function (resolve, reject) {
    var s = createServer();

    s.on("error", reject);
    s.listen(0, "127.0.0.1", function () {
      var port = s.address().port;

      s.close(() => resolve(port));
    });
  });
}

/**
 * The game built, and both Workers run on a port of their own; {url, stop}.
 * Nothing is deployed and nobody signed in to: --local.
 */
async function serve() {
  var app = path.join(here, ".."),
    game = path.join(app, "../city-sim"),
    built = spawnSync("npm", ["run", "build"], {
      cwd: game,
      encoding: "utf8",
      timeout: 300000,
    });

  if (built.status !== 0)
    throw new Error("the game did not build: " + built.stdout + built.stderr);

  var port = await freePort(),
    kept = fs.mkdtempSync(path.join(os.tmpdir(), "servertest-")),
    text = "",
    ended = false,
    child = spawn(
      "npx",
      [
        ...["wrangler", "dev", "-c", "wrangler.jsonc"],
        ...["-c", path.join("../city-sim", "wrangler.jsonc"), "--local"],
        // (by number: "localhost" may be ::1 alone)
        ...["--ip", "127.0.0.1", "--port", String(port)],
        ...["--inspector-port", "0"],
        ...["--persist-to", kept, "--show-interactive-dev-session=false"],
      ],
      {
        cwd: app,
        //a group of its own: wrangler starts others, all to be stopped
        detached: true,
        env: Object.assign({}, process.env, {
          CI: "1",
          WRANGLER_SEND_METRICS: "false",
        }),
      },
    ),
    at = "http://127.0.0.1:" + port;

  child.stdout.on("data", (d) => (text += d));
  child.stderr.on("data", (d) => (text += d));
  child.on("exit", () => (ended = true));

  function stop() {
    try {
      process.kill(-child.pid, "SIGKILL");
    } catch {
      //gone already
    }
    fs.rmSync(kept, { recursive: true, force: true, maxRetries: 5 });
  }

  for (var k = 0; k < 360 && !ended; k++) {
    var r = await fetch(at, { signal: AbortSignal.timeout(5000) }).catch(
      () => null,
    );

    if (r !== null && r.ok) return { url: at, stop: stop, said: () => text };
    await wait(500);
  }
  stop();
  throw new Error("the server did not start:\n" + text.slice(-3000));
}

async function open(browser, path, random) {
  var context = await browser.newContext({
      viewport: { width: 800, height: 600 },
    }),
    page = await context.newPage();

  page.setDefaultTimeout(120000);
  page.on("websocket", function (w) {
    console.log("     [ws] " + w.url());
  });
  page.on("pageerror", function (e) {
    console.log("     [page error] " + e.message);
  });
  if (random !== undefined) await page.addInitScript(seeded(random));
  await page.goto(url + path);
  await page.waitForFunction(
    "window.world3d && world3d.core && world3d.core.persistence.cityId() && world3d.core.cities.getCities().length > 0",
    null,
    { timeout: 240000 },
  );

  return page;
}

/**
 * Tiles of the city's share round it, nearest first, and whether a road can be built on each:
 * {tile, page, server} - as the page's world has it and as a world of the same
 * city on the server's ground does.
 */
async function tiles(page) {
  var there = await within(
      ANSWER,
      "tiles from the page",
      page.evaluate(function (ROAD) {
        var core = world3d.core,
          T = core.terrain.constructor,
          c = core.cities.getCities()[0].tile(),
          x = T.extractX(c),
          y = T.extractY(c),
          out = [];

        for (var r = 4; r < 40; r++)
          for (var dx = -r; dx <= r; dx++) {
            var t = T.convertToIndex(x + dx, y + r);

            if (core.envService.hasScenery(t)) continue;
            out.push([t, core.buildingService.test(ROAD, t, 0) === 0]);
          }

        return { tiles: out, city: c, save: core.persistence.snapshot() };
      }, ROAD),
    ),
    Logic = (await vite.ssrLoadModule("/src/core/logic.js")).default,
    { shareOfTile } = await vite.ssrLoadModule("/src/core/share.js"),
    world = new Logic({
      rules: await rulesIn(vite),
      tick: worldOptions().tick,
      saves: "servertest",
      storage: {
        getItem: () => null,
        setItem: () => {},
        removeItem: () => {},
        key: () => null,
        length: 0,
      },
      initialCity: null,
    }),
    out;

  world.driveBy();
  world.start();
  world.persistence.open("servertest01", there.save);
  out = there.tiles
    .filter((t) => shareOfTile(t[0]) === shareOfTile(there.city))
    .map((t) => ({
      tile: t[0],
      page: t[1],
      server:
        !world.envService.hasScenery(t[0]) &&
        world.buildingService.test(ROAD, t[0], 0) === 0,
    }));
  world.pause();
  world.persistence.halt();

  return out;
}

/**
 * A road ordered on a tile by a page: whether it stands in the page's copy
 * once the server's answer has come - "" - or why not.
 */
function build(page, tile, seconds) {
  return within(
    seconds + 30,
    "page to order a road",
    page.evaluate(
      function (a) {
        return new Promise(function (resolve) {
          setTimeout(resolve, a[2] * 1000, "no answer in " + a[2] + " s");
          world3d.host.command(
            { type: "build", code: a[0], tile: a[1], rotation: 0 },
            function (result) {
              resolve(
                world3d.core.buildingService.get(a[1]) !== null
                  ? ""
                  : "answered, not built: " + JSON.stringify(result),
              );
            },
          );
        });
      },
      [ROAD, tile, seconds],
    ),
  );
}

function has(page, tile) {
  return page
    .waitForFunction(
      "world3d.core.buildingService.get(" + tile + ") !== null",
      null,
      { timeout: ANSWER * 1000 },
    )
    .then(
      () => true,
      () => false,
    );
}

/**
 * From node, a client of two shares of the city (isometrica
 * core/shareclient over WebSockets): ground cleared over the edge between
 * the city's share and the one west or east of it - done in both Durable Objects,
 * the bulldozers handed from one to the other - and both copies the
 * shares' worlds once it is done.
 */
async function overTheEdge(id, apart) {
  var Share = await vite.ssrLoadModule("/src/core/share.js"),
    ShareClient = (await vite.ssrLoadModule("/src/core/shareclient.js"))
      .default,
    sockets = new Map(),
    home = -1,
    client = new ShareClient(
      Object.assign(worldOptions(), { rules: await rulesIn(vite) }),
      function (m, share) {
        //any share's server does a command: the city's, for one of none here
        (sockets.get(share) || sockets.get(home)).send(JSON.stringify(m));
      },
      0,
    );

  function connect(key) {
    return within(30, "base of share " + key, joined(key));
  }

  function joined(key) {
    return new Promise(function (resolve) {
      var ws = new WebSocket(
          url.replace(/^http/, "ws") + "/api/worlds/" + id + "/shares/" + key,
        ),
        pending = null;

      ws.binaryType = "arraybuffer";
      sockets.set(key, ws);
      ws.onerror = function (e) {
        console.log("[socket error]", key, e.message || e);
      };
      ws.onopen = function () {
        ws.send(JSON.stringify({ type: "hello", seed: null }));
      };
      ws.onmessage = function (e) {
        var now = performance.now();

        if (typeof e.data !== "string") {
          if (pending !== null) {
            pending.frames.push(e.data);
            if (pending.frames.length === pending.count) {
              client.receive(pending, now);
              pending = null;
              resolve(key);
            }
          } else
            client.receive({ type: "frame", share: key, bytes: e.data }, now);
          return;
        }

        var m = JSON.parse(e.data);

        if (m.type === "base" && m.frames === 0) {
          client.receive(
            { type: "base", share: m.share, base: m.base, frames: [] },
            now,
          );
          resolve(key);
        } else if (m.type === "base")
          pending = {
            type: "base",
            share: m.share,
            base: m.base,
            count: m.frames,
            frames: [],
          };
        else client.receive(m, now);
      };
    });
  }

  home = await within(
    30,
    "share of the city's",
    new Promise(function (resolve) {
      var ws = new WebSocket(
        url.replace(/^http/, "ws") + "/api/worlds/" + id + "/shares/home",
      );

      ws.onopen = function () {
        ws.send(JSON.stringify({ type: "hello", seed: null }));
      };
      ws.onmessage = function (e) {
        if (typeof e.data === "string" && JSON.parse(e.data).type === "base") {
          resolve(JSON.parse(e.data).share);
          ws.close();
        }
      };
    }),
  );

  var copy = (await connect(home), client.copy(home)),
    T = copy.terrain.constructor,
    tile = copy.cities.getCities()[0].tile(),
    x0 = Math.floor(T.extractX(tile) / 384) * 384,
    y = T.extractY(tile),
    best = null;

  //the patch over either edge with the most trees and stones on both sides
  var top = Math.floor(y / 384) * 384;

  for (var x of [x0, x0 + 384])
    for (var y0 = top; y0 + 4 <= top + 384; y0 += 2) {
      var tiles = [],
        left = 0,
        right = 0;

      for (var j = 0; j < 4; j++)
        for (var i = -5; i < 5; i++) {
          var t = T.convertToIndex(x + i, y0 + j);

          if (copy.envService.hasScenery(t)) {
            tiles.push(t);
            if (i < 0) left++;
            else right++;
          }
        }
      if (best === null || Math.min(left, right) > best.score)
        best = {
          tiles: tiles,
          score: Math.min(left, right),
          next: Share.shareOfTile(T.convertToIndex(x === x0 ? x0 - 1 : x, y)),
        };
    }
  if (best.score === 0)
    throw new Error("nothing to clear over the city's share's edges");
  await connect(best.next);

  var answer = null,
    nextCopy = client.copy(best.next),
    seenNext = 0,
    seenHome = 0;

  client.command({ type: "clear", tiles: best.tiles }, function (r) {
    answer = r;
  });
  for (var k = 0; k < 600; k++) {
    await wait(250);
    client.tick(performance.now());
    seenNext = Math.max(seenNext, nextCopy.works.count());
    seenHome = Math.max(seenHome, client.copy(home).works.count());
    if (
      k > 20 &&
      nextCopy.works.count() + client.copy(home).works.count() === 0 &&
      nextCopy.works.waitingCount() + client.copy(home).works.waitingCount() ===
        0
    )
      break;
  }

  check(
    seenNext > 0 &&
      seenHome > 0 &&
      nextCopy.works.count() + client.copy(home).works.count() === 0 &&
      best.tiles.every(
        (t) => !client.copy(Share.shareOfTile(t)).envService.hasScenery(t),
      ),
    "ground cleared over a share's edge from node (" +
      best.tiles.length +
      " tiles): bulldozers in the city's share (" +
      seenHome +
      " at most) and the next (" +
      seenNext +
      "), all done in " +
      k * 0.25 +
      " s",
  );
  known(
    answer !== null,
    "a client of two shares hears the answer to its command",
    "each share counts who is connected by itself, and the client goes by the " +
      "last that said (apps/server/src/shares.js who, isometrica " +
      "core/shareclient.js receive)",
  );

  var diverged = 0;

  client.copies.forEach(function (c) {
    diverged += c.mirror.diverged + c.mirror.dropped;
  });
  check(diverged === 0, "both shares' copies kept up, digests off " + diverged);
  if (apart !== undefined)
    known(
      client.copy(home).buildingService.get(apart.tile) !== null,
      "a road where only the page's ground takes one is on the server too",
      "it stands on the core's noise, the page on Terragen's Earth " +
        "(docs/restructure/PLAN.md, Found)",
    );

  sockets.forEach(function (ws) {
    ws.close();
  });
  client.close();
}

async function pages(browser) {
  var a = await open(browser, "/?server=on&debug=off", seed),
    id = await a.evaluate("world3d.core.persistence.cityId()"),
    b = await open(browser, "/" + id + "?server=on&debug=off", seed),
    host = await a.evaluate(
      "typeof world3d.host.connect === 'function' ? 'OnServer' : 'not'",
    ),
    same = await b.evaluate("world3d.core.persistence.cityId()");

  check(
    host === "OnServer" && same === id,
    "two pages on the same city " +
      id +
      ", the world on the server (" +
      host +
      ")",
  );

  var all = await tiles(a),
    both = all.filter((t) => t.page && t.server),
    apart = all.find((t) => t.page && !t.server);

  if (both.length < 2)
    throw new Error("no two tiles by the city for a road, seed " + seed);

  var ta = both[0].tile,
    tb = both[1].tile,
    builtA = await build(a, ta, ANSWER),
    builtB = await build(b, tb, ANSWER);

  check(
    builtA === "" && builtB === "",
    "each page's road answered in its own copy" +
      (builtA || builtB ? ": " + [builtA, builtB].join(", ") : ""),
  );
  check(await has(b, ta), "page B sees the road page A built");
  check(await has(a, tb), "page A sees the road page B built");

  var state = await Promise.all(
    [a, b].map((p) =>
      within(
        ANSWER,
        "state of a page",
        p.evaluate(function () {
          var d = world3d.core.persistence.snapshot(),
            mirror = world3d.host.client.copies.get(world3d.host.home).mirror,
            ours = mirror.ours,
            theirs = mirror.theirs,
            fields = [];

          for (var r = 0; r < Math.max(ours.rows, theirs.rows); r++)
            for (var f = 0; f < ours.cols.length; f++)
              if (ours.get(r, f) !== theirs.get(r, f)) fields.push(r * 100 + f);

          return {
            buildings: d.city.buildings.length,
            named: d.named,
            version: mirror.replica.version,
            //its digest against the server's: the fields apart, but the
            //world's clock, and how far apart that is, ms
            off: fields.filter((f) => f !== 0),
            clock: mirror.ours.get(0, 0) - mirror.theirs.get(0, 0),
          };
        }),
      ),
    ),
  );

  console.log("     " + JSON.stringify(state));
  check(
    state[0].buildings === state[1].buildings &&
      state[0].version > 0 &&
      state[1].version > 0 &&
      state[0].off.length + state[1].off.length === 0,
    "both copies the same city: " +
      state[0].buildings +
      " buildings each, the server's digest but for the clock",
  );
  //(not the server's: a page slow to be joined moves its world on by itself
  //meanwhile, a tick a second - so whether it is off goes by the machine)
  if (state.some((p) => p.clock !== 0))
    console.log(
      "     known wrong: the pages' clocks are off the server's by " +
        state.map((p) => p.clock + " ms").join(" and ") +
        " (isometrica-view view/host.js, OnServer)",
    );

  //both gone: the share saved and let go of; a third page opens it again
  //from the share's storage
  await a.context().close();
  await b.context().close();
  await wait(3000);

  var c = await open(browser, "/" + id + "?server=on&debug=off", seed);

  check(
    (await has(c, ta)) && (await has(c, tb)),
    "a third page, after both left: both roads, from the share's storage",
  );
  known(
    (await build(c, -1, 5)) !== "no answer in 5 s",
    "an order for no tile is answered",
    "the share throws and says nothing (apps/server/src/shares.js, command)",
  );

  //somebody else, who was given the city's address: with nothing in their
  //browser, where the pages before had the same luck as the first
  var d = await open(browser, "/" + id + "?server=on&debug=off", seed + 1),
    homes = await Promise.all(
      [c, d].map((p) => p.evaluate("world3d.host.home")),
    );

  known(
    homes[0] === homes[1],
    "a new player at the city's address is shown the city",
    "the game puts a first town of their own under its id (city-sim " +
      "src/ui/session.js, nothingToComeBackTo), and asks for that one's share",
  );
  await d.context().close();
  if (apart !== undefined) await build(c, apart.tile, ANSWER);
  await c.context().close();

  return { id: id, apart: apart };
}

var browser = null;

["SIGINT", "SIGTERM"].forEach((signal) =>
  process.on(signal, function () {
    if (server !== null) server.stop();
    process.exit(1);
  }),
);

try {
  vite = await loader();
  if (!given) {
    server = await serve();
    url = server.url;
  }
  console.log("     " + url + ", seed " + seed);
  if (edgeOnly)
    await within(300, "end of the part from node", overTheEdge(edgeOnly));
  else {
    browser = await launch();

    var city = await within(1200, "end of the pages' part", pages(browser));

    await within(
      300,
      "end of the part from node",
      overTheEdge(city.id, city.apart),
    );
  }
} catch (e) {
  console.error("FAIL " + (e.stack || e));
  failures++;
}

if (failures > 0 && server !== null)
  console.log(
    "the server said:\n" +
      server
        .said()
        .split("\n")
        .filter((line) => !/ (200 OK|304 Not Modified) /.test(line))
        .slice(-40)
        .join("\n"),
  );
if (server !== null) server.stop();
console.log(failures > 0 ? failures + " failed" : "all good");
//(a socket or a page left open is no reason to go on)
process.exit(failures > 0 ? 1 : 0);
