/**
 * Ghosts: buildings and road pieces drawn as their own models, see-through
 * and over everything - what is being placed, as it would stand (2D's
 * client/buildman previews: 0.75 where it would go up, 0.35 where it
 * could not; a road's pieces joined to each other and the roads there).
 * Each set is merged into a mesh an opacity; drawn after all else on a
 * cleared depth, depth first and then colour, so a ghost shows through
 * evenly as a see-through sprite did. The roads beside a planned run are
 * drawn as they would turn out in place: opaque, in the world's own
 * depth, just over the piece that lies there. See packages/isometrica-view/docs/view.md
 * (Marks).
 *
 * The order in a frame: everything of the world first - the opaque pass
 * (ground, buildings, trees, cars, animals), then the see-through things
 * in their order (water, faded buildings, the marks on the ground, the
 * marks over everything) - and only then the ghosts' depth pass, which
 * forgets the world's depth, and their colour. So the depth pass is in
 * the transparent list too (after all of it by renderOrder): cleared any
 * earlier, what is drawn see-through after it would lie over the cars and
 * the trees.
 */
import { Group, LessEqualDepth, Mesh, MeshBasicMaterial } from "three";
import { geometryOf } from "engine/three";
import { writer, reset, finish } from "shared/mesh";
import Terrain from "isometrica/core/terrain";
import BuildingClassCode from "isometrica/data/classcode";
import * as RoadRules from "isometrica/core/roadrules";
import { standing, kindOf, pieceAt, surfaceOf } from "./buildings";
import { road, profile } from "./roads";

var CORNERS = [0, 0, 0, 0],
  ORDER = 30;

// a planned road's surface clear of the scree there is, which goes when it is
// built (core/terrain straighten)
function over(terrain, tile, surface) {
  if (terrain.leanOf(tile) === null) return surface;

  var by = terrain.tileCorners(tile, CORNERS).reduce(function (most, h, k) {
    return Math.max(most, h - surface[k]);
  }, 0);

  return surface.map(function (h) {
    return h + by;
  });
}

/**
 * @param core the world
 * @param material {function(number): Material} a material of the
 *   buildings' kind drawn at an opacity (the view's: lit as they are)
 */
export default function Ghosts(core, material) {
  this.core = core;
  this.material = material;
  this.group = new Group();
  this.writer = writer(1 << 12, 1 << 13);
  // depth alone, before the colour; transparent for its place in the
  // frame, not its look (above)
  this.depth = new MeshBasicMaterial({ colorWrite: false, transparent: true });
  // a road as it would turn out, in place of the one there
  this.inPlace = null;
  this.materials = new Map();
  // key -> its meshes
  this.sets = new Map();
  // the depth cleared this frame (begin)
  this.cleared = false;
  // what each set holds, for tests: key -> [{opacity, triangles, items}]
  this.made = new Map();
}

/** A frame is about to be drawn. */
Ghosts.prototype.begin = function () {
  this.cleared = false;
};

function materialAt(self, opacity) {
  var m = self.materials.get(opacity);

  if (m === undefined) {
    m = self.material(opacity);
    m.transparent = true;
    m.opacity = opacity;
    m.depthWrite = false;
    m.depthFunc = LessEqualDepth;
    self.materials.set(opacity, m);
  }

  return m;
}

function roadAt(core, tile) {
  var b = core.buildingService.get(tile);

  return b !== null && b.data.classCode === BuildingClassCode.road ? b : null;
}

// a road piece's name as a planned road of material is laid (2D's
// buildman kindAt: asphalt plain until there are buildings along it)
function kindFor(material) {
  return material === "asphalt" || !material ? "plain" : material;
}

// what is at side of tile: a planned road, else the road there
function aroundOf(core, planned, tile) {
  return function (side) {
    var t = core.terrain.beside(tile, side);

    if (t === -1) return null;

    var p = planned.get(t);

    if (p !== undefined && p.joins !== false)
      return { surface: p.surface, kind: kindFor(p.material) };

    var o = roadAt(core, t);

    return o === null
      ? null
      : { surface: surfaceOf(core.terrain, o), kind: kindOf(core, o) };
  };
}

function alone() {
  return null;
}

function same(a, b) {
  return a.name === b.name && a.open === b.open && a.flush === b.flush;
}

/**
 * The ghosts under key: items [{tile, opacity, code, rotation, level,
 * surface} a building | {tile, opacity, road: {surface, material, way,
 * joins}} a road piece (joins false: one that cannot be laid, on its own)],
 * or none. What was there under key goes.
 */
Ghosts.prototype.set = function (key, items) {
  var self = this,
    core = this.core,
    terrain = core.terrain,
    w = this.writer;

  this.clear(key);
  if (!items || items.length === 0) return;

  var ox = Terrain.extractX(items[0].tile),
    oy = Terrain.extractY(items[0].tile),
    planned = new Map(),
    by = new Map(),
    i;

  for (i = 0; i < items.length; i++)
    if (items[i].road) planned.set(items[i].tile, items[i].road);

  // the roads beside planned ones, as they would turn out joined to them
  var beside = [];

  planned.forEach(function (p, tile) {
    if (p.joins === false) return;
    for (var s = 0; s < 4; s++) {
      var t = terrain.beside(tile, s),
        b = t === -1 || planned.has(t) ? null : roadAt(core, t);

      if (b === null || beside.indexOf(b) >= 0) continue;
      beside.push(b);
    }
  });

  function group(opacity) {
    var list = by.get(opacity);

    if (list === undefined) by.set(opacity, (list = []));

    return list;
  }

  for (i = 0; i < items.length; i++) group(items[i].opacity).push(items[i]);
  for (i = 0; i < beside.length; i++) {
    var b = beside[i],
      piece = profile(
        surfaceOf(terrain, b),
        aroundOf(core, planned, b.tile),
        kindOf(core, b),
        RoadRules.wayOf(b),
      );

    if (!same(piece, pieceAt(core, b)))
      group("place").push({ tile: b.tile, opacity: 1, piece: piece, of: b });
  }

  var meshes = [],
    geometries = [],
    made = [];

  by.forEach(function (list, opacity) {
    reset(w);
    for (var j = 0; j < list.length; j++) {
      var it = list[j],
        x = Terrain.extractX(it.tile) - ox,
        y = Terrain.extractY(it.tile) - oy;

      if (it.of)
        road(
          w,
          0,
          terrain.tileCorners(it.tile, CORNERS),
          surfaceOf(terrain, it.of),
          x,
          y,
          it.piece,
        );
      else if (it.road)
        road(
          w,
          0,
          terrain.tileCorners(it.tile, CORNERS),
          over(terrain, it.tile, it.road.surface),
          x,
          y,
          profile(
            it.road.surface,
            it.road.joins === false ? alone : aroundOf(core, planned, it.tile),
            kindFor(it.road.material),
            it.road.way === undefined ? -1 : it.road.way,
          ),
        );
      else
        standing(
          w,
          terrain,
          it.code,
          it.tile,
          it.rotation || 0,
          it.level,
          it.surface,
          ox,
          oy,
          it.look,
        );
    }
    if (w.t === 0) return;

    var geometry = geometryOf(finish(w));

    if (opacity === "place") {
      // opaque, in the world's depth, nearer by a hair than what is there
      if (self.inPlace === null) {
        self.inPlace = self.material(1);
        self.inPlace.polygonOffset = true;
        self.inPlace.polygonOffsetFactor = -2;
        self.inPlace.polygonOffsetUnits = -4;
      }

      var there = new Mesh(geometry, self.inPlace);

      there.position.set(ox, 0, oy);
      there.matrixAutoUpdate = false;
      there.updateMatrix();
      there.frustumCulled = false;
      there.receiveShadow = true;
      self.group.add(there);
      meshes.push(there);
      geometries.push(geometry);
      made.push({
        opacity: 1,
        inPlace: true,
        triangles: geometry.index.count / 3,
        items: list.length,
      });
      return;
    }

    // opacity 0: its depth alone, for what it is to cover (the line round
    // the building looked at: marks.js covered)
    var depth = new Mesh(geometry, self.depth),
      colour =
        opacity === 0 ? null : new Mesh(geometry, materialAt(self, opacity));

    geometries.push(geometry);
    depth.renderOrder = ORDER;
    if (colour !== null) colour.renderOrder = ORDER + 1;
    // over everything: the depth of the world behind them forgotten, once
    // a frame, before the first of them
    depth.onBeforeRender = function (renderer) {
      if (self.cleared) return;
      self.cleared = true;
      renderer.clearDepth();
    };
    [depth, colour].forEach(function (m) {
      if (m === null) return;
      m.position.set(ox, 0, oy);
      m.matrixAutoUpdate = false;
      m.updateMatrix();
      m.frustumCulled = false;
      m.receiveShadow = true;
      self.group.add(m);
      meshes.push(m);
    });
    made.push({
      opacity: opacity,
      triangles: geometry.index.count / 3,
      items: list.length,
    });
  });
  this.sets.set(key, { meshes: meshes, geometries: geometries });
  this.made.set(key, made);
};

Ghosts.prototype.clear = function (key) {
  var set = this.sets.get(key),
    self = this;

  if (set === undefined) return;
  set.meshes.forEach(function (m) {
    self.group.remove(m);
  });
  set.geometries.forEach(function (g) {
    g.dispose();
  });
  this.sets.delete(key);
  this.made.delete(key);
};

Ghosts.prototype.dispose = function () {
  var self = this;

  Array.from(this.sets.keys()).forEach(function (key) {
    self.clear(key);
  });
  this.depth.dispose();
  if (this.inPlace !== null) this.inPlace.dispose();
  this.materials.forEach(function (m) {
    m.dispose();
  });
};
