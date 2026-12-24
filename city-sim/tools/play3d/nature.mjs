/**
 * test:play3d's nature (go3d step 12): every plant and stone of the chunks
 * shown drawn where the core says; on the first seed also each kind found,
 * gone to and seen on its tile - the woods', the savannah's, the stones'
 * four and their mirrors - the levels' switches in a wood and a savannah,
 * the two bears where their rules put them, a tree planted, trees felled by
 * a bulldozer and knocked down by a blast. Every wait is on what is waited
 * for, or on the frames of the view's own clock.
 */
import path from "node:path";
import { fileURLToPath } from "node:url";
import { runnerImport } from "vite";

var DATA = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../isometrica/src/",
);

// a picture across a switch of level, at most: the share of its pixels
// changed (by over 42 of 255) and its mean colour's move, first to second,
// then second to the far one; everything else held
var SWITCH = { changed: [4, 9, 9], mean: [4, 6, 6] },
  // and a kind's own pixels, it alone drawn, unshadowed: how many more or
  // fewer (of 1) and how far their mean colour (of 255) goes, at any switch
  // (light: the sunlit pixels of what LIGHT names)
  OWN = { pixels: 0.1, colour: 8, light: 0.25 },
  KINDS = {
    spruce: "^spruce",
    crowns: "^(oak|beech|ash|alder|birch)",
    pine: "^pine",
    // (by heap: those of five and those of three)
    stones: "^stone(-m)?$",
    "three stones": "^stone0",
    "red stones": "^desertstone(-m)?$",
    "white stones": "^desertstone0",
    cacti: "^(cactus|pricklypear)",
  },
  // what counts as sunlit, over red and green (of 255): a birch's or an oak's
  // leaf, not a spruce's or the shade; a white stone's top
  LIGHT = { crowns: [70, 100], "white stones": [190, 0] },
  // the pictures' places: the most trees, the most cacti, the most spruces
  // where all of the snow lies on them and where a little does
  PLACES = {
    wood: "a wood",
    savannah: "a savannah",
    deep: "a wood in deep snow",
    light: "a wood in light snow",
  };

// the plants' names by their codes and the stones' by theirs, from the data
async function tables() {
  async function read(file) {
    var m = await runnerImport(path.join(DATA, file), {
      configFile: false,
      logLevel: "error",
    });

    return m.module.default;
  }

  return {
    kinds: KINDS,
    trees: (await read("data/trees.js")).TREES.map((t) => [t.code, t.sprite]),
    rocks: (await read("data/rocks.js")).map((r) => r.path.split("/").pop()),
  };
}

export async function nature(o) {
  var page = o.page,
    check = o.check,
    p = (f, a) => page.evaluate(f, a);

  await p(helpers, await tables());

  await p("window.__n.hold()");

  await o.settle(true);

  var n = await p("window.__n.counts()");

  check(
    "nature: the plants and stones drawn in each chunk are the core's",
    n.chunks > 0 && n.drawn === n.core && n.wrong === 0,
    JSON.stringify(n),
  );
  if (o.full) {
    await kinds(o, p);
    await levels(o, p);
    await bears(o, p);
    await p("window.__n.back()");
    await o.settle(true);
    await planted(o, p);
    await bulldozed(o, p);
    await blown(o, p);
  }
  await p("window.__n.let()");
  await o.settle();
}

async function go(o, p, at, scale, tilt) {
  await p(
    function (a) {
      window.__p.set({
        x: a[0] + 0.5,
        y: a[1] + 0.5,
        yaw: 225,
        tilt: a[3],
        scale: a[2],
      });
    },
    [at[0], at[1], scale, tilt || 35],
  );
  await o.settle(true);
}

async function kinds(o, p) {
  var found = await p("window.__n.find()"),
    unseen = [],
    bad = [],
    seen = new Set(),
    shown = {};

  for (var name of found.names) {
    var at = found.at[name];

    if (!at) {
      unseen.push(name);
      continue;
    }
    // one of a kind's two forms is enough: they are put down alike
    if (seen.has(name.replace(/-\d$/, ""))) continue;
    seen.add(name.replace(/-\d$/, ""));

    // as big as it can be seen (stones and stumps are a few pixels else),
    // and what stands round it out of the way
    var s = await p(
      function (a) {
        return window.__n.alone(a);
      },
      [at[0], at[1]],
    );

    shown[name] = s.pixels;
    // its own pixels, round the middle, where its tile is
    if (
      s.pixels < 40 ||
      s.pixels > 8000 ||
      Math.abs(s.x) > 60 ||
      Math.abs(s.y) > 90
    )
      bad.push(name + " at " + at + " " + JSON.stringify(s));
  }
  o.check(
    "nature: every kind the world grows and every stone found on this world",
    unseen.length === 0,
    unseen.join(", ") || found.names.length + " kinds",
  );
  o.check(
    "nature: each is drawn on its tile (taken away, its pixels change)",
    bad.length === 0 && Object.keys(shown).length > 0,
    bad.join(" | ") || JSON.stringify(shown),
  );
  o.found = found;
}

async function levels(o, p) {
  var limits = await p("window.world3d.view.trees.limits.length");

  for (var where in PLACES) {
    var at = o.found.places[where];

    if (!at) {
      o.check("nature levels: " + PLACES[where] + " found", false, "");
      continue;
    }

    var d = [];

    for (var k = 0; k < limits; k++) {
      await p(
        function (a) {
          window.__n.from(a.at, a.k);

          return window.__n.to(a.k);
        },
        { at: at, k: k },
      );
      await p("window.__n.keep()");
      await p("window.__n.to(" + (k + 1) + ")");
      d.push(await p("window.__n.diff()"));
    }
    await p("window.__n.force(-1)");
    o.check(
      "nature levels: " +
        PLACES[where] +
        " looks the same across each switch (pixels changed <= " +
        SWITCH.changed.join(", ") +
        "%, mean colour <= " +
        SWITCH.mean.join(", ") +
        " of 255)",
      d.every(
        (e, i) =>
          e.changed <= SWITCH.changed[i] &&
          e.mean <= SWITCH.mean[i] &&
          e.levels[0] === String(i) &&
          e.levels[1] === String(i + 1),
      ),
      "at " + at + " " + JSON.stringify(d),
    );
  }
  await kindsOwn(o, p, limits);
}

// each kind by itself across each switch, where there is the most of it
async function kindsOwn(o, p, limits) {
  var out = {},
    bad = [];

  for (var name in KINDS) {
    out[name] = [];
    for (var k = 0; k < limits; k++) {
      await p(([a, k]) => window.__n.from(a, k), [o.found.places[name], k]);

      var r = await p(
          ([only, k, lit]) => window.__n.own(only, k, lit),
          [KINDS[name], k, LIGHT[name] || [255, 255]],
        ),
        pixels = +(r[1].n / r[0].n - 1).toFixed(3),
        light = +(r[1].light / (r[0].light || 1) - 1).toFixed(3),
        colour = Math.max(
          ...r[0].mean.map((c, i) => Math.abs(c - r[1].mean[i])),
        );

      out[name].push([
        r[0].n,
        r[1].n,
        pixels,
        +colour.toFixed(1),
        r[0].light,
        light,
      ]);
      // (fewer are too few to go by)
      if (
        r[0].n < 150 ||
        Math.abs(pixels) > OWN.pixels ||
        colour > OWN.colour ||
        (LIGHT[name] && Math.abs(light) > OWN.light)
      )
        bad.push(name + " " + k);
    }
  }
  await p("window.__n.force(-1)");
  o.check(
    "nature levels: each kind alone keeps its own pixels across each switch (as many within " +
      OWN.pixels * 100 +
      "%, mean colour within " +
      OWN.colour +
      " of 255, the crowns' and the white stones' sunlit pixels within " +
      OWN.light * 100 +
      "%)",
    bad.length === 0,
    bad.join(", ") + " " + JSON.stringify(out),
  );
}

async function bears(o, p) {
  for (var kind of ["polar", "bear"]) {
    var at = await p("window.__n.bear('" + kind + "')");

    if (at === null) {
      o.check("nature: a " + kind + " bear on this world", false, "");
      continue;
    }
    await go(o, p, at, 60);

    var s = await p(function (a) {
      return window.__n.bearAt(a[0], a[1], a[2]);
    }, at.concat(kind));

    o.check(
      "nature: a wild bear (" +
        kind +
        ") where its region has one, drawn, in its zone",
      s !== null && s.kind === kind && s.off < 6 && s.drawn > 0 && s.home,
      "at " + at + " " + JSON.stringify(s),
    );
  }
}

async function planted(o, p) {
  var at = await p("window.__n.plant()");

  if (at === null || at.error) {
    o.check("nature: a tree planted", false, JSON.stringify(at));
    return;
  }
  await go(o, p, at, 60);

  var s = await p(function (a) {
      return window.__n.alone(a);
    }, at),
    t = await p("window.__n.tap()");

  await o.page.mouse.click(t.at[0], t.at[1]);
  t.tile = await p("window.world3d.picked");

  o.check(
    "nature: a tree from the catalogue is drawn where it was planted",
    s.pixels >= 100 && Math.abs(s.x) <= 60,
    "at " + at + " " + JSON.stringify(s),
  );
  o.check(
    "nature: a tap on a tree's crown picks the ground behind it",
    t.tile >= 0 && t.tile !== t.on,
    JSON.stringify(t),
  );
}

async function bulldozed(o, p) {
  var at = await p("window.__n.grove()");

  await go(o, p, at, 60);

  var r = await p("window.__n.clear()");

  o.check(
    "nature: trees being cleared stand till the bulldozer is there, go over in dust, and are gone",
    r.error === 0 &&
      r.trees > 0 &&
      r.held >= r.trees &&
      r.fell >= 1 &&
      r.lay >= 1 &&
      r.dust > 0 &&
      r.done &&
      r.left === 0 &&
      r.drawn,
    "at " + at + " " + JSON.stringify(r),
  );
  o.check(
    "nature: grass till the bulldozer is there, bare earth after, the grass back by the clock",
    r.early === 0 && r.bare && r.growing && r.green,
    JSON.stringify([r.early, r.bare, r.growing, r.green]),
  );
}

async function blown(o, p) {
  var at = await p("window.__n.beside()");

  if (at === null) {
    o.check("nature: a building with trees by it", false, "");
    return;
  }
  await go(o, p, at, 60);

  var r = await p("window.__n.blow()");

  o.check(
    "nature: the trees a blast knocks down go over, lie, and are kept lying",
    r.error === 0 &&
      r.trees > 0 &&
      r.due === r.trees &&
      r.fell > 0 &&
      r.done &&
      r.lying === r.trees &&
      r.drawn,
    "at " + at + " " + JSON.stringify(r),
  );
}

// window.__n: in the page
function helpers(table) {
  var w = window.world3d,
    v = w.view,
    frames = window.__p.frames,
    grab = document.createElement("canvas"),
    held = null,
    kept = null,
    keptAt = null,
    grove = null,
    target = null,
    planted = null,
    TREE = new Map(table.trees),
    // data/buildingcode rubble
    RUBBLE = 31;

  function core() {
    return w.core;
  }

  function tileOf(x, y) {
    return (Math.floor(y) << 16) ^ Math.floor(x);
  }

  // the earth tile is drawn as (view3d/chunkmesh's texels): 6 bare, more with
  // the grass coming up, 0 none
  function earth(tile) {
    var kinds = v.ground.kinds,
      m = Math.sqrt(kinds.length / 4),
      k =
        kinds[(((tile >>> 16) & (m - 1)) * m + (tile & 0xffff & (m - 1))) * 4] &
        71;

    return (k & 7) === 6 ? k : 0;
  }

  // the name of what the world grew on tile, or of its stones, or null
  function nameAt(tile) {
    var E = core().envService,
      code = E.getTree(tile);

    if (code !== null) return TREE.get(code);
    code = E.getRock(tile);

    return code === null ? null : table.rocks[code];
  }

  // whether a plant or stones are to be drawn on tile (what is left of a
  // building is of the trees' class too: a heap)
  function has(tile) {
    var c = core(),
      b = c.buildingService.get(tile);

    if (b !== null)
      return b.look && b.look.fallen
        ? 1
        : b.tile === tile &&
            b.data.classCode === 2 &&
            b.data.variantOf !== RUBBLE
          ? 1
          : 0;

    return c.envService.getTree(tile) !== null ||
      c.envService.getRock(tile) !== null
      ? 1
      : 0;
  }

  // every chunk of plants shown: how many drawn, how many the core has
  function counts() {
    var out = { chunks: 0, drawn: 0, core: 0, wrong: 0 };

    v.trees.slots.forEach(function (i, key) {
      if (v.trees.lod.shown[i] < 0) return;

      var cx = (key % 1366) * 48,
        cy = ((key / 1366) | 0) * 48,
        n = 0;

      for (var y = cy; y < cy + 48; y++)
        for (var x = cx; x < cx + 48; x++) n += has(tileOf(x, y));
      out.chunks++;
      out.drawn += v.trees.counts[i];
      out.core += n;
      if (v.trees.counts[i] !== n) out.wrong++;
    });

    return out;
  }

  // the canvas drawn now, the box w by h round its middle
  function shot(wide, high) {
    v.stage.render();

    var k = v.canvas.width / v.canvas.clientWidth,
      a = Math.min(v.canvas.width, Math.round(wide * k)),
      b = Math.min(v.canvas.height, Math.round(high * k)),
      g;

    grab.width = a;
    grab.height = b;
    g = grab.getContext("2d", { willReadFrequently: true });
    g.drawImage(
      v.canvas,
      (v.canvas.width - a) / 2,
      (v.canvas.height - b) / 2,
      a,
      b,
      0,
      0,
      a,
      b,
    );

    return { data: g.getImageData(0, 0, a, b).data, w: a, h: b };
  }

  function apart(a, b, i) {
    return Math.max(
      Math.abs(a.data[i] - b.data[i]),
      Math.abs(a.data[i + 1] - b.data[i + 1]),
      Math.abs(a.data[i + 2] - b.data[i + 2]),
    );
  }

  // until f() or for ms of the page's clock at the most (many times what it
  // takes: a slow runner's page): the frames gone through, not drawn - in
  // software they are nearly all of the time
  async function till(f, ms) {
    var end = performance.now() + ms * 4,
      draw = window.__p.undrawn();

    try {
      while (!f()) {
        if (performance.now() > end) return false;
        await frames(1);
      }
    } finally {
      draw();
    }

    return true;
  }

  // the levels plants are drawn at now, all of the chunks' (0 for a near
  // chunk only once each of its cells is)
  function drawnAt() {
    var at = new Set();

    v.trees.slots.forEach(function (i) {
      var k = v.trees.lod.shown[i],
        c = v.trees.cells.get(i * 4);

      if (k < 0) return;
      if (k === 0 && c !== undefined && c.mesh !== null)
        c.at.forEach((a) => at.add(a));
      else at.add(k);
    });

    return [...at].sort().join("+");
  }

  // the plants of the tiles within r of x, y drawn again, or not (`except`)
  async function anew(x, y, r) {
    for (var c of [
      [-r, -r],
      [r, -r],
      [-r, r],
      [r, r],
    ])
      v.trees.touch(tileOf(x + c[0], y + c[1]));
    await frames(1);
    await till(() => v.trees.stale.size === 0 && v.progress() >= 1, 30000);
    await frames(2);
  }

  // the plant of tile x, y by itself, those round it left out: its pixels
  // from the middle of the screen, those that change when it is not drawn
  // either; how many, and where their middle is
  async function alone(at) {
    var x = at[0],
      y = at[1],
      own = tileOf(x, y),
      rest = v.trees.except,
      off = false,
      before,
      after,
      n = 0,
      sx = 0,
      sy = 0;

    window.__p.set({ x: x + 0.5, y: y + 0.5, yaw: 225, tilt: 35, scale: 60 });
    v.trees.except = {
      has: function (t) {
        if (t === own) return off;

        return (
          (Math.abs((t & 0xffff) - x) <= 6 && Math.abs((t >>> 16) - y) <= 6) ||
          rest.has(t)
        );
      },
    };
    await window.__p.settle();
    await anew(x, y, 6);
    before = shot(320, 320);
    off = true;
    await anew(x, y, 6);
    after = shot(320, 320);
    v.trees.except = rest;
    v.trees.touch(own);
    for (var i = 0; i < before.data.length; i += 4) {
      if (apart(before, after, i) < 12) continue;
      n++;
      sx += (i / 4) % before.w;
      sy += (i / 4 / before.w) | 0;
    }

    return {
      pixels: n,
      x: n ? Math.round(sx / n - before.w / 2) : 0,
      y: n ? Math.round(sy / n - before.h / 2) : 0,
    };
  }

  // the nearest tile of each kind, looked for in the town's surroundings
  // and at every latitude of its meridian; a wood and a savannah
  function find() {
    var c = v.getCamera({}),
      x0 = c.x | 0,
      y0 = c.y | 0,
      // (the snowed-over ones are the lab's: the world grows none)
      all = table.trees
        .map((t) => t[1])
        .concat(table.rocks)
        .filter((n) => !/^snow/.test(n)),
      at = {},
      left = all.length,
      land = v.animals.herds.land,
      // where the most trees are, the most cacti and the most of each kind
      places = { wood: null, savannah: null },
      most = { wood: 0, savannah: 0 },
      kinds = Object.keys(table.kinds).map((k) => [
        k,
        new RegExp(table.kinds[k]),
      ]);

    function look(x, y, wide) {
      var trees = 0,
        cacti = 0,
        own = kinds.map(() => 0);

      for (var j = 0; j < wide; j++)
        for (var i = 0; i < wide; i++) {
          var name = nameAt(tileOf(x + i, y + j));

          if (name === null) continue;
          if (/oak|beech|ash|alder|birch|pine|spruce/.test(name)) trees++;
          if (/cactus|pear/.test(name)) cacti++;
          kinds.forEach((k, n) => {
            if (k[1].test(name)) own[n]++;
          });
          if (at[name] === undefined) {
            at[name] = [x + i, y + j];
            left--;
          }
        }
      if (trees > most.wood) {
        most.wood = trees;
        places.wood = [x + (wide >> 1), y + (wide >> 1)];
      }
      kinds.forEach(function (k, n) {
        if (own[n] <= (most[k[0]] || 0)) return;
        most[k[0]] = own[n];
        places[k[0]] = [x + (wide >> 1), y + (wide >> 1)];
      });
      if (cacti > most.savannah && land.zone(x, y) === "savannah") {
        most.savannah = cacti;
        places.savannah = [x + (wide >> 1), y + (wide >> 1)];
      }
    }

    for (var r = 0; r < 3; r++)
      for (var j = -r; j <= r; j++)
        for (var i = -r; i <= r; i++)
          if (Math.max(Math.abs(i), Math.abs(j)) === r)
            look(x0 + i * 24, y0 + j * 24, 24);
    // then in steps to the north and the south, a strip at a time
    for (var d = 400; d < 30000 && (left > 0 || most.savannah < 20); d += 400)
      for (var s of [-1, 1]) {
        var y = y0 + s * d;

        if (y < 0 || y > 65000) continue;
        for (var e = -4; e <= 4; e++) look(x0 + e * 700, y, 24);
      }

    // the spruces in the snow, northwards: all of it, and a third or so
    for (d = 400; d < y0; d += 200)
      for (e = -4; e <= 4; e++) {
        var x = x0 + e * 700,
          snow = land.snow(x + 12, y0 - d + 12),
          kind = snow > 0.97 ? "deep" : snow > 0.1 && snow < 0.4 ? "light" : "",
          n = 0;

        if (kind === "") continue;
        for (i = 0; i < 576; i++)
          if (
            /^spruce/.test(
              nameAt(tileOf(x + (i % 24), y0 - d + ((i / 24) | 0))),
            )
          )
            n++;
        if (n <= (most[kind] || 0)) continue;
        most[kind] = n;
        places[kind] = [x + 12, y0 - d + 12];
      }

    return { names: all, at: at, places: places };
  }

  // a region's key by its cell (core/persistence/regions): the cells' bits
  // spread, and the depth
  function keyOf(cx, cy) {
    var k = 0;

    for (var b = 0; b < 12; b++)
      k += (((cx >> b) & 1) + 2 * ((cy >> b) & 1)) * Math.pow(4, b);

    return k * 32 + 12;
  }

  window.__n = {
    counts: counts,
    find: find,
    alone: alone,
    // the hour, the clouds and what moves by itself held, and the camera
    hold: function () {
      var h = v.hours(),
        was = v.getCamera({}),
        c = w.player.city().center();

      // over the town, wherever what was played before left it
      window.__p.set({
        x: c.x + 0.5,
        y: c.y + 0.5,
        yaw: 225,
        tilt: 45,
        scale: 20,
      });
      held = {
        was: was,
        hours: h,
        still: v.sky.still,
        camera: v.getCamera({}),
      };
      v.setHours(false, 13);
      v.sky.still = true;
      v.vehicles.group.visible = false;
    },
    back: function () {
      window.__p.set(held.camera);
    },
    let: function () {
      v.sky.still = held.still;
      v.vehicles.group.visible = true;
      if (held.hours.cycle) v.setHours(true);
      else
        v.setHours(
          false,
          held.hours.held === null ? undefined : held.hours.held,
        );
      window.__p.set(held.was);
    },
    // the camera over x, y as far off as level k ends
    from: function (at, k) {
      var c = v.getCamera({});

      window.__p.set({
        x: at[0],
        y: at[1],
        yaw: 225,
        tilt: 40,
        scale: (c.scale * v.orbit.distance) / (v.trees.limits[k] * 1.02),
      });
    },
    // every plant at level k, or as they are, -1
    force: function (k) {
      v.trees.near = k === 0 ? 1e9 : v.trees.limits[0];
      v.trees.lod.forced = k;
    },
    // the same, once every chunk shown, cell by cell, is drawn at it: the
    // worker and a slow page take what frames they take
    to: async function (k) {
      window.__n.force(k);
      await frames(1);
      await till(
        () =>
          drawnAt() === String(k) &&
          v.trees.stale.size === 0 &&
          v.progress() >= 1,
        60000,
      );
      await window.__p.settle();
    },
    // the pixels of the kinds `only` matches alone at level k and the next:
    // how many, their mean colour; no shadow falls on them nor counts
    own: async function (only, k, lit) {
      var match = new RegExp(only),
        rest = v.trees.except,
        out = [];

      v.sun.castShadow = false;
      v.trees.except = {
        has: (t) => !match.test(nameAt(t) || "") || rest.has(t),
      };

      async function all() {
        // (a chunk made by the worker knows nothing of who is left out, one
        // made anew here does)
        v.trees.slots.forEach((i) => v.trees.stale.add(i));
        await frames(1);
        await till(() => v.trees.stale.size === 0 && v.progress() >= 1, 30000);
        await window.__p.settle();

        return shot(300, 200);
      }

      for (var at of [k, k + 1]) {
        await window.__n.to(at);

        var now = await all(),
          paints = [v.trees.material, v.trees.far].filter(Boolean),
          own = paints.map((m) => [m.onBeforeCompile, m.customProgramCacheKey]),
          flat = [],
          n = 0,
          light = 0,
          mean = [0, 0, 0];

        // how much of each pixel is theirs: the same picture with them one
        // flat colour, then another
        for (var colour of ["1.0, 0.0, 1.0", "0.0, 1.0, 0.0"]) {
          paints.forEach(function (m, i) {
            m.onBeforeCompile = function (shader, renderer) {
              var end;

              own[i][0].call(this, shader, renderer);
              // (its outline as it is: what a pixel has of it stays)
              end = shader.fragmentShader.lastIndexOf("}");
              shader.fragmentShader =
                shader.fragmentShader.slice(0, end) +
                "gl_FragColor.rgb = vec3( " +
                colour +
                " ); }";
            };
            m.customProgramCacheKey = () => i + "play3d-own " + colour;
            m.needsUpdate = true;
          });
          await frames(2);
          await window.__p.settle();
          flat.push(shot(300, 200).data);
        }
        paints.forEach(function (m, i) {
          [m.onBeforeCompile, m.customProgramCacheKey] = own[i];
          m.needsUpdate = true;
        });
        for (var i = 0; i < now.data.length; i += 4) {
          var part = Math.max(0, flat[0][i] - flat[1][i]) / 255;

          n += part;
          if (now.data[i] > lit[0] && now.data[i + 1] > lit[1]) light += part;
          for (var c = 0; c < 3; c++) mean[c] += now.data[i + c] * part;
        }
        n = Math.round(n);
        out.push({
          n: n,
          light: Math.round(light),
          mean: mean.map((c) => +(c / (n || 1)).toFixed(1)),
        });
      }
      v.sun.castShadow = true;
      v.trees.except = rest;
      v.trees.slots.forEach((i) => v.trees.stale.add(i));

      return out;
    },
    keep: function () {
      kept = shot(300, 200);
      keptAt = drawnAt();
    },
    diff: function () {
      var now = shot(300, 200),
        n = now.data.length / 4,
        changed = 0,
        mean = [0, 0, 0];

      for (var i = 0; i < now.data.length; i += 4) {
        if (apart(now, kept, i) > 42) changed++;
        for (var c = 0; c < 3; c++)
          mean[c] += (now.data[i + c] - kept.data[i + c]) / n;
      }

      return {
        changed: +((changed / n) * 100).toFixed(1),
        mean: +Math.max(...mean.map(Math.abs)).toFixed(1),
        levels: [keptAt, drawnAt()],
      };
    },
    // where the herds' own rules put a bear of the kind, the nearest region
    // with one at its latitudes: its regions are rolled apart from the view
    bear: function (kind) {
      var herds = v.animals.herds,
        land = herds.land,
        H = herds.constructor,
        apart = Object.create(H.prototype),
        c = held.camera,
        KIND = kind === "polar" ? 4 : 5;

      // (its kinds' lengths and speeds, shared/gen/animals: 8.4 of 32 a bear)
      H.call(
        apart,
        new Proxy({}, { get: () => ({ length: 8.4, speed: 0.13 }) }),
        land,
      );
      for (var d = 0; d < 32000; d += 24)
        for (var s of d === 0 ? [1] : [-1, 1]) {
          var y = (Math.floor(c.y / 24) + (s * d) / 24) * 24;

          if (y < 0 || y > 65000) continue;

          var zone = land.zone(c.x | 0, y + 12),
            wanted =
              kind === "polar"
                ? zone === "arctic" || zone === "polar"
                : zone === "temperate";

          if (!wanted) continue;
          for (var i = -6; i <= 6; i++) {
            var key = keyOf(((c.x / 24) | 0) + i, y / 24);

            apart.roam(key);
            for (var a = 0; a < apart.animals.count; a++) {
              var q = apart.animals.live[a],
                k = apart.animals.cols;

              if (k.kind[q] === KIND) return [k.x[q], k.y[q]];
            }
            apart.tame(key);
          }
        }

      return null;
    },
    bearAt: async function (x, y, kind) {
      var h = v.animals.herds,
        a = h.animals;

      await till(() => v.animals.count > 0, 20000);
      for (var i = 0, best = null; i < a.count; i++) {
        var s = a.live[i],
          c = a.cols,
          off = Math.hypot(c.x[s] - x, c.y[s] - y);

        if (best !== null && best.off <= off) continue;
        best = {
          off: +off.toFixed(2),
          kind: ["cow", "brown", "sheep", "black", "polar", "bear"][c.kind[s]],
          drawn: v.animals.count,
          home: (kind === "polar"
            ? ["arctic", "polar"]
            : ["temperate"]
          ).includes(h.land.zone(Math.round(c.x[s]), Math.round(c.y[s]))),
        };
      }

      return best;
    },
    // an oak planted on the nearest free flat tile, by the world's command
    plant: async function () {
      var c = held.camera,
        at = window.__p.open(c.x, c.y, 3, 3),
        r = null;

      if (at === null) return null;
      planted = tileOf(at[0] + 1, at[1] + 1);
      w.host.command(
        {
          type: "build",
          city: core().cities.getCity(0).id(),
          code: table.trees.find((t) => /^oak/.test(t[1]))[0],
          tile: planted,
          rotation: 0,
        },
        function (q) {
          r = q;
        },
      );
      await till(() => core().buildingService.get(planted) !== null, 10000);

      return core().buildingService.get(planted) === null
        ? { error: r }
        : [at[0] + 1, at[1] + 1];
    },
    // what a tap a crown's height over the planted tree's foot picks
    tap: function () {
      var c = v.getCamera({}),
        o = [0, 0, 0],
        k = [0, 0, 0, 0];

      core().terrain.tileCorners(planted, k);
      v.toScreen(c.x, c.y, k[0] + 3, o);

      return { on: planted, at: [o[0], o[1]] };
    },
    // the nearest four by four tiles thick with trees
    grove: function () {
      var c = held.camera,
        E = core().envService;

      for (var need = 9; need > 0; need--)
        for (var r = 0; r < 70; r++)
          for (var j = -r; j <= r; j++)
            for (var i = -r; i <= r; i += Math.abs(j) === r ? 1 : 2 * r || 1) {
              var x = (c.x | 0) + i,
                y = (c.y | 0) + j,
                n = 0;

              for (var b = 0; b < 16; b++)
                if (E.getTree(tileOf(x + (b & 3), y + (b >> 2))) !== null) n++;
              if (n < need) continue;
              grove = [];
              for (b = 0; b < 16; b++)
                grove.push(tileOf(x + (b & 3), y + (b >> 2)));

              return [x + 2, y + 2];
            }

      return null;
    },
    // the grove cleared by the world's command, watched to its end: the
    // rows of view/fells told, by what they were told, not by a frame that
    // a slow machine may miss
    clear: async function () {
      var E = core().envService,
        F = v.felling.fells,
        view = core().works.view,
        reaching = view.reaching,
        out = F.puffs.out,
        seen = { fell: 0, dust: 0, lay: 0 },
        r = null,
        grown = grove.filter((t) => E.getTree(t) !== null),
        city = core().cities.getCity(0);

      city.addMoney && city.addMoney(1e6);
      view.reaching = function (tile, heading) {
        reaching(tile, heading);
        if (F.on.has(tile)) seen.fell++;
      };
      F.puffs.out = function (kind, x, y, z, now, vx, vy) {
        seen.dust++;
        // thrown out from under a trunk landing
        if (vx || vy) seen.lay++;
        out.call(F.puffs, kind, x, y, z, now, vx, vy);
      };
      w.host.command({ type: "clear", city: city.id(), tiles: grove }, (q) => {
        r = q;
      });
      await till(() => r !== null, 10000);

      // the grass stays till the bulldozer is there (2D's groundOf)
      await frames(3);
      seen.early = grove.filter(
        (t) => core().terrain.beingCleared(t) && earth(t) > 0,
      ).length;

      var had = F.on.size,
        done = await till(
          () => F.on.size === 0 && grown.every((t) => E.used(t)),
          120000,
        );

      await frames(3);
      await till(() => v.trees.stale.size === 0, 20000);
      await frames(2);
      view.reaching = reaching;
      delete F.puffs.out;

      var n = counts(),
        ground = core().terrain,
        // the grove as cleared h of the game's hours ago (the clock runs
        // on while it is waited for: set outright, far from the next stage)
        ago = (h) =>
          grown.forEach(
            (t) => (ground.bareSince[t] = ground.world.time.now - h * 3600000),
          );

      // 12 hours till it is grown over, the first three to six of them bare
      ago(0);
      seen.bare = await till(() => grown.every((t) => earth(t) === 6), 30000);
      ago(7);
      seen.growing = await till(() => grown.every((t) => earth(t) > 6), 30000);
      ago(13);
      seen.green = await till(() => grown.every((t) => earth(t) === 0), 30000);

      return Object.assign(seen, {
        error: r.error || 0,
        trees: grown.length,
        held: had,
        done: done,
        on: F.on.size,
        left: grove.filter((t) => E.getTree(t) !== null).length,
        counts: n,
        drawn: n.drawn === n.core && n.wrong === 0,
      });
    },
    // the house with the most trees within two tiles of it
    beside: function () {
      var c = held.camera,
        E = core().envService,
        B = core().buildingService,
        best = null,
        most = 0;

      for (var j = -40; j < 40; j++)
        for (var i = -40; i < 40; i++) {
          var t = tileOf(c.x + i, c.y + j),
            b = B.get(t);

          if (
            b === null ||
            b.tile !== t ||
            b.data.sizeX > 2 ||
            b.data.sizeY > 2 ||
            b.data.classCode === 1 ||
            b.data.classCode === 2 ||
            !b.getCity ||
            !b.getCity()
          )
            continue;

          var n = 0;

          for (var a = -2; a <= 1 + b.data.sizeX; a++)
            for (var d = -2; d <= 1 + b.data.sizeY; d++)
              if (E.getTree(tileOf(c.x + i + a, c.y + j + d)) !== null) n++;
          if (n > most) {
            most = n;
            best = [Math.floor(c.x + i), Math.floor(c.y + j)];
            target = t;
          }
        }

      return best;
    },
    blow: async function () {
      var F = v.felling.fells,
        B = core().buildingService,
        out = F.puffs.out,
        r = null,
        lay = 0;

      F.puffs.out = function (kind, x, y, z, now, vx, vy) {
        if (vx || vy) lay++;
        out.call(F.puffs, kind, x, y, z, now, vx, vy);
      };
      w.host.command(
        {
          type: "explode",
          city: core().cities.getCity(0).id(),
          tile: target,
        },
        (q) => {
          r = q;
        },
      );
      await till(() => r !== null, 10000);
      if (r.error) return { error: r.error };

      var tiles = (r.trees || []).map((t) => t.tile);

      // taken in at the next frame, and over a second later at the most
      await till(() => tiles.every((t) => F.on.has(t)) || lay > 0, 20000);

      var due = tiles.length === 0 ? 0 : lay > 0 ? tiles.length : F.on.size,
        done = await till(() => F.on.size === 0, 60000);

      await frames(3);
      await till(() => v.trees.stale.size === 0, 20000);
      await frames(2);
      delete F.puffs.out;

      var n = counts();

      return {
        error: 0,
        trees: tiles.length,
        due: due,
        fell: lay / 5,
        done: done,
        lying: tiles.filter(function (t) {
          var b = B.get(t);

          return b !== null && b.look && b.look.fallen;
        }).length,
        counts: n,
        drawn: n.drawn === n.core && n.wrong === 0,
      };
    },
  };
}
