/**
 * A fire answered, in the game's own client: a building near a fire station
 * (one put up by a road near the camera, if the city has none) set on fire
 * through the game's own way (client/buildman fireUp), and the world's
 * police car and fire engine (core/responders) followed every second - the
 * records and their views on screen (client/responders): out, there, the
 * road shut and the police car across it, the fire put out in time, the
 * traffic keeping out of the road shut, and all of them back in after, the
 * engines on the station's apron again. With --away, the camera is a few
 * chunks off meanwhile: the world answers all the same. Skill traffic,
 * cars.md (Called out); isometrica/docs/world.md, Measuring.
 *
 *   node tools/world/fire.mjs <url> [--away] [--for=150] [--shots=<dir>]
 */
/* global vkaria, Isometrica */
import { args, flag, launch, openWorld } from "./page.mjs";

var [url] = args(),
  away = process.argv.indexOf("--away") !== -1,
  most = +flag("for", 150),
  shots = flag("shots", null);

if (!url) {
  console.log(
    "node tools/world/fire.mjs <url> [--away] [--for=150] [--shots=<dir>]",
  );
  process.exit(2);
}

var browser = await launch(),
  page = await openWorld(browser, url, 8000, {
    id: "fireci",
    size: "city",
    seed: 7,
    near: [32768, 27000],
  });

page.on("console", function (m) {
  if (m.type() === "error") console.log("[console]", m.text());
});

//a fire station of the city's - put up by a road near the camera if it has
//none - and a building of the city's some way off it
var scene = await page.evaluate(function () {
  var C = Isometrica.Client.Config,
    p = vkaria.camera.transform.getPosition([]),
    cx = p[0] / C.tileSize,
    cy = p[2] / C.tileSize,
    city = vkaria.core.cities.getCities()[0],
    all = city.buildingService.getBuildings(),
    X = function (t) {
      return t & 0xffff;
    },
    Y = function (t) {
      return t >>> 16;
    },
    far = function (a, b) {
      return Math.abs(X(a) - X(b)) + Math.abs(Y(a) - Y(b));
    },
    stations = all.filter(function (b) {
      return b.data.station && b.getState() === 2;
    });

  if (stations.length === 0) {
    var put = null;

    vkaria.carman
      .cityRoads()
      .slice()
      .sort(function (a, b) {
        return (
          Math.abs(X(a) - cx) +
          Math.abs(Y(a) - cy) -
          Math.abs(X(b) - cx) -
          Math.abs(Y(b) - cy)
        );
      })
      .some(function (r) {
        for (var dx = -3; dx <= 1 && put === null; dx++)
          for (var dy = -3; dy <= 1 && put === null; dy++)
            for (var rot = 0; rot < 4 && put === null; rot++) {
              var t = ((Y(r) + dy) << 16) ^ (X(r) + dx);

              if (vkaria.core.buildingService.test(9322, t, rot) === 0)
                put = city.buildings.restore(9322, t, rot, true);
            }

        return put !== null;
      });
    if (put) stations = [put];
  }

  if (stations.length === 0) return null;

  var s = stations[0],
    target = null,
    best = Infinity;

  all.forEach(function (b) {
    var d = far(b.tile, s.tile);

    if (
      b !== s &&
      b.data.classCode >= 3 &&
      b.getState() === 2 &&
      !b.demolishing &&
      d >= 10 &&
      d <= s.data.station.reach - 6 &&
      Math.abs(d - 16) < best
    ) {
      best = Math.abs(d - 16);
      target = b;
    }
  });

  if (target === null) return null;

  return {
    station: s.tile,
    stationAt: [X(s.tile), Y(s.tile)],
    tile: target.tile,
    at: [X(target.tile), Y(target.tile)],
    name: target.data.name,
    apart: far(target.tile, s.tile),
  };
});

if (scene === null) {
  console.log("FAIL no fire station nor a building near one to set on fire");
  await browser.close();
  process.exit(1);
}

//the camera over a tile - or chunks off it
function look(tile, chunks, zoom) {
  return page.evaluate(
    function (a) {
      var C = Isometrica.Client.Config,
        cam = vkaria.camera.cameraScript;

      cam.lookAt(
        ((a[0] & 0xffff) + a[1] * C.chunkSize) * C.tileSize,
        (a[0] >>> 16) * C.tileSize,
      );
      if (a[2]) cam.zoom(a[2]);
    },
    [tile, chunks || 0, zoom || 0],
  );
}

await look(scene.station);
await page.waitForTimeout(3000);

//the station's engines at home, before
var before = await page.evaluate(function (station) {
  var spaces = vkaria.responders.parked.get(station);

  return spaces
    ? spaces.filter(function (p) {
        return p !== null;
      }).length
    : 0;
}, scene.station);

await look(scene.tile, away ? 6 : 0);
await page.waitForTimeout(1500);
await page.evaluate(function (t) {
  //a car of the traffic driven onto a tile once it has been shut a second:
  //not one caught on it as it was shut, nor one too close to stop - looked
  //at ten times a second
  var since = new Map(),
    caught = new Set();

  window.intoShut = new Set();
  setInterval(function () {
    var now = performance.now(),
      shut = new Set();

    vkaria.core.closures.forEach(function (tile) {
      shut.add(tile);
      if (!since.has(tile)) since.set(tile, now);
    });
    since.forEach(function (at, tile) {
      if (!shut.has(tile)) since.delete(tile);
    });
    vkaria.carman.agents.forEach(function (c) {
      if (c.slot < 0 || c.driver === null || c.responder !== -1) return;
      if (c.driver.parked) return;

      var here = c.driver.here();

      if (!shut.has(here)) return;
      if (now - since.get(here) < 1000) caught.add(c);
      else if (!caught.has(c)) window.intoShut.add(c);
    });
  }, 100);
  vkaria.buildman.fireUp(t);
}, scene.tile);

//the world's records, their views, what is shut, and the building
function snap() {
  return page.evaluate(function (a) {
    var core = vkaria.core,
      R = core.responders,
      cols = R.store.cols,
      b = core.buildingService.get(a.tile),
      now = core.time.now,
      xy = function (t) {
        return [t & 0xffff, t >>> 16];
      },
      shut = [],
      records = [],
      views = [],
      seenShut = 0;

    core.closures.forEach(function (tile) {
      shut.push(tile);
    });

    for (var i = 0; i < R.store.count; i++) {
      var s = R.store.live[i];

      records.push({
        kind: R.kinds[cols.kind[s]].name,
        phase: cols.phase[s],
        at: [+cols.x[s].toFixed(1), +cols.y[s].toFixed(1)],
        shuts: cols.shuts[s] !== -1,
      });
    }

    vkaria.carman.agents.forEach(function (c) {
      if (c.slot < 0 || c.driver === null) return;
      if (c.seenShut !== null && c.seenShut.size > 0) seenShut++;
      if (c.responder === -1) return;
      views.push({
        kind: c.type.name,
        onScene: c.onScene,
        across: c.across,
        siren: c.siren(),
        band: +c.band.toFixed(2),
        finished: c.finished,
      });
    });

    var spaces = vkaria.responders.parked.get(a.station);

    return {
      state: b ? b.getState() : -1,
      fire: b ? b.fire !== null : false,
      health: b ? Math.round(b.getHealth(now)) : 0,
      shut: shut.map(xy),
      records: records,
      views: views,
      intoShut: window.intoShut.size,
      seenShut: seenShut,
      parked: spaces
        ? spaces.filter(function (p) {
            return p !== null;
          }).length
        : 0,
    };
  }, scene);
}

var seen = {
    engineOut: false,
    policeOut: false,
    engineThere: false,
    policeThere: false,
    across: false,
    siren: false,
    putOut: false,
    health: 0,
    shut: false,
    intoShut: 0,
    seenShut: 0,
    views: 0,
    allBack: false,
  },
  shot = false,
  last = null;

for (var t = 1; t <= most; t++) {
  await page.waitForTimeout(1000);

  var s = await snap();

  last = s;
  s.records.forEach(function (r) {
    if (r.kind === "firetruck") {
      seen.engineOut = true;
      if (r.phase === 1) seen.engineThere = true;
    }
    if (r.kind === "police") {
      seen.policeOut = true;
      if (r.phase === 1) seen.policeThere = true;
    }
  });
  s.views.forEach(function (v) {
    if (v.across) seen.across = true;
    if (v.siren) seen.siren = true;
  });
  seen.views = Math.max(seen.views, s.views.length);
  if (s.shut.length > 0) seen.shut = true;
  seen.intoShut = Math.max(seen.intoShut, s.intoShut);
  seen.seenShut = Math.max(seen.seenShut, s.seenShut);
  if (!s.fire && s.state === 2 && seen.engineThere && !seen.putOut) {
    seen.putOut = true;
    seen.health = s.health;
  }

  if (t % 5 === 0 || s.records.length === 0)
    console.log(
      t + "s",
      JSON.stringify({
        state: s.state,
        fire: s.fire,
        health: s.health,
        shut: s.shut,
        records: s.records,
        views: s.views,
        parked: s.parked,
      }),
    );

  //a picture of the scene, the police car across the road
  if (shots && !shot && !away && seen.across && seen.engineThere) {
    shot = true;
    await look(scene.tile, 0, 2);
    await page.waitForTimeout(2500);
    await page.screenshot({ path: shots + "/fire-scene.png" });
  }

  if (seen.engineOut && s.records.length === 0 && s.shut.length === 0) {
    seen.allBack = true;
    break;
  }
}

//the station's engines home again: their views driven in - a while, for
//one behind its record
await look(scene.station, 0, 1);

var after = 0;

for (var w = 0; w < 20 && after < 2; w++) {
  await page.waitForTimeout(1000);
  after = await page.evaluate(function (station) {
    var spaces = vkaria.responders.parked.get(station);

    return spaces
      ? spaces.filter(function (p) {
          return p !== null;
        }).length
      : 0;
  }, scene.station);
}

if (shots) {
  await look(scene.station, 0, 2);
  await page.waitForTimeout(2500);
  await page.screenshot({ path: shots + "/fire-station.png" });
}

function line(ok, text) {
  console.log((ok ? "ok   " : "FAIL ") + text);
  return ok;
}

console.log(
  "a " +
    scene.name +
    " at " +
    scene.at +
    " set on fire, " +
    scene.apart +
    " tiles from the fire station at " +
    scene.stationAt +
    (away ? ", the camera six chunks off" : ", in sight"),
);

var good = [
  line(
    before === 2 && after === 2,
    "the station's two engines on its apron, before and after (" +
      before +
      ", " +
      after +
      (after === 2 ? ", in " + w + " s" : "") +
      ")",
  ),
  line(
    seen.engineOut && seen.policeOut && seen.engineThere && seen.policeThere,
    "an engine and a police car sent, both there",
  ),
  line(
    seen.putOut && seen.health >= 50,
    "the fire put out in time (health " + seen.health + ")",
  ),
  line(seen.shut, "the road shut by the police meanwhile"),
  line(
    away || (seen.views >= 2 && seen.across && seen.siren),
    away
      ? "nothing of it drawn, out of sight"
      : "drawn on the roads (" +
          seen.views +
          " views), the police car across the road, sirens going",
  ),
  line(
    seen.intoShut === 0,
    "no car of the traffic on the road shut (" + seen.intoShut + ")",
  ),
  line(
    seen.allBack,
    "all back in after, nothing shut" +
      (last ? " (" + last.records.length + " out)" : ""),
  ),
];

console.log(
  "cars that saw the road shut and kept out of it: at most " +
    seen.seenShut +
    " at once",
);

await browser.close();
process.exit(good.every(Boolean) ? 0 : 1);
