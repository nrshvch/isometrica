/**
 * play3d's check of the relief's shadow on cliffs (go3d 10c, review
 * rounds 2 and 3), run in the page: points on the walls the ground is
 * drawn with that face the sun, each traced to the sun against the drawn
 * ground (the tiles' own corners) - nothing in the way: sunlit - and
 * looked up in the picture drawn with the ground's shadows (the relief's
 * field and what the ground casts in the shadow map), without them and
 * by the sky alone: shaded there or not. Installs window.__walls.
 */
export function walls() {
  var v = window.world3d.view,
    terrain = window.world3d.core.terrain,
    STEP = 0.25,
    NEAR = 0.2,
    kept = new Map();

  function corners(x, y) {
    var k = y * 65536 + x,
      t = kept.get(k);

    if (t === undefined) {
      t = terrain.tileCorners((y << 16) ^ x, [0, 0, 0, 0]);
      kept.set(k, t);
    }

    return t;
  }

  // the drawn ground's height at x, y, tiles (the sea's bed as the sea):
  // the tile's two triangles (view3d chunkmesh topAt)
  function top(x, y) {
    var tx = Math.floor(x),
      ty = Math.floor(y),
      t = corners(tx, ty),
      p = x - tx,
      q = y - ty,
      a = t[0],
      b = t[1],
      c = t[2],
      d = t[3],
      h;

    if (a + d === b + c || Math.abs(a - d) > Math.abs(b - c))
      h =
        p + q <= 1
          ? a + p * (b - a) + q * (c - a)
          : d + (1 - p) * (c - d) + (1 - q) * (b - d);
    else
      h =
        q >= p ? a + q * (c - a) + p * (d - c) : a + p * (b - a) + q * (d - b);

    return Math.max(0, h) * STEP;
  }

  // whether nothing of the ground stands in the way from x, y, h (tiles)
  // along d ([x, up, y], a unit) for `far` tiles
  function open(x, y, h, d, far) {
    for (var s = 0.05; s < far; s += s < 6 ? 0.05 : 0.2) {
      var at = h + d[1] * s;

      if (at > 80) return true;
      if (top(x + d[0] * s, y + d[2] * s) > at + 0.02) return false;
    }

    return true;
  }

  // whether x, y, h is in the air and the sun reaches it otherwise than
  // `sunny` says
  function other(x, y, h, d, sunny) {
    return top(x, y) <= h + 0.02 && open(x, y, h, d, 140) !== sunny;
  }

  function picture() {
    var gl = v.canvas,
      c = document.createElement("canvas");

    v.stage.render();
    c.width = gl.width;
    c.height = gl.height;

    var g = c.getContext("2d");

    g.drawImage(gl, 0, 0);

    return g.getImageData(0, 0, c.width, c.height);
  }

  /**
   * The walls within r tiles of x, y that are a tile high or more: of
   * their points that face the sun and are seen, how many the sun
   * reaches (lit) and how many of those the picture has in the shade
   * (falseShade), how many it does not reach (shaded) and how many of
   * those the picture has sunlit (falseLit).
   */
  window.__walls = function (x, y, r, where, along) {
    var d = v.sky.dir,
      u = v.sky.uniforms.skyRelief.value,
      cloud = v.sky.uniforms.skyCloud.value,
      hidden = [v.buildings.group, v.trees.group, v.vehicles.group],
      cover = cloud[0],
      on = u[1],
      eye = v.camera.getWorldPosition(v.camera.position.clone()),
      ex = eye.x,
      ey = -eye.z,
      eh = eye.y,
      out = {
        points: 0,
        lit: 0,
        falseShade: 0,
        shaded: 0,
        falseLit: 0,
        edge: 0,
      },
      list = [],
      // how many points along a tile's edge (more: a thin line is met)
      each = 1 / (along || 4),
      cast = v.sun.shadow.intensity;

    if (where) out.where = [];
    kept.clear();
    for (var ty = Math.floor(y - r); ty <= y + r; ty++)
      for (var tx = Math.floor(x - r); tx <= x + r; tx++)
        for (var side = 0; side < 2; side++) {
          // the edge towards +x, then the one towards +y
          var a = corners(tx, ty),
            b = side === 0 ? corners(tx + 1, ty) : corners(tx, ty + 1);

          for (var t = each / 2; t < 1; t += each) {
            var ha =
                side === 0
                  ? a[1] + (a[3] - a[1]) * t
                  : a[2] + (a[3] - a[2]) * t,
              hb =
                side === 0
                  ? b[0] + (b[2] - b[0]) * t
                  : b[0] + (b[1] - b[0]) * t,
              lo = Math.max(0, Math.min(ha, hb)) * STEP,
              hi = Math.max(0, Math.max(ha, hb)) * STEP,
              n = ha > hb ? 1 : -1,
              facing = (side === 0 ? d[0] : d[2]) * n;

            if (hi - lo < 1 || facing < 0.1) continue;
            for (var f = 0.1; f < 1; f += 0.2)
              list.push([
                side === 0 ? tx + 1 + n * 0.02 : tx + t,
                side === 0 ? ty + t : ty + 1 + n * 0.02,
                lo + (hi - lo) * f,
                side,
              ]);
          }
        }

    hidden.forEach(function (g) {
      g.visible = false;
    });
    cloud[0] = 0;
    u[1] = 1;

    var withIt = picture();

    // without: neither the field's shadow nor the map's (the walls cast)
    u[1] = 0;
    v.sun.shadow.intensity = 0;

    var without = picture();

    v.sun.visible = false;

    var sky = picture(),
      k = withIt.width / v.canvas.clientWidth,
      s = [0, 0, 0];

    v.sun.visible = true;
    v.sun.shadow.intensity = cast;
    u[1] = on;
    cloud[0] = cover;
    hidden.forEach(function (g) {
      g.visible = true;
    });
    v.stage.render();
    list.forEach(function (p) {
      v.toScreen(p[0], p[1], p[2] / STEP, s);

      var px = Math.round(s[0] * k),
        py = Math.round(s[1] * k),
        far = Math.hypot(ex - p[0], ey - p[1], eh - p[2]);

      if (px < 1 || py < 1 || px >= withIt.width - 1 || py >= withIt.height - 1)
        return;
      // seen: nothing between it and the eye
      if (
        !open(
          p[0],
          p[1],
          p[2],
          [(ex - p[0]) / far, (eh - p[2]) / far, (ey - p[1]) / far],
          Math.min(far - 1, 60),
        )
      )
        return;

      var o = (py * withIt.width + px) * 4,
        a = withIt.data[o] + withIt.data[o + 1] + withIt.data[o + 2],
        b = without.data[o] + without.data[o + 1] + without.data[o + 2],
        c = sky.data[o] + sky.data[o + 1] + sky.data[o + 2];

      // (too little of the sun on it to tell)
      if (b - c < 12) return;
      // within NEAR of the true shadow's edge (the sun reaches it and
      // not a point NEAR along the wall or up it, or the other way
      // round): not judged - an edge a pixel or two out is not seen, a
      // line or a block on a wall all in the sun or all out of it is
      var sunny = open(p[0], p[1], p[2], d, 140),
        ax = p[3] === 0 ? 0 : NEAR,
        ay = p[3] === 0 ? NEAR : 0;

      if (
        other(p[0] + ax, p[1] + ay, p[2], d, sunny) ||
        other(p[0] - ax, p[1] - ay, p[2], d, sunny) ||
        other(p[0], p[1], p[2] + NEAR, d, sunny) ||
        other(p[0], p[1], p[2] - NEAR, d, sunny)
      ) {
        out.edge++;

        return;
      }
      out.points++;

      var dark = (b - a) / (b - c) > 0.5;

      if (sunny) {
        out.lit++;
        if (dark) {
          out.falseShade++;
          if (out.where) out.where.push([px, py, 0]);
        }
      } else {
        out.shaded++;
        if (!dark) {
          out.falseLit++;
          if (out.where) out.where.push([px, py, 1]);
        }
      }
    });

    return out;
  };
}

// a cliff by seed that stands in the shade at both ends of the day, where
// thin lit lines ran down the walls once (10c review round 1): x, y
var SHADED = { 1: [31925, 22290] },
  // points along a tile's edge there: lines thinner than a quarter tile
  DENSE = 16;

/**
 * The seed's shaded cliff, if it has one named: at 7:00 and 20:00 no lit
 * line down its walls - the points 16 a tile's edge.
 */
async function lines({ page, check, settle, seed }) {
  var at = SHADED[seed],
    sum = { shaded: 0, falseLit: 0 };

  if (at === undefined) return;

  var was = await page.evaluate(function () {
    var v = window.world3d.view;

    return { hours: v.hours(), camera: v.getCamera({}) };
  });

  for (var hour of [7, 20]) {
    await page.evaluate(
      function (a) {
        var v = window.world3d.view;

        v.setHours(false, a[2]);
        v.setCamera({ x: a[0], y: a[1], yaw: 45, tilt: 40, scale: 12 });
      },
      [at[0], at[1], hour],
    );
    await settle();

    var r = await page.evaluate(
      function (a) {
        return window.__walls(a[0], a[1], 34, false, a[2]);
      },
      [at[0], at[1], DENSE],
    );

    sum.shaded += r.shaded;
    sum.falseLit += r.falseLit;
  }
  await page.evaluate(function (w) {
    var v = window.world3d.view;

    v.setHours(w.hours.cycle, w.hours.held === null ? undefined : w.hours.held);
    v.setCamera(w.camera);
  }, was);
  await settle();
  check(
    "the hours: no lit line down a shaded cliff (sunlit <= 1% of its wall points, 16 a tile's edge)",
    sum.shaded >= 2000 && sum.falseLit <= 0.01 * sum.shaded,
    "at " + at + " " + JSON.stringify(sum),
  );
}

// the hours and the sides a cliff is looked at from
var HOURS = [7, 10, 20],
  YAWS = [45, 225],
  // how far from the town a cliff is looked for, tiles, and how much the
  // Earth's rough height must fall in 4 tiles for one, steps
  FAR = 800,
  FALL = 24;

/**
 * The checks: the steepest fall of the Earth's rough heights within FAR
 * tiles of the town taken for a cliff, looked at from two sides at three
 * hours - the walls the sun is on are not in the relief's shadow, those
 * it does not reach are.
 */
export async function cliffs({ page, check, settle, town, seed }) {
  await page.evaluate(walls);
  await lines({ page, check, settle, seed });

  var at = await page.evaluate(
      function (a) {
        var terrain = window.world3d.core.terrain,
          t = a[0],
          far = a[1],
          best = null;

        for (var j = -far; j <= far; j += 4)
          for (var i = -far; i <= far; i += 4) {
            var x = Math.floor(t[0] + i),
              y = Math.floor(t[1] + j);

            if (x < 8 || y < 8 || x > 65520 || y > 65520) continue;

            var h = terrain.getRoughHeight(x, y),
              fall = Math.max(
                Math.abs(h - Math.max(0, terrain.getRoughHeight(x + 4, y))),
                Math.abs(h - Math.max(0, terrain.getRoughHeight(x, y + 4))),
              );

            if (h > 0 && (best === null || fall > best[2])) best = [x, y, fall];
          }

        return best;
      },
      [town, FAR],
    ),
    sum = { points: 0, lit: 0, falseShade: 0, shaded: 0, falseLit: 0, edge: 0 };

  if (at === null || at[2] < FALL) {
    console.log(
      "     cliffs: none within " +
        FAR +
        " tiles of this town (not checked here)  " +
        JSON.stringify(at),
    );

    return;
  }

  var was = await page.evaluate(function () {
    var v = window.world3d.view;

    return { hours: v.hours(), camera: v.getCamera({}) };
  });

  for (var hour of HOURS)
    for (var yaw of YAWS) {
      await page.evaluate(
        function (a) {
          var v = window.world3d.view;

          v.setHours(false, a[2]);
          v.setCamera({ x: a[0], y: a[1], yaw: a[3], tilt: 40, scale: 12 });
        },
        [at[0], at[1], hour, yaw],
      );
      await settle();

      var r = await page.evaluate(function (a) {
        return window.__walls(a[0], a[1], 34);
      }, at);

      for (var k in sum) sum[k] += r[k];
    }
  await page.evaluate(function (w) {
    var v = window.world3d.view;

    v.setHours(w.hours.cycle, w.hours.held === null ? undefined : w.hours.held);
    v.setCamera(w.camera);
  }, was);
  await settle();

  var detail = "at " + at + " " + JSON.stringify(sum);

  if (sum.lit < 100)
    console.log("     cliffs: too few sunlit wall points seen  " + detail);
  else
    check(
      "the hours: a sunlit cliff is not in the relief's shadow (falsely shaded <= 3% of its wall points)",
      sum.falseShade <= 0.03 * sum.lit,
      detail,
    );
  if (sum.shaded < 100)
    console.log("     cliffs: too few shaded wall points seen  " + detail);
  else
    check(
      "the hours: a cliff's walls the sun does not reach are shaded (sunlit <= 5% of those points)",
      sum.falseLit <= 0.05 * sum.shaded,
      detail,
    );
}
