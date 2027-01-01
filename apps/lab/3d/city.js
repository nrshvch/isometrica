/**
 * The spike's scene (go3d step 02): a generated city drawn from plain data -
 * ground in chunks (shared/mesh ground, coloured by plan.at), every building
 * a grey box (merged per chunk, or instanced), the cars of the trafficbed's
 * Bed driving the real traffic.js as one instance pool, one sun, one shadow
 * map, an orbit. ?seed=&size=&x=1|4|16 (the plan tiled) &layout=merged|
 * instanced|chunked &chunk=24 &cars=500 &hour=15 &cam=whole|corner.
 * Its numbers: go3d/steps/02-spike/REPORT.md, knowledge/threejs.md.
 */
import {
  Color,
  DirectionalLight,
  HemisphereLight,
  MeshLambertMaterial,
  Vector3,
} from "three";
import {
  ChunkBatch,
  InstancePool,
  Orbit,
  geometryOf,
  bufferBytes,
  mirror,
} from "engine/three";
import { ground, boxes, setBox, BOX_VERTICES } from "shared/mesh";
import generate from "isometrica/citygen/index";
import { info } from "isometrica/citygen/catalogue";
import BuildingData from "isometrica/data/buildings";
import { levelled, storeysOf, baseOf } from "isometrica/core/levels";
import { World, Bed, TYPES } from "isometrica/fixtures/trafficbed/bed";

// a ground step and a storey, in tiles (city-data.md, Units)
export var STEP = 0.25,
  STOREY = 0.375,
  // where citygen's own test puts its cities (city-sim-rules tools/citytest.mjs)
  NEAR = [31979, 27187];

// plan.at's colours: free, road, lot, water, kept
var GROUND = [
  [111, 143, 90],
  [70, 70, 74],
  [168, 152, 120],
  [64, 110, 160],
  [96, 120, 80],
];

// storeys where a kind's row has none: a guess, a box's worth
var GUESS = {
  house: 2,
  villa: 2,
  village: 1.5,
  oldtown: 3,
  shop: 1.5,
  store: 2,
  market: 1,
  church: 4,
  townhall: 4,
  square: 0.2,
  park: 0.2,
};

export function storeys(code) {
  var data = BuildingData[code];

  if (data.compound && levelled(data)) return storeysOf(data, baseOf(data));

  return GUESS[info(code).kind] || 2;
}

/**
 * The city as typed arrays, tiled n x n: corners (4 a tile, steps), tile
 * colours, and the buildings (x, y, w, h in tiles; base and top in world
 * units; a grey each; the catalogue code).
 */
export function cityData(plan, n) {
  var W = plan.w,
    H = plan.h,
    cols = W * n,
    rows = H * n,
    corners = new Int16Array(cols * rows * 4),
    colours = new Uint8Array(cols * rows * 3),
    standing = plan.standing(),
    count = standing.length * n * n,
    b = {
      count: count,
      x: new Int16Array(count),
      y: new Int16Array(count),
      w: new Uint8Array(count),
      h: new Uint8Array(count),
      base: new Float32Array(count),
      top: new Float32Array(count),
      grey: new Uint8Array(count),
      code: new Int32Array(count),
    },
    x,
    y,
    i,
    k;

  for (y = 0; y < H; y++)
    for (x = 0; x < W; x++) {
      var c = plan.ground.corners(plan.wx(x), plan.wy(y)),
        col = GROUND[plan.at(x, y)];

      for (var ty = 0; ty < n; ty++)
        for (var tx = 0; tx < n; tx++) {
          k = (ty * H + y) * cols + tx * W + x;
          corners.set(c, k * 4);
          colours.set(col, k * 3);
        }
    }

  k = 0;
  for (var t = 0; t < n * n; t++)
    for (i = 0; i < standing.length; i++, k++) {
      var s = standing[i],
        ox = (t % n) * W,
        oy = ((t / n) | 0) * H,
        g = (oy + s.y) * cols + ox + s.x,
        base =
          Math.max(
            corners[g * 4],
            corners[g * 4 + 1],
            corners[g * 4 + 2],
            corners[g * 4 + 3],
          ) * STEP;

      b.x[k] = ox + s.x;
      b.y[k] = oy + s.y;
      b.w[k] = s.w;
      b.h[k] = s.h;
      b.base[k] = base;
      b.top[k] = base + storeys(s.code) * STOREY;
      b.grey[k] = 150 + ((s.code * 37) % 60);
      b.code[k] = s.code;
    }

  return {
    cols: cols,
    rows: rows,
    corners: corners,
    colours: colours,
    buildings: b,
  };
}

// a building's box, inset a little so neighbours read apart
var INSET = 0.06;

function boxOf(b, i, cx, cz, bounds, o) {
  bounds[o] = b.x[i] - cx + INSET;
  bounds[o + 1] = b.base[i];
  bounds[o + 2] = b.y[i] - cz + INSET;
  bounds[o + 3] = b.x[i] + b.w[i] - cx - INSET;
  bounds[o + 4] = b.top[i];
  bounds[o + 5] = b.y[i] + b.h[i] - cz - INSET;
}

/** The buildings of each chunk, by the chunk their corner tile is in. */
export function byChunk(b, size, across) {
  var lists = new Map();

  for (var i = 0; i < b.count; i++) {
    var key = ((b.y[i] / size) | 0) * across + ((b.x[i] / size) | 0);

    if (!lists.has(key)) lists.set(key, []);
    lists.get(key).push(i);
  }

  return lists;
}

var UNIT = geometryOf(
  boxes(
    1,
    new Float32Array([0, 0, 0, 1, 1, 1]),
    new Uint8Array([255, 255, 255]),
  ),
);

/**
 * The scene. `custom`, given, builds the buildings instead of the layouts
 * here (go3d step 02b's detail scene): custom(scene, ctx) returns
 * {update(eye), edit(i), facts} and is handed the city's data and chunks.
 */
export function city(stage, params, custom) {
  var seed = +(params.get("seed") || 1),
    size = params.get("size") || "metropolis",
    x = +(params.get("x") || 1),
    n = Math.max(1, Math.round(Math.sqrt(x))),
    layout = params.get("layout") || "merged",
    C = +(params.get("chunk") || 24),
    carsPer = +(params.get("cars") || 500),
    hour = +(params.get("hour") || 15),
    // the plan's x, y as the world's: left-handed, under the stage's
    // mirror (packages/isometrica-view/src/view3d/space.js), the orbit's numbers the plan's too
    scene = stage.world,
    t0 = performance.now(),
    plan = generate({ size: size, seed: seed, near: NEAR }).plan,
    t1 = performance.now(),
    data = cityData(plan, n),
    cols = data.cols,
    rows = data.rows,
    across = Math.ceil(cols / C),
    down = Math.ceil(rows / C),
    b = data.buildings,
    material = new MeshLambertMaterial({ vertexColors: true }),
    groundBatch = new ChunkBatch(material, { receiveShadow: true }),
    buildingBatch = null,
    pools = [],
    chunkOf = byChunk(b, C, across),
    // where each building is drawn: its chunk and slot there
    slotOf = new Int32Array(b.count),
    keyOf = new Int32Array(b.count),
    geometries = new Map();

  // the ground, a mesh a chunk
  for (var cy = 0; cy < down; cy++)
    for (var cx = 0; cx < across; cx++) {
      var g = ground({
        corners: data.corners,
        colours: data.colours,
        cols: cols,
        rows: rows,
        x: cx * C,
        y: cy * C,
        w: Math.min(C, cols - cx * C),
        h: Math.min(C, rows - cy * C),
        scale: STEP,
      });

      groundBatch.set(cy * across + cx, g, cx * C, 0, cy * C);
    }
  scene.add(groundBatch.group);

  // the buildings
  var own = null;

  if (custom) {
    own = custom(scene, {
      plan: plan,
      data: data,
      n: n,
      C: C,
      across: across,
      down: down,
      chunkOf: chunkOf,
    });
  } else if (layout === "instanced") {
    var all = new InstancePool(UNIT, material, b.count, {
      colours: true,
      still: true,
      castShadow: true,
      receiveShadow: true,
    });

    for (var i = 0; i < b.count; i++) {
      all.pose(
        i,
        b.x[i] + INSET,
        b.base[i],
        b.y[i] + INSET,
        0,
        b.w[i] - 2 * INSET,
        b.top[i] - b.base[i],
        b.h[i] - 2 * INSET,
      );
      all.colour(i, b.grey[i] / 255, b.grey[i] / 255, b.grey[i] / 255);
      slotOf[i] = i;
    }
    all.commit(b.count);
    pools.push(all);
    scene.add(all.mesh);
  } else if (layout === "chunked") {
    chunkOf.forEach(function (list) {
      var pool = new InstancePool(UNIT, material, list.length, {
        colours: true,
        still: true,
        castShadow: true,
        receiveShadow: true,
      });

      list.forEach(function (i, s) {
        pool.pose(
          s,
          b.x[i] + INSET,
          b.base[i],
          b.y[i] + INSET,
          0,
          b.w[i] - 2 * INSET,
          b.top[i] - b.base[i],
          b.h[i] - 2 * INSET,
        );
        pool.colour(s, b.grey[i] / 255, b.grey[i] / 255, b.grey[i] / 255);
        slotOf[i] = s;
        keyOf[i] = pools.length;
      });
      pool.commit(list.length);
      pools.push(pool);
      scene.add(pool.mesh);
    });
  } else {
    buildingBatch = new ChunkBatch(material, {
      castShadow: true,
      receiveShadow: true,
    });
    chunkOf.forEach(function (list, key) {
      var cx = (key % across) * C,
        cz = ((key / across) | 0) * C,
        bounds = new Float32Array(list.length * 6),
        greys = new Uint8Array(list.length * 3);

      list.forEach(function (i, s) {
        boxOf(b, i, cx, cz, bounds, s * 6);
        greys.fill(b.grey[i], s * 3, s * 3 + 3);
        slotOf[i] = s;
        keyOf[i] = key;
      });

      var g = boxes(list.length, bounds, greys);

      geometries.set(key, g);
      buildingBatch.set(key, g, cx, 0, cz);
    });
    scene.add(buildingBatch.group);
  }

  // the cars: the real traffic on the base plan's roads, its cars shown in
  // every copy of the plan
  var roads = Object.keys(plan.roads).map(function (k) {
      var r = plan.roads[k];

      return [
        plan.wx(r.x),
        plan.wy(r.y),
        r.way,
        r.surface || 0,
        0,
        0,
        r.material,
      ];
    }),
    bed = new Bed(new World(roads), seed),
    kinds = ["car", "car", "small", "van", "lorry", "bus"];

  for (
    var tries = 0;
    tries < carsPer * 3 && bed.cars.length < carsPer;
    tries++
  ) {
    var at = roads[(tries * 7919) % roads.length];

    bed.add({
      at: [at[0], at[1]],
      then: "again",
      type: kinds[tries % kinds.length],
    });
  }

  var cars = bed.cars.length,
    copies = n * n,
    carPool = new InstancePool(UNIT, material, cars * copies, {
      colours: true,
      castShadow: true,
    });

  bed.cars.forEach(function (car, i) {
    var hue = new Color().setHSL((i * 0.137) % 1, 0.6, 0.5);

    for (var t = 0; t < copies; t++)
      carPool.colour(t * cars + i, hue.r, hue.g, hue.b);
  });
  scene.add(carPool.mesh);

  function heightAt(px, pz) {
    var tx = Math.min(cols - 1, Math.max(0, px | 0)),
      ty = Math.min(rows - 1, Math.max(0, pz | 0)),
      k = (ty * cols + tx) * 4,
      c = data.corners;

    return ((c[k] + c[k + 1] + c[k + 2] + c[k + 3]) / 4) * STEP;
  }

  function drive() {
    for (var i = 0; i < cars; i++) {
      var d = bed.cars[i].driver,
        type = TYPES[bed.cars[i].type],
        px = d.x - plan.ox,
        pz = d.y - plan.oy,
        yaw = Math.atan2(-d.hy, d.hx),
        y = heightAt(px, pz);

      for (var t = 0; t < copies; t++) {
        var ox = (t % n) * plan.w,
          oz = ((t / n) | 0) * plan.h,
          c = Math.cos(yaw),
          s = Math.sin(yaw);

        // the box's corner, so its middle is on the driver
        carPool.pose(
          t * cars + i,
          ox + px - (c * type.length + s * type.width) / 2,
          y,
          oz + pz - (c * type.width - s * type.length) / 2,
          yaw,
          type.length,
          0.25,
          type.width,
        );
      }
    }
    carPool.commit(cars * copies);
  }

  // the sun and sky
  var sun = new DirectionalLight(0xfff2dd, 2.6),
    sky = new HemisphereLight(0xbfd8ff, 0x445533, 0.9),
    az = ((hour - 6) / 12) * Math.PI,
    el = Math.max(0.15, Math.sin(((hour - 6) / 12) * Math.PI)) * 1.05,
    dir = [Math.cos(az) * Math.cos(el), Math.sin(el), 0.45 * Math.cos(el)];

  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0005;
  scene.add(sun, sun.target, sky);
  stage.scene.background = new Color(0x9ec5e8);

  // the camera: the whole city, a corner of it, or a few blocks near
  var cam = params.get("cam"),
    corner = cam === "corner" || cam === "near",
    span = Math.max(cols, rows),
    orbit = new Orbit(
      corner
        ? {
            left: true,
            x: +(params.get("cx") || (cam === "near" ? plan.w / 2 : 30)),
            z: +(params.get("cz") || (cam === "near" ? plan.h / 2 : 30)),
            yaw: 225,
            tilt: cam === "near" ? 45 : 40,
            distance: +(params.get("cd") || (cam === "near" ? 25 : 70)),
          }
        : {
            left: true,
            x: cols / 2,
            z: rows / 2,
            yaw: 30,
            tilt: 50,
            distance: span * 1.25,
            maxDistance: 6000,
          },
    );

  // the shadow map follows what is looked at, as wide as the view needs
  function place() {
    var r = Math.min(orbit.distance * 0.75, span),
      cam = sun.shadow.camera;

    orbit.apply(stage.camera);
    sun.target.position.set(orbit.x, 0, orbit.z);
    sun.position.set(
      orbit.x + dir[0] * r * 2,
      dir[1] * r * 2,
      orbit.z + dir[2] * r * 2,
    );
    cam.left = cam.bottom = -r;
    cam.right = cam.top = r;
    cam.near = 0.5;
    cam.far = r * 5;
    cam.updateProjectionMatrix();
  }
  place();

  var t2 = performance.now(),
    last = 0,
    EYE = new Vector3();

  // the eye in the plan's own axes, for the levels' distances
  function eye() {
    return mirror(EYE.copy(stage.camera.position));
  }

  drive();
  // the detail scene builds its levels lazily: the first frame's builds
  // count as building
  if (own) {
    orbit.apply(stage.camera);
    own.update(eye());
    t2 = performance.now();
  }

  function update(seconds) {
    var ms = seconds * 1000;

    while (last + 33 <= ms) {
      bed.step(33);
      last += 33;
    }
    drive();
    if (own && own.update(eye())) update.facts.bytes = own.base + own.held();
  }

  update.orbit = orbit;
  update.place = place;
  // for the measuring tool (apps/lab/tools/measure.mjs)
  update.facts = {
    size: size,
    x: copies,
    layout: layout,
    chunk: C,
    tiles: cols * rows,
    buildings: b.count,
    roads: roads.length * copies,
    cars: cars * copies,
    traffic: "Bed",
    generateMs: t1 - t0,
    buildMs: t2 - t1,
    bytes: bufferBytes(scene),
  };
  if (own) {
    // the ground's and the cars' bytes, and what the buildings hold, shown
    // or not
    own.base = bufferBytes(groundBatch.group) + bufferBytes(carPool.mesh);
    update.facts.layout = own.facts.layout;
    update.facts.own = own.facts;
    update.facts.bytes = own.base + own.held();
    update.edit = own.edit;
    update.key = own.key;
    update.readout = own.readout;
    update.levels = own.levels;
    return update;
  }

  // one building made taller, the way its layout has to: its chunk merged
  // again, its box rewritten in place, or its instance matrix
  update.edit = function (i, how) {
    b.top[i] += STOREY;
    if (layout === "merged") {
      var key = keyOf[i],
        list = chunkOf.get(key),
        cx = (key % across) * C,
        cz = ((key / across) | 0) * C;

      if (how === "remerge") {
        var bounds = new Float32Array(list.length * 6),
          greys = new Uint8Array(list.length * 3);

        list.forEach(function (j, s) {
          boxOf(b, j, cx, cz, bounds, s * 6);
          greys.fill(b.grey[j], s * 3, s * 3 + 3);
        });
        var g = boxes(list.length, bounds, greys);

        geometries.set(key, g);
        buildingBatch.set(key, g, cx, 0, cz);
        return (
          g.positions.byteLength +
          g.normals.byteLength +
          g.colors.byteLength +
          g.indices.byteLength
        );
      }
      var one = new Float32Array(6);

      boxOf(b, i, cx, cz, one, 0);
      setBox(
        geometries.get(key),
        slotOf[i],
        one,
        0,
        new Uint8Array([b.grey[i], b.grey[i], b.grey[i]]),
        0,
      );
      buildingBatch.touch(key, slotOf[i] * BOX_VERTICES, BOX_VERTICES, true);
      return BOX_VERTICES * (12 + 12 + 3);
    }
    var pool = pools[layout === "chunked" ? keyOf[i] : 0],
      s = slotOf[i];

    pool.pose(
      s,
      b.x[i] + INSET,
      b.base[i],
      b.y[i] + INSET,
      0,
      b.w[i] - 2 * INSET,
      b.top[i] - b.base[i],
      b.h[i] - 2 * INSET,
    );
    pool.commit(pool.count, s, 1);
    return 64;
  };

  return update;
}
