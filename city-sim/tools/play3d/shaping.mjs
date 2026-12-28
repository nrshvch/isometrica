/**
 * test:play3d's ground tool (go3d step 16; --shaping alone): a picked cell
 * pulled up and down the screen by mouse and by a finger, sideways moved; a
 * corner by its dot, the ground coming after it no steeper than a slope
 * may be; a cliff; shown as it would be, nothing done until the tick, let
 * go with the cross; no tunnel gone into, no wall dug. Pictures of it into
 * go3d/out (shaping-*.png), to be looked at.
 */
import path from "node:path";

export async function shaping({ page, check, out }) {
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

  await p(inPage);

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
        scale: 70,
      }),
    at,
  );
  await p("window.__p.settle()");
  await button("Terrain");

  var idle = await p("window.__s.now()"),
    h = at[2];

  await shot("idle");
  check(
    "16. the tool opens to be pulled: a cell alone, a dot on each corner, nothing to be done yet",
    idle.mode === "slope" &&
      idle.tiles.length === 1 &&
      idle.dots === 4 &&
      idle.numbers === 0 &&
      !idle.can,
    JSON.stringify(idle),
  );

  // up by 6: past a slope's 4, so the ground comes along, 2 up beside it
  var up = await drag(await p("window.__s.body()"), 3, 6);

  await shot("up");
  check(
    "16. dragged up the screen the cell rises, a step a step's height, shown and not done (mouse)",
    up.would.every((v) => v === h + 6) &&
      up.beside === h + 2 &&
      up.is.every((v) => v === h) &&
      up.can &&
      up.x === idle.x &&
      up.y === idle.y,
    JSON.stringify(up),
  );

  // taken hold of where it is shown now, down by 3, by a finger
  var down = await drag(await p("window.__s.body()"), 0, -3, true);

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
    two = await drag(await p("window.__s.dot(3)"), 0, 2);

  await shot("corner");
  check(
    "16. a corner goes by its dot alone up to 4 steps, then the ground after it, no steeper",
    one.would.join() === [h, h, h, h + 4].join() &&
      two.would.join() === [h, h + 2, h + 2, h + 6].join(),
    JSON.stringify([one.would, two.would]),
  );
  await button("Done");
  await p("window.__p.settle()");

  var done = await p("window.__s.now()");

  await shot("corner-done");
  check(
    "16. the tick does it: the ground as it was shown, nothing left to do",
    done.is.join() === two.would.join() && !done.can,
    JSON.stringify(done),
  );

  // an uneven cell pulled: level first, then up; then as a cliff
  var level = await drag(await p("window.__s.body()"), 0, 1);

  check(
    "16. a cell that is not level is made so first",
    level.would.every((v) => v === h + 6),
    JSON.stringify(level.would),
  );
  await button("Cancel");
  await button("Cliff");

  var cliff = await drag(await p("window.__s.body()"), 0, 6);

  await shot("cliff");
  await button("Done");
  await p("window.__p.settle()");

  var stood = await p("window.__s.now()");

  await shot("cliff-done");
  check(
    "16. as a cliff the ground beside is left where it is",
    cliff.would.every((v) => v === h + 11) &&
      stood.is.every((v) => v === h + 11) &&
      stood.far === h,
    JSON.stringify([cliff.would, stood.is, stood.far]),
  );

  // sideways: another cell, by its body
  var moved = await drag(await p("window.__s.body()"), 150, 1);

  check(
    "16. dragged sideways it moves, nothing pulled",
    (moved.x !== stood.x || moved.y !== stood.y) &&
      moved.tiles.length === 1 &&
      !moved.can,
    JSON.stringify([stood.x, stood.y, moved.x, moved.y]),
  );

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

      return {
        mode: w.buildman.lastShape,
        x: x,
        y: y,
        tiles: t,
        is: is,
        would: a.ground.tileCorners(t[0], [0, 0, 0, 0]),
        // the point beside it, and one further, as they would be
        beside: a.ground.getGridPointHeight(x - 1, y),
        far: a.ground.getGridPointHeight(x - 2, y),
        dots: Array.from(v.marks.tokens.values())
          .map((m) => (m.style.dots || []).length)
          .reduce((a, b) => a + b, 0),
        numbers: Array.from(v.words.labels.keys()).filter((k) =>
          /^high/.test(k),
        ).length,
        can: !document.querySelector('button[aria-label="Done"]').disabled,
      };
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

      return screen(x, y, tool().ground.getGridPointHeight(x, y));
    },
  };
}
