/**
 * test:play3d's tools (go3d VERIFY L6 scenarios 4-6 and 8, L4 counts)
 * through city-sim's own screens: the catalogue's cards, the
 * bar's Road, Done and Demolish, the canvas clicked and dragged - a house
 * on flat and on sloped ground through its site, a road across a slope
 * joined to the network, a building demolished and its rubble cleared, the
 * view's buildings and road strips counted against the core's, the town
 * zoomed out within its counts, the city saved and reloaded; a road's run
 * previewed while dragged, by mouse and by a finger; the ground tool's
 * selection drawn with its handles on a slope, pulled and moved by mouse
 * and by a finger, the ground raised (step 10b). See apps/city-sim/.claude/skills/ui/SKILL.md.
 */

// the town's counts, at most: near (the eye 28 tiles off, tilt 45) and
// zoomed out at the lowest tilt (scale and tilt left out: the caps)
var BOUNDS = [
  // (step 09c: a pool a car's body type, up to 9 in a town, where step 09b
  // had one for all - measured 25-37 over three starts)
  // (step 11: the cars in the sun's shadows - a pool drawn once more into
  // the shadow map, up to 9 - and the farms' animals, a pool a herd and
  // its shadow, up to 4: 42 before; measured 33-43 over three starts)
  // the buildings' middle level casts shadows too (the review: half a
  // town's houses had none) - measured to 480,619 on seed 1: 480,000 before
  // (step 11, review 2: only the pens in sight are drawn, and a farm's
  // middle level keeps what can be seen of it, nine tenths of its
  // triangles - measured 37-45 and 308,136-484,252 over three starts)
  // (review 3: a herd's outgrown pool no longer left drawn, a farm's
  // further levels less the faces too small to see - measured 33-43 and
  // 280,304-479,244; seed 1's 476,060-479,244 is one town chunk at its
  // whole level, 100,515 triangles drawn twice, and 136,058 of trees)
  // (step 12: every plant its own model, the stones and the dead wood
  // drawn, in four levels, less cast than seen: the plants' share 206,000 to
  // 282,000 where it was 106,000-197,000; the rest of the frame as it was.
  // Measured 416,555-613,824 over seeds 9, 1 and 14, eight ways round: the
  // most seed 1's yaw 0)
  { name: "near", tilt: 45, scale: 20, calls: 46, triangles: 620000 },
  // (step 10: the trees drawn out to the fog, where they stopped 80 tiles
  // from the eye - a call a chunk and three triangles a tree more;
  // measured 93-109 and 369,000-468,000 over three starts)
  // (step 12: a far tree 3 to 13 triangles where every kind was one
  // pyramid of 3; 50,000 things for 41,000, the stones and the dead wood
  // among them. Measured 513,428-648,115 likewise: the most seed 14's yaw
  // 270)
  { name: "zoomed out", calls: 130, triangles: 650000 },
  // (step 12, review 2: between the two, where most of the trees are at
  // their third level. Reached from near: a chunk keeps the finer level it
  // came with till well past its limit (ChunkLod), so seed 1's yaw 45 is
  // 673,172 that way, review 3, and 645,265 from further out)
  {
    name: "in between",
    tilt: 45,
    scale: 13,
    from: 20,
    calls: 68,
    triangles: 680000,
    turned: 45,
  },
];

// a farm's lot across a switch of level (farmLevels), at the most: the
// share of its pixels changed and its mean colour's move, 0 to 1 then 1 to
// 2, the sun and the clouds held (the same twice running). Measured on
// the converted farms standing clearest (24 at most of a town's 38-60) on seeds 9, 1, 14: 0 to 1 at
// most 3.2% (the eight clearest); 1 to 2 at most 5.6%, 6.5%, 6.9% and the
// mean 8.2, 7.4, 7.1. With a field's rows drawn as boxes at level 1 (the
// fourth review) the same lots gave 12.9% and 11.5; the levels the second
// review failed 16.4% on a lot with no field.
var FARM_SWITCH = { changed: [4, 9], mean: [6, 10] };
// how many farms a town it is measured on at the most (a town has 15-17),
// and how many of them, the clearest standing, at the first switch too
var FARMS = 24,
  FIRST = 8;
// how much further a field's pixels (straw: thatch too) may move, of 255
// on average, under half a pixel of camera where level 2 starts, at level
// 1 than at level 2 - over the lots with a field on average, and on the
// worst. Measured 1.9, 1.7, 1.0 and 5.5, 4.0, 2.4 on seeds 9, 1, 14; with
// the rows drawn as boxes 5.5 and 16.5 on seed 9. A lot has a field with
// this many pixels of it.
var FARM_PAN = { mean: 3.5, most: 9 },
  FIELD_PIXELS = 40;

// a camera at rest is kept KEEP_AFTER (session.js) after its last frame,
// ms, and some; and is in the city's save in as many of the world's ticks
// (core CityPersistence). KEPT_MS: a hang's guard, ms, no measure
var KEPT = { after: 300 + 200, ticks: 5 },
  KEPT_MS = 120000;

// how long after the view comes to a farm its animals are out, ms (the
// farms are read every 700: view3d/animals.js)
var FARMS_OUT = 1000;

// how many frames the catalogue takes to come up at the most (3 to 8
// measured, up to 4 times slower), and a hang's guard, ms
var CATALOGUE = { frames: 30, ms: 300000 };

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
  // pool, written afresh: how many, how many off their place (within a
  // hundredth of a tile: the instance is float32, a car on a tile's edge
  // rounds either way - CI saw it once), and the draw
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
        Math.abs(at[0] - car.driver.x) > 0.01 ||
        Math.abs(at[1] - car.driver.y) > 0.01
      )
        off.push([car.driver.x, car.driver.y, at[0], at[1]]);
      inView++;
    });

    // a pool a body type (view3d/cars): all of them, one car, none
    var pools = ve.list.filter(function (kind) {
        return kind.n > 0;
      }),
      calls = [];

    ["all", "one", "none"].forEach(function (how) {
      pools.forEach(function (kind, i) {
        var mesh = kind.pool.mesh;

        mesh.count = how === "all" ? kind.n : how === "one" && i === 0 ? 1 : 0;
        mesh.visible = mesh.count > 0;
      });
      v.stage.render();
      calls.push(v.stats().calls);
    });
    pools.forEach(function (kind) {
      kind.pool.mesh.count = kind.n;
      kind.pool.mesh.visible = true;
    });
    v.stage.render();

    // the scale each is drawn at: the length of its instance's axes
    var scales = ve.scales(),
      low = Infinity,
      high = -Infinity;

    Object.keys(scales).forEach(function (name) {
      low = Math.min(low, scales[name][0]);
      high = Math.max(high, scales[name][1]);
    });

    return {
      agents: t.agents.length,
      inView: inView,
      drawn: ve.count,
      off: off.length,
      firstOff: off[0] || null,
      calls: calls,
      types: pools.length,
      // near, a pool is drawn again into the sun's shadow map (step 11)
      passes: ve.level < 2 ? 2 : 1,
      scale: [low, high],
    };
  }

  // the flat roofs near the middle of the screen, seen from straight
  // above: of each one's middle, the share of pixels that are dots - off
  // both neighbours in the row while those two agree (shadow acne
  // stipples a roof: 10-16% then, under 3% without), percent
  function roofs() {
    var v = window.world3d.view,
      c = v.getCamera({}),
      gl = v.canvas,
      cv = document.createElement("canvas"),
      out = [];

    v.stage.render();
    cv.width = gl.width;
    cv.height = gl.height;

    var g = cv.getContext("2d");

    g.drawImage(gl, 0, 0);
    Object.values(core().world.buildings.buildings).forEach(function (b) {
      var d = b.data;

      // a stand-in's roof is flat over more than four tiles (a farm is
      // its model since step 11: a yard, not a roof)
      if (
        d.classCode === 1 ||
        b.getState() !== 2 ||
        d.sizeX * d.sizeY <= 4 ||
        (d.compound && /^village/.test(d.compound.footprint || ""))
      )
        return;

      var s = v.toScreen(
          (b.tile & 0xffff) + d.sizeX / 2,
          (b.tile >>> 16) + d.sizeY / 2,
          c.h,
          [0, 0],
        ),
        px = (s[0] * gl.width) / gl.clientWidth,
        py = (s[1] * gl.height) / gl.clientHeight,
        r = Math.floor(0.25 * Math.min(d.sizeX, d.sizeY) * c.scale);

      if (Math.hypot(px - gl.width / 2, py - gl.height / 2) > 150 || r < 4)
        return;

      var im = g.getImageData(
          Math.round(px - r),
          Math.round(py - r),
          2 * r,
          2 * r,
        ).data,
        dots = 0,
        n = 0;

      for (var j = 0; j < 2 * r; j++)
        for (var i = 1; i < 2 * r - 1; i++) {
          var o = (j * 2 * r + i) * 4,
            l = im[o] + im[o + 1] + im[o + 2],
            a = im[o - 4] + im[o - 3] + im[o - 2],
            e = im[o + 4] + im[o + 5] + im[o + 6];

          n++;
          if (Math.abs(a - e) < 12 && Math.abs(l - (a + e) / 2) > 18) dots++;
        }
      out.push(+((dots / n) * 100).toFixed(1));
    });

    return out;
  }

  // A farm (a converted model: a village's) of the town, and
  // its picture kept or compared (farmLevels): the pixels of its lot on
  // the screen, with what stands on it
  var kept = {};

  // the converted farms (view3d/buildings.js MODELS): the rest of the
  // village's buildings are stand-ins still
  var FARM = { 4012: 1, 4013: 1, 4531: 1, 4022: 1, 4023: 1, 4032: 1 };

  function farms(most) {
    var found = [],
      all = Object.values(core().world.buildings.buildings),
      // what is not a farm and stands (a stand-in changes with its level
      // too, and is not what is asked about here)
      others = all.filter(function (b) {
        var d = b.data;

        return d.classCode !== 1 && !FARM[d.buildingCode];
      });

    all.forEach(function (b) {
      var d = b.data;

      if (!FARM[d.buildingCode] || b.getState() !== 2) return;

      // its footprint as it is turned (core/rotation)
      var odd = (b.rotation | 0) & 1,
        sx = odd ? d.sizeY : d.sizeX,
        sy = odd ? d.sizeX : d.sizeY,
        x = (b.tile & 0xffff) + sx / 2,
        y = (b.tile >>> 16) + sy / 2,
        near = Infinity;

      others.forEach(function (o) {
        near = Math.min(
          near,
          Math.hypot(
            (o.tile & 0xffff) + o.data.sizeX / 2 - x,
            (o.tile >>> 16) + o.data.sizeY / 2 - y,
          ),
        );
      });
      // the floor it stands on, steps: its surface's top, or its ground's
      var h = -Infinity;

      if (Array.isArray(b.surface)) h = Math.max.apply(null, b.surface);
      else
        for (var j = 0; j < sy; j++)
          for (var i = 0; i < sx; i++)
            h = Math.max.apply(
              null,
              core()
                .terrain.tileCorners(b.tile + i + j * 65536, [0, 0, 0, 0])
                .concat(h),
            );
      found.push({ x: x, y: y, h: h, sx: sx, sy: sy, clear: near });
    });
    // the ones furthest from anything that is not a farm
    found.sort(function (a, b) {
      return b.clear - a.clear;
    });
    return found.slice(0, most);
  }

  function lot(f, rect) {
    var v = window.world3d.view,
      gl = v.canvas,
      cv = document.createElement("canvas"),
      c = v.getCamera({}),
      k = gl.width / gl.clientWidth,
      x0 = Infinity,
      x1 = -Infinity,
      y0 = Infinity,
      y1 = -Infinity;

    // the lot's corners on the screen, and what stands on it (0.7 of a
    // tile up at the most)
    [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ].forEach(function (q) {
      var s = v.toScreen(
        f.x + (q[0] * f.sx) / 2,
        f.y + (q[1] * f.sy) / 2,
        f.h,
        [0, 0],
      );

      x0 = Math.min(x0, s[0]);
      x1 = Math.max(x1, s[0]);
      y0 = Math.min(y0, s[1] - 0.7 * c.scale);
      y1 = Math.max(y1, s[1]);
    });
    // the same pixels as another picture's (a camera half a pixel on)
    if (rect) {
      x0 = rect[0];
      x1 = rect[1];
      y0 = rect[2];
      y1 = rect[3];
    }
    v.stage.render();
    cv.width = gl.width;
    cv.height = gl.height;

    var g = cv.getContext("2d");

    g.drawImage(gl, 0, 0);
    return {
      rect: [x0, x1, y0, y1],
      data: g.getImageData(
        Math.floor(x0 * k),
        Math.floor(y0 * k),
        Math.max(2, Math.ceil((x1 - x0) * k)),
        Math.max(2, Math.ceil((y1 - y0) * k)),
      ).data,
    };
  }

  // the lot's picture kept under a name (in `like`'s pixels where given:
  // the camera moved a part of a pixel), or two kept ones against each
  // other: the share of pixels that changed by more than a sixth of the
  // range, how far the mean colour moved, of 255, and how far a pixel of
  // a field (straw) moved on average (its most changed channel)
  function lotKeep(f, name, like) {
    kept[name] = lot(f, like ? kept[like].rect : null);
  }

  function lotDiff(a, b) {
    var now = kept[b].data,
      was = kept[a].data,
      changed = 0,
      step = 0,
      field = 0,
      mean = [0, 0, 0],
      n = now.length / 4;

    for (var i = 0; i < now.length; i += 4) {
      var d = Math.max(
        Math.abs(now[i] - was[i]),
        Math.abs(now[i + 1] - was[i + 1]),
        Math.abs(now[i + 2] - was[i + 2]),
      );

      if (d > 42) changed++;
      // a field's pixels: straw
      if (
        was[i] > 150 &&
        was[i + 1] > 120 &&
        was[i] > was[i + 2] + 50 &&
        was[i + 1] > was[i + 2] + 25
      ) {
        field++;
        step += d;
      }
      for (var ch = 0; ch < 3; ch++)
        mean[ch] += (now[i + ch] - was[i + ch]) / n;
    }
    return {
      pixels: n,
      changed: +((changed / n) * 100).toFixed(1),
      field: field,
      step: +(step / Math.max(1, field)).toFixed(1),
      mean: +Math.max(
        Math.abs(mean[0]),
        Math.abs(mean[1]),
        Math.abs(mean[2]),
      ).toFixed(1),
    };
  }

  window.__t = {
    // the page's clock held where it is: `to` moves it on by ms and lets
    // the view's own frames see it, `free` gives the page its own again
    // once that has caught up
    hold: function () {
      var real = performance.now,
        now = performance.now();

      performance.now = function () {
        return now;
      };

      return {
        to: function (ms) {
          now += ms;
          return window.__p.frames(2);
        },
        free: async function () {
          while (real.call(performance) < now)
            await new Promise((r) => setTimeout(r, 50));
          delete performance.now;
        },
      };
    },
    counts: counts,
    roofs: roofs,
    farms: farms,
    lotKeep: lotKeep,
    lotDiff: lotDiff,
    cars: cars,
    cityId: function () {
      return location.pathname.split("/")[1];
    },
    // a free tile near x, y where code quotes well, flat or sloped
    spot: function (code, x, y, sloped, avoid) {
      var city = window.world3d.cities.getCity(0),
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
      var city = window.world3d.cities.getCity(0),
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
    // the middle of tile x, y on the screen, on its own relief
    at: function (x, y) {
      var c = core().terrain.tileCorners(
          (Math.floor(y) << 16) ^ Math.floor(x),
          [0, 0, 0, 0],
        ),
        s = w.view.toScreen(
          Math.floor(x) + 0.5,
          Math.floor(y) + 0.5,
          (c[0] + c[1] + c[2] + c[3]) / 4,
          [0, 0, 0],
        );

      return [s[0], s[1]];
    },
    // sloped open ground near x, y: a sloped tile with nothing built for
    // `far` tiles round it, every tile there land the city may raise, the
    // ground under them not all at one height
    slope: function (x, y, far) {
      var city = window.world3d.cities.getCity(0),
        c = [0, 0, 0, 0];

      for (var r = 6; r < 60; r++)
        for (var j = -r; j <= r; j++)
          for (var i = -r; i <= r; i++) {
            if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue;

            var tx = Math.floor(x + i),
              ty = Math.floor(y + j),
              low = Infinity,
              high = -Infinity,
              ok = true;

            // the tile itself sloped, and the one the selection grows to
            core().terrain.tileCorners((ty << 16) ^ tx, c);
            if (
              Math.max(c[0], c[1], c[2], c[3]) ===
              Math.min(c[0], c[1], c[2], c[3])
            )
              continue;

            for (var b = -far; ok && b <= far; b++)
              for (var a = -far; ok && a <= far; a++) {
                var tile = ((ty + b) << 16) ^ (tx + a);

                core().terrain.tileCorners(tile, c);
                low = Math.min(low, c[0], c[1], c[2], c[3]);
                high = Math.max(high, c[0], c[1], c[2], c[3]);
                ok =
                  low > 0 &&
                  core().buildingService.get(tile) === null &&
                  city.quoteTerraform([tile], 1).error === 0;
              }
            if (ok && high - low >= 2 && high - low <= 6) return [tx, ty];
          }

      return null;
    },
    // the tool's selection and what the view shows of it: its bounds and
    // tiles, the handles' tiles and whether each is marked, how many of
    // the view's marks carry arrows or squares, the camera
    tool: function () {
      var t = w.buildman,
        a = t.active;

      if (a === null) return null;

      // the marks as they are now (made a frame after they were asked for)
      w.view.marks.update();

      var handles = a.selection.handleList().map((h) => h.tile),
        // the handles' arrows and squares, triangles (view3d marks.js)
        arrows = w.view.marks.made.markers;

      return {
        bounds: a.selection.bounds(),
        tiles: a.selection.tiles(),
        handles: handles.length,
        marked: handles.filter((h) => (w.view.probe(h) & 8) !== 0).length,
        arrows: arrows,
        quote: t.quote ? t.quote.error : -1,
        // the price tag over the selection's first footprint (2D's)
        noted: t.tags.length > 0 ? t.tags[0] : null,
        planned: t.planned,
        camera: w.view.getCamera({}),
      };
    },
    active: function () {
      return w.buildman.active !== null;
    },
    words: function () {
      return w.buildman.words.slice();
    },
    // whether the run of road tiles (the first the network's own) is
    // joined to the city's network: the first in it, and each driven to
    // from the one before, both ways (core/roadrules). Not the city's
    // members: a road that leads nowhere yet is pruned from those
    // (city-sim-rules cityroads prune) until something stands on it
    joined: function (run) {
      var tr = w.traffic.traffic,
        T = tr.constructor;

      if (!window.world3d.cities.getCity(0).roads.inNetwork(run[0]))
        return false;
      for (var i = 1; i < run.length; i++)
        if (
          T.neighbours(tr.roadman, run[i - 1], []).indexOf(run[i]) < 0 ||
          T.neighbours(tr.roadman, run[i], []).indexOf(run[i - 1]) < 0
        )
          return false;

      return true;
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

// one finger dragged from a to b ([x, y] each), through the CDP
async function finger(page, a, b, steps) {
  var cdp = await page.context().newCDPSession(page);

  function point(t) {
    return [
      { x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t, id: 0 },
    ];
  }

  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: point(0),
  });
  for (var i = 1; i <= steps; i++)
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: point(i / steps),
    });
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });
  await cdp.detach();
}

// The farms' animals (step 11): near a farm with a pen they are out, every
// one on its farm's pens, walking on as frames go by; zoomed far out none
// is drawn
async function animalsCheck(p, check, settle) {
  await p(function () {
    var c = window.world3d.player.city().center();

    window.__p.set({
      x: c.x + 0.5,
      y: c.y + 0.5,
      yaw: 225,
      tilt: 45,
      scale: 20,
    });
    // the farms round it read at the next frame, not in a while
    window.world3d.view.animals.read = -Infinity;
  });
  await settle();

  var a = await p(function () {
    var v = window.world3d.view,
      core = window.world3d.core,
      at = [0, 0, 0, 0],
      n = v.animals.herds.count(),
      farms = 0,
      off = 0;

    for (var i = 0; i < n; i++) {
      v.animals.at(i, at);
      // (a wild bear, view/herds KINDS 4 and 5, has no farm: nature.mjs)
      if (at[3] >= 4) continue;
      farms++;

      var b = core.buildings.get(Math.round(at[0]), Math.round(at[1]));

      if (
        !b ||
        !b.data.compound ||
        !/^village/.test(b.data.compound.footprint || "")
      )
        off++;
    }
    if (window.__p.farmAnimal(at)) {
      window.__p.set({
        x: at[0] + 0.5,
        y: at[1] + 0.5,
        yaw: 225,
        tilt: 45,
        scale: 60,
      });
    }
    return { n: farms, off: off, visible: v.animals.group.visible };
  });

  if (a.n === 0) {
    check(
      "animals: no farm with a pen near this town",
      true,
      JSON.stringify(a),
    );
    return;
  }
  await settle();

  var before = await p(function () {
    var v = window.world3d.view,
      out = [],
      at = [0, 0, 0, 0];

    for (var i = 0; i < v.animals.herds.count(); i++) {
      v.animals.at(i, at);
      out.push(at[0], at[1]);
    }
    return out;
  });

  // twelve seconds of theirs, by the view's own step (a frame steps them
  // by a tenth of a second at the most: at a frame a second a dozen
  // seconds of the wall's were one of theirs, and none had set off) -
  // and the view's frames step them by themselves
  var stepped = await p(async function () {
    var v = window.world3d.view,
      a = v.animals,
      o = v.orbit,
      was = a.stepped;

    await window.__p.frames(3);

    var by = a.stepped - was;

    for (var i = 0; i < 120; i++)
      a.update(
        a.stepped + 100,
        o.x,
        o.z,
        o.distance,
        v.getCamera({}).scale,
        v.camera,
      );
    // (the page's clock again)
    a.stepped = performance.now();
    a.read = -Infinity;
    v.dirty = true;
    await window.__p.frames(2);

    return by;
  });

  var after = await p(function () {
    var v = window.world3d.view,
      out = [],
      at = [0, 0, 0, 0],
      drawn = 0,
      missed = 0,
      herds = v.animals.herds,
      gl = v.canvas,
      to = [0, 0];

    for (var i = 0; i < herds.count(); i++) {
      v.animals.at(i, at);
      out.push(at[0], at[1]);
      // one on the screen is of a pen in sight (drawn); the pens out of
      // sight are not drawn at all (view3d/animals sight)
      v.toScreen(at[0] + 0.5, at[1] + 0.5, at[2], to);
      if (
        to[0] >= 0 &&
        to[1] >= 0 &&
        to[0] <= gl.clientWidth &&
        to[1] <= gl.clientHeight &&
        !v.animals.shown[herds.animals.cols.pen[herds.animals.live[i]]]
      )
        missed++;
    }
    v.animals.pools.forEach(function (k) {
      if (k !== null && k.pool.mesh.visible) drawn += k.pool.mesh.count;
    });

    var seen = { drawn: drawn, count: v.animals.count, pens: v.animals.pens };

    // far out, none is drawn
    window.__p.set({ scale: 4 });
    return {
      at: out,
      drawn: drawn,
      count: seen.count,
      pens: seen.pens,
      allPens: herds.pens.count,
      missed: missed,
    };
  });

  await settle();
  after.far = await p("window.world3d.view.animals.group.visible");

  var moved = 0;

  for (var i = 0; i < before.length; i += 2)
    if (
      Math.hypot(after.at[i] - before[i], after.at[i + 1] - before[i + 1]) >
      0.02
    )
      moved++;
  check(
    "animals: the farms' cows and sheep out on their own farms, walking, only the pens in sight drawn, none far out",
    a.off === 0 &&
      a.visible &&
      stepped > 0 &&
      after.drawn === after.count &&
      after.drawn > 0 &&
      after.missed === 0 &&
      // close over one farm, the town's other pens are out of sight
      (after.pens < after.allPens || after.allPens <= 2) &&
      moved > 0 &&
      after.far === false,
    JSON.stringify({
      n: a.n,
      off: a.off,
      moved: moved,
      pens: [after.pens, after.allPens],
      missed: after.missed,
      drawn: after.drawn,
      far: after.far,
    }),
  );
}

// The farms read again by the view itself, as the camera comes to them: far
// from a farm its animals are let go of, back over it they are out within
// FARMS_OUT of the page's clock, held and moved on through the view's own
// frames - nothing of the animals' touched (the other checks have the
// farms read at once)
async function animalsRead(p, check, settle) {
  var r = await p(async function (ms) {
    var v = window.world3d.view,
      a = v.animals,
      at = [0, 0, 0, 0];

    if (!window.__p.farmAnimal(at)) return null;

    var farm = window.world3d.core.buildings.get(
        Math.round(at[0]),
        Math.round(at[1]),
      ).tile,
      draw = window.__p.undrawn(),
      clock = window.__t.hold(),
      out = [];

    async function over(dy) {
      window.__p.set({
        x: at[0] + 0.5,
        y: at[1] + 0.5 + dy,
        yaw: 225,
        tilt: 45,
        scale: 60,
      });
      // come to, no time gone by; then the time it has
      for (var by of [0, ms]) {
        await clock.to(by);
        out.push({ out: a.farms.has(farm), drawn: window.__p.farmsDrawn() });
      }
    }

    try {
      await over(200);
      await over(0);
    } finally {
      await clock.free();
      draw();
    }
    return { left: out[1], back: out[2], read: out[3] };
  }, FARMS_OUT);

  if (r === null) return;
  await settle();
  check(
    "animals: the view reads the farms again by itself: let go of far off, out within " +
      FARMS_OUT +
      " ms of the camera coming back",
    !r.left.out &&
      r.left.drawn === 0 &&
      !r.back.out &&
      r.read.out &&
      r.read.drawn > 0,
    JSON.stringify(r),
  );
}

// A herd's pool grown while looked at (step 11, review 3: the old pool was
// left in the scene, frozen): close at a farm, out over the town to 48
// tiles, turned until every pen is in sight - then every animal mesh under
// the scene, not only the pools the view knows, a mesh a herd, as many
// instances as are drawn, each on a record.
async function animalsGrown(p, check, settle) {
  var n = await p("window.__p.farmAnimal([0, 0, 0, 0])");

  if (!n) return;
  for (var step of [
    { scale: 60, yaw: 225, near: true },
    { yaw: 225 },
    { yaw: 135 },
    { yaw: 45 },
    { yaw: 0 },
    { scale: 60, yaw: 0, near: true },
  ]) {
    await p(function (a) {
      var v = window.world3d.view,
        c = window.world3d.player.city().center(),
        at = [0, 0, 0, 0],
        cam = v.getCamera({});

      window.__p.farmAnimal(at);
      window.__p.set({
        x: a.near ? at[0] + 0.5 : c.x + 0.5,
        y: a.near ? at[1] + 0.5 : c.y + 0.5,
        yaw: a.yaw,
        tilt: 45,
        scale: a.scale || (cam.scale * v.orbit.distance) / 48,
      });
      // the farms there read at the next frame, not in a while
      v.animals.read = -Infinity;
    }, step);
    await settle();
    if (step.yaw === 0 && !step.near)
      var most = await p("window.world3d.view.animals.count");
  }

  var g = await p(function () {
    var v = window.world3d.view,
      herds = v.animals.herds,
      at = [0, 0, 0, 0],
      meshes = 0,
      instances = 0,
      off = 0,
      capacity = [],
      pools = 0;

    v.animals.pools.forEach(function (k) {
      if (k !== null) {
        pools++;
        capacity.push(k.pool.capacity);
      }
    });
    v.stage.scene.traverse(function (o) {
      if (!o.isInstancedMesh || !o.geometry.getAttribute("posed")) return;
      meshes++;
      if (!o.visible) return;
      instances += o.count;

      var m = o.instanceMatrix.array;

      for (var i = 0; i < o.count; i++) {
        var near = Infinity;

        for (var j = 0; j < herds.count(); j++) {
          v.animals.at(j, at);
          near = Math.min(
            near,
            Math.hypot(
              m[i * 16 + 12] - at[0] - 0.5,
              m[i * 16 + 14] - at[1] - 0.5,
            ),
          );
        }
        if (near > 0.1) off++;
      }
    });
    return {
      meshes: meshes,
      pools: pools,
      capacity: capacity,
      instances: instances,
      count: v.animals.count,
      off: off,
    };
  });

  g.most = most;
  check(
    "animals: a herd's pool grown while looked at leaves none behind (a mesh a herd, every instance on a record)",
    g.meshes === g.pools &&
      g.instances === g.count &&
      g.off === 0 &&
      g.capacity.some((c) => c > 32),
    JSON.stringify(g),
  );
}

// The farms across each switch of their level and under a camera moving
// (step 11, the reviews' must-fixes). The 24 converted farms standing clearest of the town
// (FARMS at most), cars and animals out, the sun and the clouds held:
// - from where a level starts (buildings.js limits), the same camera with
//   the nearer level forced and then the further: the lot's pixels must
//   stay what they were (FARM_SWITCH);
// - where the furthest starts, the camera moved half a pixel: a pixel of
//   a field must move little more at the nearer level than at the further,
//   which has nothing finer than a pixel in it (FARM_PAN) - a field's rows
//   drawn as boxes shimmered there.
async function farmLevels(p, check, settle) {
  var list = await p("window.__t.farms(" + FARMS + ")");

  if (list.length === 0) {
    check("farm levels: no farm near this town", true, "");
    return;
  }

  // the most each switch changed over the farms, and on which; the most
  // a pixel moved under the half pixel at each level
  var worst = [
      { changed: 0, mean: 0 },
      { changed: 0, mean: 0 },
    ],
    pan = { over: -Infinity },
    over = 0,
    fields = 0;

  var hours = await p(function () {
    var v = window.world3d.view,
      h = v.hours();

    v.vehicles.group.visible = false;
    v.animals.group.removeFromParent();
    v.setHours(false, 13);
    h.still = v.sky.still;
    v.sky.still = true;
    return h;
  });

  // the camera over farm f where level k starts, `level` forced, moved
  // `off` pixels across; then the lot's picture kept as `name`
  async function shot(f, k, level, off, name, like) {
    await p(
      function (a) {
        var v = window.world3d.view,
          c = v.getCamera({}),
          // the distance the level starts at, a little in
          d = v.buildings.lod.limits[a.k] * 1.02,
          scale = (c.scale * v.orbit.distance) / d;

        v.buildings.lod.forced = a.level;
        // at yaw 225 a tile along x is 0.71 of a tile across the screen
        window.__p.set({
          x: a.f.x + a.off / (0.7071 * scale),
          y: a.f.y,
          yaw: 225,
          tilt: 30,
          scale: scale,
        });
      },
      { f: f, k: k, level: level, off: off },
    );
    // (the lot's picture is drawn as it is kept)
    await settle(true);
    await p(
      function (a) {
        window.__t.lotKeep(a.f, a.name, a.like);
      },
      { f: f, name: name, like: like || null },
    );
  }

  function most(into, d, f) {
    if (d.changed > into.changed) {
      into.changed = d.changed;
      into.at = [f.x, f.y];
      into.pixels = d.pixels;
    }
    into.mean = Math.max(into.mean, d.mean);
  }

  for (var n = 0; n < list.length; n++) {
    var f = list[n];

    // the first switch on the farms standing clearest (the nearer the
    // eye, the more of its neighbours a lot's picture takes in)
    if (n < FIRST) {
      await shot(f, 0, 0, 0, "a");
      await shot(f, 0, 1, 0, "b");
      most(worst[0], await p("window.__t.lotDiff('a', 'b')"), f);
    }
    await shot(f, 1, 1, 0, "a");
    await shot(f, 1, 2, 0, "b");
    most(worst[1], await p("window.__t.lotDiff('a', 'b')"), f);
    await shot(f, 1, 2, 0.5, "d", "a");
    await shot(f, 1, 1, 0.5, "c", "a");

    var moved = [
      await p("window.__t.lotDiff('a', 'c')"),
      await p("window.__t.lotDiff('b', 'd')"),
    ];

    // lots with a field in the picture (FIELD_PIXELS of it at the least)
    if (moved[0].field >= FIELD_PIXELS && moved[1].field >= FIELD_PIXELS) {
      fields++;
      over += moved[0].step - moved[1].step;
      if (moved[0].step - moved[1].step > pan.over)
        pan = {
          over: +(moved[0].step - moved[1].step).toFixed(1),
          steps: [moved[0].step, moved[1].step],
          at: [f.x, f.y],
        };
    }
  }
  await p(function (h) {
    var v = window.world3d.view;

    v.buildings.lod.forced = -1;
    v.vehicles.group.visible = true;
    v.stage.world.add(v.animals.group);
    v.sky.still = h.still;
    if (h.cycle) v.setHours(true);
    else v.setHours(false, h.held === null ? undefined : h.held);
  }, hours);
  await settle();
  check(
    "farm levels: " +
      list.length +
      " farms' lots look the same across each switch of level (pixels changed <= " +
      FARM_SWITCH.changed.join(", ") +
      "%, mean colour <= " +
      FARM_SWITCH.mean.join(", ") +
      " of 255; the most over them)",
    worst.every(
      (d, i) =>
        d.changed <= FARM_SWITCH.changed[i] && d.mean <= FARM_SWITCH.mean[i],
    ),
    JSON.stringify(worst),
  );
  pan.mean = +(over / Math.max(1, fields)).toFixed(1);
  check(
    "farm levels: a field does not shimmer as the camera moves half a pixel where the furthest level starts (" +
      fields +
      " lots with a field: its pixels move at the nearer level little more than at the further, <= " +
      FARM_PAN.mean +
      " of 255 over the lots, <= " +
      FARM_PAN.most +
      " on the worst)",
    fields === 0 || (pan.mean <= FARM_PAN.mean && pan.over <= FARM_PAN.most),
    JSON.stringify(pan),
  );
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
      // a draw call a body type in view (and one more into the shadow
      // map, near), every car at the one scale
      c.calls[0] === c.calls[2] + c.types * c.passes &&
      c.calls[1] === c.calls[2] + c.passes &&
      Math.abs(c.scale[0] - 1) < 1e-5 &&
      Math.abs(c.scale[1] - 1) < 1e-5,
    JSON.stringify(c),
  );
}

/**
 * The scenarios on page (helpers3 put in), checked with check; at helps
 * with the camera (set, settle).
 */
// the farms alone, on a page just opened: half of what the tools' part took
export async function farms(o) {
  var p = (s, a) => o.page.evaluate(s, a);

  await p(helpers3);
  await farmLevels(p, o.check, o.settle);
}

// (o.farms: the farms' levels too, not a part of their own)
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

  // what fn, run in the page, first finds of a list, or null: in one go,
  // as each question to a busy page waits for its frame
  function firstOf(list, fn) {
    return p(
      "(function (list, fn) { for (var q of list) { var a = fn(q);" +
        " if (a !== null) return a; } return null; })(" +
        JSON.stringify(list) +
        ", " +
        fn +
        ")",
    );
  }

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
    // the frames from the press to the catalogue's cards, counted in the
    // page: Playwright's own wait is a busy page's, many times that
    await p(function () {
      window.__cards = null;
      window.addEventListener(
        "click",
        function () {
          var frames = 0,
            at = performance.now();

          (function look() {
            if (document.querySelector("button h3") === null) {
              frames++;
              requestAnimationFrame(look);
            } else
              window.__cards = {
                frames: frames,
                ms: Math.round(performance.now() - at),
              };
          })();
        },
        { capture: true, once: true },
      );
    });
    await button("Build");
    await page.waitForFunction("window.__cards", null, {
      timeout: CATALOGUE.ms,
    });

    var cards = await p("window.__cards");

    check(
      "the catalogue up within " + CATALOGUE.frames + " frames of the press",
      cards.frames <= CATALOGUE.frames,
      cards.frames + " frames, " + cards.ms + " ms",
    );

    // what a card says it costs to keep: a water tower's, and none of a shop's
    var keep = await p(function () {
      return ["Water tower · 1x1", "Corner shop · 1x1"].map(function (name) {
        var card = Array.from(document.querySelectorAll("button"))
          .filter((b) => b.querySelector("h3")?.textContent === name)
          .map((b) => b.textContent)[0];

        return /Upkeep(\$[\d,]+\/tick)?/.exec(card || "no card")?.[0] ?? "-";
      });
    });

    check(
      "a card says what it costs to keep, where it costs anything",
      keep.join() === "Upkeep$50/tick,-",
      keep.join(),
    );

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

  for (var sloped of o.full ? [false, true] : []) {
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
    return window.__t.roadsNear(t[0], t[1], 20);
  }, town);

  // (the tiles past each road's end, then on along that way)
  var ways = roads.flatMap((r) =>
    [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ].map((d) => [r[1], r[2], d[0], d[1]]),
  );
  var laid = await firstOf(ways, function (q) {
    var core = window.world3d.core,
      tiles = [],
      ramps = 0;

    // off one of the city's own roads (a road of no part of it
    // joins nothing to the network)
    if (!window.world3d.cities.getCity(0).roads.inNetwork((q[1] << 16) ^ q[0]))
      return null;

    // the surface a road has on a tile (core/surface natural): the
    // ground's where it is flat or a ramp, flat at its top otherwise
    function surface(t) {
      var m = core.buildingService.get(t);

      if (m !== null && Array.isArray(m.surface)) return m.surface;

      var g = core.terrain.tileCorners(t, [0, 0, 0, 0]),
        hi = Math.max(...g),
        lo = Math.min(...g),
        ramp =
          hi - lo === 1 &&
          ((g[0] === g[1] && g[2] === g[3]) ||
            (g[0] === g[2] && g[1] === g[3]));

      if (ramp) ramps++;

      return hi === lo || ramp ? g : [hi, hi, hi, hi];
    }

    // the corners of a surface on its side towards dx, dy
    function edge(s, dx, dy) {
      return dx > 0
        ? [s[1], s[3]]
        : dx < 0
          ? [s[0], s[2]]
          : dy > 0
            ? [s[2], s[3]]
            : [s[0], s[1]];
    }

    // a car can drive it from the road only where each tile meets
    // the one before level along their edge (core/roadrules meets):
    // never over a step nor onto a ramp's side
    var before = surface((q[1] << 16) ^ q[0]);

    ramps = 0;
    for (var n = 1; n <= 4; n++) {
      var x = q[0] + q[2] * n,
        y = q[1] + q[3] * n,
        t = (y << 16) ^ x;

      if (core.buildingService.get(t) !== null) return null;
      if (Math.min(...core.terrain.tileCorners(t, [0, 0, 0, 0])) <= 0)
        return null;

      var s = surface(t),
        ours = edge(before, q[2], q[3]),
        theirs = edge(s, -q[2], -q[3]);

      if (ours[0] !== ours[1] || ours[0] !== theirs[0] || ours[1] !== theirs[1])
        return null;
      before = s;
      tiles.push([t, x, y]);
    }
    if (ramps === 0) return null;

    // and a road can go on each (not every slope takes one): the
    // quote of the road beside it, laid there
    var city = window.world3d.cities.getCity(0),
      code = core.buildingService.get((q[1] << 16) ^ q[0]).buildingCode,
      quote = city.buildingService.quoteSelection(
        code,
        tiles.map((a) => a[0]),
        0,
      );

    return quote.length === tiles.length && quote.every((x) => x.error === 0)
      ? tiles
      : null;
  });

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

    // by mouse on the first start, by a finger on the others
    if (o.full)
      await o.drag(
        ends[0][0],
        ends[0][1],
        ends[1][0] - ends[0][0],
        ends[1][1] - ends[0][1],
        "left",
        12,
      );
    else await finger(page, ends[0], ends[1], 12);
    await p("window.__p.frames(2)");

    // the run previewed while it is held: each tile's planned surface
    // drawn (level across the slope or a ramp up it, never under the
    // ground), its cost over it
    var held = await p(function (q) {
      var t = window.__t.tool();

      return {
        noted: t.noted,
        planned: t.planned,
        ground: q.map((a) => window.__t.corners(a[0])),
        marks: q.map((a) => window.__t.probe(a[0]) & 8),
      };
    }, laid);

    check(
      "5. a road's run previewed while dragged (" +
        (o.full ? "mouse" : "touch") +
        "): its surfaces, its cost",
      held.planned !== null &&
        laid.every((a) => held.planned.tiles.indexOf(a[0]) >= 0) &&
        held.planned.surfaces.every((sf) => sf.length === 4) &&
        laid.every(function (a, i) {
          var sf = held.planned.surfaces[held.planned.tiles.indexOf(a[0])];

          return sf && sf.every((h, k) => h >= held.ground[i][k]);
        }) &&
        held.marks.every((m) => m !== 0) &&
        held.noted !== null &&
        /^-\$[\d,]+$/.test(held.noted.text),
      JSON.stringify(held),
    );
    await button("Done");
    await button("Cancel");

    var states = [];

    for (var q of laid)
      states.push(await p("window.__t.building(" + q[0] + ")"));
    // the road it was laid off, then its tiles
    var run = [laid[0][0] - (laid[1][0] - laid[0][0])].concat(
      laid.map((t) => t[0]),
    );

    // until it is built: a road under construction is in the network
    // already, but no car's way goes over it (core/roadgraph getRoad)
    for (var k2 = 0; k2 < 20; k2++) {
      if (
        await p(
          function (q) {
            return (
              window.__t.joined(q.run) &&
              q.tiles.every(function (t) {
                var b = window.__t.building(t[0]);

                return b !== null && b.state === 2;
              })
            );
          },
          { run: run, tiles: laid },
        )
      )
        break;
      await p("window.__t.later(600000)");
    }

    var finished = [];

    for (q of laid) finished.push(await p("window.__t.building(" + q[0] + ")"));
    await p("window.__p.frames(3)");

    var joined = await p("window.__t.joined(" + JSON.stringify(run) + ")"),
      strip = await p("window.__t.probe(" + laid[3][0] + ")");

    check(
      "5. a road across a slope, joined to the network",
      states.every((s) => s !== null && s.road) &&
        finished.every((s) => s !== null && s.state === 2) &&
        joined &&
        (strip & 4) !== 0,
      "tiles " +
        laid.map((t) => t.slice(1)).join(" ") +
        ": " +
        states.map((s) => (s ? s.state : "-")).join(",") +
        " -> " +
        finished.map((s) => (s ? s.state : "-")).join(",") +
        ", joined " +
        joined +
        ", probe " +
        strip +
        "",
    );
  }

  // 5, the cars: one of the traffic's sent to the new road's end drives
  // onto it (the traffic's own records, isometrica/traffic; its stand-in there)
  if (laid !== null) {
    var drove = await p(async function (q) {
      var w = window.world3d,
        t = w.traffic,
        tiles = q.map((a) => a[0]),
        // the first awake car of the traffic's with a way to one of them;
        // another if it parks or sleeps on the way (its driver gone)
        car = null,
        dropped = [],
        tried = 0,
        on = -1,
        shown = false;

      for (var n = 0; n < 5 && on < 0; n++) {
        car = null;
        for (var g = tiles.length - 1; g >= 0 && car === null; g--)
          car =
            t.agents.find(
              (c) =>
                !c.asleep &&
                c.driver &&
                c.responder === -1 &&
                c.traffic !== 2 &&
                dropped.indexOf(c) < 0 &&
                ++tried &&
                c.headFor(tiles[g]),
            ) || null;
        if (!car)
          return {
            sent: false,
            // why: the roads a car can drive to from each of the tiles
            ways: tiles.map(
              (x) =>
                t.traffic.constructor.neighbours(t.traffic.roadman, x, [])
                  .length,
            ),
            agents: t.agents.length,
            awake: t.traffic.drivers.length,
            tried: tried,
            dropped: dropped.length,
          };
        for (var i = 0; i < 240 && on < 0 && car.driver; i++) {
          await window.__p.frames(1);
          t.frame(500, performance.now());
          if (car.driver && tiles.indexOf(car.driver.here()) >= 0)
            on = car.driver.here();
        }
        if (on < 0) dropped.push(car);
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

      return { sent: true, on: on, shown: shown, dropped: dropped.length };
    }, laid);

    check(
      "5. a car drives the new road, drawn there",
      drove.sent && drove.on >= 0 && drove.shown,
      JSON.stringify(drove),
    );
  }

  // 5b (step 09c). a road dragged along a slope's side is levelled, not
  // tilted across its width: the tools plan the run (view/roadplan) as
  // 2D did - on their own its tiles would take the ground's ramp
  var across = await firstOf(ways, function (q) {
    var core = window.world3d.core,
      tiles = [],
      tilted = 0;

    if (!window.world3d.cities.getCity(0).roads.inNetwork((q[1] << 16) ^ q[0]))
      return null;
    for (var n = 1; n <= 3; n++) {
      var x = q[0] + q[2] * n,
        y = q[1] + q[3] * n,
        t = (y << 16) ^ x,
        c = core.terrain.tileCorners(t, [0, 0, 0, 0]);

      if (core.buildingService.get(t) !== null) return null;
      if (Math.min(...c) <= 0 || Math.max(...c) - Math.min(...c) > 1)
        return null;
      // the ground a ramp facing across the way the run goes
      if (
        q[2] !== 0
          ? c[0] === c[1] && c[2] === c[3] && c[0] !== c[2]
          : c[0] === c[2] && c[1] === c[3] && c[0] !== c[1]
      )
        tilted++;
      tiles.push([t, x, y]);
    }
    if (tilted < 2) return null;

    var quote = window.world3d.cities.getCity(0).buildingService.quoteSelection(
      core.buildingService.get((q[1] << 16) ^ q[0]).buildingCode,
      tiles.map((a) => a[0]),
      0,
    );

    return quote.length === 3 && quote.every((x) => x.error === 0)
      ? tiles
      : null;
  });
  if (across === null)
    console.log(
      "     5b. a road along a slope's side: no such ground by a road of this town (not checked here)",
    );
  else {
    await button("Road");
    await clickTile(across[0][1], across[0][2]);

    var pull = await p(function (q) {
      var s = window.__p.screen.bind(window.__p),
        h = window.__p.cam().h,
        dx = q[1][1] - q[0][1],
        dy = q[1][2] - q[0][2];

      return [
        s(q[0][1] + dx + 0.5, q[0][2] + dy + 0.5, h),
        s(q[2][1] + dx + 0.5, q[2][2] + dy + 0.5, h),
      ];
    }, across);

    await o.drag(
      pull[0][0],
      pull[0][1],
      pull[1][0] - pull[0][0],
      pull[1][1] - pull[0][1],
      "left",
      12,
    );
    await p("window.__p.frames(2)");
    await button("Done");
    await button("Cancel");

    var lie = await p(function (q) {
      var core = window.world3d.core,
        alongX = q[1][1] !== q[0][1];

      return q.map(function (t) {
        var b = core.buildingService.get(t[0]),
          s = b !== null && b.data.classCode === 1 ? b.surface : null;

        return s
          ? {
              s: s.join(""),
              level: alongX
                ? s[0] === s[2] && s[1] === s[3]
                : s[0] === s[1] && s[2] === s[3],
            }
          : null;
      });
    }, across);

    check(
      "5b. a road along a slope's side is level across its width",
      lie.every((x) => x !== null && x.level),
      "tiles " +
        across.map((t) => t.slice(1)).join(" ") +
        ": surfaces " +
        lie.map((x) => (x ? x.s : "-")).join(" "),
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

  if (o.full) {
    // 7. the ground shaped: the bar's Terrain over a free tile in the middle
    // of the screen, pulled up a step (by the pointer: shaping.mjs), Done -
    // the ground there a step higher and drawn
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
      await p("window.world3d.buildman.active.pull(-1, 1)");
      await p("window.__p.frames(2)");

      var sq = await p(function () {
        var t = window.world3d.buildman;

        return {
          tiles: t.active ? t.active.selection.tiles() : [],
          error: t.quote ? t.quote.error : -1,
        };
      });

      if (sq.error === 0 && sq.tiles.length === 1 && sq.tiles[0] === free[0])
        shaped = free;
      else await p("window.world3d.buildman.leave()");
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
        if ((await p("window.__t.corners(" + shaped[0] + ")"))[0] > was[0])
          break;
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
        words = v.words;

      // the page's clock held, and moved on by hand: a floating word lives
      // 1800 ms by it, less than two frames of a busy machine
      var clock = window.__t.hold();

      w.income(w.player.city(), 1234);
      v.label("test", t[0], t[1], "Testville");
      await window.__p.frames(2);

      function where(text) {
        var d = words.drawn.find((e) => e.text === text);

        return d ? [d.x, d.y, d.colour, d.px] : null;
      }

      var label = where("Testville"),
        income = where("+$1,234"),
        // the label's anchor on the screen (its middle, as 2D's)
        want = window.__p.screen(t[0], t[1], v.words.labels.get("test").h),
        afterAdd = words.draws;

      // a floating word rises, and is gone after 1800 ms (2D's): the view's
      // own frames at 600 ms, at 1799 and at 1801 of its life
      var from = income,
        lived = [];

      for (var ms of [600, 1199, 2]) {
        await clock.to(ms);
        lived.push(where("+$1,234"));
      }

      var risen = lived[0],
        last = lived[1],
        ended = lived[2];

      await clock.free();
      await window.__p.frames(3);

      var gone = ended === null && where("+$1,234") === null,
        draws = words.draws;

      await window.__p.frames(10);

      var still = words.draws - draws;

      window.__p.set({ x: t[0] + 3 });
      await window.__p.frames(2);

      var moved = words.draws - draws,
        label2 = where("Testville"),
        want2 = window.__p.screen(t[0], t[1], v.words.labels.get("test").h);

      v.label("test", 0, 0, null);

      return {
        label: label,
        want: want,
        label2: label2,
        want2: want2,
        income: income,
        from: from,
        risen: risen,
        last: last,
        gone: gone,
        afterAdd: afterAdd,
        still: still,
        moved: moved,
        font: words.ctx.font,
        zoom: v.getCamera({}).scale / (32 * Math.SQRT2),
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
    check(
      "10d. words as 2D's: bold Courier, 16 px at 2D's zoom (8 at its furthest), income green, rising, gone in 1800 ms",
      words.income !== null &&
        words.income[2] === "rgb(96,224,96)" &&
        Math.abs(
          words.income[3] - 16 * Math.max(0.5, Math.min(2, words.zoom)),
        ) < 0.01 &&
        /^bold [\d.]+px "Courier New"/.test(words.font) &&
        words.from !== null &&
        words.risen !== null &&
        words.last !== null &&
        words.risen[1] < words.from[1] - 1 &&
        // a third of its way up after a third of its life
        Math.abs(
          (words.from[1] - words.risen[1]) / (words.from[1] - words.last[1]) -
            600 / 1799,
        ) < 0.02 &&
        words.gone,
      JSON.stringify(words),
    );
  }

  // 9 (step 10b). the ground tool by hand, as a player holds the camera
  // (turned and tilted, the ground sloped): its selection and handles
  // drawn on the relief; a handle dragged pulls it, its body dragged moves
  // it, the camera still - by mouse, then by a finger; raised, the ground's
  // low corners under it are a step higher
  var VIEW = page.viewportSize();

  // (whatever tool the scenarios before left up put away: the bar's own)
  await p(function () {
    window.world3d.buildman.leave();
    window.world3d.buildman.inspect(null);
  });
  await p("window.__p.frames(2)");

  // (room between the screens' bars for the drags)
  await page.setViewportSize({ width: 960, height: 640 });

  var spot9 = await p(function (t) {
    return window.__t.slope(t[0], t[1], 5);
  }, town);

  if (spot9 === null)
    check("9. the ground tool by hand", false, "no open slope near the town");
  else {
    await p(function (a) {
      window.__p.set({
        x: a[0] + 0.5,
        y: a[1] + 0.5,
        yaw: 45,
        tilt: 50,
        scale: 34,
      });
    }, spot9);
    await o.settle();
    await button("Terrain");

    var t0 = await p("window.__t.tool()"),
      steps9 = [],
      b9 = t0.bounds;

    async function pull(how, from, to) {
      var ends = await p(function (q) {
        return [window.__t.at(q[0], q[1]), window.__t.at(q[2], q[3])];
      }, from.concat(to));

      if (how === "mouse")
        await o.drag(
          ends[0][0],
          ends[0][1],
          ends[1][0] - ends[0][0],
          ends[1][1] - ends[0][1],
          "left",
          10,
        );
      else await finger(page, ends[0], ends[1], 10);
      await p("window.__p.frames(2)");

      var t = await p("window.__t.tool()");

      steps9.push(t.bounds);

      return t;
    }

    // mouse: the handle off its +x side pulled two tiles on (the handle
    // stays under the pointer, one past the end), then its body two down
    var t1 = await pull("mouse", [b9.x1 + 1, b9.y0], [b9.x1 + 3, b9.y0]),
      t2 = await pull("mouse", [b9.x0 + 1, b9.y0], [b9.x0 + 1, b9.y0 + 2]),
      // a finger: the handle off its -y side pulled a tile out, then its
      // body a tile back along x
      t3 = await pull("touch", [b9.x0 + 1, b9.y0 + 1], [b9.x0 + 1, b9.y0]),
      t4 = await pull("touch", [b9.x0 + 2, b9.y0 + 2], [b9.x0 + 1, b9.y0 + 2]);

    check(
      "9. a ground selection drawn with its handles on a slope",
      t0.tiles.length === 1 &&
        t0.handles === 8 &&
        t0.marked === 8 &&
        t0.arrows > 0 &&
        // (no price till it is pulled)
        t0.noted === null,
      JSON.stringify({
        spot9: spot9,
        bounds: t0.bounds,
        handles: t0.handles,
        marked: t0.marked,
        arrows: t0.arrows,
        noted: t0.noted,
      }),
    );
    check(
      "9. a handle dragged pulls it, its body dragged moves it (mouse)",
      t1.bounds.x0 === b9.x0 &&
        t1.bounds.x1 === b9.x0 + 2 &&
        t1.bounds.y0 === b9.y0 &&
        t1.bounds.y1 === b9.y0 &&
        t2.bounds.x0 === b9.x0 &&
        t2.bounds.x1 === b9.x0 + 2 &&
        t2.bounds.y0 === b9.y0 + 2 &&
        t2.bounds.y1 === b9.y0 + 2,
      JSON.stringify(steps9.slice(0, 2)),
    );
    check(
      "9. a handle dragged pulls it, its body dragged moves it (touch)",
      t3.tiles.length === 4 &&
        t3.bounds.y0 === b9.y0 + 1 &&
        t3.bounds.y1 === b9.y0 + 2 &&
        t4.tiles.length === 4 &&
        t4.bounds.x0 === b9.x0 - 1 &&
        t4.bounds.x1 === b9.x0 + 1 &&
        t4.bounds.y0 === b9.y0 + 1,
      JSON.stringify(steps9.slice(2)),
    );
    check(
      "9. the camera still while the selection is dragged",
      Math.abs(t4.camera.x - t0.camera.x) < 1e-6 &&
        Math.abs(t4.camera.y - t0.camera.y) < 1e-6 &&
        t4.camera.yaw === t0.camera.yaw,
      [t0.camera.x, t0.camera.y, t4.camera.x, t4.camera.y].join(" "),
    );

    await p("window.world3d.buildman.active.pull(-1, 1)");
    await p("window.__p.frames(2)");

    var q9 = await p("window.__t.tool()"),
      was9 = await p(
        (tiles) => tiles.map((t) => window.__t.corners(t)),
        t4.tiles,
      );

    await button("Done");
    for (var k9 = 0; k9 < 30; k9++) {
      await p("window.__p.frames(2)");
      if (
        (await p("window.__t.corners(" + t4.tiles[0] + ")")).some(
          (h, i) => h > was9[0][i],
        )
      )
        break;
    }

    var now9 = await p(
      (tiles) => tiles.map((t) => window.__t.corners(t)),
      t4.tiles,
    );

    await button("Cancel");
    // level first: all of it at its highest corner, or a step over it if
    // it was level
    var high9 = Math.max(...was9.flat()),
      flat9 = Math.min(...was9.flat()) === high9;

    check(
      "9. the ground under it pulled up: level at its highest corner",
      q9.quote === 0 && now9.flat().every((h) => h === high9 + (flat9 ? 1 : 0)),
      "quote " +
        q9.quote +
        ", " +
        JSON.stringify(was9) +
        " -> " +
        JSON.stringify(now9),
    );
  }
  await page.setViewportSize(VIEW);
  await o.settle();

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
    "L4: every car in view drawn on its tile at one scale, a draw call a body type",
  );

  await animalsCheck(p, check, o.settle);
  await animalsRead(p, check, o.settle);
  await animalsGrown(p, check, o.settle);
  if (o.farms) await farmLevels(p, check, o.settle);

  // the town near and zoomed out: draw calls and triangles held, at four
  // yaws each (two on a start played in part) (BOUNDS: measured on seven starts, with headroom)
  var caps = await p("window.__p.caps()");

  for (var bound of BOUNDS) {
    var seen = [],
      last = bound.scale || caps.scaleMin;

    for (var yw of (o.full ? [0, 90, 180, 270] : [0, 180]).map(
      (a) => a + (bound.turned || 0),
    )) {
      for (var scale of bound.from ? [bound.from, last] : [last]) {
        await p((v) => window.__p.set(v), {
          x: town[0],
          y: town[1],
          yaw: yw,
          tilt: bound.tilt || caps.tiltMin,
          scale: scale,
        });
        await o.settle();
      }
      await p("window.__p.grab()");

      var st = await p("window.__p.stats()");

      seen.push({
        yaw: yw,
        calls: st.calls,
        triangles: st.triangles,
        levels: st.levels,
      });
    }
    check(
      "L4: the town " +
        bound.name +
        " within its counts (calls <= " +
        bound.calls +
        ", triangles <= " +
        bound.triangles +
        ")",
      seen.every(
        (f) => f.calls <= bound.calls && f.triangles <= bound.triangles,
      ),
      JSON.stringify(seen),
    );
  }

  // no shadow acne: a flat roof in the sun is one shade, at the zoom the
  // game opens at and further out (a wide shadow box's coarse texels)
  var worst = [];

  for (var sc of [21.5, 14]) {
    await p(
      function (a) {
        window.__p.set({ x: a[0], y: a[1], yaw: 0, tilt: 90, scale: a[2] });
      },
      [town[0], town[1], sc],
    );
    await o.settle();

    var dots = await p("window.__t.roofs()");

    worst.push({ scale: sc, roofs: dots.length, worst: Math.max(0, ...dots) });
  }
  check(
    "shadows: flat roofs in the sun are not stippled (dots <= 5% of a roof)",
    worst.every((f) => f.worst <= 5),
    JSON.stringify(worst),
  );

  if (!o.full) return;

  // the overlays as 2D drew them (go3d 10d: play3d/overlays.mjs)
  if (o.overlays) await o.overlays();

  // 8. saved and reloaded: the same buildings, drawn
  var before = await p("window.__t.signature()");

  // and the tilt the player left the camera at is the one it opens at
  // (kept in the browser a moment after the camera rests: session.js)
  // and the place and the way it was turned, kept with the city (2D's
  // cityman keepView: the save's view)
  var rested = [Math.floor(town[0]) - 5.5, Math.floor(town[1]) + 7.5, 200],
    left = [Math.floor(town[0]) + 6.5, Math.floor(town[1]) - 4.5, 100];

  function put(l) {
    return p(function (a) {
      window.__p.set({ tilt: a[3], x: a[0], y: a[1], yaw: a[2] });
    }, l);
  }
  // whether a save's view is of the camera put at l, turned so many of
  // 2D's quarters
  function viewOf(view, l, turns) {
    return (
      !!view &&
      view.at[0] === l[0] - 0.5 &&
      view.at[1] === l[1] - 0.5 &&
      view.yaw === l[2] &&
      view.turns === turns
    );
  }

  // left at rest: kept a moment after the camera's last frame - asked by a
  // timer of the page's own set after the keeping's and due later, so that
  // a busy page fires it later too, and never first - then saved with the
  // city, counted in the world's ticks
  var atRest = await p(
    async function (a) {
      var v = window.world3d.view,
        kept = window.world3d.core.persistence,
        world = kept.world,
        at = performance.now(),
        ticks = 0;

      window.__p.set({ x: a.x, y: a.y, yaw: a.yaw, tilt: a.tilt });
      while (v.moved) await window.__p.frames(1);
      await new Promise((r) => setTimeout(r, a.after));

      var seen = kept.view(),
        ms = Math.round(performance.now() - at);

      // the first save made from here on, and the ticks gone by then: a slow
      // frame owes the world several, and goes on with them after the save
      var savedAt = null,
        made = await new Promise(function (resolve) {
          world.tick = function () {
            ticks++;
            return Object.getPrototypeOf(world).tick.apply(world, arguments);
          };
          kept.save = function () {
            var r = Object.getPrototypeOf(kept).save.apply(kept, arguments);

            if (savedAt === null) savedAt = ticks;
            resolve(true);
            return r;
          };
          setTimeout(() => resolve(false), a.guard);
        });

      delete world.tick;
      delete kept.save;

      var saved = kept.store().read(kept.cityId());

      return {
        kept: seen,
        ms: ms,
        made: made,
        ticks: savedAt,
        saved: saved ? saved.view : null,
      };
    },
    {
      x: rested[0],
      y: rested[1],
      yaw: rested[2],
      tilt: 65,
      after: KEPT.after,
      guard: KEPT_MS,
    },
  );

  check(
    "10d. the camera at rest is kept within " +
      KEPT.after +
      " ms of its last frame, and in the city's save within " +
      KEPT.ticks +
      " ticks of the world's",
    viewOf(atRest.kept, rested, 0) &&
      atRest.made &&
      atRest.ticks <= KEPT.ticks &&
      viewOf(atRest.saved, rested, 0),
    "at rest at " + rested.join(", ") + "; " + JSON.stringify(atRest),
  );

  // and left on the move: the page away before a frame has drawn it
  await put(left.concat(55));
  await page.reload();
  await o.opens("reloaded");
  await page.evaluate(o.helpers);
  await page.evaluate(helpers3);

  var again = await p("window.__t.signature()");

  var tilt = await p("window.world3d.view.getCamera({}).tilt");

  check(
    "8. reloaded: opens at the tilt it was left at",
    Math.abs(tilt - 55) < 0.1,
    "left at 55, " + tilt + " after",
  );

  var back = await p("window.world3d.view.getCamera({})"),
    reopened = await p("window.world3d.core.persistence.view()");

  check(
    "10d. reloaded: opens where it was left, turned as it was (the save's view), left on the move",
    viewOf(reopened, left, 1) &&
      Math.abs(back.x - left[0]) < 0.01 &&
      Math.abs(back.y - left[1]) < 0.01 &&
      Math.abs(back.yaw - left[2]) < 0.1,
    "left at " +
      left.join(", ") +
      ", saved " +
      JSON.stringify(reopened) +
      "; reopened at " +
      [back.x, back.y, back.yaw].join(", "),
  );
  check(
    "8. saved and reloaded: the same city",
    before.length > 0 && before.join() === again.join(),
    before.length + " buildings and roads, " + again.length + " after",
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

  await page.goto(base + "/" + next + "?debug=off");
  await o.opens("a new town");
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
