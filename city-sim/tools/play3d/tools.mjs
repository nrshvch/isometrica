/**
 * test:play3d's tools (go3d VERIFY L6 scenarios 4-6 and 8, L4 counts) on
 * ?view=3d through city-sim's own screens: the catalogue's cards, the
 * bar's Road, Done and Demolish, the canvas clicked and dragged - a house
 * on flat and on sloped ground through its site, a road across a slope
 * joined to the network, a building demolished and its rubble cleared, the
 * view's buildings and road strips counted against the core's, the town
 * zoomed out within its counts, the city saved and reloaded, and a save
 * made on 2D opened on 3D. See city-sim/.claude/skills/ui/SKILL.md.
 */

// the town zoomed out, at most (measured in step 06: see its report)
var FAR_CALLS = 60,
  FAR_TRIANGLES = 300000;

// what the page is asked, in it
export function helpers3() {
  var w = window.world3d;

  function core() {
    return window.world3d.core;
  }

  // how the core's buildings stand within the chunks the view shows:
  // buildings (not roads), road tiles, sites, rubble
  function counts() {
    var v = window.world3d.view,
      b = v.buildings,
      t = { buildings: 0, roads: 0, sites: 0, rubble: 0 },
      seen = new Set();

    b.slots.forEach(function (slot, key) {
      if (b.lod.shown[slot] < 0) return;
      seen.add(key);
    });
    Object.values(core().world.buildings.buildings).forEach(function (x) {
      var key =
        Math.floor((x.tile >>> 16) / 48) * Math.ceil(65536 / 48) +
        Math.floor((x.tile & 0xffff) / 48);

      if (!seen.has(key)) return;
      if (x.data.classCode === 1) t.roads++;
      else if (x.data.variantOf === 31) t.rubble++;
      else if (x.getState() === 1) t.sites++;
      else t.buildings++;
    });

    return { core: t, view: v.stats().standing };
  }

  // every car whose region is in view against its instance in the view's
  // pool, written afresh: how many, how many off their tile, and the draw
  // calls with all, one and none of them drawn
  function cars() {
    var v = window.world3d.view,
      t = window.world3d.traffic,
      ve = v.vehicles,
      at = [0, 0, 0],
      inView = 0,
      off = [];

    ve.count = -1;
    ve.update(t, v.getCamera({}).scale);
    t.agents.forEach(function (car) {
      if (car.asleep || !car.driver) return;
      if (!t.regions.made.has(t.store.cols.region[car.slot])) return;
      ve.at(inView, at);
      if (
        Math.round(at[0]) !== Math.round(car.driver.x) ||
        Math.round(at[1]) !== Math.round(car.driver.y)
      )
        off.push([car.driver.x, car.driver.y, at[0], at[1]]);
      inView++;
    });

    var mesh = ve.pool.mesh,
      n = mesh.count,
      calls = [];

    [n, Math.min(n, 1), 0].forEach(function (k) {
      mesh.count = k;
      mesh.visible = k > 0;
      v.stage.render();
      calls.push(v.stats().calls);
    });
    mesh.count = n;
    mesh.visible = true;
    v.stage.render();

    return {
      agents: t.agents.length,
      inView: inView,
      drawn: ve.count,
      off: off.length,
      firstOff: off[0] || null,
      calls: calls,
    };
  }

  window.__t = {
    counts: counts,
    cars: cars,
    cityId: function () {
      return location.pathname.split("/")[1];
    },
    // a free tile near x, y where code quotes well, flat or sloped
    spot: function (code, x, y, sloped, avoid) {
      var city = core().cities.getCity(0),
        c = [0, 0, 0, 0];

      for (var r = 2; r < 40; r++)
        for (var j = -r; j <= r; j++)
          for (var i = -r; i <= r; i++) {
            if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue;

            var tx = Math.floor(x + i),
              ty = Math.floor(y + j),
              tile = (ty << 16) ^ tx;

            if (avoid && avoid.indexOf(tile) >= 0) continue;
            core().terrain.tileCorners(tile, c);

            var slope = Math.max(...c) - Math.min(...c);

            if (Math.min(...c) <= 0 || (sloped ? slope === 0 : slope !== 0))
              continue;

            var q = city.buildingService.quoteSelection(code, [tile], 0);

            if (q.length === 1 && q[0].error === 0)
              return [tile, tx, ty, slope];
          }

      return null;
    },
    building: function (tile) {
      var b = core().buildingService.get(tile);

      return b === null
        ? null
        : {
            tile: b.tile,
            state: b.getState(),
            code: b.buildingCode,
            road: b.data.classCode === 1,
          };
    },
    // the world moved on by ms at once (core/server away)
    later: function (ms) {
      w.host.frame(ms);
    },
    probe: function (tile) {
      return w.view.probe(tile);
    },
    // a flat tile of land near x, y that the city can raise (nothing in
    // its way): [tile, x, y]
    raisable: function (x, y, avoid) {
      var city = core().cities.getCity(0),
        c = [0, 0, 0, 0];

      for (var r = 2; r < 40; r++)
        for (var j = -r; j <= r; j++)
          for (var i = -r; i <= r; i++) {
            if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue;

            var tx = Math.floor(x + i),
              ty = Math.floor(y + j),
              tile = (ty << 16) ^ tx;

            if (avoid.indexOf(tile) >= 0) continue;
            core().terrain.tileCorners(tile, c);
            if (Math.min(...c) <= 0 || Math.max(...c) !== Math.min(...c))
              continue;
            if (city.quoteTerraform([tile], 1).error === 0)
              return [tile, tx, ty];
          }

      return null;
    },
    corners: function (tile) {
      return Array.from(core().terrain.tileCorners(tile, [0, 0, 0, 0]));
    },
    active: function () {
      return w.buildman.active !== null;
    },
    words: function () {
      return w.buildman.words.slice();
    },
    // the road network: whether tile's road is one of the city's members
    joined: function (tile) {
      var city = core().cities.getCity(0),
        b = core().buildingService.get(tile);

      return b !== null && city.roads.members().indexOf(b) >= 0;
    },
    // every building and road: tile, code, state
    signature: function () {
      return Object.values(core().world.buildings.buildings)
        .map((x) => x.tile + ":" + x.buildingCode + ":" + x.getState())
        .sort();
    },
    roadsNear: function (x, y, r) {
      var out = [];

      for (var j = -r; j <= r; j++)
        for (var i = -r; i <= r; i++) {
          var t = ((Math.floor(y) + j) << 16) ^ (Math.floor(x) + i),
            b = core().buildingService.get(t);

          if (b !== null && b.data.classCode === 1)
            out.push([t, Math.floor(x) + i, Math.floor(y) + j]);
        }

      return out;
    },
  };
}

// L4 for the cars: every car in view an instance on its tile, a pool's one
// draw call however many (calls with all, one, none)
async function carsCheck(p, check, label) {
  // the traffic out on the roads first (reconciled every 500 ms)
  for (var i = 0; i < 40; i++) {
    var c = await p("window.__t.cars()");

    if (c.inView >= 4) break;
    await p("window.__p.frames(15)");
  }
  check(
    label,
    c.inView > 0 &&
      c.drawn === c.inView &&
      c.off === 0 &&
      c.calls[0] === c.calls[1] &&
      c.calls[1] === c.calls[2] + 1,
    JSON.stringify(c),
  );
}

/**
 * The scenarios on page (helpers3 put in), checked with check; at helps
 * with the camera (set, settle).
 */
export async function tools(o) {
  var page = o.page,
    check = o.check,
    base = o.base;

  await page.evaluate(helpers3);

  var p = (s, a) => page.evaluate(s, a);

  // nothing looked at (the clicks before tapped the town): the bar's
  // buttons up, not a building's
  await p("window.world3d.buildman.inspect(null)");
  var town = await p(function () {
    var c = window.world3d.player.city().center();

    return [c.x + 0.5, c.y + 0.5];
  });

  // the camera straight down over tile x, y, then a click on its middle
  async function clickTile(x, y) {
    await p(
      function (a) {
        window.__p.set({
          x: a[0] + 0.5,
          y: a[1] + 0.5,
          yaw: 0,
          tilt: 90,
          scale: 30,
        });
      },
      [x, y],
    );
    await o.settle();

    var s = await p(
      function (a) {
        return window.__p.screen(a[0] + 0.5, a[1] + 0.5, window.__p.cam().h);
      },
      [x, y],
    );

    await page.mouse.click(s[0], s[1]);
    await p("window.__p.frames(2)");
  }

  async function button(label) {
    await page
      .locator('button[aria-label="' + label + '"]')
      .first()
      .click();
    await p("window.__p.frames(2)");
  }

  // 4. a building on flat and on sloped ground, through its site: the
  // bar's Build, the catalogue's corner shop (1x1; a card builds at once),
  // placed by a tap, Done
  async function pickHouse() {
    await button("Build");
    await page.waitForSelector("h3", { timeout: 20000 });

    var names = await page.locator("button h3").allTextContents();

    for (var c = 0; c < names.length; c++) {
      if (!/^Corner shop · 1x1$/.test(names[c])) continue;
      await page.locator("button h3").nth(c).click();
      await p("window.__p.frames(2)");

      var a = await p(function () {
        var t = window.world3d.buildman.active;

        return t ? [t.code, t.selection.stepX, t.selection.stepY] : null;
      });

      if (a !== null && a[1] === 1 && a[2] === 1) return a[0];
      if (a !== null) await button("Cancel");

      return null;
    }
    await button("Close");

    return null;
  }

  var built = [];

  for (var sloped of [false, true]) {
    var code = await pickHouse(),
      spot =
        code === null
          ? null
          : await p(
              function (a) {
                return window.__t.spot(a[0], a[1], a[2], a[3], a[4]);
              },
              [code, town[0], town[1], sloped, built],
            );

    if (spot === null) {
      check(
        "4. a house on " + (sloped ? "sloped" : "flat") + " ground",
        false,
        "code " + code + ", no spot",
      );
      if (code !== null) await button("Cancel");
      continue;
    }

    await clickTile(spot[1], spot[2]);
    await button("Done");

    var site = await p("window.__t.building(" + spot[0] + ")");

    await p("window.__p.frames(3)");

    var shown = await p("window.__t.probe(" + spot[0] + ")");

    await button("Cancel");
    for (var k = 0; k < 20; k++) {
      var b = await p("window.__t.building(" + spot[0] + ")");

      if (b !== null && b.state === 2) break;
      await p("window.__t.later(600000)");
      await p("window.__p.frames(2)");
    }
    await o.settle();

    var up = await p("window.__t.building(" + spot[0] + ")"),
      after = await p("window.__t.probe(" + spot[0] + ")");

    built.push(spot[0]);
    check(
      "4. a house on " +
        (sloped ? "sloped" : "flat") +
        " ground through its site",
      site !== null &&
        site.state === 1 &&
        (shown & 2) !== 0 &&
        up !== null &&
        up.state === 2 &&
        (after & 2) !== 0,
      "code " +
        code +
        " at " +
        spot.slice(1, 3) +
        " slope " +
        spot[3] +
        ": site " +
        JSON.stringify(site) +
        ", probe " +
        shown +
        " -> " +
        after +
        ", up " +
        JSON.stringify(up),
    );
  }

  // 5. a road across a slope, joined to the network: the bar's Road from
  // a tile beside a road, pulled out by its handle across the slope
  var roads = await p(function (t) {
    return window.__t.roadsNear(t[0], t[1], 12);
  }, town);
  var laid = null;

  for (var r of roads) {
    // the free tile past a road's end, then on along that way
    for (var d of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      var a = await p(
        function (q) {
          var core = window.world3d.core,
            c = [0, 0, 0, 0],
            tiles = [],
            slope = 0;

          for (var n = 1; n <= 4; n++) {
            var x = q[0] + q[2] * n,
              y = q[1] + q[3] * n,
              t = (y << 16) ^ x;

            if (core.buildingService.get(t) !== null) return null;
            core.terrain.tileCorners(t, c);
            if (Math.min(...c) <= 0) return null;
            slope = Math.max(slope, Math.max(...c) - Math.min(...c));
            tiles.push([t, x, y]);
          }

          return slope > 0 ? tiles : null;
        },
        [r[1], r[2], d[0], d[1]],
      );

      if (a !== null) {
        laid = a;
        break;
      }
    }
    if (laid !== null) break;
  }

  if (laid === null)
    check("5. a road across a slope", false, "no sloped run beside a road");
  else {
    await button("Road");
    await clickTile(laid[0][1], laid[0][2]);

    // the handle off its far end pulled to the last tile of the run
    var ends = await p(function (q) {
      var s = window.__p.screen.bind(window.__p),
        h = window.__p.cam().h,
        dx = q[1][1] - q[0][1],
        dy = q[1][2] - q[0][2];

      return [
        s(q[0][1] + dx + 0.5, q[0][2] + dy + 0.5, h),
        // the handle stays one past the end, under the finger
        s(q[3][1] + dx + 0.5, q[3][2] + dy + 0.5, h),
      ];
    }, laid);

    await o.drag(
      ends[0][0],
      ends[0][1],
      ends[1][0] - ends[0][0],
      ends[1][1] - ends[0][1],
      "left",
      12,
    );
    await p("window.__p.frames(2)");
    await button("Done");
    await button("Cancel");

    var states = [];

    for (var q of laid)
      states.push(await p("window.__t.building(" + q[0] + ")"));
    for (var k2 = 0; k2 < 20; k2++) {
      if (await p("window.__t.joined(" + laid[3][0] + ")")) break;
      await p("window.__t.later(600000)");
    }
    await p("window.__p.frames(3)");

    var joined = await p("window.__t.joined(" + laid[3][0] + ")"),
      strip = await p("window.__t.probe(" + laid[3][0] + ")");

    check(
      "5. a road across a slope, joined to the network",
      states.every((s) => s !== null && s.road) && joined && (strip & 4) !== 0,
      "tiles " +
        laid.map((t) => t.slice(1)).join(" ") +
        ": " +
        states.map((s) => (s ? s.state : "-")).join(",") +
        ", joined " +
        joined +
        ", probe " +
        strip +
        "",
    );
  }

  // 5, the cars: one of the traffic's sent to the new road's end drives
  // onto it (the traffic's own records, view/traffic; its stand-in there)
  if (laid !== null) {
    var drove = await p(async function (q) {
      var w = window.world3d,
        t = w.traffic,
        tiles = q.map((a) => a[0]),
        // the first awake car of the traffic's with a way to one of them
        car = null,
        tried = 0,
        on = -1,
        shown = false;

      for (var g = tiles.length - 1; g >= 0 && car === null; g--)
        car =
          t.agents.find(
            (c) =>
              !c.asleep &&
              c.driver &&
              c.responder === -1 &&
              c.traffic !== 2 &&
              ++tried &&
              c.headFor(tiles[g]),
          ) || null;
      if (!car)
        return {
          sent: false,
          agents: t.agents.length,
          awake: t.traffic.drivers.length,
          tried: tried,
        };
      for (var i = 0; i < 240 && on < 0; i++) {
        await window.__p.frames(1);
        t.frame(500, performance.now());
        if (tiles.indexOf(car.driver.here()) >= 0) on = car.driver.here();
      }
      if (on >= 0) {
        var v = w.view,
          ve = v.vehicles,
          at = [0, 0, 0];

        ve.count = -1;
        ve.update(t, v.getCamera({}).scale);
        for (var k = 0; k < ve.count; k++) {
          ve.at(k, at);
          if (
            Math.abs(at[0] - car.driver.x) < 0.01 &&
            Math.abs(at[1] - car.driver.y) < 0.01
          )
            shown = true;
        }
      }

      return { sent: true, on: on, shown: shown };
    }, laid);

    check(
      "5. a car drives the new road, drawn there",
      drove.sent && drove.on >= 0 && drove.shown,
      JSON.stringify(drove),
    );
  }

  // 6. demolish: the house tapped, Demolish, its rubble cleared
  if (built.length > 0) {
    var tile = built[0],
      x = tile & 0xffff,
      y = tile >>> 16;

    await clickTile(x, y);

    var focus = await page.locator('button[aria-label="Demolish"]').count();

    if (focus > 0) await button("Demolish");
    var gone = null;

    for (var k3 = 0; k3 < 30; k3++) {
      gone = await p("window.__t.building(" + tile + ")");
      if (gone === null) break;
      await p("window.__t.later(600000)");
      await p("window.__p.frames(2)");
    }
    await p("window.__p.frames(3)");

    var probe = await p("window.__t.probe(" + tile + ")");

    check(
      "6. demolish: tapped, Demolish, down and cleared",
      focus > 0 && gone === null && (probe & 2) === 0,
      "button " +
        focus +
        ", building " +
        JSON.stringify(gone) +
        ", probe " +
        probe +
        " (blow up and bulldozers drawn: P8)",
    );
  }

  // 7. the ground shaped: the bar's Terrain over a free tile in the middle
  // of the screen, Raise, Done - the ground there a step higher and drawn
  // so - then a corner shop built on it
  var shaped = null,
    avoid = built.slice();

  for (var k4 = 0; k4 < 6 && shaped === null; k4++) {
    var free = await p(
      function (a) {
        return window.__t.raisable(a[0], a[1], a[2]);
      },
      [town[0], town[1], avoid],
    );

    if (free === null) break;
    avoid.push(free[0]);
    await p(
      function (a) {
        window.__p.set({
          x: a[0] + 0.5,
          y: a[1] + 0.5,
          yaw: 0,
          tilt: 90,
          scale: 30,
        });
      },
      [free[1], free[2]],
    );
    await o.settle();
    await button("Terrain");
    await button("Raise");

    var sq = await p(function () {
      var t = window.world3d.buildman;

      return {
        tiles: t.active ? t.active.selection.tiles() : [],
        error: t.quote ? t.quote.error : -1,
      };
    });

    if (sq.error === 0 && sq.tiles.length === 1 && sq.tiles[0] === free[0])
      shaped = free;
    else await button("Cancel");
  }

  if (shaped === null)
    check(
      "7. the ground shaped, then built on",
      false,
      "no free tile to raise",
    );
  else {
    var was = await p("window.__t.corners(" + shaped[0] + ")"),
      builds = (await p("window.__p.stats()")).builds;

    await button("Done");
    for (var k5 = 0; k5 < 20; k5++) {
      await p("window.__p.frames(2)");
      if ((await p("window.__t.corners(" + shaped[0] + ")"))[0] > was[0]) break;
    }
    await button("Cancel");
    await p("window.__p.frames(3)");

    var raised = await p("window.__t.corners(" + shaped[0] + ")"),
      rebuilt = (await p("window.__p.stats()")).builds - builds,
      top = await p(
        function (a) {
          return window.__p.screen(a[1] + 0.5, a[2] + 0.5, a[3]);
        },
        [shaped[0], shaped[1], shaped[2], raised[0]],
      );

    // what was raised is what is drawn: a click on its new top picks it
    await p(function () {
      window.world3d.buildman.inspect(null);
    });
    await page.mouse.click(top[0], top[1]);
    await p("window.__p.frames(2)");

    var picked = await p("window.world3d.picked");

    await p("window.world3d.buildman.inspect(null)");

    var shop = await pickHouse();

    if (shop !== null) {
      await clickTile(shaped[1], shaped[2]);
      await button("Done");
    }

    var upNow = null;

    for (var k6 = 0; k6 < 20; k6++) {
      upNow = await p("window.__t.building(" + shaped[0] + ")");
      if (upNow !== null && upNow.state === 2) break;
      await p("window.__t.later(600000)");
      await p("window.__p.frames(2)");
    }
    await p("window.__p.frames(3)");

    var standing = await p("window.__t.probe(" + shaped[0] + ")");

    check(
      "7. the ground shaped, then built on",
      raised.every((h, i) => h === was[i] + 1) &&
        rebuilt > 0 &&
        picked === shaped[0] &&
        upNow !== null &&
        upNow.state === 2 &&
        (standing & 2) !== 0,
      "tile " +
        shaped.slice(1, 3).join(",") +
        ": corners " +
        was.join(",") +
        " -> " +
        raised.join(",") +
        ", chunks re-meshed " +
        rebuilt +
        ", picked " +
        (picked === shaped[0]) +
        ", built " +
        JSON.stringify(upNow) +
        ", probe " +
        standing,
    );
  }

  // words over the city: income floated and a label over the town where
  // toScreen puts them, placed again as the camera moves and not while
  // it stands still
  await p(function (t) {
    window.__p.set({ x: t[0], y: t[1], yaw: 30, tilt: 60, scale: 14 });
  }, town);
  await o.settle();

  var words = await p(async function (t) {
    var w = window.world3d,
      v = w.view,
      words = v.words,
      placed = 0,
      place = words.place;

    words.place = function (view) {
      placed++;
      place.call(words, view);
    };
    w.income(w.player.city(), 1234);
    v.label("test", t[0], t[1], "Testville");
    await window.__p.frames(2);

    function where(text) {
      var el = Array.from(words.layer.children).find(
          (e) => e.textContent === text,
        ),
        r = el ? el.getBoundingClientRect() : null,
        c = v.canvas.getBoundingClientRect();

      return r ? [r.left + r.width / 2 - c.left, r.bottom - c.top] : null;
    }

    var label = where("Testville"),
      income = where("+$1,234"),
      // the label's anchor on the screen (its bottom middle)
      want = window.__p.screen(t[0], t[1], v.words.labels.get("test").h),
      afterAdd = placed;

    placed = 0;
    await window.__p.frames(10);

    var still = placed;

    window.__p.set({ x: t[0] + 3 });
    await window.__p.frames(2);

    var moved = placed,
      label2 = where("Testville"),
      want2 = window.__p.screen(t[0], t[1], v.words.labels.get("test").h);

    v.label("test", 0, 0, null);
    words.place = place;

    return {
      label: label,
      want: want,
      label2: label2,
      want2: want2,
      income: income,
      afterAdd: afterAdd,
      still: still,
      moved: moved,
    };
  }, town);
  var near2 = (a, b) =>
    a !== null && Math.abs(a[0] - b[0]) <= 2 && Math.abs(a[1] - b[1]) <= 2;

  check(
    "words: income floated, a label placed by toScreen; still camera, no work",
    words.income !== null &&
      near2(words.label, words.want) &&
      near2(words.label2, words.want2) &&
      words.afterAdd > 0 &&
      words.still === 0 &&
      words.moved > 0,
    JSON.stringify(words),
  );

  // L4: what is drawn is what the core holds, in the chunks shown
  await p(function (t) {
    window.__p.set({ x: t[0], y: t[1], yaw: 30, tilt: 60, scale: 4 });
  }, town);
  await o.settle();

  var n = await p("window.__t.counts()");

  check(
    "L4: buildings and road strips equal the core's",
    n.view.buildings === n.core.buildings &&
      n.view.roads === n.core.roads &&
      n.view.sites === n.core.sites &&
      n.view.rubble === n.core.rubble &&
      n.core.buildings > 0,
    JSON.stringify(n),
  );
  await carsCheck(
    p,
    check,
    "L4: every car in view a stand-in on its tile, one draw call for all",
  );

  // the town zoomed out at the lowest tilt: draw calls and triangles held
  // (bounds: ground's 34-40 calls in step 05, a call a chunk of buildings
  // and of water more; levels 1-2 far off)
  var caps = await p("window.__p.caps()"),
    far = [];

  for (var yw of [0, 90, 180, 270]) {
    await p(
      function (a) {
        window.__p.set({
          x: a[0],
          y: a[1],
          yaw: a[2],
          tilt: window.__p.caps().tiltMin,
          scale: a[3],
        });
      },
      [town[0], town[1], yw, caps.scaleMin],
    );
    await o.settle();
    await p("window.__p.grab()");

    var st = await p("window.__p.stats()");

    far.push({
      yaw: yw,
      calls: st.calls,
      triangles: st.triangles,
      levels: st.levels,
    });
  }
  check(
    "L4: the town zoomed out within its counts (calls <= " +
      FAR_CALLS +
      ", triangles <= " +
      FAR_TRIANGLES +
      ")",
    far.every((f) => f.calls <= FAR_CALLS && f.triangles <= FAR_TRIANGLES),
    JSON.stringify(far),
  );

  // 8. saved and reloaded: the same buildings, drawn
  var before = await p("window.__t.signature()");

  await page.reload();
  await page.waitForFunction(
    "window.world3d && window.world3d.view && window.world3d.view.progress() >= 1",
    null,
    { timeout: 90000 },
  );
  await page.evaluate(o.helpers);
  await page.evaluate(helpers3);

  var again = await p("window.__t.signature()");

  check(
    "8. saved and reloaded on 3D: the same city",
    before.length > 0 && before.join() === again.join(),
    before.length + " buildings and roads, " + again.length + " after",
  );

  // 8. a save made on 2D opened on 3D: a building demolished by 2D's own
  // tools, the page left (saved), the same city on ?view=3d
  var id = await p("window.__t.cityId()");

  await page.goto(base + "/" + id + "?debug=off");
  await page.waitForFunction(
    "window.vkaria && window.vkaria.core.cities.getCity(0) && window.vkaria.buildman",
    null,
    { timeout: 120000 },
  );

  var made = await page.evaluate(function () {
    var core = window.vkaria.core,
      b = Object.values(core.world.buildings.buildings).find(
        (x) => x.data.classCode !== 1 && x.getState() === 2,
      );

    window.vkaria.buildman.demolish(b.tile);
    window.vkaria.host.frame(600000);

    return Object.values(core.world.buildings.buildings)
      .map((x) => x.tile + ":" + x.buildingCode + ":" + x.getState())
      .sort();
  });

  await page.goto(base + "/" + id + "?view=3d&debug=off");
  await page.waitForFunction(
    "window.world3d && window.world3d.view && window.world3d.view.progress() >= 1",
    null,
    { timeout: 90000 },
  );
  await page.evaluate(o.helpers);
  await page.evaluate(helpers3);

  var opened = await p("window.__t.signature()"),
    drawn = await p("window.__t.counts()");

  check(
    "8. a save made on 2D opens on 3D, drawn",
    made.join() === opened.join() &&
      drawn.view.buildings === drawn.core.buildings &&
      drawn.view.roads === drawn.core.roads,
    made.length +
      " on 2D, " +
      opened.length +
      " on 3D; " +
      JSON.stringify(drawn),
  );

  // L4 on a second seed: a town generated afresh (session's GENERATE_KEY,
  // as the menu's "new random town"), its buildings and roads drawn
  var next = await p(function (t) {
    var id = window.world3d.core.persistence.newCityId();

    sessionStorage.setItem(
      "isometrica.generate",
      JSON.stringify({
        id: id,
        size: "town",
        seed: 20261220,
        near: [Math.floor(t[0]), Math.floor(t[1])],
      }),
    );

    return id;
  }, town);

  await page.goto(base + "/" + next + "?view=3d&debug=off");
  await page.waitForFunction(
    "window.world3d && window.world3d.view && window.world3d.view.progress() >= 1",
    null,
    { timeout: 90000 },
  );
  await page.evaluate(o.helpers);
  await page.evaluate(helpers3);
  await p(function () {
    var c = window.world3d.player.city().center();

    window.__p.set({ x: c.x + 0.5, y: c.y + 0.5, yaw: 30, tilt: 60, scale: 4 });
  });
  await o.settle();

  var second = await p("window.__t.counts()");

  check(
    "L4 (second seed): buildings and road strips equal the core's",
    second.view.buildings === second.core.buildings &&
      second.view.roads === second.core.roads &&
      second.view.sites === second.core.sites &&
      second.core.buildings > 0,
    JSON.stringify(second),
  );
  await carsCheck(
    p,
    check,
    "L4 (second seed): every car in view a stand-in on its tile",
  );
}
