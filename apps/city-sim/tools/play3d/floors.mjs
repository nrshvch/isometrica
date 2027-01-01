/**
 * test:play3d's floors under the ground (go3d step 15; --floors alone, seed
 * 9), at a cliff of that world: a tunnel dug by commands (no tool
 * digs, and nobody goes in, since step 16: view.caves is set here); the camera walked in by drags, stopped by the end wall,
 * up on top when it goes on; the world cut open while it is in there; a road
 * and a house in the tunnel and over it on the same tiles; a car through
 * past one on the road overhead; saved and reloaded. Pictures of it into
 * play3d/out (floors-*.png), to be looked at.
 */
import path from "node:path";

// the cliff: the tile at its foot, the wall over +x, 12 steps and more; its
// tunnel's depth, tiles
var X = 37416,
  Y = 30617,
  DEEP = 7;

export async function floors({ page, check, out, opens, helpers }) {
  var p = (f, a) => page.evaluate(f, a);

  async function set(c) {
    await p((a) => window.__p.set(a), c);
    await p("window.__p.settle()");
  }

  async function shot(name) {
    await page.screenshot({ path: path.join(out, "floors-" + name + ".png") });
  }

  async function screen(x, y, h) {
    return p((a) => window.__f.screen(a[0], a[1], a[2]), [x, y, h]);
  }

  async function tap(x, y, h) {
    var s = await screen(x, y, h);

    await page.mouse.click(s[0], s[1]);
    await p("window.__p.frames(3)");
  }

  // the camera dragged so that it goes `tiles` on into the hill (yaw 270)
  async function walk(tiles, steps) {
    var size = page.viewportSize(),
      x = size.width / 2,
      y = size.height * 0.45,
      by = await p((n) => window.__f.drag(n), tiles);

    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x, y + by, { steps: steps || 8 });
    await page.mouse.up();
    await p("window.__p.frames(40)");
    // a height that jumped is caught up with over a moment (view3d look)
    await p("window.__f.risen()");

    return p("window.__f.who()");
  }

  await p(inPage, [X, Y]);
  await set({ x: X, y: Y + 0.5, yaw: 270, tilt: 35, scale: 45 });

  var foot = await p("window.__f.low(0, 0)");

  // 1. a wall tapped: the ground's tool digs nothing (step 16)
  await p("window.world3d.buildman.shape()");
  await tap(X + 1, Y + 0.5, foot + 3);

  var picked = await p("window.__f.picked()");

  check(
    "15. a wall tapped with the ground's tool: ground picked, nothing to dig",
    picked.cells.length === 1 && !picked.under && !picked.dug,
    JSON.stringify(picked),
  );
  await shot("wall");
  await p("window.world3d.buildman.leave()");

  // nobody goes into a cave as the game is now: here they do
  await p("window.world3d.view.caves = 60");
  await p(
    (a) =>
      window.__f.command({
        type: "dig",
        blocks: Array.from({ length: a[0] }, (_, i) => [
          window.__f.tile(i + 1, 0),
          a[1],
        ]),
      }),
    [DEEP, foot],
  );
  await p("window.__p.settle()");

  var dug = await p((n) => window.__f.dug(n), DEEP);

  check(
    "15. a tunnel dug into the hill: " +
      DEEP +
      " tiles deep, flat, 6 steps high",
    dug.length === DEEP &&
      dug.every((d) => d[0] === dug[0][0] && d[1] === d[0] + 6),
    JSON.stringify(dug),
  );
  await p((h) => (window.__f.floor = h), dug[0][0]);

  // a cave off it: 2 by 2, its floor the tunnel's
  await p(async function () {
    var f = window.__f,
      L = f.floor;

    await f.command({ type: "clear", tiles: f.ground() });
    await f.command({
      type: "dig",
      blocks: [
        [3, 1],
        [4, 1],
        [3, 2],
        [4, 2],
      ].map((q) => [f.tile(q[0], q[1]), L]),
    });
    await window.__p.settle();
  });
  await shot("mouth");

  // 2. walked in, to its end, and up on top
  await set({ x: X - 2, y: Y + 0.5, yaw: 270, tilt: 35, scale: 45 });

  var before = await p("window.__f.who()"),
    inside = await walk(5);

  await p("window.__p.settle()");
  await shot("inside");
  check(
    "15. the camera walks into the tunnel by its mouth, on its floor, the world cut open there",
    !before.under &&
      !before.open &&
      inside.under &&
      inside.open &&
      Math.abs(inside.h - dug[0][0]) < 0.05 &&
      inside.x > X + 1,
    JSON.stringify([before, inside]),
  );
  await set({ scale: 16 });

  var far = await p("window.__f.who()");

  await shot("plan");
  check(
    "15. zoomed out it is still seen from inside",
    far.under && far.open,
    JSON.stringify(far),
  );
  await set({ scale: 45 });

  var end = await walk(DEEP - 2.6);

  check(
    "15. the end wall stops it",
    end.under && end.x < X + 1 + DEEP && end.x > X + DEEP,
    JSON.stringify(end),
  );

  var top = await walk(3);

  await p("window.__p.settle()");
  await shot("top");
  check(
    "15. on against the wall it climbs up on top of the hill",
    !top.under && !top.open && !top.wall && top.h > dug[0][0] + 8,
    JSON.stringify(top),
  );

  // down off the hill, towards the eye and away from it, a tenth of a tile
  // at a time: over the wall's face, or as the ground at its foot comes in
  // sight - no fall in a step
  for (var yaw of [270, 90]) {
    var fall = await p((a) => window.__f.off(a), yaw);

    check(
      "15. down off the cliff, the eye " +
        (yaw === 270 ? "before" : "behind") +
        " it: no fall, the ground dragged stays by the pointer (<= 2 steps a tenth of a tile)",
      fall.most <= 2 && fall.total >= 10,
      JSON.stringify(fall),
    );
  }

  // 3. a road in the tunnel and one over it, a house in the cave and one
  // over that
  var built = await p(() => window.__f.build());

  await p("window.__p.settle()");
  check(
    "15. a road through the tunnel and one over it, a house in the cave and one over it, on the same tiles",
    built.wrong.length === 0,
    JSON.stringify(built),
  );
  await set({ x: X - 1, y: Y + 0.5, yaw: 250, tilt: 35, scale: 45 });
  await shot("both");
  await set({ yaw: 270 });
  await walk(5);
  await set({ yaw: 250 });
  await p("window.__p.settle()");
  await shot("road");

  // 4. a house picked in the cave with a tap, by what is drawn
  var seen = await p(() => window.__f.houseAt());

  await page.mouse.click(seen[0], seen[1]);
  await p("window.__p.frames(3)");

  var looked = await p("window.__f.looked()");

  check(
    "15. the house in the cave tapped from inside: it is looked at, not the one over it",
    looked.under,
    JSON.stringify(looked),
  );
  await p("window.world3d.buildman.inspect(null)");

  // 5. cars on both roads, one over the other
  var cars = await p(() => window.__f.cars());

  check(
    "15. a car drives into the tunnel past one standing on the road over it, drawn on its own floor",
    cars.in && cars.passed && cars.over && Math.abs(cars.h - dug[0][0]) < 0.5,
    JSON.stringify(cars),
  );
  await shot("car");

  // 6. filled where something stands: no; saved and reloaded
  var was = await p(() => window.__f.state()),
    no = await p(() => window.__f.filled());

  check(
    "15. a tunnel with a road in it is not filled",
    no !== 0,
    "error " + no,
  );
  await p(() => window.__f.save());
  await page.reload();
  await opens("reloaded with a tunnel");
  await p(helpers);
  await p(inPage, [X, Y]);
  await set({ x: X - 1, y: Y + 0.5, yaw: 270, tilt: 35, scale: 45 });

  var now = await p(() => window.__f.state());

  check(
    "15. saved and reloaded: the same hollows and what stands in them",
    JSON.stringify(was) === JSON.stringify(now) && now.hollows.length > DEEP,
    JSON.stringify(now).slice(0, 200),
  );
}

// window.__f: what the scenario asks of the page
function inPage(at) {
  var w = window.world3d,
    core = w.core,
    terrain = core.terrain,
    Terrain = terrain.constructor,
    v = w.view,
    // data/buildings: a 2-storey tower, 1x1, five steps high
    HOUSE = 120;

  function tile(i, j) {
    return Terrain.convertToIndex(at[0] + i, at[1] + j);
  }

  function low(i, j) {
    return Math.min(...terrain.tileCorners(tile(i, j), [0, 0, 0, 0]));
  }

  function under(i, j) {
    return terrain.hollows.under(tile(i, j))[0];
  }

  function city() {
    return window.world3d.cities.getCity(0);
  }

  function command(c) {
    c.city = city().id();

    return new Promise((done) => w.host.command(c, done));
  }

  // digging and laying out a town here costs more than one starts with
  city().resourcesModule.addMoney(1e9);

  var f = (window.__f = {
    floor: 0,
    tile: tile,
    low: low,
    command: command,
    screen: function (x, y, h) {
      var s = v.toScreen(x, y, h, [0, 0, 0]);

      return [s[0], s[1]];
    },
    // the world's clock let run on
    pass: function () {
      for (var i = 0; i < 400; i++) w.host.frame(1000);
    },
    // how far a drag moves the camera `tiles` on, CSS px
    drag: function (tiles) {
      var c = v.getCamera({}),
        a = Math.max(0.5, Math.sin((c.tilt * Math.PI) / 180));

      return tiles * c.scale * a;
    },
    risen: async function () {
      for (var i = 0; i < 300 && !v.onWall && v.lift !== 0; i++)
        await window.__p.frames(1);
    },
    who: function () {
      var c = v.getCamera({});

      return {
        x: +c.x.toFixed(2),
        y: +c.y.toFixed(2),
        h: +c.h.toFixed(2),
        under: v.walker.isUnder(),
        open: v.cutAt() !== null,
        wall: v.onWall,
      };
    },
    picked: function () {
      var a = w.buildman.active,
        b = a.selection.bounds();

      return {
        x: b.x0,
        y: b.y0,
        cells: a.selection.tiles(),
        under: w.core.terrain.constructor.isUnder(a.selection.tiles()[0]),
        dug: terrain.hollows.size() > 0,
      };
    },
    dug: function (n) {
      var r = [];

      for (var i = 1; i <= n; i++) {
        var o = under(i, 0);

        if (o) r.push([o.floor[0], o.ceiling[0]]);
      }

      return r;
    },
    // the trees before the mouth and over the cave
    ground: function () {
      var r = [];

      for (var j = -2; j <= 3; j++)
        for (var i = -4; i <= 8; i++) r.push(tile(i, j));

      return r;
    },
    // from the top over the brow, dragged a tenth of a tile at a time
    off: function (yaw) {
      var most = 0,
        first,
        last;

      v.setCamera({ x: at[0] + 3, y: at[1] + 1.5, yaw: yaw });
      first = last = v.getCamera({}).h;
      for (var i = 0; i < 160; i++) {
        v.pan(0, f.drag(yaw === 270 ? -0.1 : 0.1));

        var h = v.getCamera({}).h;

        most = Math.max(most, Math.abs(h - last));
        last = h;
      }

      var c = v.getCamera({});

      return {
        most: +most.toFixed(2),
        total: +(first - last).toFixed(2),
        x: +(c.x - at[0]).toFixed(2),
      };
    },
    build: async function () {
      var wrong = [],
        list = [];

      async function put(code, cells, look) {
        for (var t of cells) {
          var r = await command({
            type: "build",
            code: code,
            tile: t,
            rotation: 0,
            look: look || null,
          });

          list.push([code, t]);
          if (core.buildingService.get(t) === null)
            wrong.push([code, t, r && r.error]);
        }
      }

      var inside = [],
        over = [],
        cell = under(1, 0).cell;

      for (var i = -4; i <= 0; i++) inside.push(tile(i, 0));
      for (i = 1; i <= 7; i++) inside.push(under(i, 0).cell);
      for (var j = -3; j <= 0; j++) over.push(tile(5, j));

      // the trees gone first, then the ground before the mouth levelled at the
      // tunnel's floor, and flat for the house over the cave
      f.pass();
      for (var [ground, floor] of [
        [inside.slice(0, 5), f.floor],
        [[tile(3, 1)], null],
      ])
        for (var n = 0; n < 30; n++) {
          var c = ground.flatMap((t) =>
              Array.from(terrain.tileCorners(t, [0, 0, 0, 0])),
            ),
            hi = Math.max(...c);

          if (Math.min(...c) === hi && (floor === null || hi === floor)) break;
          await command({
            type: "terraform",
            tiles: ground,
            direction: floor !== null && hi > floor ? -1 : 1,
          });
        }
      f.pass();

      // (data/buildingcode)
      var road = 4;

      await put(road, inside, { material: "asphalt" });
      await put(road, over, { material: "cobble" });
      await put(HOUSE, [under(3, 1).cell, tile(3, 1)]);
      f.pass();

      return { wrong: wrong, house: HOUSE, cell: cell, over: low(5, 0) };
    },
    houseAt: function () {
      var o = under(3, 1);

      return f.screen(at[0] + 3.5, at[1] + 1.5, o.floor[0] + 2);
    },
    looked: function () {
      var b = w.buildman.inspected();

      return {
        tile: b && b.tile,
        under: b !== null && Terrain.isUnder(b.tile),
      };
    },
    cars: async function () {
      // the traffic's own are asleep, the town far off: a police car
      // standing on the road over the tunnel, a fire engine going in
      var t = v.traffic,
        way = [],
        r = { in: false, passed: false, h: -1 },
        b = t.responder("police", [tile(5, 0)], [0, 1], true),
        q = [0, 0, 0];

      for (var i = -4; i <= 7; i++)
        way.push(i <= 0 ? tile(i, 0) : under(i, 0).cell);

      var a = t.responder("firetruck", way, [1, 0], true);

      // too few roads here for a car out: its count of them put off; and
      // the world's, so that they stand by at the end, not leave
      t.elapsed = -1e9;
      a.responder = b.responder = 1e9;

      for (i = 0; i < 300 && a.driver && !r.passed; i++) {
        t.frame(100, performance.now());
        r.x = +(a.driver.x - at[0]).toFixed(2);
        r.in = r.in || Terrain.isUnder(a.driver.here());
        r.passed = r.x > 5.6;
      }
      r.over = b.driver.here() === tile(5, 0);
      v.vehicles.count = -1;
      v.vehicles.update(t, v.getCamera({}).scale);
      for (i = 0; i < v.vehicles.count; i++) {
        v.vehicles.at(i, q);
        if (
          Math.abs(q[0] - a.driver.x) < 0.01 &&
          Math.abs(q[1] - a.driver.y) < 0.01
        )
          r.h = +q[2].toFixed(2);
      }

      return r;
    },
    filled: async function () {
      return (await command({ type: "fill", cells: [under(2, 0).cell] })).error;
    },
    state: function () {
      return {
        hollows: terrain.hollows
          .all()
          .map((o) => [o.cell, o.floor.join(), o.ceiling.join()])
          .sort((a, b) => a[0] - b[0]),
        in: terrain.hollows
          .all()
          .map((o) => o.cell)
          .sort((a, b) => a - b)
          .map((c) => {
            var b = core.buildingService.get(c);

            return b && b.buildingCode;
          }),
      };
    },
    save: async function () {
      return core.persistence.save();
    },
  });
}
