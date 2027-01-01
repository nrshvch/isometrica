/**
 * The animals on 3D: the cows and sheep of every farm near the point looked
 * at and the wild bears of the regions there (view/herds: 2D's records,
 * pens, ranges and walking), stepped
 * and drawn only while the view is near enough to see them - an
 * InstancePool a herd (cows, sheep: animalmodels.js herdModel, an
 * instance's `posed` its pose and which of the herd's two coats, put on
 * in the vertex shader), on the farm's ground, turned the way each faces. A farm's pens are its look's (shared/gen/houses
 * pensOf), turned with it, as 2D's client/compoundbuilding put them
 * together. See the generators skill, roads-vehicles-smoke.md (Animals).
 */
import {
  Box3,
  BufferAttribute,
  DynamicDrawUsage,
  Frustum,
  Group,
  InstancedBufferAttribute,
  Matrix4,
  MeshDepthMaterial,
  MeshLambertMaterial,
  RGBADepthPacking,
} from "three";
import { InstancePool, geometryOf } from "engine/three";
import Herds from "../view/herds";
import { KINDS as GEN } from "isometrica/shared/gen/animals";
import { housesOf, pensOf } from "isometrica/shared/gen/houses";
import Terrain from "isometrica/core/terrain";
import TerrainType from "isometrica/core/terraintype";
import Climate from "isometrica/core/climate";
import BuildingState from "isometrica/core/buildingstate";
import Rotation from "isometrica/core/rotation";
import { regionOf, SIZE as REGION } from "isometrica/core/persistence/regions";
import { STEP } from "./ground";
import { groundAt } from "./treemesh";
import { MIRROR } from "./space";
import { MODELS, lookOf } from "./buildings";
import { KINDS, HERDS, herdModel } from "./animalmodels";

// the orbit distance past which no animal is stepped or drawn (one is a
// pixel or two by then), tiles; how far round the point looked at farms
// have theirs out, regions; how often the farms there are read, ms
var FAR = 70,
  REACH = 2,
  EVERY = 700,
  CAPACITY = 32,
  // how far one moves on the screen before it is drawn again, CSS px
  MOVED_PX = 0.5,
  // a step at most, ms: not a long pause all at once, or they would walk
  // through one another (2D)
  STEP_MOST = 100,
  // how far out of sight a pen may be and its animals still drawn, tiles:
  // their shadows reach into the picture under a low sun
  SHADE = 1.5,
  // an animal's height, tiles, at the most
  HIGH = 0.4,
  UNITS = 32;

// the pool each of view/herds' kinds is in, and which of its coats
var NAMES = Object.keys(HERDS),
  POOL = KINDS.map(function (kind) {
    return NAMES.findIndex(function (name) {
      return HERDS[name].indexOf(kind) >= 0;
    });
  }),
  COAT = KINDS.map(function (kind, i) {
    return HERDS[NAMES[POOL[i]]].indexOf(kind);
  });

// an instance's pose and coat put on: `posed` = pose + 4 * coat
function posed(coloured) {
  return function (shader) {
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        "attribute float posed;\nattribute vec3 to1;\nattribute vec3 to2;\n" +
          "attribute vec3 to3;\n" +
          (coloured ? "attribute vec3 colorb;\n" : "") +
          "#include <common>",
      )
      .replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\n" +
          "float coat = step(3.5, posed);\n" +
          "float pose = posed - 4.0 * coat;\n" +
          "transformed += pose < 0.5 ? vec3(0.0) : pose < 1.5 ? to1 : pose < 2.5 ? to2 : to3;",
      );
    if (coloured)
      shader.vertexShader = shader.vertexShader.replace(
        "#include <color_vertex>",
        "#include <color_vertex>\n" +
          "vColor.rgb = mix(vColor.rgb, colorb, step(3.5, posed));",
      );
  };
}

export default function Animals(core) {
  this.core = core;
  this.herds = new Herds(GEN, landOf(core));
  this.group = new Group();
  this.material = new MeshLambertMaterial({ vertexColors: true });
  this.material.onBeforeCompile = posed(true);
  this.material.customProgramCacheKey = function () {
    return "view3d-animals";
  };
  // the shadow pass's own, in the same pose
  this.depth = new MeshDepthMaterial({ depthPacking: RGBADepthPacking });
  this.depth.onBeforeCompile = posed(false);
  this.depth.customProgramCacheKey = function () {
    return "view3d-animals-depth";
  };
  // a pool a herd, made when its first animal is out
  this.pools = NAMES.map(function () {
    return null;
  });
  // the farms whose pens are out, by tile; when they were last read and
  // the herds last stepped, ms
  this.farms = new Set();
  // the regions whose wild ones are out
  this.regions = new Set();
  // the two sets of the time before, to read the next into (farmsNear)
  this.farmsWas = new Set();
  this.regionsWas = new Set();
  // each farm's pens in the world, by its tile, and the reads so far
  this.farmPens = new Map();
  this.reads = 0;
  this.read = -Infinity;
  this.stepped = 0;
  this.near = false;
  this.count = 0;
  this.all = 0;
  // where each was drawn: x, y, heading, pose
  this.drawn = new Float32Array(CAPACITY * 4);
  // by pen slot (view/herds): whether it is in sight, this frame and last
  this.shown = new Uint8Array(16);
  this.pens = 0;
}

// the ground the wild ones range over (view/herds): a tile's climate and
// whether anyone cleared it, and how high it stands under a point - as it
// is drawn, a tile's four corners (the middle of tile x, y is x, y)
function landOf(core) {
  var terrain = core.terrain;

  return {
    zone: function (tx, ty) {
      return Climate.zoneAt(tx, ty).id;
    },
    // how much snow lies on what stands there, 0..1
    snow: function (tx, ty) {
      return Climate.snowAt(tx, ty);
    },
    cleared: function (tx, ty) {
      return !!terrain.clearedTiles[Terrain.convertToIndex(tx, ty)];
    },
    dry: function (tx, ty) {
      return (
        terrain.getTerrainType(Terrain.convertToIndex(tx, ty)) ===
        TerrainType.grass
      );
    },
    height: function (x, y) {
      return groundAt(terrain, x, y) / STEP;
    },
  };
}

var FRUSTUM = new Frustum(),
  M = new Matrix4(),
  BOX = new Box3();

// The pens in the camera's sight (or near enough to cast into it), a
// byte a pen slot into self.shown: a pen's box against the frustum in the
// world's own axes (space.js), not an animal at a time. True when any
// pen came into sight or left it.
// @hot every frame, a pen
function sight(self, camera) {
  var herds = self.herds,
    boxes = herds.boxes,
    n = herds.grass.length,
    changed = false,
    seen = 0;

  // alloc: more pens than ever before, doubled
  if (n > self.shown.length) {
    var grown = new Uint8Array(n * 2);

    grown.set(self.shown);
    self.shown = grown;
  }
  camera.updateMatrixWorld();
  M.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  M.multiply(MIRROR);
  FRUSTUM.setFromProjectionMatrix(M);
  for (var p = 0; p < n; p++) {
    var on = 0;

    // the wild ones on their own, not all of the region they range over
    if (herds.grass[p] && herds.ranges(p)) on = inSight(herds, p) ? 1 : 0;
    else if (herds.grass[p]) {
      var k = p * 5,
        y = boxes[k + 4] * STEP;

      // (the middle of tile x, y is x + 0.5, y + 0.5 of the scene)
      BOX.min.set(boxes[k] + 0.5 - SHADE, y, boxes[k + 2] + 0.5 - SHADE);
      BOX.max.set(
        boxes[k + 1] + 0.5 + SHADE,
        y + HIGH,
        boxes[k + 3] + 0.5 + SHADE,
      );
      on = FRUSTUM.intersectsBox(BOX) ? 1 : 0;
    }
    if (self.shown[p] !== on) changed = true;
    self.shown[p] = on;
    seen += on;
  }
  self.pens = seen;
  return changed;
}

// whether any animal of range p is in sight (FRUSTUM)
// @hot every frame, a wild one
function inSight(herds, p) {
  var a = herds.animals,
    cols = a.cols,
    herd = herds.herd[p];

  for (var i = 0; i < herd.length; i++) {
    var s = a.slot(herd[i]),
      x = cols.x[s] + 0.5,
      z = cols.y[s] + 0.5,
      y = cols.z[s] * STEP;

    BOX.min.set(x - SHADE, y, z - SHADE);
    BOX.max.set(x + SHADE, y + HIGH, z + SHADE);
    if (FRUSTUM.intersectsBox(BOX)) return true;
  }
  return false;
}

// pool p made, or made bigger, its instances kept
function grow(self, p, capacity) {
  var kind = self.pools[p],
    posed = new InstancedBufferAttribute(new Float32Array(capacity), 1);

  posed.setUsage(DynamicDrawUsage);
  if (kind === null) {
    var g = herdModel(NAMES[p]);

    kind = { geometry: geometryOf(g), pool: null, posed: null, n: 0 };
    kind.geometry.setAttribute(
      "colorb",
      new BufferAttribute(g.colorsb, 3, true),
    );
    kind.geometry.setAttribute("to1", new BufferAttribute(g.to1, 3));
    kind.geometry.setAttribute("to2", new BufferAttribute(g.to2, 3));
    kind.geometry.setAttribute("to3", new BufferAttribute(g.to3, 3));
    kind.pool = new InstancePool(kind.geometry, self.material, capacity, {
      castShadow: true,
      receiveShadow: true,
    });
    kind.pool.mesh.customDepthMaterial = self.depth;
    self.group.add(kind.pool.mesh);
    self.pools[p] = kind;
  } else {
    // the old pool's mesh out of the scene and let go (engine/three grown)
    posed.array.set(kind.posed.array);
    kind.pool = kind.pool.grown(capacity);
  }
  kind.posed = posed;
  kind.geometry.setAttribute("posed", posed);
  return kind;
}

/**
 * A farm's pens in the world: its look's houses' (pensOf: units on the
 * footprint as painted), turned with it, [{kind, n, rects: [x0, x1, y0,
 * y1]}] in tiles, the middle of a tile a whole number (2D's
 * compoundbuilding pens).
 */
export function pensFor(look, sizeX, sizeY, turns, tx, ty) {
  var X = sizeX * UNITS,
    Y = sizeY * UNITS,
    out = [];

  function turned(x, y) {
    var at = [
      [x, y],
      [y, X - x],
      [X - x, Y - y],
      [Y - y, x],
    ][turns & 3];

    return [at[0] / UNITS - 0.5 + tx, at[1] / UNITS - 0.5 + ty];
  }

  housesOf(look).forEach(function (h) {
    pensOf(h.id).forEach(function (pen) {
      out.push({
        kind: pen.kind,
        n: pen.n,
        rects: pen.rects.map(function (r) {
          var a = turned(r[0] + h.x * UNITS, r[2] + h.y * UNITS),
            b = turned(r[1] + h.x * UNITS, r[3] + h.y * UNITS);

          return [
            Math.min(a[0], b[0]),
            Math.max(a[0], b[0]),
            Math.min(a[1], b[1]),
            Math.max(a[1], b[1]),
          ];
        }),
      });
    });
  });
  return out;
}

var CORNERS = [0, 0, 0, 0];

// the ground a building stands on, steps: its own surface where it keeps
// one, else the highest corner under it (buildings.js)
function floorOf(terrain, b) {
  if (Array.isArray(b.surface)) return Math.max.apply(null, b.surface);

  var sx = Rotation.sizeX(b.data, b.rotation),
    sy = Rotation.sizeY(b.data, b.rotation),
    high = -Infinity;

  for (var j = 0; j < sy; j++)
    for (var i = 0; i < sx; i++) {
      var c = terrain.tileCorners(Terrain.off(b.tile, i, j), CORNERS);

      high = Math.max(high, c[0], c[1], c[2], c[3]);
    }
  return high;
}

// a farm's pens in the world as last worked out: the same array as long as
// it has the same look turned the same way, so that the herds know them at a
// glance (view/herds penned) and no house is painted to ask for them again
function pensAt(self, b, look, gen) {
  var data = b.data,
    turns = Rotation.turns(b.rotation),
    had = self.farmPens.get(b.tile);

  if (had === undefined) {
    had = { look: null, data: null, turns: -1, pens: null, read: 0 };
    self.farmPens.set(b.tile, had);
  }
  if (had.look !== look || had.data !== data || had.turns !== turns) {
    had.look = look;
    had.data = data;
    had.turns = turns;
    had.pens = pensFor(
      look,
      data.sizeX,
      data.sizeY,
      turns,
      Terrain.extractX(b.tile),
      Terrain.extractY(b.tile),
    );
  }
  had.read = gen;
  return had.pens;
}

// the farms standing within REACH regions of x, y: their pens out, the
// others' let go (now and then: EVERY)
function farmsNear(self, x, y) {
  var buildings = self.core.buildings,
    terrain = self.core.terrain,
    gen = ++self.reads,
    // last time's sets, emptied, for this time's
    seen = self.farmsWas,
    regions = self.regionsWas,
    was;

  seen.clear();
  regions.clear();
  for (var j = -REACH; j <= REACH; j++)
    for (var i = -REACH; i <= REACH; i++) {
      var region = regionOf(x + i * REGION, y + j * REGION),
        list = buildings.inRegion(region);

      regions.add(region);
      self.herds.roam(region);

      for (var k = 0; k < list.length; k++) {
        var b = list[k],
          data = b.data;

        if (
          MODELS[data.buildingCode] === undefined ||
          b.getState() === BuildingState.underConstruction ||
          b.getState() === BuildingState.ruin
        )
          continue;

        var pens = pensAt(
          self,
          b,
          lookOf(b.look, b.tile, data.buildingCode),
          gen,
        );

        if (pens.length === 0) continue;
        seen.add(b.tile);
        // on the lot's grass, a unit over the farm's ground (2D)
        self.herds.penned(b.tile, pens, floorOf(terrain, b) + 1 / UNITS / STEP);
      }
    }
  was = self.farms;
  for (var tile of was) if (!seen.has(tile)) self.herds.release(tile);
  self.farms = seen;
  self.farmsWas = was;
  was = self.regions;
  for (var left of was) if (!regions.has(left)) self.herds.tame(left);
  self.regions = regions;
  self.regionsWas = was;
  // and the pens of what was not read this time forgotten
  for (var kept of self.farmPens)
    if (kept[1].read !== gen) self.farmPens.delete(kept[0]);
}

/**
 * A frame: with the eye within FAR of the point x, y looked at (tiles),
 * the farms round it read now and then, their animals stepped by the time
 * gone since (now, ms) and written to their pools if any moved by
 * MOVED_PX at scale (CSS px a tile) or changed its pose: true when
 * something was drawn anew. Only the pens in the camera's sight are drawn
 * (sight), in the shadow pass too; all are stepped.
 * @hot every frame, every animal
 */
Animals.prototype.update = function (now, x, y, distance, scale, camera) {
  if (distance > FAR) {
    if (!this.near) return false;
    this.near = false;
    this.group.visible = false;
    return true;
  }

  var changed = !this.near;

  this.near = true;
  this.group.visible = true;
  // cold: now and then
  if (now - this.read >= EVERY) {
    this.read = now;
    farmsNear(this, Math.round(x), Math.round(y));
  }

  var herds = this.herds,
    animals = herds.animals,
    n = animals.count;

  if (this.stepped > 0 && n > 0)
    herds.step(Math.min(now - this.stepped, STEP_MOST));
  this.stepped = now;
  if (n === 0 && this.count === 0) return changed;
  // alloc: more animals than ever before
  if (n * 4 > this.drawn.length) {
    this.drawn = new Float32Array(n * 8);
    changed = true;
  }

  var c = animals.cols,
    live = animals.live,
    drawn = this.drawn,
    i,
    s;

  var shown = this.shown;

  changed = sight(this, camera) || changed || n !== this.all;
  for (i = 0; i < n && !changed; i++) {
    s = live[i];
    if (!shown[c.pen[s]]) continue;
    changed =
      Math.abs(drawn[i * 4] - c.x[s]) * scale >= MOVED_PX ||
      Math.abs(drawn[i * 4 + 1] - c.y[s]) * scale >= MOVED_PX ||
      drawn[i * 4 + 2] !== c.heading[s] ||
      drawn[i * 4 + 3] !== c.kind[s] * 8 + herds.poseOf(s);
  }
  if (!changed) return false;

  var pools = this.pools;

  for (i = 0; i < pools.length; i++) if (pools[i] !== null) pools[i].n = 0;
  var count = 0;

  for (i = 0; i < n; i++) {
    s = live[i];
    if (!shown[c.pen[s]]) continue;
    count++;

    var kind = c.kind[s],
      pose = herds.poseOf(s),
      p = POOL[kind],
      of = pools[p],
      k;

    // cold: a herd's first animal
    if (of === null) of = grow(this, p, CAPACITY);
    k = of.n++;
    // cold: more of a herd than ever before, doubled
    if (k >= of.pool.capacity) of = grow(this, p, of.pool.capacity * 2);
    of.posed.array[k] = pose + 4 * COAT[kind];
    // the middle of tile x, y is x + 0.5, y + 0.5 of the scene; a heading
    // anticlockwise from +x is a turn the other way about the scene's up
    of.pool.pose(
      k,
      c.x[s] + 0.5,
      c.z[s] * STEP,
      c.y[s] + 0.5,
      -c.heading[s],
      1,
      1,
      1,
    );
    drawn[i * 4] = c.x[s];
    drawn[i * 4 + 1] = c.y[s];
    drawn[i * 4 + 2] = c.heading[s];
    drawn[i * 4 + 3] = kind * 8 + pose;
  }
  for (i = 0; i < pools.length; i++) {
    if (pools[i] === null) continue;
    pools[i].pool.commit(pools[i].n);
    pools[i].posed.needsUpdate = true;
    pools[i].pool.mesh.visible = pools[i].n > 0;
  }
  // how many are drawn, of how many there are
  this.count = count;
  this.all = n;
  return true;
};

/** Where animal i (of count) stands, tiles and steps, and its kind, into out. */
Animals.prototype.at = function (i, out) {
  var a = this.herds.animals,
    s = a.live[i];

  out[0] = a.cols.x[s];
  out[1] = a.cols.y[s];
  out[2] = a.cols.z[s];
  out[3] = a.cols.kind[s];
  return out;
};

Animals.prototype.dispose = function () {
  this.pools.forEach(function (k) {
    if (k === null) return;
    k.pool.dispose();
    k.geometry.dispose();
  });
  this.material.dispose();
  this.depth.dispose();
};
