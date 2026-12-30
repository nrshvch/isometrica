/**
 * play3d's check of the relief's shadow on cliffs (go3d 10c, review
 * rounds 2 and 3), run in the page: points on the walls the ground is
 * drawn with that face the sun, each traced to the sun against the drawn
 * ground (its meshes' own triangles: a cliff's walls are carved into the
 * rock, off their tiles' edges) - nothing in the way: sunlit - and
 * looked up in the picture drawn with the ground's shadows (the relief's
 * field and the ground's own shadow map), without them and
 * by the sky alone: shaded there or not. Installs window.__walls.
 */
export function walls() {
  var v = window.world3d.view,
    terrain = window.world3d.core.terrain,
    STEP = 0.25,
    // (the edge rule's reach, pixels: set to tiles by the view's zoom)
    NEAR_PX = 1.5,
    NEAR = 0.125,
    // how far a point stands off its wall, tiles, and how far into the rock
    // from its tile's edge a wall is looked for (carved to 3/4 of a tile,
    // and a corner cut away with the next tile's)
    OFF = 0.01,
    DEEP = 2,
    // how far past the walls asked for the meshes' triangles are taken, and
    // the tiles there: further out the ground is its tiles' own corners
    ROUND = 24,
    // the furthest from a point its pixel's middle is of the same wall, tiles
    ASIDE = 0.25,
    kept = new Map(),
    drawn = null;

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

  // the triangles the ground is drawn with within r tiles of x, y, by the
  // tile (their skirts left out: under the ground, seen in no wall)
  function gather(x, y, r) {
    var x0 = Math.floor(x - r),
      y0 = Math.floor(y - r),
      n = 2 * Math.ceil(r) + 1,
      cells = Array.from({ length: n * n }, () => []),
      meshed = new Uint8Array(n * n),
      at = [];

    v.ground.batch.meshes.forEach(function (m) {
      var mx = m.position.x - x0,
        my = m.position.z - y0,
        size = v.stats().chunk;

      if (mx >= n || my >= n || mx + size <= 0 || my + size <= 0) return;
      for (var j = Math.max(0, my); j < Math.min(n, my + size); j++)
        for (var i = Math.max(0, mx); i < Math.min(n, mx + size); i++)
          meshed[j * n + i] = 1;

      var p = m.geometry.attributes.position,
        index = m.geometry.index;

      for (var t = 0; t < m.userData.drawn; t += 3) {
        var o = at.length,
          a = index.getX(t),
          b = index.getX(t + 1),
          c = index.getX(t + 2),
          ax = p.getX(a) + mx,
          ay = p.getZ(a) + my,
          bx = p.getX(b) + mx,
          by = p.getZ(b) + my,
          cx = p.getX(c) + mx,
          cy = p.getZ(c) + my,
          i1 = Math.min(n - 1, Math.floor(Math.max(ax, bx, cx) + 1e-4)),
          j1 = Math.min(n - 1, Math.floor(Math.max(ay, by, cy) + 1e-4));

        at.push(ax, p.getY(a), ay, bx, p.getY(b), by, cx, p.getY(c), cy);
        for (
          j = Math.max(0, Math.floor(Math.min(ay, by, cy) - 1e-4));
          j <= j1;
          j++
        )
          for (
            i = Math.max(0, Math.floor(Math.min(ax, bx, cx) - 1e-4));
            i <= i1;
            i++
          )
            cells[j * n + i].push(o);
      }
    });
    drawn = { x: x0, y: y0, n: n, cells: cells, meshed: meshed, at: at };
  }

  // where a ray from x, y, h (tiles; x and y from `drawn`'s corner) along d
  // meets the triangle at o: how far off, or Infinity
  function meets(o, x, y, h, d) {
    var a = drawn.at,
      ux = a[o + 3] - a[o],
      uh = a[o + 4] - a[o + 1],
      uy = a[o + 5] - a[o + 2],
      wx = a[o + 6] - a[o],
      wh = a[o + 7] - a[o + 1],
      wy = a[o + 8] - a[o + 2],
      px = d[1] * wy - d[2] * wh,
      ph = d[2] * wx - d[0] * wy,
      py = d[0] * wh - d[1] * wx,
      det = ux * px + uh * ph + uy * py;

    if (Math.abs(det) < 1e-9) return Infinity;

    var sx = x - a[o],
      sh = h - a[o + 1],
      sy = y - a[o + 2],
      p = (sx * px + sh * ph + sy * py) / det;

    if (p < -1e-6 || p > 1 + 1e-6) return Infinity;

    var qx = sh * uy - sy * uh,
      qh = sy * ux - sx * uy,
      qy = sx * uh - sh * ux,
      q = (d[0] * qx + d[1] * qh + d[2] * qy) / det;

    if (q < -1e-6 || p + q > 1 + 1e-6) return Infinity;

    var t = (wx * qx + wh * qh + wy * qy) / det;

    return t > 0 ? t : Infinity;
  }

  // what the drawn ground has first from x, y, h (tiles) along d ([x, up,
  // y], a unit), within `far` tiles: how far off and its triangle (-1: of
  // the tiles past the meshes); null: nothing
  function first(x, y, h, d, far) {
    var s = 0;

    // (up over 80 tiles there is no ground)
    while (s < far && (d[1] <= 0 || h + d[1] * s <= 80)) {
      // the tile the ray is over, and as far as it is
      var tx = Math.floor(x + d[0] * (s + 1e-6)),
        ty = Math.floor(y + d[2] * (s + 1e-6)),
        end = Math.min(
          far,
          d[0] > 0 ? (tx + 1 - x) / d[0] : d[0] < 0 ? (tx - x) / d[0] : far,
          d[2] > 0 ? (ty + 1 - y) / d[2] : d[2] < 0 ? (ty - y) / d[2] : far,
        ),
        i = tx - drawn.x,
        j = ty - drawn.y,
        k = j * drawn.n + i;

      if (
        i >= 0 &&
        j >= 0 &&
        i < drawn.n &&
        j < drawn.n &&
        drawn.meshed[k] === 1
      ) {
        var best = Infinity,
          which = -1;

        drawn.cells[k].forEach(function (o) {
          var t = meets(o, x - drawn.x, y - drawn.y, h, d);

          if (t < best) {
            best = t;
            which = o;
          }
        });
        if (best <= end + 1e-4) return { far: best, at: which };
      } else
        for (var q = Math.max(s, 0.05); q < end; q += 0.1)
          if (top(x + d[0] * q, y + d[2] * q) > h + d[1] * q + 0.02)
            return { far: q, at: -1 };
      s = Math.max(end, s + 1e-5);
    }

    return null;
  }

  // the way the triangle at o looks, a unit out of the rock ([x, up, y])
  function looks(o) {
    var a = drawn.at,
      ux = a[o + 3] - a[o],
      uh = a[o + 4] - a[o + 1],
      uy = a[o + 5] - a[o + 2],
      wx = a[o + 6] - a[o],
      wh = a[o + 7] - a[o + 1],
      wy = a[o + 8] - a[o + 2],
      n = [uh * wy - uy * wh, uy * wx - ux * wy, ux * wh - uh * wx],
      l = Math.hypot(n[0], n[1], n[2]) || 1;

    return [n[0] / l, n[1] / l, n[2] / l];
  }

  // whether nothing of the ground stands in the way from x, y, h (tiles)
  // along d for `far` tiles
  function open(x, y, h, d, far) {
    return first(x, y, h, d, far) === null;
  }

  // whether x, y, h is in the air: over it nothing, or a rock's underside
  function airy(x, y, h) {
    var over = first(x, y, h, [0, 1, 0], 200);

    return over === null || (over.at >= 0 && looks(over.at)[1] < 0);
  }

  // the point of the drawn wall behind x, y, h, a place before the tile's
  // edge, into the rock along [x, y]; with no wall there the place itself
  // (`only`: null); in the rock null
  function onWall(x, y, h, into, only) {
    if (!airy(x, y, h)) return null;

    var d = [into[0], 0, into[1]],
      hit = first(x, y, h, d, DEEP);

    if (hit === null || hit.at < 0) return only ? null : [x, y, h];

    var n = looks(hit.at);

    return [
      x + d[0] * hit.far + n[0] * OFF,
      y + d[2] * hit.far + n[2] * OFF,
      h + n[1] * OFF,
    ];
  }

  // whether the sun reaches the wall by x, y, h otherwise than `sunny` says
  function other(x, y, h, into, d, sunny) {
    var p = onWall(x, y, h, into, false);

    return p !== null && open(p[0], p[1], p[2], d, 140) !== sunny;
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

  // the picture's light a pixel: r + g + b
  function grab() {
    var p = picture().data,
      out = new Int16Array(p.length / 4);

    for (var i = 0; i < out.length; i++)
      out[i] = p[i * 4] + p[i * 4 + 1] + p[i * 4 + 2];

    return out;
  }

  // with the things (trees, buildings, cars) hidden and no cloud: f()
  function bare(f) {
    var cloud = v.sky.uniforms.skyCloud.value,
      cover = cloud[0],
      hidden = [v.buildings.group, v.trees.group, v.vehicles.group];

    hidden.forEach(function (g) {
      g.visible = false;
    });
    cloud[0] = 0;

    var out = f(cloud);

    cloud[0] = cover;
    hidden.forEach(function (g) {
      g.visible = true;
    });
    v.stage.render();

    return out;
  }

  /**
   * The view as it stands, trees and all, under a sky all cloud of
   * `cover` against none: how many pixels are brighter under it (a
   * channel by more than 2) and by how much at most - a cloud takes
   * direct light and nothing else, so none, in a wood, at a cliff's foot
   * or on open ground - and what the relief's shadow (the field's and the
   * ground's map's) takes of the picture's light with no cloud and under
   * it: it fades with the cloud as every cast shadow.
   */
  window.__clouded = function (cover) {
    var cloud = v.sky.uniforms.skyCloud.value,
      relief = v.sky.uniforms.skyRelief.value,
      ground = v.sky.uniforms.skyGround.value,
      was = [cloud[0], relief[1], ground[2]];

    // the picture, and its light with the relief's shadow and without
    function both() {
      var a = picture().data,
        out = { picture: a, cast: 0 };

      relief[1] = 0;
      ground[2] = 0;

      var b = picture().data;

      relief[1] = was[1];
      ground[2] = was[2];
      for (var i = 0; i < a.length; i += 4)
        out.cast += b[i] + b[i + 1] + b[i + 2] - a[i] - a[i + 1] - a[i + 2];

      return out;
    }

    cloud[0] = 0;

    var clear = both();

    cloud[0] = cover;

    var under = both(),
      a = clear.picture,
      b = under.picture,
      n = 0,
      most = 0;

    cloud[0] = was[0];
    v.stage.render();
    for (var i = 0; i < a.length; i += 4) {
      var d = Math.max(b[i] - a[i], b[i + 1] - a[i + 1], b[i + 2] - a[i + 2]);

      if (d > 2) n++;
      if (d > most) most = d;
    }

    return { brighter: n, most: most, cast: [clear.cast, under.cast] };
  };

  /**
   * The view as it stands, things hidden: how many pixels the sun lights
   * with none of its light 3 pixels to either side, across or up - a lit
   * line a pixel wide (down a fold's shaded corner, 10c review round 4).
   */
  window.__lines = function () {
    return bare(function () {
      var a = grab();

      v.sun.visible = false;

      var s = grab(),
        w = v.canvas.width,
        h = v.canvas.height,
        n = 0;

      v.sun.visible = true;
      for (var i = 0; i < a.length; i++) a[i] -= s[i];
      for (var y = 3; y < h - 3; y++)
        for (var x = 3; x < w - 3; x++) {
          var o = y * w + x;

          if (
            a[o] > 24 &&
            ((a[o - 3] < 8 && a[o + 3] < 8) ||
              (a[o - 3 * w] < 8 && a[o + 3 * w] < 8))
          )
            n++;
        }

      return n;
    });
  };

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
      out = {
        points: 0,
        lit: 0,
        falseShade: 0,
        shaded: 0,
        falseLit: 0,
        edge: 0,
        none: 0,
      },
      list = [],
      scale = v.getCamera({}).scale,
      // how many points along a tile's edge (more: a thin line is met)
      each = 1 / (along || 4),
      ground = v.sky.uniforms.skyGround.value,
      cast = ground[2];

    NEAR = NEAR_PX / scale;
    if (where) out.where = [];
    kept.clear();
    gather(x, y, r + ROUND);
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
            for (var f = 0.1; f < 1; f += 0.2) {
              // before the tile's edge, and the drawn wall behind it
              var px = side === 0 ? tx + 1 + n * 0.02 : tx + t,
                py = side === 0 ? ty + t : ty + 1 + n * 0.02,
                ph = lo + (hi - lo) * f,
                into = side === 0 ? [-n, 0] : [0, -n],
                wall = onWall(px, py, ph, into, true);

              if (wall === null) out.none++;
              else
                list.push({
                  on: wall,
                  into: into,
                  // how far in from the tile's edge
                  deep: (wall[0] - px) * into[0] + (wall[1] - py) * into[1],
                });
            }
          }
        }

    // the point of the ground the middle of pixel px, py shows, off it by OFF;
    // null: none of the meshes'
    function shown(px, py) {
      // (three's space is the world's, its z turned: view3d/space.js)
      var to = eye
          .clone()
          .set(
            ((px + 0.5) / withIt.width) * 2 - 1,
            1 - ((py + 0.5) / withIt.height) * 2,
            0.5,
          )
          .unproject(v.camera)
          .sub(eye)
          .normalize(),
        hit = first(eye.x, -eye.z, eye.y, [to.x, to.y, -to.z], 400);

      if (hit === null || hit.at < 0) return null;

      var n = looks(hit.at);

      return [
        eye.x + to.x * hit.far + n[0] * OFF,
        -eye.z - to.z * hit.far + n[2] * OFF,
        eye.y + to.y * hit.far + n[1] * OFF,
      ];
    }

    hidden.forEach(function (g) {
      g.visible = false;
    });
    cloud[0] = 0;
    u[1] = 1;

    var withIt = picture();

    // without: neither the field's shadow nor the ground's own map's
    u[1] = 0;
    ground[2] = 0;

    var without = picture();

    v.sun.visible = false;

    var sky = picture(),
      k = withIt.width / v.canvas.clientWidth,
      s = [0, 0, 0];

    v.sun.visible = true;
    ground[2] = cast;
    u[1] = on;
    cloud[0] = cover;
    hidden.forEach(function (g) {
      g.visible = true;
    });
    v.stage.render();
    list.forEach(function (w) {
      v.toScreen(w.on[0], w.on[1], w.on[2] / STEP, s);

      var px = Math.floor(s[0] * k),
        py = Math.floor(s[1] * k);

      if (px < 1 || py < 1 || px >= withIt.width - 1 || py >= withIt.height - 1)
        return;

      // what the pixel there is of, and not something before the point nor
      // past its edge: that is what is judged
      var p = shown(px, py);

      if (
        p === null ||
        Math.hypot(p[0] - w.on[0], p[1] - w.on[1], p[2] - w.on[2]) > ASIDE
      )
        return;

      var o = (py * withIt.width + px) * 4,
        a = withIt.data[o] + withIt.data[o + 1] + withIt.data[o + 2],
        b = without.data[o] + without.data[o + 1] + without.data[o + 2],
        c = sky.data[o] + sky.data[o + 1] + sky.data[o + 2];

      // (too little of the sun on it to tell)
      if (b - c < 12) return;
      // within NEAR (a pixel and a half) of the true shadow's edge (the
      // sun reaches it and not a point NEAR along the wall or up it in
      // the air - a point past a corner, in the next wall, does not
      // count, so a corner dark on both sides is judged -, or the other way
      // round): not judged - an edge a pixel or two out is not seen, a
      // line or a block on a wall all in the sun or all out of it is
      var sunny = open(p[0], p[1], p[2], d, 140),
        // (the place before the tile's edge it is in from)
        q = [p[0] - w.into[0] * w.deep, p[1] - w.into[1] * w.deep, p[2]],
        ax = w.into[0] === 0 ? NEAR : 0,
        ay = w.into[0] === 0 ? 0 : NEAR;

      if (
        other(q[0] + ax, q[1] + ay, q[2], w.into, d, sunny) ||
        other(q[0] - ax, q[1] - ay, q[2], w.into, d, sunny) ||
        other(q[0], q[1], q[2] + NEAR, w.into, d, sunny) ||
        other(q[0], q[1], q[2] - NEAR, w.into, d, sunny)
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

// folds by seed looked at close up at a low sun, where a lit line a pixel
// wide ran down every shaded corner (10c review round 4): x, y
var FOLDS = { 9: [37454, 30651] },
  // the most such pixels at the nearest zoom (round 3's build: 1070; now
  // 24 - the lit lips of the folds' tops are thin too and count: 177 to 216
  // by an eighth of a tile of the camera's height)
  THIN = 250;

async function corners({ page, check, settle, seed }) {
  var at = FOLDS[seed],
    found = [];

  if (at === undefined) return;

  var was = await page.evaluate(function () {
    var v = window.world3d.view;

    return { hours: v.hours(), camera: v.getCamera({}) };
  });

  for (var hour of [18.5, 20]) {
    await page.evaluate(
      function (a) {
        var v = window.world3d.view;

        v.setHours(false, a[2]);
        // (the nearest zoom: the view caps the scale)
        v.setCamera({ x: a[0], y: a[1], yaw: 225, tilt: 30, scale: 200 });
      },
      [at[0], at[1], hour],
    );
    await settle();
    found.push(await page.evaluate("window.__lines()"));
  }
  await page.evaluate(function (w) {
    var v = window.world3d.view;

    v.setHours(w.hours.cycle, w.hours.held === null ? undefined : w.hours.held);
    v.setCamera(w.camera);
  }, was);
  await settle();
  check(
    "the hours: no lit line down the shaded corners of a cliff's folds, close up (thin sunlit pixels <= " +
      THIN +
      " a view)",
    Math.max.apply(null, found) <= THIN,
    "at " + at + " " + JSON.stringify(found),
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
  await corners({ page, check, settle, seed });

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
    sum = {
      points: 0,
      lit: 0,
      falseShade: 0,
      shaded: 0,
      falseLit: 0,
      edge: 0,
      none: 0,
    };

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

  // a cloud over the cliff at a low sun, trees and all: the opening tilt
  // and yaw
  var clouded = { brighter: 0, most: 0, cast: [0, 0, 0] },
    COVERS = [0.35, 1];

  for (var low of [7, 20]) {
    await page.evaluate(
      function (a) {
        var v = window.world3d.view;

        v.setHours(false, a[2]);
        v.setCamera({ x: a[0], y: a[1], yaw: 225, tilt: 30, scale: 22 });
      },
      [at[0], at[1], low],
    );
    await settle();
    for (var q = 0; q < COVERS.length; q++) {
      var c = await page.evaluate(function (cover) {
        return window.__clouded(cover);
      }, COVERS[q]);

      clouded.brighter += c.brighter;
      clouded.most = Math.max(clouded.most, c.most);
      if (q === 0) clouded.cast[0] += c.cast[0];
      clouded.cast[q + 1] += c.cast[1];
    }
  }
  check(
    "the hours: nothing is brighter under a cloud over a cliff, trees and all (no pixel)",
    clouded.brighter === 0,
    "at " + at + " " + JSON.stringify(clouded),
  );
  // the sky all cloud at its thickest leaves a fifth of the direct light
  // (CLOUD_TAKES): of the cliff's shadow about a fifth
  check(
    "the hours: a cliff's shadow fades with the cloud over it (under the thickest <= 30% of what it takes clear; under a thin one between)",
    clouded.cast[0] <= 0 ||
      (clouded.cast[2] <= 0.3 * clouded.cast[0] &&
        clouded.cast[1] <= clouded.cast[0] &&
        clouded.cast[1] >= clouded.cast[2]),
    "at " + at + " " + JSON.stringify(clouded),
  );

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

  // the points left out for standing on a shadow's edge are counted and
  // bounded: the checks below are of the rest
  check(
    "the hours: the cliff's wall points left unjudged on a shadow's edge are few (<= 15% of those seen)",
    sum.edge <= 0.15 * (sum.points + sum.edge),
    detail,
  );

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
