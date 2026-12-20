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

  window.__t = {
    counts: counts,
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
        " (cars: P5)",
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
}
