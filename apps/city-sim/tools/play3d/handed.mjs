/**
 * play3d's checks of which way round the world is shown (go3d 10e): as
 * 2D showed it. At the opening view +x goes up and to the right of the
 * screen and +y up and to the left - by the contract's toScreen and by a
 * marked tile's pixels; a tap on those pixels picks that tile; every car
 * driving straight is on the right of its road by its heading, as seen,
 * and drawn where the contract puts it; a croft's house stands at the end
 * of its lot the core says it faces (core/replacement FACES) and every
 * stand-in's door is on that side of it.
 * See packages/isometrica-view/src/view3d/space.js.
 */

// in the page: what the checks read (the opening view, nothing moved)
export function measure() {
  var w = window.world3d,
    v = w.view,
    core = w.core,
    c = v.getCamera({}),
    at = [0, 0, 0];

  function screen(x, y, h) {
    v.toScreen(x, y, h, at);
    return [at[0], at[1]];
  }

  // the canvas as drawn now, RGBA
  function pixels() {
    var gl = v.canvas,
      c2 = document.createElement("canvas");

    v.stage.render();
    c2.width = gl.width;
    c2.height = gl.height;

    var g = c2.getContext("2d");

    g.drawImage(gl, 0, 0);
    return g.getImageData(0, 0, c2.width, c2.height);
  }

  // where two pictures differ: how many pixels, and their middle, CSS px
  function differ(a, b) {
    var n = 0,
      sx = 0,
      sy = 0,
      k = a.width / v.canvas.clientWidth;

    for (var i = 0; i < a.data.length; i += 4)
      if (
        Math.abs(a.data[i] - b.data[i]) +
          Math.abs(a.data[i + 1] - b.data[i + 1]) +
          Math.abs(a.data[i + 2] - b.data[i + 2]) >
        60
      ) {
        n++;
        sx += (i / 4) % a.width;
        sy += Math.floor(i / 4 / a.width);
      }

    return n === 0 ? null : { n: n, x: sx / n / k, y: sy / n / k };
  }

  var o = screen(c.x, c.y, c.h),
    out = {
      yaw: c.yaw,
      tilt: c.tilt,
      x: screen(c.x + 1, c.y, c.h).map((s, i) => s - o[i]),
      y: screen(c.x, c.y + 1, c.h).map((s, i) => s - o[i]),
      up: screen(c.x, c.y, c.h + 4).map((s, i) => s - o[i]),
      middle: o,
    };

  // a tile of dry ground a few along +x from the middle, nothing built on
  // it (a tree may stand there: a mark is drawn over everything), marked:
  // its pixels
  var corners = [0, 0, 0, 0];

  for (var n = 0; n < 5 * 26 && !out.mark; n++) {
    var i = 6 + Math.floor(n / 5),
      tx = Math.floor(c.x) + i,
      ty = Math.floor(c.y) + [0, 1, -1, 2, -2][n % 5],
      t = (ty << 16) ^ tx,
      on = core.buildingService.get(t);

    if (on !== null && on.data.classCode !== 2) continue;
    core.terrain.tileCorners(t, corners);
    if (Math.min.apply(null, corners) <= 0) continue;

    var before = pixels(),
      token = v.highlight([t], { fill: "rgba(255,0,255,1)" }),
      d = differ(before, pixels());

    v.unhighlight(token);
    v.stage.render();
    out.tried = (out.tried || 0) + 1;
    if (d === null || d.n < 12) continue;
    out.mark = {
      tile: t,
      along: i,
      n: d.n,
      drawn: [d.x, d.y],
      said: screen(
        tx + 0.5,
        ty + 0.5,
        (corners[0] + corners[1] + corners[2] + corners[3]) / 4,
      ),
    };
  }

  // the crofts standing: the highest point drawn on each one's lot, and
  // the end of the lot the core says it faces (FACES: -y, -x, +y, +x)
  var FACES = [
      [0, -1],
      [-1, 0],
      [0, 1],
      [1, 0],
    ],
    crofts = [];

  Object.values(core.world.buildings.buildings).forEach(function (b) {
    if (b.data.buildingCode !== 4013 || b.getState() === 1) return;
    if (b.getState() !== 2 && b.getProgress && b.getProgress() < 1) return;

    var x0 = b.tile & 0xffff,
      y0 = b.tile >>> 16,
      turns = (b.rotation | 0) & 3,
      sx = turns & 1 ? b.data.sizeY : b.data.sizeX,
      sy = turns & 1 ? b.data.sizeX : b.data.sizeY;

    crofts.push({ x0: x0, y0: y0, sx: sx, sy: sy, turns: turns, top: -1e9 });
  });

  // every other building standing (a stand-in): where its door is drawn
  // (the stand-in's door's own colour, standin.js DOOR), by its lot
  var others = [],
    MARGIN = 0.05;

  Object.values(core.world.buildings.buildings).forEach(function (b) {
    // not a road, a tree, rubble or a ruin, a site or a croft
    if (b.data.classCode === 1 || b.data.classCode === 2) return;
    if (b.data.buildingCode === 4013 || b.getState() !== 2) return;

    var turns = (b.rotation | 0) & 3;

    others.push({
      x0: b.tile & 0xffff,
      y0: b.tile >>> 16,
      sx: turns & 1 ? b.data.sizeY : b.data.sizeX,
      sy: turns & 1 ? b.data.sizeX : b.data.sizeY,
      turns: turns,
      code: b.data.buildingCode,
      n: 0,
      x: 0,
      y: 0,
    });
  });
  v.buildings.group.children.forEach(function (mesh) {
    if (!mesh.visible || !mesh.geometry.attributes.position) return;

    var p = mesh.geometry.attributes.position.array,
      col = mesh.geometry.attributes.color.array,
      n = p.length / 3,
      ox = mesh.position.x,
      oz = mesh.position.z;

    for (var q = 0; q < n; q++) {
      var x = p[q * 3] + ox,
        h = p[q * 3 + 1],
        y = p[q * 3 + 2] + oz;

      for (var k = 0; k < crofts.length; k++) {
        var f = crofts[k];

        if (
          x > f.x0 &&
          x < f.x0 + f.sx &&
          y > f.y0 &&
          y < f.y0 + f.sy &&
          h > f.top
        ) {
          f.top = h;
          f.at = [x, y];
        }
      }
      if (col[q * 3] !== 85 || col[q * 3 + 1] !== 80 || col[q * 3 + 2] !== 78)
        continue;
      for (k = 0; k < others.length; k++) {
        var d2 = others[k];

        // (a neighbour's canopy reaches 0.04 over the lot's edge: MARGIN)
        if (
          x > d2.x0 + MARGIN &&
          x < d2.x0 + d2.sx - MARGIN &&
          y > d2.y0 + MARGIN &&
          y < d2.y0 + d2.sy - MARGIN
        ) {
          d2.n++;
          d2.x += x;
          d2.y += y;
        }
      }
    }
  });
  out.doors = { standing: others.length, seen: 0, faced: 0, wrong: [] };
  others.forEach(function (f) {
    if (f.n === 0) return;
    out.doors.seen++;

    var face = FACES[f.turns],
      ox = f.x / f.n - f.x0 - f.sx / 2,
      oy = f.y / f.n - f.y0 - f.sy / 2,
      toFace = ox * face[0] + oy * face[1],
      across = Math.abs(ox * face[1] - oy * face[0]);

    if (toFace > 0.2 && across < 0.05) out.doors.faced++;
    else out.doors.wrong.push([f.code, f.x0, f.y0, f.turns]);
  });
  out.crofts = { seen: 0, faced: 0, wrong: [] };
  crofts.forEach(function (f) {
    if (!f.at) return;
    out.crofts.seen++;

    var face = FACES[f.turns],
      // how far the roof's top is from the lot's middle towards its face
      toFace =
        (f.at[0] - f.x0 - f.sx / 2) * face[0] +
        (f.at[1] - f.y0 - f.sy / 2) * face[1],
      // and the same on the screen: the top's foot against the middle's
      a = screen(f.at[0], f.at[1], c.h),
      m = screen(f.x0 + f.sx / 2, f.y0 + f.sy / 2, c.h),
      // 2D's unturned side: +x a pixel across and half up, +y a pixel
      // back and half up (engine render/cameras.js side)
      want = [face[0] - face[1], -(face[0] + face[1]) / 2],
      seen = (a[0] - m[0]) * want[0] + (a[1] - m[1]) * want[1];

    if (toFace > 0.3 && seen > 0) out.crofts.faced++;
    else out.crofts.wrong.push([f.x0, f.y0, f.turns, toFace]);
  });

  return out;
}

// in the page: the cars driving straight - the side of its road each is
// on by its heading, as seen; and whether each is drawn where it is said
async function cars() {
  var w = window.world3d,
    v = w.view,
    t = w.traffic,
    was = new Map(),
    out = { right: 0, left: 0, drawn: 0, undrawn: 0 },
    list = [];

  function each(fn) {
    t.agents.forEach(function (car) {
      if (!car.asleep && car.driver) fn(car, car.driver.x, car.driver.y);
    });
  }
  for (var n = 0; n < 40 && t.traffic.drivers.length < 4; n++)
    await window.__p.frames(15);
  each(function (car, x, y) {
    was.set(car, [x, y]);
  });
  for (n = 0; n < 6; n++) {
    await window.__p.frames(1);
    t.frame(100, performance.now());
  }

  var cam = v.getCamera({});

  each(function (car, x, y) {
    var a = was.get(car);

    if (!a) return;

    var dx = x - a[0],
      dy = y - a[1],
      l = Math.hypot(dx, dy);

    // going straight along x or y
    if (l < 0.02 || Math.min(Math.abs(dx), Math.abs(dy)) > l * 0.02) return;
    dx /= l;
    dy /= l;

    // its road's middle beside it (a tile's middle a whole number here)
    var mx = Math.abs(dx) > 0.5 ? x : Math.round(x),
      my = Math.abs(dx) > 0.5 ? Math.round(y) : y;

    if (Math.hypot(x - mx, y - my) < 0.05) return;

    var h = cam.h,
      p = v.toScreen(x + 0.5, y + 0.5, h, [0, 0, 0]),
      q = v.toScreen(x + 0.5 + dx, y + 0.5 + dy, h, [0, 0, 0]),
      m = v.toScreen(mx + 0.5, my + 0.5, h, [0, 0, 0]),
      sx = q[0] - p[0],
      sy = q[1] - p[1];

    // on the screen (y down) the right of going (sx, sy) is (-sy, sx)
    out[(p[0] - m[0]) * -sy + (p[1] - m[1]) * sx > 0 ? "right" : "left"]++;
    list.push([x + 0.5, y + 0.5]);
  });

  // drawn where said: with the cars' pools hidden the picture changes
  // within a car's length of where the contract puts each
  function pixels() {
    var gl = v.canvas,
      c2 = document.createElement("canvas");

    v.stage.render();
    c2.width = gl.width;
    c2.height = gl.height;

    var g = c2.getContext("2d");

    g.drawImage(gl, 0, 0);
    return g.getImageData(0, 0, c2.width, c2.height);
  }

  var ve = v.vehicles,
    terrain = w.core.terrain,
    corners = [0, 0, 0, 0];

  ve.count = -1;
  ve.update(t, cam.scale);

  var shown = pixels();

  ve.group.visible = false;

  var hidden = pixels(),
    k = shown.width / v.canvas.clientWidth,
    r = Math.ceil(cam.scale * 0.6 * k);

  ve.group.visible = true;
  v.stage.render();
  list.forEach(function (c) {
    terrain.tileCorners((Math.floor(c[1]) << 16) ^ Math.floor(c[0]), corners);

    var s = v.toScreen(
        c[0],
        c[1],
        (corners[0] + corners[1] + corners[2] + corners[3]) / 4,
        [0, 0, 0],
      ),
      px = Math.round(s[0] * k),
      py = Math.round(s[1] * k),
      n = 0;

    if (px < r || py < r || px >= shown.width - r || py >= shown.height - r)
      return;
    for (var j = -r; j <= r; j++)
      for (var i = -r; i <= r; i++) {
        var o = ((py + j) * shown.width + px + i) * 4;

        if (
          Math.abs(shown.data[o] - hidden.data[o]) +
            Math.abs(shown.data[o + 1] - hidden.data[o + 1]) +
            Math.abs(shown.data[o + 2] - hidden.data[o + 2]) >
          40
        )
          n++;
      }
    out[n >= 4 ? "drawn" : "undrawn"]++;
  });

  return out;
}

/**
 * @param o {{page, check}} the game's page at its opening view (helpers in)
 */
export async function handed(o) {
  var page = o.page,
    check = o.check,
    m = await page.evaluate(measure),
    r = (a) => a.map((v) => Math.round(v * 10) / 10);

  check(
    "10e. opens from 2D's side at 2D's tilt: +x up and right, +y up and left, h up",
    Math.abs(m.yaw - 225) < 0.01 &&
      Math.abs(m.tilt - 30) < 0.01 &&
      m.x[0] > 5 &&
      m.x[1] < -3 &&
      m.y[0] < -5 &&
      m.y[1] < -3 &&
      Math.abs(m.up[0]) < 0.5 &&
      m.up[1] < -5,
    "yaw " +
      m.yaw +
      ", tilt " +
      m.tilt +
      ", +x " +
      r(m.x) +
      ", +y " +
      r(m.y) +
      ", up " +
      r(m.up),
  );

  var mark = m.mark;

  check(
    "10e. a tile along +x is drawn up and right, where the contract says",
    !!mark &&
      mark.drawn[0] > m.middle[0] + 20 &&
      mark.drawn[1] < m.middle[1] - 10 &&
      Math.hypot(mark.drawn[0] - mark.said[0], mark.drawn[1] - mark.said[1]) <
        12,
    mark
      ? mark.along +
          " tiles along: drawn " +
          r(mark.drawn) +
          ", said " +
          r(mark.said) +
          ", middle " +
          r(m.middle) +
          ", " +
          mark.n +
          " px"
      : "no bare tile marked of " + (m.tried || 0),
  );
  if (mark) {
    await page.mouse.click(mark.drawn[0], mark.drawn[1]);

    var picked = await page.evaluate("window.world3d.picked");

    // (a tap on nothing puts the overlays away, as 2D's did - go3d 10d:
    // back for what is played next)
    await page.evaluate("window.world3d.buildman.hidden.show()");

    check(
      "10e. a tap on a tile's pixels picks it",
      picked === mark.tile,
      mark.tile + " marked, " + picked + " picked",
    );
  }
  // the rest from the tilt these were made at (45: houses hide fewer cars
  // and more of the town is near enough for its doors than at the
  // opening 30), the side the opening one
  await page.evaluate(async function () {
    window.__p.set({ tilt: 45 });
    await window.__p.settle();
  });
  m = await page.evaluate(measure);
  check(
    "10e. a croft's house at the end of its lot the core says it faces",
    m.crofts.seen > 0 && m.crofts.faced === m.crofts.seen,
    JSON.stringify(m.crofts).slice(0, 300),
  );
  check(
    "10e. every stand-in's door on the side the core says it faces",
    m.doors.seen > 0 && m.doors.faced === m.doors.seen,
    m.doors.faced +
      " of " +
      m.doors.seen +
      " doors drawn (" +
      m.doors.standing +
      " buildings standing but the crofts) " +
      JSON.stringify(m.doors.wrong).slice(0, 200),
  );

  var c = await page.evaluate(cars);

  check(
    "10e. cars keep right as seen, drawn where the contract says",
    // (a car behind a house or under a tree is not seen: most are)
    c.right > 0 && c.left === 0 && c.drawn > c.undrawn,
    JSON.stringify(c),
  );
}
