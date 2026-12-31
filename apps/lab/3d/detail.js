/**
 * Step 02b's scene: the spike's city (city.js: ground, cars, sun, orbit)
 * with stand-in buildings of detail (packages/isometrica-view/src/view3d/standin.js) and trees on free ground,
 * drawn by chunk at a level of detail for their distance (engine/three
 * ChunkLod): 0 full, 1 bands, 2 boxes, 3 the chunk's buildings as blocks.
 * ?parts=merged|instanced|batched|mixed - windows, chimneys and near trees
 * merged into the chunk, an InstancedMesh each a chunk, or one BatchedMesh;
 * mixed (the step's pick, the default): windows and trees instanced, chimneys merged;
 * ?lod=auto|0|1|2|3 (keys 0-3, a); ?px= the error in pixels a level may
 * make (2); ?lodpx= the screen height the levels are worked out for (the
 * canvas's, in CSS pixels); ?trees=5000 (a copy of the plan); ?budget= MB kept (256).
 * Its numbers: go3d/steps/02b-detail/REPORT.md, knowledge/threejs.md.
 */
import { BatchedMesh, Matrix4, MeshLambertMaterial } from "three";
import { ChunkLod, InstancePool, geometryOf } from "engine/three";
import { writer, reset, finish, addBox, addCone } from "shared/mesh";
import { info } from "isometrica/citygen/catalogue";
import { city, STEP, STOREY, storeys } from "./city.js";
import {
  standin,
  tree,
  Poses,
  partsOf,
  WINDOW,
  CHIMNEY,
  TREES,
} from "isometrica-view/view3d/standin";

// the error each level makes, in world units (a tile is 1): 0 to 1 loses
// frames, sills and window depth; 1 to 2 the storey bands and roofs; 2 to
// 3 the gaps between buildings (blocks of CELL tiles)
export var ERRORS = [0.04, 0.19, 1];
var CELL = 4,
  INSET = 0.06,
  PITCHED = { house: 1, villa: 1, village: 1, oldtown: 1, church: 1 };

/** Where each level ends, in world units from the camera. */
export function limitsFor(fovDegrees, screenHeight, px) {
  var perPixel = (2 * Math.tan((fovDegrees * Math.PI) / 360)) / screenHeight;

  return ERRORS.map(function (e) {
    return e / (px * perPixel);
  });
}

// a cheap hash of a tile, 0..1
function hash(x, y, k) {
  var h = Math.imul(x * 374761393 + y * 668265263 + k * 2147483647, 1274126177);

  h = Math.imul(h ^ (h >>> 13), 1103515245);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function detail(stage, params) {
  // the layout's chunks (knowledge/threejs.md), unless asked otherwise
  if (!params.has("chunk")) params.set("chunk", "48");
  return city(stage, params, function (scene, ctx) {
    return build(stage, params, scene, ctx);
  });
}

function build(stage, params, scene, ctx) {
  var parts = params.get("parts") || "mixed",
    lodParam = params.get("lod") || "auto",
    px = +(params.get("px") || 2),
    // CSS pixels: a level's error is measured against what the eye sees,
    // whatever the device's pixel ratio
    screenH = +(
      params.get("lodpx") ||
      stage.renderer.domElement.height / stage.renderer.getPixelRatio()
    ),
    budget = +(params.get("budget") || 256) * 1048576,
    perCopy = +(params.get("trees") || 5000),
    data = ctx.data,
    b = data.buildings,
    plan = ctx.plan,
    C = ctx.C,
    across = ctx.across,
    n = ctx.n,
    count = b.count,
    // each building's walls, base, storeys, roof and seed
    o = {
      x0: new Float32Array(count),
      z0: new Float32Array(count),
      x1: new Float32Array(count),
      z1: new Float32Array(count),
      base: new Float32Array(count),
      storeys: new Float32Array(count),
      pitched: new Uint8Array(count),
      seed: new Uint32Array(count),
    },
    one = {},
    material = new MeshLambertMaterial({ vertexColors: true }),
    i;

  for (i = 0; i < count; i++) {
    var kind = info(b.code[i]).kind,
      st = storeys(b.code[i]);

    o.x0[i] = b.x[i] + INSET;
    o.z0[i] = b.y[i] + INSET;
    o.x1[i] = b.x[i] + b.w[i] - INSET;
    o.z1[i] = b.y[i] + b.h[i] - INSET;
    o.base[i] = b.base[i];
    o.storeys[i] = st;
    o.pitched[i] = PITCHED[kind] && b.w[i] * b.h[i] <= 6 && st <= 4 ? 1 : 0;
    o.seed[i] = (hash(b.x[i], b.y[i], b.code[i]) * 65536) | 0;
  }

  // building i as standin()'s record, relative to its chunk's corner
  function view(i, cx, cz) {
    one.x0 = o.x0[i] - cx;
    one.z0 = o.z0[i] - cz;
    one.x1 = o.x1[i] - cx;
    one.z1 = o.z1[i] - cz;
    one.base = o.base[i];
    one.storey = STOREY;
    one.storeys = o.storeys[i];
    one.pitched = o.pitched[i];
    one.seed = o.seed[i];
    one.grey = b.grey[i];
    return one;
  }

  // trees on free ground (plan.at 0), about perCopy a copy of the plan
  var free = [];

  for (var ty = 0; ty < plan.h; ty++)
    for (var tx = 0; tx < plan.w; tx++)
      if (plan.at(tx, ty) === 0) free.push(tx, ty);

  var each = perCopy / Math.max(1, free.length / 2),
    T = { x: [], y: [], z: [], s: [] };

  for (var f = 0; f < free.length; f += 2)
    for (var k = 0; k < Math.ceil(each); k++) {
      if (hash(free[f], free[f + 1], k + 7) >= each - k) continue;
      for (var t = 0; t < n * n; t++) {
        var gx =
            (t % n) * plan.w +
            free[f] +
            0.2 +
            0.6 * hash(free[f], free[f + 1], k + 11),
          gz =
            ((t / n) | 0) * plan.h +
            free[f + 1] +
            0.2 +
            0.6 * hash(free[f], free[f + 1], k + 13),
          c = data.corners,
          g = ((gz | 0) * data.cols + (gx | 0)) * 4;

        T.x.push(gx);
        T.z.push(gz);
        T.y.push(((c[g] + c[g + 1] + c[g + 2] + c[g + 3]) / 4) * STEP);
        T.s.push(0.7 + 0.6 * hash(free[f], free[f + 1], k + 17));
      }
    }
  var trees = T.x.length,
    treesOf = new Map();

  for (i = 0; i < trees; i++) {
    var key = ((T.z[i] / C) | 0) * across + ((T.x[i] / C) | 0);

    if (!treesOf.has(key)) treesOf.set(key, []);
    treesOf.get(key).push(i);
  }

  // the chunks: every key with buildings or trees, its bounds
  var keys = Array.from(
      new Set([...ctx.chunkOf.keys(), ...treesOf.keys()]),
    ).sort(function (a, z) {
      return a - z;
    }),
    chunkKey = new Int32Array(keys.length),
    chunkOfBuilding = new Int32Array(count),
    w = writer(1 << 16, 1 << 17),
    poses = [],
    lod = new ChunkLod({
      material: material,
      limits: limitsFor(stage.camera.fov, screenH, px),
      hysteresis: 0.1,
      budget: budget,
      castShadow: true,
      // the far blocks cast no shadow: a call and their triangles saved
      shadowLevels: 3,
      receiveShadow: true,
      build: chunkLevel,
      onShow: shown,
    });

  keys.forEach(function (key, c) {
    var cx = (key % across) * C,
      cz = ((key / across) | 0) * C,
      lo = Infinity,
      hi = 0;

    (ctx.chunkOf.get(key) || []).forEach(function (i) {
      chunkOfBuilding[i] = c;
      lo = Math.min(lo, o.base[i]);
      hi = Math.max(hi, o.base[i] + (o.storeys[i] + 1) * STOREY);
    });
    (treesOf.get(key) || []).forEach(function (i) {
      lo = Math.min(lo, T.y[i]);
      hi = Math.max(hi, T.y[i] + 1.3);
    });
    chunkKey[c] = key;
    lod.add(cx, 0, cz, cx, lo, cz, cx + C, hi, cz + C);
    poses.push(null);
  });
  scene.add(lod.group);

  // a chunk's level as one geometry; at level 0 with parts kept apart,
  // their poses into poses[c]
  function chunkLevel(c, level) {
    var key = chunkKey[c],
      cx = (key % across) * C,
      cz = ((key / across) | 0) * C,
      list = ctx.chunkOf.get(key) || [],
      tlist = treesOf.get(key) || [],
      apart = level === 0 && parts !== "merged",
      p = apart
        ? {
            windows: new Poses(),
            chimneys: parts === "mixed" ? null : new Poses(),
            trees: new Poses(),
          }
        : null,
      j;

    reset(w);
    if (level === 3) blocks(w, list, tlist, cx, cz);
    else {
      for (j = 0; j < list.length; j++)
        standin(w, level, view(list[j], cx, cz), p);
      for (j = 0; j < tlist.length; j++) {
        var ti = tlist[j];

        if (p)
          p.trees.push(
            T.x[ti] - cx,
            T.y[ti],
            T.z[ti] - cz,
            0,
            T.s[ti],
            T.s[ti],
            T.s[ti],
          );
        else tree(w, level, T.x[ti] - cx, T.y[ti], T.z[ti] - cz, T.s[ti]);
      }
    }
    if (p) {
      poses[c] = p;
      if (parts !== "batched") pooled(c, p, cx, cz);
      else batch(c, p, cx, cz);
    }
    return finish(w);
  }

  // level 3: buildings by CELL x CELL tiles as one block each (their
  // bounds, the tallest), trees as one cone a cell with any
  function blocks(w, list, tlist, cx, cz) {
    var cells = new Map(),
      j,
      e;

    for (j = 0; j < list.length; j++) {
      var i = list[j],
        q = (((o.z0[i] - cz) / CELL) | 0) * 64 + (((o.x0[i] - cx) / CELL) | 0);

      e = cells.get(q);
      if (!e)
        cells.set(
          q,
          (e = [
            Infinity,
            Infinity,
            Infinity,
            -Infinity,
            -Infinity,
            -Infinity,
            0,
            0,
          ]),
        );
      e[0] = Math.min(e[0], o.x0[i] - cx);
      e[1] = Math.min(e[1], o.base[i]);
      e[2] = Math.min(e[2], o.z0[i] - cz);
      e[3] = Math.max(e[3], o.x1[i] - cx);
      e[4] = Math.max(e[4], o.base[i] + Math.max(0.05, o.storeys[i]) * STOREY);
      e[5] = Math.max(e[5], o.z1[i] - cz);
      e[6] += b.grey[i];
      e[7]++;
    }
    cells.forEach(function (e) {
      var g = (e[6] / e[7]) | 0;

      addBox(w, e[0], e[1], e[2], e[3], e[4], e[5], g, g, g);
    });
    var woods = new Map();

    for (j = 0; j < tlist.length; j++) {
      var ti = tlist[j],
        r = (((T.z[ti] - cz) / CELL) | 0) * 64 + (((T.x[ti] - cx) / CELL) | 0);

      e = woods.get(r);
      if (!e) woods.set(r, (e = [0, 0, 0, 0]));
      e[0] += T.x[ti] - cx;
      e[1] += T.y[ti];
      e[2] += T.z[ti] - cz;
      e[3]++;
    }
    woods.forEach(function (e) {
      var s = Math.min(2, Math.sqrt(e[3]) * 0.6);

      addCone(
        w,
        e[0] / e[3],
        e[1] / e[3],
        e[2] / e[3],
        0.4 * s,
        s * 1.3,
        3,
        70,
        120,
        70,
      );
    });
  }

  // parts as an InstancedMesh each a chunk (windows cast no shadow)
  var pools = [],
    pmaterial = new MeshLambertMaterial({ vertexColors: true }),
    units = [geometryOf(WINDOW), geometryOf(CHIMNEY), geometryOf(TREES[0])];

  function pooled(c, p, cx, cz) {
    var lists = [p.windows, p.chimneys, p.trees];

    if (!pools[c]) pools[c] = [];
    lists.forEach(function (list, u) {
      var pool = pools[c][u];

      if (!list) return;
      if (pool && pool.capacity < list.n) {
        scene.remove(pool.mesh);
        pool.dispose();
        pool = null;
      }
      if (!pool) {
        if (!list.n) return;
        pool = pools[c][u] = new InstancePool(
          units[u],
          pmaterial,
          Math.ceil(list.n * 1.25),
          {
            still: true,
            castShadow: u !== 0,
            receiveShadow: true,
          },
        );
        pool.mesh.visible = false;
        scene.add(pool.mesh);
      }
      for (var j = 0; j < list.n; j++) {
        var a = list.a,
          q = j * 7;

        pool.pose(
          j,
          cx + a[q],
          a[q + 1],
          cz + a[q + 2],
          a[q + 3],
          a[q + 4],
          a[q + 5],
          a[q + 6],
        );
      }
      pool.commit(list.n);
    });
  }

  // parts as one BatchedMesh for the whole city: an instance each, the
  // chunk's made visible with its level 0
  var batched = null,
    ids = [],
    geometryIds = null,
    M = new Matrix4();

  // the windows of every building's level 0
  var windows = 0;

  for (i = 0; i < count; i++) windows += partsOf(view(i, 0, 0)).windows;

  // triangles a building takes at each level (least, mean, most), for the
  // one plan only: what the budgets are written from
  var perLevel = [];

  for (var lv = 0; n === 1 && lv < 3; lv++) {
    var least = Infinity,
      biggest = 0,
      sum = 0;

    for (i = 0; i < count; i++) {
      reset(w);
      var tris = standin(w, lv, view(i, 0, 0), null);

      if (o.storeys[i] >= 1) least = Math.min(least, tris);
      biggest = Math.max(biggest, tris);
      sum += tris;
    }
    perLevel.push([least, Math.round(sum / count), biggest]);
  }
  if (parts === "batched") {
    var most = trees + count * 2 + windows;
    batched = new BatchedMesh(
      most,
      units.reduce(function (s, u) {
        return s + u.attributes.position.count;
      }, 0),
      units.reduce(function (s, u) {
        return s + u.index.count;
      }, 0),
      new MeshLambertMaterial({ vertexColors: true }),
    );
    // opaque: drawn in any order, no sort a frame
    batched.sortObjects = false;
    batched.castShadow = true;
    batched.receiveShadow = true;
    geometryIds = units.map(function (u) {
      return batched.addGeometry(u);
    });
    scene.add(batched);
  }

  function batch(c, p, cx, cz) {
    var mine = ids[c] || [],
      lists = [p.windows, p.chimneys, p.trees];

    for (var j = 0; j < mine.length; j++) batched.deleteInstance(mine[j]);
    mine = ids[c] = [];
    lists.forEach(function (list, u) {
      for (var j = 0; j < list.n; j++) {
        var a = list.a,
          q = j * 7,
          cs = Math.cos(a[q + 3]),
          sn = Math.sin(a[q + 3]),
          id = batched.addInstance(geometryIds[u]);

        // InstancePool.pose's matrix, column-major
        M.elements.set([
          cs * a[q + 4],
          0,
          -sn * a[q + 4],
          0,
          0,
          a[q + 5],
          0,
          0,
          sn * a[q + 6],
          0,
          cs * a[q + 6],
          0,
          cx + a[q],
          a[q + 1],
          cz + a[q + 2],
          1,
        ]);
        batched.setMatrixAt(id, M);
        batched.setVisibleAt(id, false);
        mine.push(id);
      }
    });
  }

  function shown(c, level) {
    if (pools[c])
      pools[c].forEach(function (pool) {
        if (pool) pool.mesh.visible = level === 0;
      });
    if (parts === "batched" && ids[c])
      for (var j = 0; j < ids[c].length; j++)
        batched.setVisibleAt(ids[c][j], level === 0);
  }

  function force(k) {
    lod.force(k);
    lodParam = k < 0 ? "auto" : String(k);
  }
  if (lodParam !== "auto") lod.force(+lodParam);

  function partBytes() {
    var n = 0;

    pools.forEach(function (list) {
      (list || []).forEach(function (pool) {
        if (pool) n += pool.mesh.instanceMatrix.array.byteLength;
      });
    });
    if (batched) {
      n += batched._matricesTexture.image.data.byteLength;
      n += batched._indirectTexture.image.data.byteLength;
      for (var a in batched.geometry.attributes)
        n += batched.geometry.attributes[a].array.byteLength;
      n += batched.geometry.index.array.byteLength;
    }
    return n;
  }

  var self = {
    facts: {
      layout: "detail " + parts + " lod " + lodParam,
      trees: trees,
      windows: windows,
      perLevel: perLevel,
      limits: Array.from(lod.limits),
    },
    update: function (eye) {
      return lod.update(eye.x, eye.y, eye.z) > 0;
    },
    held: function () {
      return lod.bytes + partBytes();
    },
    // one building a storey taller: a building in a chunk shown at the
    // finest level there is; its chunk built again (and its parts)
    edit: function (j) {
      var finest = Math.min.apply(
          null,
          Array.from(lod.shown.subarray(0, lod.count)),
        ),
        pick = [];

      for (var q = 0; q < count; q++)
        if (lod.shown[chunkOfBuilding[q]] === finest) pick.push(q);

      var i = pick[j % pick.length],
        c = chunkOfBuilding[i];

      o.storeys[i] += 1;
      var bytes = lod.invalidate(c);

      if (finest === 0 && pools[c])
        pools[c].forEach(function (pool) {
          if (pool) bytes += pool.count * 64;
        });
      if (parts === "batched" && finest === 0)
        bytes +=
          batched._matricesTexture.image.data.byteLength +
          batched._indirectTexture.image.data.byteLength;
      return bytes;
    },
    key: function (k) {
      if (k >= "0" && k <= "3") force(+k);
      if (k === "a") force(-1);
    },
    levels: function () {
      return lod.stats().at.join("/");
    },
    readout: function () {
      var s = lod.stats();

      return (
        "levels 0-3: " +
        s.at.join(" / ") +
        " chunks (" +
        lodParam +
        "; keys 0-3, a)\n" +
        parts +
        " parts, " +
        (self.held() / 1048576).toFixed(1) +
        " MB of buildings"
      );
    },
    lod: lod,
  };

  return self;
}
