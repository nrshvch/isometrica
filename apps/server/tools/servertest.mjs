/**
 * The world on the server, tried in the browser: two pages on ?server=on
 * against the server run locally (`npm run dev:shares`, wrangler dev --local:
 * src/shares.js, a Durable Object a share; the game's page through it), each a fresh profile on the
 * same city - each builds a road, and sees the other's; once both have
 * gone, a third page finds both, kept by the share. Exits 1 if not.
 *
 *   node tools/servertest.mjs [http://localhost:8787]
 *
 * See apps/server/.claude/skills/server.
 */
/* global world3d */
import { launch } from "isometrica/tools/world/page";
import { loader } from "isometrica/tools/coreloader";

var given = process.argv.slice(2).filter(function (a) {
    return a.indexOf("--") !== 0;
  }),
  //only the part from node, on a city the pages made before
  edgeOnly = (
    process.argv.find(function (a) {
      return a.indexOf("--edge=") === 0;
    }) || ""
  ).slice(7),
  url = (given[0] || "http://localhost:8787").replace(/\/$/, ""),
  failures = 0;

function check(ok, what) {
  console.log((ok ? "ok   " : "FAIL ") + what);
  if (!ok) failures++;
}

async function open(browser, path) {
  var context = await browser.newContext({
      viewport: { width: 800, height: 600 },
    }),
    page = await context.newPage();

  page.on("websocket", function (w) {
    console.log("[ws]", w.url());
  });
  page.on("pageerror", function (e) {
    console.log("[page error]", e.message);
  });
  await page.goto(url + path);
  await page.waitForFunction(
    "window.world3d && world3d.core && world3d.core.persistence.cityId() && world3d.core.cities.getCities().length > 0",
    null,
    { timeout: 120000 },
  );

  return page;
}

//a tile of land with nothing on it, near the city
function free(page, skip) {
  return page.evaluate(function (skip) {
    var core = world3d.core,
      T = core.terrain.constructor,
      c = core.cities.getCities()[0].tile(),
      x = T.extractX(c),
      y = T.extractY(c);

    for (var r = 4; r < 40; r++)
      for (var dx = -r; dx <= r; dx++) {
        var t = T.convertToIndex(x + dx, y + r);

        if (
          skip.indexOf(t) === -1 &&
          core.buildingService.get(t) === null &&
          core.terrain.getTerrainType(x + dx, y + r) !== 1 &&
          !core.envService.hasScenery(t)
        )
          return t;
      }

    return -1;
  }, skip);
}

function build(page, tile) {
  return page.evaluate(function (tile) {
    return new Promise(function (resolve) {
      world3d.host.command(
        { type: "build", code: 4, tile: tile, rotation: 0 },
        function () {
          resolve(world3d.core.buildingService.get(tile) !== null);
        },
      );
    });
  }, tile);
}

function has(page, tile) {
  return page
    .waitForFunction(
      "world3d.core.buildingService.get(" + tile + ") !== null",
      null,
      { timeout: 20000 },
    )
    .then(
      function () {
        return true;
      },
      function () {
        return false;
      },
    );
}

/**
 * From node, a client of two shares of the city (isometrica
 * core/shareclient over WebSockets): ground cleared over the edge between
 * the city's share and the one west of it - done in both Durable Objects,
 * the bulldozers handed from one to the other - and both copies the
 * shares' worlds once it is done.
 */
async function overTheEdge(id) {
  var vite = await loader(),
    Share = await vite.ssrLoadModule("/src/core/share.js"),
    ShareClient = (await vite.ssrLoadModule("/src/core/shareclient.js"))
      .default,
    sockets = new Map(),
    home = -1,
    client = new ShareClient(
      { tick: 300000, saves: "city-sim.v1", catchUp: true },
      function (m, share) {
        //any share's server does a command: the city's, for one of none here
        (sockets.get(share) || sockets.get(home)).send(JSON.stringify(m));
      },
      0,
    );

  function connect(key) {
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

        if (m.type === "base")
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

  function wait(ms) {
    return new Promise(function (resolve) {
      setTimeout(resolve, ms);
    });
  }

  home = await new Promise(function (resolve) {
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
  });

  var copy = (await connect(home), client.copy(home)),
    T = copy.terrain.constructor,
    tile = copy.cities.getCities()[0].tile(),
    x0 = Math.floor(T.extractX(tile) / 384) * 384,
    y = T.extractY(tile),
    west = Share.shareOfTile(T.convertToIndex(x0 - 1, y)),
    best = null;

  await connect(west);

  //the patch over the edge with the most trees and stones on both sides
  var top = Math.floor(y / 384) * 384;

  for (var y0 = top; y0 + 4 <= top + 384; y0 += 2) {
    var tiles = [],
      left = 0,
      right = 0;

    for (var j = 0; j < 4; j++)
      for (var i = -5; i < 5; i++) {
        var t = T.convertToIndex(x0 + i, y0 + j);

        if (copy.envService.hasScenery(t)) {
          tiles.push(t);
          if (i < 0) left++;
          else right++;
        }
      }
    if (best === null || Math.min(left, right) > best.score)
      best = { tiles: tiles, score: Math.min(left, right) };
  }

  var answer = null,
    westCopy = client.copy(west),
    seenWest = 0,
    seenHome = 0;

  client.command({ type: "clear", tiles: best.tiles }, function (r) {
    answer = r;
  });
  for (var k = 0; k < 240; k++) {
    await wait(250);
    client.tick(performance.now());
    seenWest = Math.max(seenWest, westCopy.works.count());
    seenHome = Math.max(seenHome, client.copy(home).works.count());
    if (
      k > 20 &&
      westCopy.works.count() + client.copy(home).works.count() === 0 &&
      westCopy.works.waitingCount() + client.copy(home).works.waitingCount() ===
        0
    )
      break;
  }

  check(
    answer !== null &&
      answer.cleared.length > 0 &&
      seenWest > 0 &&
      seenHome > 0 &&
      westCopy.works.count() + client.copy(home).works.count() === 0,
    "ground cleared over a share's edge from node (" +
      (answer ? answer.cleared.length : 0) +
      " tiles): bulldozers in the city's share (" +
      seenHome +
      " at most) and the next (" +
      seenWest +
      "), all done in " +
      k * 0.25 +
      " s",
  );

  var diverged = 0;

  client.copies.forEach(function (c) {
    diverged += c.mirror.diverged + c.mirror.dropped;
  });
  check(diverged === 0, "both shares' copies kept up, digests off " + diverged);

  sockets.forEach(function (ws) {
    ws.close();
  });
  client.close();
  await vite.close();
}

var browser = edgeOnly ? null : await launch();

try {
  if (edgeOnly) {
    await overTheEdge(edgeOnly);
    throw null;
  }

  var a = await open(browser, "/?server=on&debug=off"),
    id = await a.evaluate("world3d.core.persistence.cityId()"),
    b = await open(browser, "/" + id + "?server=on&debug=off"),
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

  var ta = await free(a, []),
    tb = await free(b, [ta]),
    builtA = await build(a, ta),
    builtB = await build(b, tb);

  check(builtA && builtB, "each page's road answered in its own copy");
  check(await has(b, ta), "page B sees the road page A built");
  check(await has(a, tb), "page A sees the road page B built");

  var state = await Promise.all(
    [a, b].map(function (p) {
      return p.evaluate(function () {
        var d = world3d.core.persistence.snapshot();

        return {
          buildings: d.city.buildings.length,
          named: d.named,
          diverged: world3d.host.client.copies.get(world3d.host.home).mirror
            .diverged,
          version: world3d.host.client.copies.get(world3d.host.home).mirror
            .replica.version,
        };
      });
    }),
  );

  console.log(JSON.stringify(state));
  check(
    state[0].buildings === state[1].buildings &&
      state[0].diverged === 0 &&
      state[1].diverged === 0,
    "both copies the same city: " +
      state[0].buildings +
      " buildings each, digests off " +
      (state[0].diverged + state[1].diverged),
  );

  //both gone: the share saved and let go of; a third page opens it again
  //from the share's storage
  await a.context().close();
  await b.context().close();
  await new Promise(function (resolve) {
    setTimeout(resolve, 3000);
  });

  var c = await open(browser, "/" + id + "?server=on&debug=off");

  check(
    (await has(c, ta)) && (await has(c, tb)),
    "a third page, after both left: both roads, from the share's storage",
  );

  await c.context().close();
  await overTheEdge(id);
} catch (e) {
  if (e !== null) {
    console.error(e);
    failures++;
  }
}

if (browser !== null) await browser.close();
if (failures > 0) {
  console.log(failures + " failed");
  process.exit(1);
}
console.log("all good");
