/**
 * test:play3d's ground tool (go3d step 16; --shaping alone, seed 9): a
 * picked cell pulled up and down by the ball over it, by mouse and by a
 * finger, moved by its body; a corner by its dot, the ground coming after it
 * no steeper than a slope may be; without smoothing the picked cells alone;
 * shown as it would be, nothing done until the tick, let go with the cross;
 * at a cliff's foot, everything on the foot's level, the cells in the rock
 * left out and its top left alone. Pictures of it into play3d/out
 * (shaping-*.png), to be looked at.
 */
import path from "node:path";

// a cliff of that world (as floors.mjs): the tile at its foot, the wall
// over +x, 12 steps and more
var FOOT = [37416, 30617];

/** foot: the part at the cliff's foot, else that on level ground. */
export async function shaping({ page, check, out, foot }) {
  var p = (f, a) => page.evaluate(f, a);

  async function button(label) {
    await page
      .locator('button[aria-label="' + label + '"]')
      .first()
      .click();
    await p("window.__p.frames(3)");
  }

  async function shot(name) {
    await page.screenshot({
      path: path.join(out, "shaping-" + name + ".png"),
    });
  }

  // dragged from s by dx px and so many steps up the screen, by mouse or a
  // finger
  async function drag(s, dx, up, touch) {
    var dy = -up * (await p("window.__s.step()"));

    if (!touch) {
      await page.mouse.move(s[0], s[1]);
      await page.mouse.down();
      await page.mouse.move(s[0] + dx, s[1] + dy, { steps: 8 });
      await page.mouse.up();
    } else {
      var cdp = await page.context().newCDPSession(page),
        send = (type, x, y) =>
          cdp.send("Input.dispatchTouchEvent", {
            type: type,
            touchPoints: type === "touchEnd" ? [] : [{ x: x, y: y }],
          });

      await send("touchStart", s[0], s[1]);
      for (var i = 1; i <= 8; i++)
        await send("touchMove", s[0] + (dx * i) / 8, s[1] + (dy * i) / 8);
      await send("touchEnd");
      await cdp.detach();
    }
    await p("window.__p.frames(3)");

    return p("window.__s.now()");
  }

  async function dragTo(a, b, count) {
    await page.mouse.move(a[0], a[1]);
    await page.mouse.down();
    await page.mouse.move(b[0], b[1], { steps: 8 });
    await page.mouse.up();
    await p("window.__p.frames(3)");

    return p(
      count
        ? "window.world3d.buildman.active.selection.tiles().length"
        : "window.__s.now()",
    );
  }

  // the cell at a cliff's foot: everything of it down there, over the rock
  async function cliffFoot() {
    var x = FOOT[0],
      y = FOOT[1];

    async function look(at) {
      await p(
        (a) =>
          window.__p.set({
            x: a[0],
            y: a[1] + 0.5,
            yaw: 300,
            tilt: 40,
            scale: 45,
          }),
        at,
      );
      await p("window.__p.settle()");
    }

    await look(FOOT);
    await p("window.world3d.buildman.shape()");
    await button("Smoothing");
    await p((a) => window.__s.put(a), [[x, y]]);

    var at = await p("window.__s.now()"),
      top = await p((a) => window.__s.tops(a), [x + 1, y]),
      foot = at.is[0];

    await shot("foot");
    check(
      "16. at a cliff's foot the dots and handles lie at the foot, not on top",
      !at.smooth &&
        top[0] > foot + 8 &&
        at.dotsAt.join() === at.is.join() &&
        at.handles.length === 8 &&
        at.handles.every((v) => Math.abs(v - foot) < 3),
      JSON.stringify([at.is, top, at.dotsAt, at.handles]),
    );

    // a corner at the wall by its dot, then the cell
    var corner = await drag(await p("window.__s.dot(1)"), 0, 3);

    check(
      "16. a corner against the wall is pulled there",
      corner.would.every((v, k) => v === at.is[k] + (k === 1 ? 3 : 0)),
      JSON.stringify(corner.would),
    );
    await shot("foot-corner");
    await button("Done");
    await p("window.__p.settle()");
    await shot("foot-corner-done");

    // on into the rock: two cells of three in it, then all
    await p((a) => window.__s.put(a), [[x - 1, y]]);

    var into = await dragTo(
      await p("window.__s.grip(1, 0)"),
      await p("window.__s.handle(3, 0)"),
    );

    await shot("rock");
    check(
      "16. a selection pulled into the rock stays on its level, red there and left out",
      into.tiles.length === 3 &&
        into.off > 0 &&
        into.off < 3 &&
        into.ball &&
        into.red.length === into.off &&
        into.red.concat(into.handles).every((v) => Math.abs(v - foot) < 4),
      JSON.stringify(into),
    );

    var raised = await drag(await p("window.__s.ball()"), 0, 2);

    check(
      "16. and only the rest of it is raised",
      raised.marked > 0 &&
        raised.can &&
        (await p((a) => window.__s.would(a), [x + 1, y])).join() ===
          (await p((a) => window.__s.is(a), [x + 1, y])).join(),
      JSON.stringify(raised),
    );
    await button("Cancel");
    await p((a) => window.__s.put(a), [[x - 1, y]]);

    var lost = await dragTo(
      await p("window.__s.body()"),
      await p("window.__s.level(4)"),
    );

    await shot("rock-all");
    check(
      "16. dragged wholly into the rock it is still there to be seen, nothing to be done",
      lost.x === x + 3 &&
        lost.off === 1 &&
        !lost.ball &&
        !lost.can &&
        lost.handles.every((v) => v === lost.red[0]),
      JSON.stringify(lost),
    );

    var back = await dragTo(
      await p("window.__s.level(0)"),
      await p("window.__s.level(-4)"),
    );

    check(
      "16. and is dragged back out",
      back.x === x - 1 && back.off === 0 && back.ball,
      JSON.stringify(back),
    );

    // a road along the cliff's edge, up on it, and one down along its foot
    await button("Cancel");
    for (var [name, rx] of [
      ["edge", x + 1],
      ["below", x],
    ]) {
      await look([rx, y]);
      await p(
        (a) => {
          window.world3d.buildman.build(4);
          window.__s.run(a[0], a[1], 4);
        },
        [rx, y - 1],
      );
      await p("window.__p.frames(3)");
      await shot("road-" + name);

      var lie = await p("window.__s.lie()");

      check(
        "16. a road " +
          (name === "edge" ? "on a cliff's edge" : "at a cliff's foot") +
          ": each handle on the level of its own tile of the road",
        lie.length === 10 && lie.every((l) => Math.abs(l[0] - l[1]) <= 2),
        JSON.stringify(lie),
      );

      var longer = await dragTo(
        await p("window.__s.grip(0, -1)"),
        await p("window.__s.beyond(0, -3)"),
        true,
      );

      check(
        "16. and pulled by it from there, as far as the pointer goes",
        longer === 6,
        String(longer),
      );
      if (name === "edge") {
        // off the edge, onto the foot: under the pointer there
        await p((a) => window.__s.run(a[0], a[1], 1), [rx, y]);

        var over = await dragTo(
          await p("window.__s.grip(-1, 0)"),
          await p((a) => window.__s.ground(a), [x - 2, y]),
          true,
        );

        check(
          "16. and over the edge it goes to the ground under the pointer",
          over === 3,
          over +
            " " +
            (await p(
              "JSON.stringify([window.world3d.buildman.active.selection.tiles(), window.world3d.buildman.active.handles().map((h) => [h.tile, h.top[0]])])",
            )),
        );
      }
      await button("Cancel");
    }
    await look(FOOT);
    await p("window.world3d.buildman.shape()");
    await p((a) => window.__s.put(a), [[x, y]]);

    // with smoothing the ground at the foot comes along, the top does not
    await button("Smoothing");

    var smooth = await drag(await p("window.__s.ball()"), 0, 6);

    await shot("foot-smooth");
    await button("Done");
    await p("window.__p.settle()");
    await shot("foot-done");

    var after = await p((a) => window.__s.tops(a), [x + 1, y]);

    check(
      "16. what is raised at the foot leaves the cliff's top as it was",
      smooth.would.every((v) => v === foot + 8) &&
        smooth.marked > 1 &&
        after.join() === top.join(),
      JSON.stringify([smooth.is, smooth.would, smooth.pulled, smooth.marked]) +
        JSON.stringify([top, after]),
    );
    await button("Cancel");
  }

  await p(inPage);
  if (foot) return cliffFoot();

  var at = await p("window.__s.flat()");

  if (at === null) {
    check("16. the ground shaped", false, "no level ground near the town");
    return;
  }
  await p(
    (a) =>
      window.__p.set({
        x: a[0] + 0.5,
        y: a[1] + 0.5,
        yaw: 30,
        tilt: 45,
        scale: 38,
      }),
    at,
  );
  await p("window.__p.settle()");
  await button("Terrain");

  var idle = await p("window.__s.now()"),
    h = at[2];

  await shot("idle");
  check(
    "16. the tool opens to be pulled: a cell alone, a ball over it, a dot on each corner, nothing to be done yet",
    idle.smooth &&
      idle.tiles.length === 1 &&
      idle.dots === 4 &&
      idle.ball &&
      idle.numbers === 0 &&
      !idle.can,
    JSON.stringify(idle),
  );

  // up by 6: past a slope's 4, so the ground comes along, 2 up beside it
  var up = await drag(await p("window.__s.ball()"), 3, 6);

  await shot("up");
  check(
    "16. by the ball the cell rises, a step a step's height, shown and not done (mouse)",
    up.would.every((v) => v === h + 6) &&
      up.beside === h + 2 &&
      up.is.every((v) => v === h) &&
      up.can &&
      up.x === idle.x &&
      up.y === idle.y,
    JSON.stringify(up),
  );

  // taken hold of where it is shown now, down by 3, by a finger
  var down = await drag(await p("window.__s.ball()"), 0, -3, true);

  check(
    "16. and pulled on from there, down (a finger)",
    down.would.every((v) => v === h + 3) && down.beside === h,
    JSON.stringify(down),
  );
  await button("Cancel");

  var dropped = await p("window.__s.now()");

  check(
    "16. the cross drops what was pulled, the tool still up",
    dropped !== null &&
      dropped.would.every((v) => v === h) &&
      !dropped.can &&
      dropped.is.every((v) => v === h),
    JSON.stringify(dropped),
  );

  // a corner: 4 alone, a 5th takes the points beside it along
  var one = await drag(await p("window.__s.dot(3)"), 0, 4, true),
    more = await drag(await p("window.__s.dot(3)"), 0, 2);

  await shot("corner");
  check(
    "16. a corner goes by its dot alone up to 4 steps, then the ground after it, no steeper",
    one.would.join() === [h, h, h, h + 4].join() &&
      more.would.join() === [h, h + 2, h + 2, h + 6].join(),
    JSON.stringify([one.would, more.would]),
  );
  await button("Done");
  await p("window.__p.settle()");

  var done = await p("window.__s.now()");

  await shot("corner-done");
  check(
    "16. the tick does it: the ground as it was shown, nothing left to do",
    done.is.join() === more.would.join() && !done.can,
    JSON.stringify(done),
  );

  // an uneven cell pulled: level first, then up; then as a cliff
  var level = await drag(await p("window.__s.ball()"), 0, 1);

  check(
    "16. a cell that is not level is made so first",
    level.would.every((v) => v === h + 6),
    JSON.stringify(level.would),
  );
  await button("Cancel");

  // the body only moves it: down the screen too, another cell (the camera
  // looks along -y and a little across)
  var was = await p("window.__s.now()"),
    moved = await drag(await p("window.__s.body()"), 90, -5);

  check(
    "16. dragged by its body it moves, down the screen too, nothing pulled",
    moved.x !== was.x &&
      moved.y !== was.y &&
      moved.tiles.length === 1 &&
      !moved.can,
    JSON.stringify([was.x, was.y, moved.x, moved.y]),
  );

  // without smoothing: that cell alone, by one step as by nine, up and down
  await button("Smoothing");
  var before = await p("window.__s.round()"),
    alone = [];

  for (var by of [1, 8, -10]) {
    var pulledSo = await drag(await p("window.__s.ball()"), 0, by);

    alone.push([
      pulledSo.would.join(),
      pulledSo.marked,
      (await p("window.__s.round()")).join() === before.join(),
    ]);
    await shot("alone" + by);
  }

  // one corner a step: how it was is seen under it, on the ground there
  await drag(await p("window.__s.ball()"), 0, 1);

  var tip = await drag(await p("window.__s.dot(3)"), 0, 1),
    sides = await p("window.__s.sides()");

  await shot("alone-corner");
  check(
    "16. a corner up a step without smoothing: a wall on both sides of it, from the ground as it was",
    tip.pulled.length === 1 &&
      sides.length === 2 &&
      sides.every((w) => {
        return w[1] === tip.is[w[6]] && w[4] === tip.is[w[7]];
      }),
    JSON.stringify([tip.is, tip.would, tip.pulled, sides]),
  );
  await button("Cancel");

  // (one that was not level is made so by the first step)
  var lvl = Math.max(...moved.is) - (new Set(moved.is).size > 1 ? 1 : 0);

  check(
    "16. without smoothing the cell goes alone, a step or nine, up and down; nothing else is marked",
    !pulledSo.smooth &&
      alone.map((a) => a[0]).join(" ") ===
        [lvl + 1, lvl + 9, lvl - 1].map((v) => [v, v, v, v].join()).join(" ") &&
      alone.every((a) => a[1] === 1 && a[2]),
    JSON.stringify(alone),
  );
  await drag(await p("window.__s.ball()"), 0, 7);
  await button("Done");
  await p("window.__p.settle()");

  var stood = await p("window.__s.now()");

  await shot("alone-done");
  check(
    "16. and done so, the cells round it as they were - but for scree, and the brow come down, two steps at most",
    stood.plain.every((v) => v === lvl + 7) &&
      Math.max(...stood.is) === lvl + 7 &&
      Math.min(...stood.is) >= lvl + 5 &&
      (await p("window.__s.round(true)")).join() === before.join(),
    JSON.stringify([stood, await p("window.__s.round(true)"), before]),
  );

  // off it, down on the ground beside, and two cells by a handle
  await drag(await p("window.__s.body()"), -120, 0);

  var two = await drag(await p("window.__s.grip(1, 0)"), 0, 0),
    wide = await dragTo(
      await p("window.__s.grip(1, 0)"),
      await p("window.__s.handle(2, 0)"),
    ),
    both = await drag(await p("window.__s.ball()"), 0, 2);

  await shot("wide");
  check(
    "16. more cells by a handle: no dots, the ball over their middle pulls them all, only them",
    two.tiles.length === 1 &&
      wide.tiles.length === 2 &&
      wide.dots === 0 &&
      wide.ball &&
      wide.off === 0 &&
      both.marked === 2,
    JSON.stringify([two.tiles.length, wide, both.marked]),
  );
  await button("Cancel");
  await button("Cancel");

  await button("Terrain");

  // a house in a hill's way: the ground is torn off it and goes on past it
  var lot = await p((a) => window.__s.house(a), at);

  await p(
    (a) =>
      window.__p.set({
        x: a[0] - 0.5,
        y: a[1] + 0.5,
        yaw: 30,
        tilt: 45,
        scale: 30,
      }),
    lot,
  );
  await p("window.__p.settle()");
  await button("Smoothing");
  await p((a) => window.__s.put([[a[0] - 2, a[1]]]), lot);

  var torn = await drag(await p("window.__s.ball()"), 0, 17),
    past = await p((a) => window.__s.would([a[0] + 1, a[1]]), lot),
    under = await p((a) => window.__s.would(a), lot);

  await shot("torn");
  check(
    "16. a house in the hill's way stays where it is, red, the hill torn off it, and it can be done",
    torn.can &&
      torn.smooth &&
      under.every((v) => v === h) &&
      Math.max(...past) > h &&
      torn.redMarked > 0,
    JSON.stringify([torn, past, under]),
  );
  await button("Done");
  await p("window.__p.settle()");
  await shot("torn-done");
  check(
    "16. and done, the house stands",
    (await p((a) => window.__s.stands(a), lot)) &&
      (await p((a) => window.__s.is(a), lot)).every((v) => v === h),
  );
  await button("Smoothing");

  // the menu's switch: the heights in numbers, off unless asked for
  await button("Menu");
  await shot("menu");
  await page.getByText("Ground heights").click();
  await p("window.__p.frames(3)");

  var numbered = (await p("window.__s.now()")).numbers;

  await button("Menu");
  await shot("numbers");
  check(
    "16. the heights in numbers by the menu's switch",
    numbered > 20,
    String(numbered),
  );
  await button("Cancel");
  check(
    "16. the cross with nothing pulled leaves",
    (await p("window.__s.now()")) === null,
  );
}

function inPage() {
  var w = window.world3d,
    v = w.view,
    terrain = w.core.terrain,
    tile = (x, y) => (y << 16) ^ x,
    s = [0, 0, 0];

  function tool() {
    return w.buildman.active;
  }

  function screen(x, y, h) {
    var o = v.toScreen(x, y, h, s),
      r = v.canvas ? v.canvas.getBoundingClientRect() : { left: 0, top: 0 };

    return [o[0] + r.left, o[1] + r.top];
  }

  w.core.cities.getCity(0).resourcesModule.addMoney(1e9);
  window.__s = {
    // level ground clear of everything, 9 by 9: [x, y, height]
    flat: function () {
      var c = v.getCamera({}),
        cx = Math.floor(c.x),
        cy = Math.floor(c.y);

      for (var r = 0; r < 200; r++)
        for (var j = -r; j <= r; j++)
          for (var i = -r; i <= r; i++) {
            if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue;

            var h = terrain.getGridPointHeight(cx + i, cy + j),
              ok = h > 1;

            for (var b = -5; ok && b <= 5; b++)
              for (var a = -5; ok && a <= 5; a++)
                ok =
                  terrain.getGridPointHeight(cx + i + a, cy + j + b) === h &&
                  w.core.buildingService.get(tile(cx + i + a, cy + j + b)) ===
                    null;
            if (ok) return [cx + i, cy + j, h];
          }

      return null;
    },
    now: function () {
      var a = tool();

      if (a === null) return null;

      var t = a.selection.tiles(),
        x = t[0] & 0xffff,
        y = t[0] >>> 16,
        is = terrain.tileCorners(t[0], [0, 0, 0, 0]);

      var styles = Array.from(v.marks.tokens.values());

      return {
        smooth: w.buildman.smooth,
        x: x,
        y: y,
        tiles: t,
        is: is,
        plain: terrain.plainCorners(t[0], [0, 0, 0, 0]),
        redMarked: styles
          .filter((m) => /^rgba\(2\d\d,\s*[0-9]{1,2},/.test(m.style.fill))
          .reduce((n, m) => n + m.list.length, 0),
        would: a.ground.tileCorners(t[0], [0, 0, 0, 0]),
        pulled: a.pulled(),
        // the point beside it, as it would be
        beside: a.ground.getGridPointHeight(x - 1, y),
        dots: styles
          .map((m) => (m.style.dots || []).length)
          .reduce((a, b) => a + b, 0),
        dotsAt: styles.flatMap((m) => (m.style.dots || []).map((d) => d.h)),
        ball: a.ball() !== null,
        off: a.off().length,
        // the heights what is over a wall is drawn at; how many tiles are
        // shown to move
        handles: a.handles().map((h) => h.top.reduce((a, b) => a + b) / 4),
        red: styles
          .filter((m) => m.style.tops && !m.style.markers)
          .flatMap((m) => m.style.tops.map((c) => c[0])),
        marked: styles
          .filter((m) => m.style.fill === "rgba(255,215,94,0.3)")
          .reduce((n, m) => n + m.list.length, 0),
        numbers: Array.from(v.words.labels.keys()).filter((k) =>
          /^high/.test(k),
        ).length,
        can: !document.querySelector('button[aria-label="Done"]').disabled,
      };
    },
    // these cells picked
    put: function (cells) {
      var a = tool(),
        tiles = cells.map((c) => tile(c[0], c[1]));

      a.selection.selectTiles(tiles);
      a.plane.sit(terrain, tiles[0]);
      a.update();
    },
    // a run of n tiles picked from x, y along +y, by the build tool
    run: function (x, y, n) {
      var a = tool(),
        tiles = [];

      for (var i = 0; i < n; i++) tiles.push(tile(x, y + i));
      a.selection.selectTiles(tiles);
      a.update();
    },
    // how high each handle is, and the road's tile it is beside
    lie: function () {
      var laid = w.buildman.planned;

      return tool()
        .handles()
        .map((h) => {
          var i = laid.tiles.indexOf(h.by),
            c = i !== -1 ? laid.surfaces[i] : terrain.tileCorners(h.by, []);

          return [
            h.top.reduce((a, b) => a + b) / 4,
            c.reduce((a, b) => a + b) / 4,
            i !== -1,
          ];
        });
    },
    // the middle of tile a on the ground
    ground: function (a) {
      var c = terrain.tileCorners(tile(a[0], a[1]), []);

      return screen(a[0] + 0.5, a[1] + 0.5, c.reduce((a, b) => a + b) / 4);
    },
    // the middle of the tile dx, dy off the first picked, as high as that
    // one's handle there
    beyond: function (dx, dy) {
      var t = tool().selection.tiles()[0],
        h = terrain.tileCorners(t, []).reduce((a, b) => a + b) / 4;

      return screen((t & 0xffff) + dx + 0.5, (t >>> 16) + dy + 0.5, h);
    },
    // the corners of the eight round the picked cell as they would be
    round: function (plain) {
      var t = tool().selection.tiles()[0],
        out = [];

      for (var j = -1; j < 2; j++)
        for (var i = -1; i < 2; i++)
          if (i !== 0 || j !== 0)
            out.push(
              tool()
                .ground[plain ? "plainCorners" : "tileCorners"](
                  tile((t & 0xffff) + i, (t >>> 16) + j),
                  [0, 0, 0, 0],
                )
                .join(" "),
            );

      return out;
    },
    // the walls shown between the ground that was and the one that will be:
    // [x, h, y, x, h, y] of their feet, and which corners of the cell these are
    sides: function () {
      var t = tool().selection.tiles()[0];

      return Array.from(v.marks.tokens.values())
        .flatMap((m) => m.style.sides || [])
        .map((w) =>
          w
            .slice(0, 6)
            .concat([
              w[0] - (t & 0xffff) + 2 * (w[2] - (t >>> 16)),
              w[3] - (t & 0xffff) + 2 * (w[5] - (t >>> 16)),
            ]),
        );
    },
    // a house put up on level ground nobody touched near a: its tile, or null
    house: function (a) {
      for (var r = 0; r < 81; r++) {
        var x = a[0] + (r % 9) - 4,
          y = a[1] + ((r / 9) | 0) - 4,
          level = true;

        for (var n = 0; n < 9; n++)
          level =
            level &&
            terrain
              .tileCorners(
                tile(x + (n % 3) - 1, y + ((n / 3) | 0) - 1),
                [0, 0, 0, 0],
              )
              .every((h) => h === a[2]);
        if (!level) continue;
        w.core.cities
          .getCity(0)
          .buildingService.buildBuilding(4012, tile(x, y), 0);

        return [x, y];
      }

      return null;
    },
    stands: function (a) {
      return w.core.buildingService.get(tile(a[0], a[1])) !== null;
    },
    is: function (a) {
      return terrain.tileCorners(tile(a[0], a[1]), [0, 0, 0, 0]);
    },
    would: function (a) {
      return tool().ground.tileCorners(tile(a[0], a[1]), [0, 0, 0, 0]);
    },
    // the lowest corners of the cliff's top from x, y on, three each way
    tops: function (a) {
      var out = [];

      for (var j = -3; j < 4; j++)
        for (var i = 0; i < 3; i++)
          out.push(
            Math.min(...terrain.tileCorners(tile(a[0] + i, a[1] + j), [])),
          );
      out.unshift(out[9]);

      return out;
    },
    ball: function () {
      var b = tool().ball();

      return screen(b.x, b.y, b.h);
    },
    // where the handle dx, dy off the first picked is drawn
    grip: function (dx, dy) {
      var t = tool().selection.tiles()[0],
        x = (t & 0xffff) + dx,
        y = (t >>> 16) + dy,
        h = tool()
          .handles()
          .find((h) => h.tile === tile(x, y));

      return screen(x + 0.5, y + 0.5, h.top.reduce((a, b) => a + b) / 4);
    },
    // the middle of the tile dx, dy off the first picked, on their level
    handle: function (dx, dy) {
      var t = tool().selection.tiles()[0];

      return screen(
        (t & 0xffff) + dx + 0.5,
        (t >>> 16) + dy + 0.5,
        tool().plane.h,
      );
    },
    level: function (dx) {
      return window.__s.handle(dx, 0);
    },
    step: function () {
      var t = tool().selection.tiles()[0],
        x = (t & 0xffff) + 0.5,
        y = (t >>> 16) + 0.5,
        h = Math.max(...tool().ground.tileCorners(t, [0, 0, 0, 0]));

      return Math.max(10, screen(x, y, h)[1] - screen(x, y, h + 1)[1]);
    },
    // the middle of the cell as it is shown
    body: function () {
      var t = tool().selection.tiles()[0],
        c = tool().ground.tileCorners(t, [0, 0, 0, 0]);

      return screen(
        (t & 0xffff) + 0.5,
        (t >>> 16) + 0.5,
        (c[0] + c[1] + c[2] + c[3]) / 4,
      );
    },
    dot: function (k) {
      var t = tool().selection.tiles()[0],
        x = (t & 0xffff) + (k & 1),
        y = (t >>> 16) + (k >> 1);

      return screen(x, y, tool().ground.tileCorners(t, [0, 0, 0, 0])[k]);
    },
  };
}
