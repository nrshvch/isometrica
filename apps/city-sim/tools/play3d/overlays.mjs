/**
 * go3d 10d, the overlays as 2D drew them, played in the game: the tap
 * that puts them away and each way they come back; the city's border -
 * its width, its inset, its dash and its colour measured in the frame's
 * pixels at two zooms; a tool's marks' border and fill; what is being
 * placed see-through (0.75, 0.35 where it cannot go up), its price over
 * it; the buildings round a selection faded; a water tower's reach; N.
 * Widths and dashes are 2D's frame pixels (isometrica-view view/frame.js): a
 * tile's edge 45.25 of them across, 35.78 along.
 */
var FRAME_TILE = 32 * Math.SQRT2,
  FRAME_EDGE = 16 * Math.sqrt(5);

// in the page: pixels of the world's canvas, and a line measured in them
function helpers4() {
  var w = window.world3d,
    v = w.view;

  function pixels() {
    var gl = v.canvas,
      c = document.createElement("canvas");

    v.stage.render();
    c.width = gl.width;
    c.height = gl.height;

    var g = c.getContext("2d", { willReadFrequently: true });

    g.drawImage(gl, 0, 0);

    return g.getImageData(0, 0, c.width, c.height);
  }

  // the frame with the marks and without: [with, without]
  function both(group) {
    var a = pixels();

    group.visible = false;

    var b = pixels();

    group.visible = true;
    v.stage.render();

    return [a, b];
  }

  function at(img, x, y) {
    var i = (Math.round(y) * img.width + Math.round(x)) * 4;

    return [img.data[i], img.data[i + 1], img.data[i + 2]];
  }

  function diff(pair, x, y) {
    var a = at(pair[0], x, y),
      b = at(pair[1], x, y);

    return (
      Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2])
    );
  }

  function median(list) {
    var s = list.slice().sort((a, b) => a - b);

    return s.length ? s[s.length >> 1] : NaN;
  }

  // A line along the screen's x from (x0, y) to (x1, y), measured across
  // (the pixels within reach of it): its width (what it covers, in whole
  // pixels' worth), where its middle is from y, how much of its length is
  // drawn and how long a dash and its gap are, the fullest pixel's colours
  // with and without it. floor: what a tint under it changes a pixel by,
  // taken off (a tile's fill beside its line).
  function measure(pair, x0, x1, y, reach, floor) {
    var cols = [],
      top = 0,
      best = null;

    for (var x = Math.ceil(x0); x <= Math.floor(x1); x++) {
      var sum = 0,
        max = 0,
        mid = 0,
        my = 0,
        all = 0,
        allMid = 0,
        k,
        d;

      for (k = -reach; k <= reach; k++)
        max = Math.max(max, diff(pair, x, Math.round(y) + k) - (floor || 0));
      // Only the line's own pixels count: a tenth of its fullest and
      // more. What a tint under it leaves beside it once `floor` is off -
      // the ground's grain, a shadow's edge across the tile, a few levels
      // a pixel on one side only - summed over the reach is enough to
      // move the middle by 0.4 px (3% of the line's fullest over 8 px),
      // and differs from one run to the next: the shadows go by the clock.
      var least = max * 0.1;

      max = 0;
      for (k = -reach; k <= reach; k++) {
        d = Math.max(0, diff(pair, x, Math.round(y) + k) - (floor || 0));
        all += d;
        allMid += d * (Math.round(y) + k + 0.5 - y);
        if (d < least) continue;

        sum += d;
        // (a pixel's middle is half a pixel on from its number)
        mid += d * (Math.round(y) + k + 0.5 - y);
        if (d > max) {
          max = d;
          my = Math.round(y) + k;
        }
      }
      cols.push({
        x: x,
        sum: sum,
        max: max,
        mid: sum ? mid / sum : 0,
        loose: all ? allMid / all : 0,
        my: my,
      });
      if (max > top) {
        top = max;
        best = [x, my];
      }
    }

    var on = cols.filter((c) => c.max > top * 0.5),
      full = cols.filter((c) => c.max > top * 0.9),
      turns = 0;

    for (var i = 1; i < cols.length; i++)
      if (cols[i].max > top * 0.5 !== cols[i - 1].max > top * 0.5) turns++;

    return {
      top: top,
      width: median(full.map((c) => c.sum / top)),
      middle: median(full.map((c) => c.mid)),
      // (the middle with every pixel of the reach counted: told, not
      // bounded - what the residue beside the line does to it)
      loose: median(full.map((c) => c.loose)),
      share: on.length / cols.length,
      period: turns ? (2 * cols.length) / turns : 0,
      turns: turns,
      colour: best
        ? [at(pair[0], best[0], best[1]), at(pair[1], best[0], best[1])]
        : null,
    };
  }

  function free(tile) {
    var c = [0, 0, 0, 0];

    w.core.terrain.tileCorners(tile, c);

    return (
      w.core.buildingService.get(tile) === null &&
      c[0] > 0 &&
      c[0] === c[1] &&
      c[1] === c[2] &&
      c[2] === c[3]
    );
  }

  window.__o = {
    both: both,
    at: at,
    diff: diff,
    measure: measure,
    free: free,
    state: function () {
      var t = w.buildman;

      v.marks.update();

      return {
        hidden: t.hidden.hidden,
        grid: v.grid.value,
        border: w.border.tokens(),
        under: v.marks.made.under.slice(),
        over: v.marks.made.over.slice(),
        covered: v.marks.made.covered,
        markers: v.marks.made.markers,
        words: Array.from(v.words.labels.keys()),
        looked: t.inspected() !== null,
        active: t.active !== null,
      };
    },
    // a straight run of the city's border on open flat ground: n tiles
    // along +x whose -y neighbours are outside, nothing on either row nor
    // on the rows beside them: [x, y, h] of its first tile
    edge: function (n) {
      var token = w.border.tokens()[0],
        mark = v.marks.tokens.get(token),
        inside = new Set(mark.tiles);

      for (var t of mark.tiles) {
        var x = t & 0xffff,
          y = t >>> 16,
          h = window.__o.height(t);

        // the city on the +y side of the line, or on its -y side
        for (var side of [1, -1]) {
          var ok = true;

          for (var i = 0; ok && i < n; i++)
            for (var j = -1; ok && j <= 0; j++) {
              var u = ((y + j * side) << 16) ^ (x + i);

              ok =
                free(u) &&
                window.__o.height(u) === h &&
                inside.has(u) === (j === 0);
            }
          // the line is the tile's -y edge, or its +y one
          if (ok) return [x, side > 0 ? y : y + 1, h, side];
        }
      }

      return null;
    },
    // open flat ground near x, y: r tiles each way of it free, of one
    // height: [x, y, h]
    open: function (x, y, r, avoid) {
      var c = [0, 0, 0, 0];

      for (var d = 2; d < 60; d++)
        for (var j = -d; j <= d; j++)
          for (var i = -d; i <= d; i++) {
            if (Math.max(Math.abs(i), Math.abs(j)) !== d) continue;

            var tx = Math.floor(x) + i,
              ty = Math.floor(y) + j,
              ok = true,
              h = null;

            if (avoid && Math.hypot(tx - avoid[0], ty - avoid[1]) < avoid[2])
              continue;
            for (var b = -r; ok && b <= r; b++)
              for (var a = -r; ok && a <= r; a++) {
                var u = ((ty + b) << 16) ^ (tx + a);

                w.core.terrain.tileCorners(u, c);
                if (h === null) h = c[0];
                ok = free(u) && c[0] === h;
              }
            if (ok) return [tx, ty, h];
          }

      return null;
    },
    height: function (tile) {
      var c = [0, 0, 0, 0];

      w.core.terrain.tileCorners(tile, c);

      return c[0];
    },
    // the tool placing code put where all of it can go up, on open flat
    // ground near x, y: its first tile's [x, y, h], or null
    place: function (code, x, y) {
      var t = w.buildman;

      t.build(code);
      for (var d = 2; d < 60; d++)
        for (var j = -d; j <= d; j++)
          for (var i = -d; i <= d; i++) {
            if (Math.max(Math.abs(i), Math.abs(j)) !== d) continue;

            var tx = Math.floor(x) + i,
              ty = Math.floor(y) + j,
              ok = true;

            for (var b = -2; ok && b <= 2; b++)
              for (var a = -2; ok && a <= 2; a++)
                ok = free(((ty + b) << 16) ^ (tx + a));
            if (!ok) continue;
            t.active.click((ty << 16) ^ tx);
            if (t.quotes.length > 0 && t.quotes.every((q) => q.error === 0))
              return [tx, ty, window.__o.height((ty << 16) ^ tx)];
          }

      return null;
    },
    // a colour "rgba(r,g,b,a)" as numbers
    rgba: function (css) {
      return css.match(/[\d.]+/g).map(Number);
    },
    // a building standing (not a road, not a tree) nearest x, y: its
    // tile, its footprint's tiles
    standing: function (x, y) {
      var best = null,
        far = Infinity;

      w.player
        .city()
        .buildings.getBuildings()
        .forEach(function (b) {
          var d = Math.hypot((b.tile & 0xffff) - x, (b.tile >>> 16) - y);

          if (b.getState() !== 2 || b.data.classCode === 1 || !b.data.name)
            return;
          if (d < far) {
            far = d;
            best = b;
          }
        });

      return best === null
        ? null
        : { tile: best.tile, code: best.buildingCode };
    },
  };
}

export async function overlays(o) {
  var page = o.page,
    check = o.check,
    p = (s, a) => page.evaluate(s, a);

  await page.evaluate(helpers4);
  await p(function () {
    window.world3d.buildman.leave();
    window.world3d.buildman.inspect(null);
  });

  var town = await p(function () {
    var c = window.world3d.player.city().center();

    return [c.x + 0.5, c.y + 0.5];
  });

  // the camera straight down, unturned, x, y in the middle
  async function over(x, y, scale) {
    await p(
      function (a) {
        window.__p.set({ x: a[0], y: a[1], yaw: 0, tilt: 90, scale: a[2] });
      },
      [x, y, scale],
    );
    await o.settle();

    // (the nearest zoom is the canvas's: what it came to)
    return p("window.__p.cam().scale");
  }

  function screen(x, y, h) {
    return p((a) => window.__p.screen(a[0], a[1], a[2]), [x, y, h]);
  }

  var near = (a, b, e) => Math.abs(a - b) <= e;

  // the colour c at alpha a over what was there
  function blended(pair, c, a, e) {
    return (
      pair !== null &&
      pair[0].every((v, i) =>
        near(v, pair[1][i] * (1 - a) + c[i] * a, e === undefined ? 8 : e),
      )
    );
  }

  // 1. the city's border: 2D's line (client/cityborder: 3 wide, dashed 4
  // on 4 off, white at 0.55, its middle 3 inside the area's edge), under
  // the roads and the buildings - measured at two zooms
  var N = 3,
    edge = await p("window.__o.edge(3)");

  if (edge === null)
    check("10d. the city's border", false, "no straight run of it in the open");
  else {
    var lines = [];

    for (var scale of [32, 64]) {
      scale = await over(edge[0] + N / 2, edge[1], scale);

      var a = await screen(edge[0], edge[1], edge[2]),
        b = await screen(edge[0] + N, edge[1], edge[2]),
        inside = await screen(edge[0], edge[1] + edge[3], edge[2]),
        m = await p(
          function (q) {
            // (no cloud over it: the line is dimmed by one as the ground is)
            var v = window.world3d.view,
              cloud = v.sky.uniforms.skyCloud.value,
              cover = cloud[0];

            cloud[0] = 0;

            var pair = window.__o.both(v.marks.group);

            cloud[0] = cover;

            return window.__o.measure(pair, q[0], q[1], q[2], q[3]);
          },
          [
            Math.min(a[0], b[0]) + 2,
            Math.max(a[0], b[0]) - 2,
            a[1],
            Math.ceil(scale / 4),
          ],
        );

      lines.push({
        scale: scale,
        flat: near(a[1], b[1], 0.01),
        tile: Math.abs(b[0] - a[0]) / N,
        width: m.width,
        // its middle from the edge, towards the city
        inset: m.middle * Math.sign(inside[1] - a[1]),
        period: m.period,
        share: m.share,
        colour: m.colour,
        want: {
          width: (3 * scale) / FRAME_TILE,
          inset: (3 * scale) / FRAME_TILE,
          period: (8 * scale) / FRAME_EDGE,
        },
      });
    }
    check(
      "10d. the city's border: 3 of 2D's px wide and 3 inside its edge at two zooms, twice as wide at twice the zoom",
      lines.every(
        (l) =>
          l.flat &&
          near(l.width, l.want.width, 0.5) &&
          near(l.inset, l.want.inset, 0.4),
      ) &&
        near(
          lines[1].width / lines[0].width,
          lines[1].scale / lines[0].scale,
          0.3,
        ),
      JSON.stringify(lines.map((l) => [l.scale, l.width, l.inset, l.want])),
    );
    // white as the ground's light has it: 2D's, on flat ground in the sun
    var white = await p(function () {
      var sky = window.world3d.view.sky;

      return sky.light.ambient.map(
        (c, i) => 255 * Math.min(1, c + sky.light.sun[i] * sky.dir[1]),
      );
    });

    check(
      "10d. the city's border: dashed 4 on, 4 off along the ground, white at 0.55 in the ground's light",
      lines.every(
        (l) =>
          near(l.period, l.want.period, l.want.period * 0.15) &&
          near(l.share, 0.5, 0.12),
      ) && blended(lines[1].colour, white, 0.55),
      JSON.stringify(
        lines.map((l) => [l.scale, l.period, l.share, l.want.period, l.colour]),
      ) +
        " white in the light " +
        white.map(Math.round),
    );

    // under the roads and the buildings: nothing of it drawn over them
    // (its layer is tested against the depth and lies under a road's)
    var under = await p(function () {
      var v = window.world3d.view;

      return {
        test: v.marks.under.lines.mesh.material.depthTest,
        overTest: v.marks.over.lines.mesh.material.depthTest,
        made: v.marks.made.under.slice(),
      };
    });

    check(
      "10d. the city's border lies on the ground, behind what stands on it",
      under.test === true && under.overTest === false && under.made[0] > 0,
      JSON.stringify(under),
    );
  }

  // 3. a tool's marks (client/buildman updateHilite, areaselector): a
  // line 2 wide round each tile, on its edge, and its fill; the handles
  // their arrows and squares alone
  var laidAt = null;
  var spot = await p((t) => window.__o.open(t[0], t[1], 2), town),
    house = await p((t) => window.__o.standing(t[0], t[1]), town);

  if (spot === null) check("10d. a tool's marks", false, "no open ground");
  else {
    await p("window.world3d.buildman.shape('shape')");
    await p(function (s) {
      window.world3d.buildman.active.click((s[1] << 16) ^ s[0]);
    }, spot);
    var near64 = await over(spot[0] + 0.5, spot[1] + 0.5, 64);

    var c0 = await screen(spot[0], spot[1], spot[2]),
      c1 = await screen(spot[0] + 1, spot[1], spot[2]),
      picked = await p(
        function (q) {
          var v = window.world3d.view,
            pair = window.__o.both(v.marks.group),
            styles = [];

          v.marks.tokens.forEach((m) =>
            styles.push({ ...m.style, ground: undefined }),
          );

          return {
            line: window.__o.measure(pair, q[0], q[1], q[2], 8),
            styles: styles,
            state: window.__o.state(),
          };
        },
        [Math.min(c0[0], c1[0]) + 4, Math.max(c0[0], c1[0]) - 4, c0[1]],
      );

    // (a price once it is pulled: step 16)
    await p("window.world3d.buildman.active.pull(-1, 1)");
    await p("window.__p.frames(2)");
    Object.assign(
      picked,
      await p(() => ({
        tags: window.world3d.buildman.tags,
        drawn: window.world3d.view.words.drawn.filter((d) =>
          /^tag/.test(d.key),
        ),
      })),
    );
    check(
      "10d. the ground tool's tiles: a white line 2 of 2D's px wide on their edge, handles, its price over it in red",
      near(picked.line.width, (2 * near64) / FRAME_TILE, 0.4) &&
        near(picked.line.middle, 0, 0.4) &&
        picked.line.share > 0.95 &&
        blended(picked.line.colour, [255, 255, 255], 1) &&
        picked.state.markers > 0 &&
        picked.tags.length === 1 &&
        /^-\$[\d,]+$/.test(picked.tags[0].text) &&
        picked.drawn.length === 1 &&
        picked.drawn[0].colour === "rgb(255,64,64)",
      JSON.stringify(picked),
    );
    await p("window.world3d.buildman.leave()");

    // 4. what is being placed: the building itself see-through - 0.75
    // where it can go up, 0.35 where it cannot - its tiles marked and
    // filled, its price over each footprint
    var CROFT = 4013,
      at = await p((t) => window.__o.place(4013, t[0], t[1]), town);

    if (at === null) at = spot;
    await over(at[0] + 0.5, at[1] + 0.5, 64);

    var good = await p(function (s) {
      var w = window.world3d,
        v = w.view,
        t = w.buildman,
        tiles = t.active.selection.tiles(),
        mx = 0,
        my = 0,
        styles = [];

      tiles.forEach(function (u) {
        mx += ((u & 0xffff) + 0.5) / tiles.length;
        my += ((u >>> 16) + 0.5) / tiles.length;
      });

      var mid = window.__p.screen(mx, my, s[2]),
        ghost = window.__o.both(v.ghosts.group),
        // its tiles' marks alone: a spot off the middle of its first tile,
        // and across that tile's -y edge
        // (the lowest of them: nothing of the selection beyond that edge)
        low = tiles.reduce((a, u) => (u >>> 16 < a >>> 16 ? u : a)),
        lx = low & 0xffff,
        ly = low >>> 16,
        e0 = window.__p.screen(lx, ly, s[2]),
        e1 = window.__p.screen(lx + 1, ly, s[2]),
        in0 = window.__p.screen(lx + 0.3, ly + 0.3, s[2]);

      v.marks.update();
      v.marks.tokens.forEach((m) =>
        styles.push({ ...m.style, ground: undefined }),
      );
      v.ghosts.group.visible = false;

      var marks = window.__o.both(v.marks.group);

      v.ghosts.group.visible = true;

      return {
        quote: t.quotes.map((q) => [q.error, q.cost]),
        ghosts: v.ghosts.made.get("placing"),
        // the building's pixels: drawn, and see-through
        ghostDiff: window.__o.diff(ghost, mid[0], mid[1]),
        materials: Array.from(v.ghosts.materials.keys()),
        styles: styles,
        fill: [
          window.__o.at(marks[0], in0[0], in0[1]),
          window.__o.at(marks[1], in0[0], in0[1]),
        ],
        line: window.__o.measure(
          marks,
          Math.min(e0[0], e1[0]) + 4,
          Math.max(e0[0], e1[0]) - 4,
          e0[1],
          8,
          window.__o.diff(marks, in0[0], in0[1]),
        ),
        tags: t.tags,
        drawn: v.words.drawn.filter((d) => /^tag/.test(d.key)),
        mid: mid,
        footprint: tiles.length,
      };
    }, at);

    // (laid, for the word over its site further down)
    var laid = at;

    laidAt = at;

    // onto a building standing: it cannot go up there
    await p(function (h) {
      window.world3d.buildman.active.click(h.tile);
    }, house);
    await over((house.tile & 0xffff) + 0.5, (house.tile >>> 16) + 0.5, 64);

    var bad = await p(function (h) {
      var w = window.world3d,
        v = w.view,
        in0 = window.__p.screen(
          (h.tile & 0xffff) + 0.3,
          (h.tile >>> 16) + 0.3,
          window.__o.height(h.tile),
        );

      v.marks.update();
      v.ghosts.group.visible = false;

      var marks = window.__o.both(v.marks.group);

      v.ghosts.group.visible = true;

      return {
        quote: w.buildman.quotes.map((q) => [q.error, q.cost]),
        ghosts: v.ghosts.made.get("placing"),
        tags: w.buildman.tags,
        fill: [
          window.__o.at(marks[0], in0[0], in0[1]),
          window.__o.at(marks[1], in0[0], in0[1]),
        ],
      };
    }, house);

    check(
      "10d. a building tool's tiles: green at 0.12 and a line 2 of 2D's px wide at 0.7 on each edge; red at 0.25 where it cannot go up",
      blended(good.fill, [146, 203, 68], 0.12, 3) &&
        good.fill[0].join() !== good.fill[1].join() &&
        near(good.line.width, (2 * near64) / FRAME_TILE, 0.4) &&
        near(good.line.middle, 0, 0.4) &&
        // (the line over the tile's tint, or over bare ground beside it)
        (blended(good.line.colour, [146, 203, 68], 0.7, 10) ||
          blended(good.line.colour, [146, 203, 68], 0.736, 10)) &&
        blended(bad.fill, [222, 98, 96], 0.25, 4) &&
        bad.fill[0].join() !== bad.fill[1].join(),
      JSON.stringify({
        fill: good.fill,
        line: good.line,
        blocked: bad.fill,
        styles: good.styles,
      }),
    );

    check(
      "10d. what is being placed is drawn see-through: 0.75, and 0.35 where it cannot go up",
      at !== null &&
        good.quote.length > 0 &&
        good.quote.every((q) => q[0] === 0) &&
        good.ghosts.length === 1 &&
        good.ghosts[0].opacity === 0.75 &&
        good.ghosts[0].triangles > 0 &&
        good.ghostDiff > 12 &&
        bad.quote.every((q) => q[0] !== 0) &&
        bad.ghosts.every((g) => g.opacity === 0.35 || g.opacity === 1) &&
        bad.ghosts.some((g) => g.opacity === 0.35),
      JSON.stringify({
        croft: CROFT,
        quote: good.quote,
        ghosts: good.ghosts,
        diff: good.ghostDiff,
        bad: bad,
      }),
    );
    check(
      "10d. its price over every footprint: red, bold 16 px of 2D's (at its zoom), over its middle",
      good.tags.length === good.quote.filter((q) => q[1] > 0).length &&
        good.tags.length > 0 &&
        good.tags.every((t) => /^-\$[\d,]+$/.test(t.text) && !t.grey) &&
        good.drawn.length === good.tags.length &&
        good.drawn[0].colour === "rgb(255,64,64)" &&
        near(good.drawn[0].px, 16 * Math.min(2, near64 / FRAME_TILE), 0.01) &&
        near(good.drawn[0].x, good.mid[0], 64) &&
        near(good.drawn[0].y, good.mid[1], 64),
      JSON.stringify({ tags: good.tags, drawn: good.drawn, mid: good.mid }),
    );
    // laid where it can go up: its site, its word over it - and the world
    // held there (its host's frames), or a slow page's site is up, its word
    // gone, before the tap that hides has asked for it
    await p(function (a) {
      window.world3d.buildman.active.click((a[1] << 16) ^ a[0]);
      window.world3d.host.frame = function () {};
    }, laid);
    await page.locator('button[aria-label="Done"]').first().click();
    await p("window.__p.frames(3)");
    await p("window.world3d.buildman.leave()");

    var left = await p(function () {
      var w = window.world3d;

      w.view.marks.update();

      return {
        ghosts: w.view.ghosts.made.size,
        tags: w.buildman.tags.length,
        over: w.view.marks.made.over.slice(),
        words: w.view.words.drawn.filter((d) => /^tag/.test(d.key)).length,
      };
    });

    check(
      "10d. the tool put away: its marks, its ghost and its price gone",
      left.ghosts === 0 && left.tags === 0 && left.over[0] === 0,
      JSON.stringify(left),
    );
  }

  // 2. the tap that hides (client/serviceman toggleLabels): a tap on
  // nothing puts the grid, the border and the words away; dragging and
  // zooming bring nothing back; the next tap does, a tap on a building,
  // a tool starting, a press on the screens
  var open = await p((t) => window.__o.open(t[0], t[1], 1), town);

  async function tap(x, y, h) {
    var s = await screen(x, y, h);

    await page.mouse.click(s[0], s[1]);
    await p("window.__p.frames(2)");

    return p("window.__o.state()");
  }

  if (open === null || house === null)
    check("10d. the tap that hides", false, "no open ground or no building");
  else {
    // (the site just laid has its word over it: how far it has got)
    await p("window.world3d.buildman.labels.refresh()");
    await over(open[0] + 0.5, open[1] + 0.5, 30);

    var s0 = await p("window.__o.state()"),
      s1 = await tap(open[0] + 0.5, open[1] + 0.5, open[2]);

    // moving about: a drag, the wheel
    await o.drag(320, 220, 30, 12, "left", 4);
    await page.mouse.move(320, 220);
    await page.mouse.wheel(0, -120);
    await p("window.__p.frames(3)");

    var s2 = await p("window.__o.state()");

    await over(open[0] + 0.5, open[1] + 0.5, 30);

    var s3 = await tap(open[0] + 0.5, open[1] + 0.5, open[2]),
      s4 = await tap(open[0] + 0.5, open[1] + 0.5, open[2]);

    // a tap on a building: back, and the building looked at
    var hx = (house.tile & 0xffff) + 0.5,
      hy = (house.tile >>> 16) + 0.5,
      hh = await p((h) => window.__o.height(h.tile), house);

    await over(hx, hy, 30);

    var s5 = await tap(hx, hy, hh);

    // a tap on nothing while a building is looked at lets go of it, and
    // hides nothing
    await over(open[0] + 0.5, open[1] + 0.5, 30);

    var s6 = await tap(open[0] + 0.5, open[1] + 0.5, open[2]),
      s7 = await tap(open[0] + 0.5, open[1] + 0.5, open[2]);

    // a tool starting
    await p("window.world3d.buildman.shape('shape')");
    await p("window.__p.frames(2)");

    var s8 = await p("window.__o.state()");

    await p("window.world3d.buildman.leave()");

    var s9 = await tap(open[0] + 0.5, open[1] + 0.5, open[2]);

    // a press on the screens (a button of theirs: pressed, not clicked -
    // nothing of the game opens)
    await p(function () {
      document
        .querySelector("button")
        .dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
    });
    await p("window.__p.frames(2)");

    var s10 = await p("window.__o.state()");

    var gone = (s) =>
        s.hidden &&
        s.grid === 0 &&
        s.border.every((t) => t === 0) &&
        s.under[0] === 0 &&
        s.words.length === 0,
      back = (s) =>
        !s.hidden &&
        s.grid === s0.grid &&
        s.border[0] !== 0 &&
        s.under[0] > 0 &&
        s.words.length > 0;

    check(
      "10d. a tap on nothing puts the grid, the border and the words away",
      back(s0) && s0.grid === 1 && gone(s1),
      JSON.stringify([s0, s1]),
    );
    check(
      "10d. hidden: dragging and zooming bring nothing back",
      gone(s2),
      JSON.stringify(s2),
    );
    check(
      "10d. hidden: the next tap on nothing brings them back",
      back(s3) && gone(s4),
      JSON.stringify([s3, s4]),
    );
    check(
      "10d. hidden: a tap on a building brings them back, and looks at it",
      // (its line among those its building covers, or over everything)
      back(s5) && s5.looked && s5.over[0] + s5.covered > 0,
      JSON.stringify(s5),
    );
    check(
      "10d. a tap on nothing lets go of the building looked at, and hides nothing",
      back(s6) && !s6.looked && gone(s7),
      JSON.stringify([s6, s7]),
    );
    check(
      "10d. hidden: a tool starting brings them back",
      back(s8) && s8.active,
      JSON.stringify(s8),
    );
    check(
      "10d. hidden: a press on the screens brings them back",
      gone(s9) && back(s10),
      JSON.stringify([s9, s10]),
    );
  }

  // (the site laid for its word built out, as the world's clock would)
  await p("delete window.world3d.host.frame");
  if (laidAt !== null)
    for (var k = 0; k < 30; k++) {
      var st = await p(function (a) {
        var b = window.world3d.core.buildingService.get((a[1] << 16) ^ a[0]);

        return b === null ? -1 : b.getState();
      }, laidAt);

      if (st !== 1) break;
      await p("window.world3d.host.frame(600000)");
      await p("window.__p.frames(2)");
    }

  // 5. the buildings round a selection see-through (client/buildman
  // fadeAround: 0.2 beside it, 0.4, 0.6, 0.8 three tiles off), back when
  // the tool is put away
  if (house !== null) {
    var beside = await p(function (h) {
      var w = window.world3d,
        x = h.tile & 0xffff,
        y = h.tile >>> 16;

      // a tile two off the building, along -x then the other ways
      for (var d of [
        [-2, 0],
        [0, -2],
        [2, 0],
        [0, 2],
        [-3, 0],
        [0, -3],
      ]) {
        var t = ((y + d[1]) << 16) ^ (x + d[0]),
          on = w.core.buildingService.get(t);

        if (on === null || on.tile !== h.tile) return [x + d[0], y + d[1], t];
      }

      return null;
    }, house);

    await over((house.tile & 0xffff) + 0.5, (house.tile >>> 16) + 0.5, 40);

    var fadeOff = await p(function (h) {
      var v = window.world3d.view;

      return {
        at: v.fader.at(h.tile),
        transparent: v.buildings.material.transparent,
      };
    }, house);

    await p(function (b) {
      var w = window.world3d;

      w.buildman.shape("shape");
      w.buildman.active.click(b[2]);
    }, beside);
    await p("window.__p.frames(3)");

    var fadeOn = await p(
      function (q) {
        var w = window.world3d,
          v = w.view,
          h = q[0],
          b = q[1],
          rings = [],
          nearest = new Map();

        // how near the picked tile each building round it comes
        for (var j = -3; j <= 3; j++)
          for (var i = -3; i <= 3; i++) {
            var on = w.core.buildingService.get(
                ((b[1] + j) << 16) ^ (b[0] + i),
              ),
              d = Math.max(Math.abs(i), Math.abs(j));

            if (
              on !== null &&
              (nearest.get(on.tile) === undefined || d < nearest.get(on.tile))
            )
              nearest.set(on.tile, d);
          }
        w.buildman.faded.forEach(function (op, tile) {
          var at = w.core.buildingService.get(tile);

          rings.push([at === null ? -1 : nearest.get(at.tile), op]);
        });

        return {
          faded: w.buildman.faded.get(h.tile),
          at: v.fader.at(h.tile),
          transparent: v.buildings.material.transparent,
          rings: rings,
        };
      },
      [house, beside],
    );

    await p("window.world3d.buildman.leave()");
    await p("window.__p.frames(2)");

    var fadeLeft = await p(function (h) {
      var v = window.world3d.view;

      return {
        at: v.fader.at(h.tile),
        transparent: v.buildings.material.transparent,
        faded: window.world3d.buildman.faded.size,
      };
    }, house);
    var OP = [0.2, 0.4, 0.6, 0.8];

    check(
      "10d. the buildings round a selection see-through: 0.2 beside it to 0.8 three tiles off, back after",
      beside !== null &&
        fadeOff.at === 1 &&
        fadeOff.transparent === false &&
        fadeOn.faded !== undefined &&
        fadeOn.faded < 1 &&
        fadeOn.at === fadeOn.faded &&
        fadeOn.transparent === true &&
        fadeOn.rings.length > 0 &&
        fadeOn.rings.every(
          (r) => r[0] >= 0 && r[0] <= 3 && r[1] === OP[r[0]],
        ) &&
        fadeLeft.at === 1 &&
        fadeLeft.transparent === false &&
        fadeLeft.faded === 0,
      JSON.stringify({
        beside: beside,
        off: fadeOff,
        on: {
          faded: fadeOn.faded,
          at: fadeOn.at,
          transparent: fadeOn.transparent,
          rings: fadeOn.rings.slice(0, 12),
        },
        left: fadeLeft,
      }),
    );
  }

  // 6. a water tower's reach while it is placed (client/serviceman
  // showCoverage): blue at 0.35 over what it would water, a line round it
  // 2 wide, dashed 6 on 4 off
  var far = await p((t) => window.__o.open(t[0], t[1], 2), town);

  if (far !== null) {
    await p(function (s) {
      var w = window.world3d;

      w.buildman.build(10);
      w.buildman.active.click((s[1] << 16) ^ s[0]);
    }, far);
    await over(far[0] + 0.5, far[1] + 0.5, 40);

    var reach = await p(function (s) {
      var v = window.world3d.view,
        styles = [],
        tiles = 0,
        // a tile of the open ground beside the tower: watered, no mark
        // of the tool's own on it
        at = window.__p.screen(s[0] + 2.5, s[1] + 2.5, s[2]);

      v.marks.update();
      v.marks.tokens.forEach(function (m) {
        if (m.style.dash && m.style.dash[0] === 6) {
          styles.push({ ...m.style, ground: undefined });
          tiles = Array.from(m.tiles).length;
        }
      });

      var pair = window.__o.both(v.marks.group);

      return {
        styles: styles,
        tiles: tiles,
        colour: [
          window.__o.at(pair[0], at[0], at[1]),
          window.__o.at(pair[1], at[0], at[1]),
        ],
      };
    }, far);

    check(
      "10d. a water tower's reach while it is placed: blue at 0.35, its line 2 wide dashed 6, 4",
      reach.styles.length === 1 &&
        reach.styles[0].fill === "rgba(0,160,255,0.35)" &&
        reach.styles[0].border === "rgba(0,192,255,0.9)" &&
        reach.styles[0].width === 2 &&
        reach.styles[0].dash[1] === 4 &&
        reach.styles[0].inset === 3 &&
        reach.tiles > 25 &&
        blended(reach.colour, [0, 160, 255], 0.35),
      JSON.stringify(reach),
    );
    await p("window.world3d.buildman.leave()");
  }

  // 7. N: the day's cycle on and off (2D's cameracontrol; the menu's Day
  // and night)
  var cycle = () => p("localStorage.getItem('isometrica.daynight')"),
    n0 = await cycle();

  await page.keyboard.press("n");
  await p("window.__p.frames(3)");

  var n1 = await cycle();

  await page.keyboard.press("n");
  await p("window.__p.frames(3)");

  var n2 = await cycle();

  check(
    "10d. N: the day's cycle off, and on again",
    n1 !== n0 && /^(on|off)$/.test(n1) && n2 !== n1 && /^(on|off)$/.test(n2),
    [n0, n1, n2].join(" -> "),
  );
  await p(function () {
    window.world3d.buildman.leave();
    window.world3d.buildman.inspect(null);
  });

  await p("window.__caster = " + drawnCaster.toString());

  // 7b. the city's border is lit as the ground under it is (2D lit its
  // layer with the ground's): under a cloud, and in a mountain's shadow,
  // it falls in step with the ground - the same pixels of the line and of
  // the ground under them, in the light and out of it
  await p("window.__lineLit = " + lineLit.toString());
  await p("window.__inStep = " + inStep.toString());

  var was = await p(function () {
      var v = window.world3d.view;

      return { hours: v.hours(), camera: v.getCamera({}) };
    }),
    // the light set and the camera put: the relief's shadow for it shown
    lookAt = async function (hour, x, y, scale) {
      await p(
        function (a) {
          var v = window.world3d.view;

          v.setHours(false, a[0]);
          v.setCamera({ x: a[1], y: a[2], yaw: 225, tilt: 60, scale: a[3] });
        },
        [hour, x, y, scale],
      );
      await o.settle();
    },
    inStepSaid = (r) =>
      r.pixels >= LIT_PIXELS &&
      Math.abs(r.step - 1) <= LIT_STEP &&
      r.spread <= LIT_SPREAD;

  await lookAt(12, town[0], town[1], 14);

  var cloud = await p(function () {
    return window.__inStep(window.__lineLit(0, 1), window.__lineLit(1, 1));
  });

  check(
    "10d. the city's border under a cloud falls in step with the ground under it (" +
      LIT_SAID +
      ")",
    cloud.ground < 0.75 && inStepSaid(cloud),
    JSON.stringify(cloud),
  );

  // lines as the border's round squares of ground turned to a low sun
  // with a mountain in its way (Evening's hour)
  var HOUR = 20;

  await lookAt(HOUR, town[0], town[1], 20);

  var rough = await p((t) => window.__p.shaded(t[0], t[1]), town);

  await lookAt(HOUR, rough[0], rough[1], 20);

  var hid = await p((a) => window.__p.behind(a[0], a[1], 24), rough);

  if (hid !== null) {
    await p(function (at) {
      var tiles = [];

      // (squares of three tiles, three apart: no line over another)
      for (var r = -12; r < 12; r++)
        for (var c = -12; c < 12; c++)
          if ((r + 12) % 6 < 3 && (c + 12) % 6 < 3)
            tiles.push(
              ((Math.floor(at[1]) + r) << 16) ^ (Math.floor(at[0]) + c),
            );
      window.__litMark = window.world3d.view.highlight(tiles, {
        border: "rgba(255,255,255,0.55)",
        outline: true,
        width: 3,
        inset: 3,
        layer: "ground",
      });
    }, hid);
    // at noon, in the sun
    await lookAt(13.25, hid[0], hid[1], 24);
    await p("window.__litNoon = window.__lineLit(0, 1)");
    await lookAt(HOUR, hid[0], hid[1], 24);
  }

  var hill =
    hid === null
      ? null
      : await p(function () {
          var now = window.__lineLit(0, 1),
            out = {
              noon: window.__inStep(window.__litNoon, now),
              // and with the mountain's shadow left out at the same hour,
              // where it takes a tenth of the light and more
              open: null,
            },
            trees = window.world3d.view.trees.group;

          // the trees out of it: at this hour they shade what the
          // mountain does (15 pixels of the line left to tell by, 1346
          // without them)
          trees.visible = false;
          out.open = window.__inStep(
            window.__lineLit(0, 0),
            window.__lineLit(0, 1),
            0.9,
          );
          trees.visible = true;

          window.world3d.view.unhighlight(window.__litMark);

          return out;
        });

  check(
    "10d. a line on the ground in a mountain's shadow falls in step with the ground, from noon (" +
      LIT_SAID +
      "), and with the shadow as it comes",
    hill !== null &&
      hill.noon.ground < 0.6 &&
      inStepSaid(hill.noon) &&
      hill.open.pixels >= 40 &&
      hill.open.line < 0.9,
    "at " + hid + " " + JSON.stringify(hill),
  );
  await p(function (k) {
    var v = window.world3d.view;

    v.setHours(k.hours.cycle, k.hours.held === null ? undefined : k.hours.held);
    v.setCamera(k.camera);
  }, was);
  await o.settle();

  // 8a. the line round a building looked at whose lot is levelled up on
  // its concrete (most farms' and crofts'): on the lot's own edge, at the
  // height the lot stands at, and none of it over the building's own
  // pixels - the building covers what lies behind it, as 2D's copy did
  var lots = await p(lotsRaised),
    rounds = [];

  for (var li = 0; li < lots.length; li++) {
    await p(
      function (a) {
        var w = window.world3d,
          l = a[0];

        window.__p.set({
          x: l.x + l.sx / 2,
          y: l.y + l.sy / 2,
          yaw: a[1],
          tilt: 30,
          scale: 45.2548,
        });
        w.buildman.inspect(w.core.buildingService.get(l.tile));
      },
      [lots[li], li % 2 ? 45 : 225],
    );
    await o.settle();
    rounds.push(await p(lotOutline, lots[li]));
  }
  await p("window.world3d.buildman.inspect(null)");
  check(
    "10d. the line round a building looked at on a raised lot: on the lot's edge, none of it over the building",
    // within a pixel and a half of the lot's edge beyond the line's own
    // half width (a pixel's corner, the antialiased rim); over the
    // building only a rim's worth; most of it seen, and on some lot a
    // part of it covered
    rounds.length >= 4 &&
      rounds.every(
        (r) =>
          r.pixels > 100 &&
          r.far <= r.pixels * 0.01 &&
          r.worst <= 3 &&
          r.over <= r.pixels * 0.02 &&
          r.seen > 0.3,
      ) &&
      rounds.some((r) => r.seen < 0.9),
    JSON.stringify(rounds),
  );

  // 8. a tap picks what is drawn (2D picked by the sprite): points of the
  // screen where a building's own triangles are the nearest thing drawn,
  // tapped - by mouse, and some by a finger - look at that building, and
  // none puts the overlays away
  var cdp = await page.context().newCDPSession(page),
    tally = {
      mouse: [0, 0, 0, 0],
      finger: [0, 0, 0, 0],
      hid: 0,
      kinds: {},
      wrong: [],
    };

  async function fingerTap(x, y) {
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ x: x, y: y, id: 1 }],
    });
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
  }

  for (var pose of [
    { yaw: 225, tilt: 30, scale: 30 },
    { yaw: 45, tilt: 50, scale: 22 },
  ]) {
    await p(
      function (a) {
        window.__p.set({
          x: a[0][0],
          y: a[0][1],
          yaw: a[1].yaw,
          tilt: a[1].tilt,
          scale: a[1].scale,
        });
      },
      [town, pose],
    );
    await o.settle();

    // (a tap is a second in software GL: some thirty of the farms' and
    // crofts' points a pose, as many of the stand-ins')
    var drawn = await p(drawnPoints),
      some = (list, n) =>
        list.filter((e, i) => i % Math.ceil(list.length / n) === 0),
      points = some(
        drawn.filter((e) => e.modelled),
        30,
      ).concat(
        some(
          drawn.filter((e) => !e.modelled),
          30,
        ),
      );

    // (what is drawn was looked at; the taps' own frames are not)
    await p("window.__draw = window.__p.undrawn()");
    for (var q = 0; q < points.length; q++) {
      var pt = points[q],
        by = q % 4 === 3 ? "finger" : "mouse";

      // (nothing looked at, and its panel gone from over the canvas
      // before the next tap lands)
      await p(async function () {
        var t = window.world3d.buildman;

        t.inspect(null);
        t.hidden.show();
        await window.__p.frames(2);
      });
      // (a finger's tap is no second one of a double tap on the point
      // before, 300 ms and less after it: view3d/input.js)
      if (by === "finger") await page.waitForTimeout(400);
      if (by === "finger") await fingerTap(pt.x, pt.y);
      else await page.mouse.click(pt.x, pt.y);

      var got = await p(function () {
          var t = window.world3d.buildman;

          return {
            tile: t.inspected() === null ? -1 : t.inspected().tile,
            hidden: t.hidden.hidden,
          };
        }),
        row = tally[by],
        kind = (tally.kinds[pt.modelled ? "modelled" : "standin"] ||= [0, 0]);

      row[0]++;
      kind[0]++;
      if (got.tile === pt.tile) {
        row[1]++;
        kind[1]++;
      } else {
        row[got.tile >= 0 ? 2 : 3]++;
        tally.wrong.push([pose.yaw, pt.x, pt.y, got.tile >= 0 ? 1 : 0]);
      }
      if (got.hidden) tally.hid++;
    }
    await p("window.__draw()");
  }

  var all = tally.mouse[0] + tally.finger[0],
    right = tally.mouse[1] + tally.finger[1],
    modelled = tally.kinds.modelled || [0, 0];

  check(
    "10d. a tap on a building drawn picks it, by mouse and by a finger",
    // a building is picked by its generator's boxes, roofs under their
    // slopes; what the boxes are not is the few points that go wrong: a
    // stand-in's chimney and roof unit, a round thing's corner (its box),
    // a detail the simpler level drew otherwise. PICK_RIGHT leaves room
    // for those and is far over what picking the ground behind gave (144
    // of 352, the review)
    all >= 80 &&
      tally.finger[0] >= 20 &&
      modelled[0] >= 30 &&
      right / all >= PICK_RIGHT &&
      tally.mouse[1] / tally.mouse[0] >= PICK_RIGHT &&
      tally.finger[1] / tally.finger[0] >= PICK_RIGHT &&
      modelled[1] / modelled[0] >= PICK_RIGHT &&
      // (a roof's outermost pixel can miss its box: 0 or 1 of 1500 points)
      tally.hid <= 1,
    JSON.stringify(tally) + " (taps, right, another, nothing)",
  );
  await p(function () {
    window.world3d.buildman.leave();
    window.world3d.buildman.inspect(null);
    window.world3d.buildman.hidden.show();
  });
}

// the share of taps on drawn buildings that must pick them
var PICK_RIGHT = 0.9;

// how far the line's fall may be from the ground's under it (the median of
// their ratio, from 1), how far apart the pixels' middle half may lie, and
// how many pixels of the line it takes: measured 0.998, 0.032, 302 under a
// cloud and 1.017, 0.027, 2403 in a mountain's shadow (lit as open flat
// ground is, as it was before: 1.58 under the cloud)
var LIT_STEP = 0.05,
  LIT_SPREAD = 0.1,
  LIT_PIXELS = 200,
  LIT_SAID =
    "the line's light over the ground's within " + LIT_STEP * 100 + "%";

// in the page: the frame with the marks and without, no cars nor animals
// in it, the sky's cloud at `cover` (0 none, 1 all cloud) and the relief's
// shadow at `relief` (0 left out, 1 as it is); `sky`: by the sky's light
// alone, the same everywhere
function lineLit(cover, relief, sky) {
  var v = window.world3d.view,
    cloud = v.sky.uniforms.skyCloud.value,
    field = v.sky.uniforms.skyRelief.value,
    was = [cloud[0], field[1], v.sun.intensity];

  cloud[0] = cover;
  field[1] *= relief;
  if (sky) v.sun.intensity = 0;
  v.vehicles.group.visible = v.animals.group.visible = false;

  var pair = window.__o.both(v.marks.group);

  cloud[0] = was[0];
  field[1] = was[1];
  v.sun.intensity = was[2];
  v.vehicles.group.visible = v.animals.group.visible = true;

  return pair;
}

// in the page: of two lineLit pictures a and b, over the pixels the line
// fills (by the sky's light alone its white is one everywhere: the
// brightest there) and the ground under fell to `under` of or less, if
// given: how much of its light the ground kept from a to b, the line's own
// white (taken out of the blend at 0.55) with it, and the line's share
// over the ground's: the median, and how far apart its middle half lies
function inStep(a, b, under) {
  var full = window.__lineLit(0, 1, true),
    n = a[0].width * a[0].height,
    top = 255 * window.world3d.view.sky.light.ambient.reduce((x, y) => x + y),
    ground = [],
    line = [],
    step = [],
    levels = [[], [], [], []],
    i;

  function sum(img, q) {
    return img.data[q * 4] + img.data[q * 4 + 1] + img.data[q * 4 + 2];
  }
  function at(list, share) {
    list.sort((x, y) => x - y);

    return list.length ? +list[Math.floor(list.length * share)].toFixed(3) : 0;
  }
  function own(pair, q) {
    return (sum(pair[0], q) - 0.45 * sum(pair[1], q)) / 0.55;
  }
  for (i = 0; i < n; i++) {
    var g0 = sum(a[1], i),
      g1 = sum(b[1], i),
      l0 = own(a, i),
      l1 = own(b, i);

    // (over it: a line over another, blended twice)
    if (Math.abs(own(full, i) / top - 1) > 0.03 || g0 < 60) continue;
    if (under !== undefined && g1 / g0 > under) continue;
    ground.push(g1 / g0);
    line.push(l1 / l0);
    step.push(l1 / l0 / (g1 / g0));
    [g0, g1, sum(a[0], i), sum(b[0], i)].forEach((c, k) =>
      levels[k].push(c / 3),
    );
  }

  return {
    pixels: step.length,
    ground: at(ground, 0.5),
    line: at(line, 0.5),
    step: at(step, 0.5),
    spread: +(at(step, 0.75) - at(step, 0.25)).toFixed(3),
    // 0..255: the ground and the line on it, in the light and out of it
    levels: levels.map((l) => Math.round(at(l, 0.5))),
  };
}

// in the page: screen points (a grid 16 px apart) where the nearest thing
// drawn of the buildings' meshes belongs to a building that shows when
// looked at: [{x, y, tile, modelled}] - by the triangles drawn, not by
// the boxes the pick uses
// in the page: the buildings' meshes as they are drawn now, and the
// nearest of their triangles along a ray (the contract's): how far, or
// Infinity - what is drawn, not the boxes the pick uses
function drawnCaster() {
  var v = window.world3d.view,
    STEP = 0.25,
    meshes = [];

  v.buildings.lod.meshes.forEach(function (m) {
    if (!m || !m.visible || !m.geometry || !m.geometry.index) return;

    var pos = m.geometry.attributes.position.array,
      n = pos.length / 3,
      xyz = new Float64Array(n * 3),
      box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];

    for (var i = 0; i < n; i++) {
      xyz[i * 3] = pos[i * 3] + m.position.x;
      xyz[i * 3 + 1] = pos[i * 3 + 2] + m.position.z;
      xyz[i * 3 + 2] = (pos[i * 3 + 1] + m.position.y) / STEP;
      for (var a = 0; a < 3; a++) {
        box[a] = Math.min(box[a], xyz[i * 3 + a]);
        box[3 + a] = Math.max(box[3 + a], xyz[i * 3 + a]);
      }
    }
    meshes.push({ xyz: xyz, index: m.geometry.index.array, box: box });
  });

  // whether the ray passes the box at all
  function passes(r, b) {
    var near = 0,
      far = Infinity;

    for (var a = 0; a < 3; a++) {
      if (r[3 + a] === 0) {
        if (r[a] < b[a] || r[a] > b[3 + a]) return false;
        continue;
      }

      var t0 = (b[a] - r[a]) / r[3 + a],
        t1 = (b[3 + a] - r[a]) / r[3 + a];

      near = Math.max(near, Math.min(t0, t1));
      far = Math.min(far, Math.max(t0, t1));
    }

    return near <= far;
  }

  // the nearest triangle along ray r: how far, or Infinity
  function nearest(r) {
    var best = Infinity;

    meshes.forEach(function (m) {
      if (!passes(r, m.box)) return;

      var p = m.xyz,
        ix = m.index;

      for (var i = 0; i < ix.length; i += 3) {
        var a = ix[i] * 3,
          b = ix[i + 1] * 3,
          c = ix[i + 2] * 3,
          e1x = p[b] - p[a],
          e1y = p[b + 1] - p[a + 1],
          e1z = p[b + 2] - p[a + 2],
          e2x = p[c] - p[a],
          e2y = p[c + 1] - p[a + 1],
          e2z = p[c + 2] - p[a + 2],
          hx = r[4] * e2z - r[5] * e2y,
          hy = r[5] * e2x - r[3] * e2z,
          hz = r[3] * e2y - r[4] * e2x,
          det = e1x * hx + e1y * hy + e1z * hz;

        if (det > -1e-12 && det < 1e-12) continue;

        var sx = r[0] - p[a],
          sy = r[1] - p[a + 1],
          sz = r[2] - p[a + 2],
          u = (sx * hx + sy * hy + sz * hz) / det;

        if (u < 0 || u > 1) continue;

        var qx = sy * e1z - sz * e1y,
          qy = sz * e1x - sx * e1z,
          qz = sx * e1y - sy * e1x,
          vv = (r[3] * qx + r[4] * qy + r[5] * qz) / det;

        if (vv < 0 || u + vv > 1) continue;

        var t = (e2x * qx + e2y * qy + e2z * qz) / det;

        if (t > 1e-6 && t < best) best = t;
      }
    });

    return best;
  }

  return nearest;
}

export function drawnPoints() {
  var w = window.world3d,
    v = w.view,
    nearest = window.__caster();

  function shows(b) {
    return (
      b !== null &&
      b.data.classCode !== 1 &&
      b.data.classCode !== 2 &&
      w.core.cities.of(b) !== null &&
      b.getState() === 2
    );
  }

  var out = [],
    r = new Float64Array(6),
    MODELLED = { 4012: 1, 4013: 1, 4531: 1, 4022: 1, 4023: 1, 4032: 1 };

  // (the band of the canvas a finger's width and more clear of the
  // screens' panels: Chromium moves a finger's tap by a button's edge onto
  // the button)
  for (var y = 168; y <= 264; y += 16)
    for (var x = 24; x < 640 - 24; x += 16) {
      // (a point under the screens' panels is theirs to tap)
      if (document.elementFromPoint(x, y) !== v.canvas) continue;
      v.ray(x, y, r);

      var t = nearest(r);

      if (t === Infinity) continue;

      // whose it is: the building under the point met, a little further
      // in (a wall stands on its footprint's edge); none where a point
      // either side of it says another (an eave over a neighbour's lot)
      var found = null,
        clear = true;

      for (var d of [0.02, 0.12]) {
        var px = r[0] + r[3] * (t + d),
          py = r[1] + r[4] * (t + d),
          b = w.core.buildingService.get(
            (Math.floor(py) << 16) ^ Math.floor(px),
          );

        if (found === null) found = b;
        else if (b !== found) clear = false;
      }
      if (!clear || !shows(found)) continue;
      out.push({
        x: x,
        y: y,
        tile: found.tile,
        t: t,
        modelled: MODELLED[found.buildingCode] === 1,
      });
    }

  return out;
}

// in the page: farms and crofts standing on ground that slopes under
// them (levelled up on their concrete), the nearest to the town's middle
// first, six of them: [{tile, x, y, sx, sy, h (the lot's height), raised}]
function lotsRaised() {
  var w = window.world3d,
    c = w.player.city().center(),
    cs = [0, 0, 0, 0],
    out = [];

  w.player
    .city()
    .buildings.getBuildings()
    .forEach(function (b) {
      if (
        [4012, 4013, 4531, 4022, 4023, 4032].indexOf(b.buildingCode) < 0 ||
        b.getState() !== 2
      )
        return;

      var odd = b.rotation & 1,
        sx = odd ? b.data.sizeY : b.data.sizeX,
        sy = odd ? b.data.sizeX : b.data.sizeY,
        x = b.tile & 0xffff,
        y = b.tile >>> 16,
        lo = Infinity,
        hi = -Infinity;

      for (var j = 0; j < sy; j++)
        for (var i = 0; i < sx; i++) {
          w.core.terrain.tileCorners(((y + j) << 16) ^ (x + i), cs);
          lo = Math.min(lo, cs[0], cs[1], cs[2], cs[3]);
          hi = Math.max(hi, cs[0], cs[1], cs[2], cs[3]);
        }
      if (Array.isArray(b.surface)) hi = Math.max.apply(null, b.surface);
      if (hi > lo)
        out.push({
          tile: b.tile,
          x: x,
          y: y,
          sx: sx,
          sy: sy,
          h: hi,
          raised: hi - lo,
          far: Math.hypot(x - c.x, y - c.y),
        });
    });
  out.sort((a, b) => a.far - b.far);

  return out.slice(0, 6);
}

// in the page: the marks' pixels with lot l's building looked at, against
// the lot's edge at its height: how many, how many further than the
// line's half width and a pixel and a half from the edge (and the
// furthest, px), how many over the building's own drawn triangles where
// those stand before the lot's top, and the share of the edge's length
// drawn
function lotOutline(l) {
  var w = window.world3d,
    v = w.view,
    // (the line alone: not the city's border beside it)
    pair = window.__o.both(v.marks.covered.lines.mesh),
    nearest = window.__caster(),
    corners = [
      [l.x, l.y],
      [l.x + l.sx, l.y],
      [l.x + l.sx, l.y + l.sy],
      [l.x, l.y + l.sy],
    ].map((p) => window.__p.screen(p[0], p[1], l.h)),
    // 2 of 2D's px at 2D's zoom 1: its half, the rim, a pixel's corner
    reach = 1 + 1.5,
    r = new Float64Array(6),
    out = { raised: l.raised, pixels: 0, far: 0, worst: 0, over: 0, seen: 0 },
    length = 0;

  function off(x, y) {
    var best = Infinity;

    for (var k = 0; k < 4; k++) {
      var a = corners[k],
        b = corners[(k + 1) % 4],
        dx = b[0] - a[0],
        dy = b[1] - a[1],
        t = Math.max(
          0,
          Math.min(
            1,
            ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy),
          ),
        );

      best = Math.min(best, Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t));
    }

    return best;
  }

  for (var k = 0; k < 4; k++)
    length += Math.hypot(
      corners[(k + 1) % 4][0] - corners[k][0],
      corners[(k + 1) % 4][1] - corners[k][1],
    );
  for (var y = 0; y < pair[0].height; y++)
    for (var x = 0; x < pair[0].width; x++) {
      if (window.__o.diff(pair, x, y) < 90) continue;
      out.pixels++;

      var d = off(x + 0.5, y + 0.5);

      out.worst = Math.max(out.worst, d);
      if (d > reach) out.far++;
      // the building's own, drawn before the lot's top along this
      // pixel's ray: its houses and sheds, not its lawn at the edge
      v.ray(x + 0.5, y + 0.5, r);

      var t = nearest(r),
        top = r[5] < 0 ? (l.h - r[2]) / r[5] : Infinity;

      if (t === Infinity) continue;

      var px = r[0] + r[3] * (t + 0.05),
        py = r[1] + r[4] * (t + 0.05),
        up = (r[2] + r[5] * t - l.h) * 0.25;

      if (
        px >= l.x &&
        px < l.x + l.sx &&
        py >= l.y &&
        py < l.y + l.sy &&
        up > 0.15 &&
        t < top - 0.3
      )
        out.over++;
    }
  // (a line 2 px wide: its pixels over twice its length)
  out.seen = +(out.pixels / (2 * length)).toFixed(3);
  out.worst = +out.worst.toFixed(2);

  return out;
}
