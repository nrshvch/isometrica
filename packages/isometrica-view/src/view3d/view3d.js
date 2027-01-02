/**
 * The world's 3D view behind the view contract (view/contract): one Stage
 * (engine/three) on a canvas, the camera an Orbit about a point on the
 * ground, the ground streamed in chunks to where the fog closes the view
 * (ground.js), highlights (marks.js), gestures (input.js). It draws when
 * its camera, the world's Feed or its chunks changed, nothing otherwise.
 * What stands on it (buildings.js: stand-ins, sites, rubble, roads as
 * strips) in the same chunks; the grid when asked for (setGrid); the
 * traffic's cars as stand-ins (cars.js), read from their records once a
 * frame (drive). See packages/isometrica-view/docs/view.md.
 */
import {
  Color,
  DirectionalLight,
  Fog,
  AmbientLight,
  MeshLambertMaterial,
  PerspectiveCamera,
  Vector3,
} from "three";
import { Stage, Orbit } from "engine/three";
import { mod } from "shared/scalar";
import Terrain from "isometrica/core/terrain";
import Feed from "../view/feed";
import { wide as gridWide, ink as gridInk } from "../view/grid";
import { SHOWS } from "../view/contract";
import BuildingClassCode from "isometrica/data/classcode";
import Climate from "isometrica/core/climate";
import Config from "isometrica/core/config";
import VTime from "isometrica/core/vtime";
import Ground, { STEP, CHUNK, GRID_OVER, snowed } from "./ground";
import Sky, { lit, isNight, skyTint, STILL } from "./sky";
import Shade from "./shade";
import Cutaway, { GROUND } from "./cutaway";
import CastMap, { CAST_LAYER } from "./castmap";
import Buildings from "./buildings";
import Vehicles from "./cars";
import Animals from "./animals";
import Trees, { hillShaded, snowy } from "./trees";
import Felling from "./felling";
import Words from "./words";
import { render } from "./thumbnail";
import { withDetail } from "./detail";
import Marks, { GROUND_ORDER } from "./marks";
import Walker from "../view/walker";
import { heightAt } from "../view/relief";
import { FRAME_TILE } from "../view/frame";
import { lotHeight } from "../view/solids";
import Ghosts from "./ghost";
import Fade from "./fade";
import gestures from "./input";
import { place, tiles, mirror } from "./space";

var RAD = Math.PI / 180,
  // the camera's field of view, degrees (engine/three Stage)
  FOV = 40,
  // the tilt's caps (the owner: fixed 30 hides the horizon; straight down)
  TILT_MIN = 30,
  TILT_MAX = 90,
  // how near and far the eye stands from the point looked at, tiles
  NEAREST = 10,
  FURTHEST = 120,
  // how high a step one takes in walking, steps: more is a wall, gone up
  // only where there is no way through it (view/walker); from how near a
  // cave is gone into (0: none is, and the world is never cut open: go3d
  // step 16); a jump in height is caught up with from this far
  // off, tiles, in about this long, ms (look)
  WALKS_UP = 4,
  CAVES = 0,
  CATCH = 12,
  CATCH_MS = 110,
  // the fog, radial from the eye, in orbit distances: clear to FOG_NEAR
  // (all of the screen from above, the point looked at from any tilt),
  // fully closed at FOG_FAR - where the ground stops being streamed, so
  // its edge is never seen (docs/view.md, Streaming)
  FOG_NEAR = 1.25,
  FOG_FAR = 2.6,
  // the sky, and the fog in its colour
  SKY = 0xaec8dc,
  // a size before the canvas has one, CSS px
  W0 = 640,
  H0 = 400;

// the yaw the view opens at: 2D's unturned side (docs/view.md, Camera)
export var OPENING_YAW = 225,
  // and at 2D's tilt (the game keeps the one a player left: city-sim
  // session.js)
  OPENING_TILT = 30,
  // CSS px a tile's edge, face on (2D's frame at zoom 1: view/frame.js)
  OPENING_SCALE = FRAME_TILE;

// how high over the ground a label stands, tiles (2D's: a tile, to clear
// what it sits over)
var LIFT = 1;
// the sun's shadow: a map this many texels across, over a square round
// the point looked at as wide as the view's reach (the fog's start) at
// every zoom, so a texel of it stays about a pixel - and fading out towards
// its edge (sky.js skyFade): capped at 40 tiles, a low sun's tree shadows
// stopped at a straight line far out. The sun stands SUN_AWAY off
var SHADOW_MAP = 2048,
  SHADOW_MAX = FURTHEST * FOG_NEAR,
  SUN_AWAY = 400,
  SHADOW_HIGH = 24,
  SHADOW_BIAS = 0.02,
  SHADOW_NORMAL = 0.02,
  SHADOW_OFF = 2,
  // the least the sun stands up for its shadow's box, low in the north
  SUN_LOW = 0.12,
  // the shadow's box stands a whole number of its map's texels from a
  // fixed point: as the view moves the texels stay where they lie on the
  // ground. With the day running that point is the nearest of the world's
  // every SHADOW_ANCHOR tiles, so as the sun turns they turn about a point
  // near by, not about the world's far corner
  SHADOW_ANCHOR = 64;

var DAY_MS = 86400000,
  TINT = [1, 1, 1];

var SKY_COLOUR = new Color(SKY),
  V = new Vector3(),
  SUN = new Vector3(0, 1, 0),
  ACROSS = new Vector3(),
  UPWARD = new Vector3(),
  UP = new Vector3(0, 1, 0),
  CORNERS = [0, 0, 0, 0],
  // a picture before there is a renderer to draw the stand-in with
  PLACEHOLDER =
    "data:image/svg+xml," +
    encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">' +
        '<path d="M14 26 32 16l18 10v22L32 58 14 48z" fill="#9aa3ad"/>' +
        '<path d="M32 36v22l18-10V26z" fill="#7d8690"/>' +
        '<path d="M14 26 32 16l18 10-18 10z" fill="#c3cad1"/></svg>',
    );

/**
 * @param core {Object} the world (core/logic Logic), started
 */
export default function View3D(core) {
  this.core = core;
  this.kind = "3d";
  this.feed = new Feed(core);
  this.ground = new Ground(core);
  // the grid over the ground, shown when asked for (setGrid)
  this.grid = this.ground.grid;
  // the light by the hour and how far north, the clouds (sky.js)
  this.caves = CAVES;
  // the world cut open while one looks at a cave from inside (cutaway.js)
  this.cutaway = new Cutaway(core.terrain);
  this.sky = new Sky(this.cutaway);
  // the eye's height over flat ground at the lowest tilt (sky.js lit)
  this.fogFloor = { value: 0 };
  lit(
    this.ground.material,
    this.sky,
    this.fogFloor,
    GRID_OVER.ground,
    true,
    GROUND,
  );
  lit(
    this.ground.waterMaterial,
    this.sky,
    this.fogFloor,
    GRID_OVER.water,
    true,
  );
  this.bottom = this.cutaway.under(this.ground.material, GROUND_ORDER - 2);
  // the water's clock: as the world's goes on
  this.waterAt = 0;
  this.waterClock = -1;
  // the relief's shadow, from the world's worker (shade.js)
  this.shade = new Shade(this.sky, this.ground.remote);
  this.buildings = null;
  this.trees = null;
  this.felling = null;
  // the traffic's records drawn (drive), and their stand-ins
  this.traffic = null;
  this.vehicles = null;
  // the farms' animals (animals.js)
  this.animals = null;
  // words over the city (words.js), once attached
  this.words = null;
  this.thumbnails = new Map();
  // the orbit's numbers are the world's own (x, steps * STEP up, y:
  // space.js), the camera put at their mirror; it opens from 2D's side,
  // the eye to the south-west (turns 0: +x up and right, +y up and left)
  this.orbit = new Orbit({
    left: true,
    yaw: OPENING_YAW,
    tilt: OPENING_TILT,
    // until there is a canvas: attach sets the opening size on screen
    distance: 40,
    minTilt: TILT_MIN,
    maxTilt: TILT_MAX,
    minDistance: NEAREST,
    maxDistance: FURTHEST,
  });
  // who the camera looks at, walking there (view/walker): a pan is their
  // walk; and how far off the height they are at it still is, tiles (look)
  this.walker = new Walker(function (cell, side) {
    return core.terrain.beside(cell, side, WALKS_UP);
  });
  this.cutReady = false;
  this.lift = 0;
  this.lookedAt = 0;
  this.liftAt = 0;
  this.onWall = false;
  this.wallYaw = 0;
  this.wasUnder = false;
  this.width = W0;
  this.height = H0;
  this.opened = false;
  this.stage = null;
  // the ground's own cast shadow, drawn each frame before it (castmap.js)
  this.cast = null;
  this.canvas = null;
  // highlights (marks.js), ghosts of what is placed or looked at
  // (ghost.js), buildings fading round a selection (fade.js)
  // (the marks over everything on a lot's own top where a building stands
  // levelled up: the ground under it is buried)
  this.marks = new Marks(core.terrain, function (tile) {
    var b = core.buildingService.get(tile),
      c = b === null ? -1 : b.data.classCode;

    return b === null ||
      c === BuildingClassCode.road ||
      c === BuildingClassCode.tree
      ? null
      : lotHeight(core.terrain, b);
  });
  this.markGroup = this.marks.group;
  // the lines that lie on the ground (a city's border) are lit as the
  // ground under them is, its shadows and clouds on them (2D lit its
  // layers 0-4, the border's among them)
  lit(this.marks.under.lines.material, this.sky, this.fogFloor, null, true);
  // the ground and its water are drawn first of all, the marks that lie
  // on the ground (a city's border) straight after, then what stands on
  // it - which so covers them (marks.js, engine/three Lines `ground`)
  this.ground.group.renderOrder = GROUND_ORDER - 1;
  this.ground.water.group.renderOrder = GROUND_ORDER - 1;
  this.ghosts = null;
  this.fader = new Fade();
  this.token = 0;
  this.input = null;
  this.moved = true;
  this.dirty = true;
  this.raf = 0;
  this.stops = [];
  // a camera to work with before attach (toScreen, ray); the stage's after
  this.camera = new PerspectiveCamera(FOV, W0 / H0, 0.1, 1000);
  this.fog = new Fog(SKY, 1, 2);
  this.sun = null;
  this.ambient = null;
  // the hour the world is lit at: the clock's while the day goes by
  // (cycle), else the hour held (null: 2D's still ten in the morning)
  this.cycle = false;
  // the clock's tick last seen and the page's clock then (dayClock)
  this.clockAt = -1;
  this.clockSince = 0;
  // a test's own clock in the game's place: the game's ms, or null
  this.clockOf = null;
  this.held = null;
  this.reach = 0;
  // the point looked at stands on ground not worked out yet (groundAt)
  this.rough = false;
  this._frame = this.frame.bind(this);

  var self = this;

  // the way to the light at the game's ms (shade.js: the field to come)
  this._dirAt = function (ms) {
    return self.sky.dirAt(hourOf(ms));
  };
  sync(this);
}

// the ground under x, y, steps: its tile's corners' middle - or, where
// Terragen's ground is not worked out yet (the worker's to do: remote.js),
// the Earth's own height there, near enough until it is
function groundAt(self, x, y) {
  if (x < 0 || y < 0 || x >= 65536 || y >= 65536) return 0;

  var i = Math.floor(x),
    j = Math.floor(y);

  if (!known(self, i, j)) return self.core.terrain.getRoughHeight(i, j);

  var c = self.core.terrain.tileCorners(Terrain.convertToIndex(i, j), CORNERS);

  return (c[0] + c[1] + c[2] + c[3]) / 4;
}

// whether tile i, j's ground is worked out
// @hot every frame
function known(self, i, j) {
  var made = Terrain.ground();

  return (
    self.ground.remote === null ||
    made === null ||
    (made.has(i >> 6, j >> 6) && made.has((i + 1) >> 6, (j + 1) >> 6))
  );
}

// where a height is asked, x and y, and what it is there (top): numbers
// handed over in an array are not boxed, as arguments and results are
// (skill code-perf)
var AT = new Float64Array(3);

// the height at AT's x, y on the tile they are on, tiles, into AT[2]
// @hot every frame the camera moves, a tile of the way to the eye
function top(self) {
  var x = AT[0],
    y = AT[1],
    i = Math.floor(x),
    j = Math.floor(y);

  if (i < 0 || j < 0 || i > 0xffff || j > 0xffff) AT[2] = 0;
  else if (!known(self, i, j))
    AT[2] = self.core.terrain.getRoughHeight(i, j) * STEP;
  else {
    self.core.terrain.tileCorners(Terrain.convertToIndex(i, j), CORNERS);
    AT[2] = heightAt(CORNERS, x - i, y - j) * STEP;
  }
}

// the height at u, v on the tile x, y is on, tiles
// @hot every frame
function topAt(self, x, y) {
  AT[0] = x;
  AT[1] = y;
  top(self);

  return AT[2];
}

// how high the look at the ground at x, y goes over it, tiles: its own
// height, or what stands between it and the eye there - a brow just walked
// over - so what is looked at is what is seen, and off a cliff one comes
// down as the ground at its foot comes in sight
// @hot every frame the camera moves
function seenAt(self, x, y) {
  var o = self.orbit,
    seen = topAt(self, x, y),
    flat = Math.cos(o.tilt * RAD) * o.distance,
    down = Math.tan(o.tilt * RAD),
    wx = Math.sin(o.yaw * RAD),
    wy = Math.cos(o.yaw * RAD),
    s = 0;

  if (o.tilt > 89) return seen;
  // tile by tile towards the eye: where it comes into one, and out of it
  while (s < flat) {
    var px = x + wx * (s + 1e-4),
      py = y + wy * (s + 1e-4),
      tx = wx === 0 ? Infinity : (Math.floor(px) + (wx > 0 ? 1 : 0) - x) / wx,
      ty = wy === 0 ? Infinity : (Math.floor(py) + (wy > 0 ? 1 : 0) - y) / wy,
      next = Math.max(s + 1e-3, Math.min(tx, ty, flat)),
      into;

    AT[0] = px;
    AT[1] = py;
    top(self);
    into = AT[2] - s * down;
    AT[0] = x + wx * (next - 1e-4);
    AT[1] = y + wy * (next - 1e-4);
    top(self);
    seen = Math.max(seen, into, AT[2] - next * down);
    s = next;
  }

  return seen;
}

// the orbit's point where the walker is, `went` tiles on from where it was:
// a height that jumps - a hole come out of, a wall behind the eye's back - is
// caught up with over a moment (frame), Infinity: at once; at a wall that
// faces the eye (near: how much nearer the eye one came) one is on its face,
// to be walked over (pan)
// @hot every frame the camera moves
function look(self, went, near) {
  var o = self.orbit,
    w = self.walker,
    was = o.y,
    terrain = self.core.terrain,
    below = w.isUnder() || self.wasUnder,
    to;

  self.wasUnder = w.isUnder();
  o.x = w.x;
  o.z = w.y;
  if (w.isUnder()) {
    terrain.tileCorners(w.cell, CORNERS);
    self.rough = false;
    to = heightAt(CORNERS, w.x - Math.floor(w.x), w.y - Math.floor(w.y)) * STEP;
    self.cutaway.set(
      w.x,
      w.y,
      to,
      Math.max.apply(null, terrain.ceilingOf(w.cell)) * STEP,
    );
  } else {
    self.rough = !known(self, Math.floor(w.x), Math.floor(w.y));
    to = seenAt(self, w.x, w.y);
    self.cutaway.set(null);
  }

  var gap = was - to,
    may = went * (Math.tan(Math.min(o.tilt, 80) * RAD) + 0.5) + 0.02,
    // the wall come over in this step: a height still being caught up with is
    // no wall's face
    wall = self.lookedAt - to;

  if (Math.abs(gap) <= may) gap = 0;
  // still on it when only looked at again: a zoom, the ground touched
  // somewhere; not once turned away from it
  if (gap === 0 || below) self.onWall = false;
  else if (self.onWall)
    self.onWall = Math.cos((o.yaw - self.wallYaw) * RAD) > 0.7;
  else if (gap * near > 0 && wall * near > 0 && Math.abs(wall) > may) {
    self.onWall = true;
    self.wallYaw = o.yaw;
  }
  self.lift = self.onWall ? gap : Math.max(-CATCH, Math.min(CATCH, gap));
  self.lookedAt = to;
  o.y = to + self.lift;
  // the lines on the ground (a city's border) would float over the cut
  self.marks.under.first.visible = self.cutaway.open === null;
}

// the camera, the fog and the far plane put where the orbit says, now
// @hot every frame
function sync(self) {
  var o = self.orbit,
    camera = self.camera,
    d = o.distance;

  o.apply(camera);
  self.fog.near = d * FOG_NEAR;
  self.fog.far = d * FOG_FAR;
  self.reach = d * FOG_FAR;
  self.fogFloor.value = d * Math.sin(TILT_MIN * RAD);
  // just past full fog: nothing nearer is cut off
  camera.far = d * FOG_FAR * 1.02;
  // the grid's line GRID_PX wide at the nearest zoom (view/grid.js)
  self.ground.gridWide.value = gridWide(
    self.height / (2 * Math.tan((FOV / 2) * RAD) * NEAREST),
  );
  camera.aspect = self.width / self.height;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  if (self.sun) shine(self, o, Math.min(SHADOW_MAX, d * FOG_NEAR));
  self.moved = true;
}

// the world's clock (core/vtime), the game's ms, going on between its
// ticks by the page's as 2D's did (client/lighting clock): the running
// day's light and shadows move every frame, never a tick at a time
// @hot every frame
function dayClock(self) {
  var time = self.core.time,
    wall = performance.now();

  if (self.clockOf !== null) return self.clockOf();
  if (!time) return STILL * 3600000;
  if (time.now !== self.clockAt) {
    self.clockAt = time.now;
    self.clockSince = wall;
  }

  return (
    time.now +
    Math.min(1, (wall - self.clockSince) / Config.tickDelay) *
      VTime.millisecondsPerTick
  );
}

// @hot every frame
function hourOf(ms) {
  return mod(ms, DAY_MS) / 3600000;
}

// the light where the view looks (sky.js: 2D's, by how far north), and
// the sun over the point looked at, its shadow box r round it
// @hot every frame the day goes by or the camera moves
function shine(self, o, r) {
  var sun = self.sun,
    sky = self.sky,
    c = sun.shadow.camera;

  if (
    sky.set(
      Climate.northAt(Math.floor(o.x), Math.floor(o.z)),
      self.core.clock || 0,
      self.cycle ? hourOf(dayClock(self)) : self.held,
    ) ||
    self.lit !== sky
  ) {
    var l = sky.light;

    self.lit = sky;
    // 2D's multipliers as they are (sky.js lit); three's Lambert takes a
    // light's colour over pi
    sun.color.setRGB(l.sun[0], l.sun[1], l.sun[2]);
    sun.intensity = Math.PI;
    self.ambient.color.setRGB(l.ambient[0], l.ambient[1], l.ambient[2]);
    self.ambient.intensity = Math.PI;
    V.set(sky.dir[0], Math.max(sky.dir[1], SUN_LOW), sky.dir[2]).normalize();
    SUN.copy(V);
    // the sky and the fog in its colour, the night's by night
    skyTint(sky.dark, TINT);
    self.fog.color.copy(SKY_COLOUR);
    self.fog.color.r *= TINT[0];
    self.fog.color.g *= TINT[1];
    self.fog.color.b *= TINT[2];
    if (self.stage !== null) self.stage.scene.background.copy(self.fog.color);
    // the grid pale where the ground is dark (view/grid.js)
    gridInk(sky.dark, TINT);
    self.ground.gridInk.value.set(TINT[0], TINT[1], TINT[2]);
    self.dirty = true;
  }
  // the box's middle: the point looked at, moved on to a whole texel of
  // the map from the anchor (SHADOW_ANCHOR) across and up the light's view
  // (the hour held, the light does not turn: from the world's own corner,
  // so no line is ever crossed and no edge sampled afresh as the view pans)
  var texel = (2 * r) / SHADOW_MAP,
    ax = self.cycle ? Math.round(o.x / SHADOW_ANCHOR) * SHADOW_ANCHOR : 0,
    az = self.cycle ? Math.round(o.z / SHADOW_ANCHOR) * SHADOW_ANCHOR : 0;

  // too weak a sun casts nothing (2D's; sky.js casts)
  sun.shadow.intensity = sky.casts;

  ACROSS.crossVectors(UP, SUN).normalize();
  UPWARD.crossVectors(SUN, ACROSS);
  V.set(o.x - ax, o.y, o.z - az);

  var across = V.dot(ACROSS),
    upward = V.dot(UPWARD);

  across = Math.round(across / texel) * texel - across;
  upward = Math.round(upward / texel) * texel - upward;
  V.set(
    o.x + ACROSS.x * across + UPWARD.x * upward,
    o.y + ACROSS.y * across + UPWARD.y * upward,
    o.z + ACROSS.z * across + UPWARD.z * upward,
  );
  sun.target.position.copy(V);
  sun.position.set(
    V.x + SUN.x * SUN_AWAY,
    V.y + SUN.y * SUN_AWAY,
    V.z + SUN.z * SUN_AWAY,
  );
  sun.target.updateMatrixWorld();
  sun.updateMatrixWorld();
  c.left = c.bottom = -r;
  c.right = c.top = r;
  // the box no deeper than what is in it (the ground under it and SHADOW_HIGH
  // of relief), for the bias to be SHADOW_BIAS of a tile whatever its depth:
  // a deep box's bias let the sun in along a wall's foot
  var deep = 1.5 * r + SHADOW_HIGH;

  c.near = SUN_AWAY - deep;
  c.far = SUN_AWAY + deep;
  sun.shadow.bias = -SHADOW_BIAS / (2 * deep);
  // and what is lit stands off its own shadow by SHADOW_OFF of the map's
  // texels: buildings cast by their lit faces too (buildings.js), and a
  // wide box's texels, coarser than a fixed offset, stippled roofs and walls
  sun.shadow.normalBias = Math.max(
    SHADOW_NORMAL,
    (SHADOW_OFF * 2 * r) / SHADOW_MAP,
  );
  c.updateProjectionMatrix();
  // the ground's own shadow map in the same box
  if (self.cast !== null) self.cast.fit(sun, r, c.near, c.far, sky.casts);
}

View3D.prototype.attach = function (el) {
  var canvas = document.createElement("canvas"),
    self = this;

  canvas.className = "block size-full";
  canvas.style.touchAction = "none";
  el.appendChild(canvas);
  if (getComputedStyle(el).position === "static")
    el.style.position = "relative";
  this.words = new Words(el);
  this.canvas = canvas;
  this.width = canvas.offsetWidth || W0;
  this.height = canvas.offsetHeight || H0;
  this.words.resize(this.width, this.height, window.devicePixelRatio || 1);
  this.marks.resize(this.width, this.height);
  // it opens with a tile as big on screen as 2D's at its zoom 1, whatever
  // the window (a distance would make it follow the window's height)
  if (!this.opened) {
    this.opened = true;
    this.orbit.zoom(
      this.height / (2 * Math.tan((FOV / 2) * RAD) * OPENING_SCALE),
    );
  }
  this.stage = Stage({
    canvas: canvas,
    width: this.width,
    height: this.height,
    pixelRatio: window.devicePixelRatio || 1,
    shadows: true,
    left: true,
  });

  var scene = this.stage.scene,
    sun = new DirectionalLight(0xffffff, 1);

  this.camera = this.stage.camera;
  this.camera.fov = FOV;
  this.buildings = new Buildings(this.core, FOV, this.height);
  withDetail(this.buildings.material);
  snowed(this.buildings.material, this.ground);
  lit(this.buildings.material, this.sky, this.fogFloor);
  this.fader.teach(this.buildings.material);
  // a ghost is drawn as the buildings are: their material, see-through
  this.ghosts = new Ghosts(this.core, function () {
    var m = new MeshLambertMaterial({ vertexColors: true });

    withDetail(m);
    lit(m, self.sky, self.fogFloor);

    return m;
  });
  this.trees = new Trees(this.core, this.ground, this.height);
  [this.trees.material, this.trees.far].forEach(function (m) {
    hillShaded(m, self.sky);
    lit(m, self.sky, self.fogFloor);
  });
  // what is held till a bulldozer comes, the trees going over, the dust
  this.felling = new Felling(
    this.core,
    this.trees,
    function (m) {
      snowy(m, self.trees.snow);
      hillShaded(m, self.sky);
      lit(m, self.sky, self.fogFloor);

      return m;
    },
    function (m) {
      lit(m, self.sky, self.fogFloor);

      return m;
    },
  );
  this.vehicles = new Vehicles();
  lit(this.vehicles.material, this.sky, this.fogFloor);
  this.animals = new Animals(this.core);
  lit(this.animals.material, this.sky, this.fogFloor);
  scene.background = new Color(SKY);
  scene.fog = this.fog;
  // every frame drawn: the marks asked for since the last are made, and
  // the ghosts clear the depth under them once (ghost.js)
  scene.onBeforeRender = function () {
    self.marks.update();
    self.ghosts.begin();
  };
  sun.castShadow = true;
  sun.shadow.mapSize.set(SHADOW_MAP, SHADOW_MAP);
  this.sun = sun;
  this.cast = new CastMap(this.sky, SHADOW_MAP);

  var cast = this.cast,
    chunks = this.ground.batch.meshes,
    dug = this.ground.dug;

  this.stage.passes.push(
    // @hot every frame drawn
    function (renderer, scene) {
      // (a ground chunk with walls is on the map's layer: ground.js apply)
      WALLED = false;
      chunks.forEach(walled);
      cast.render(renderer, scene, WALLED || dug.size > 0);
    },
  );
  // the sky's light, the same on every face (2D's ambient)
  this.ambient = new AmbientLight(0xffffff, 1);
  this.lit = null;
  shine(this, this.orbit, Math.min(SHADOW_MAX, this.orbit.distance * FOG_NEAR));
  // all of it in the world's own axes, under the stage's mirror (space.js)
  this.stage.world.add(this.ambient, sun, sun.target);
  this.stage.world.add(
    this.ground.group,
    this.buildings.group,
    this.trees.group,
    this.felling.group,
    this.vehicles.group,
    this.animals.group,
    this.bottom,
    this.markGroup,
    this.ghosts.group,
  );
  this.setCamera({});

  var observer = new ResizeObserver(function () {
    var w = canvas.offsetWidth,
      h = canvas.offsetHeight;

    if (w === 0 || h === 0 || (w === self.width && h === self.height)) return;
    self.width = w;
    self.height = h;
    self.stage.resize(w, h);
    self.words.resize(w, h, window.devicePixelRatio || 1);
    self.marks.resize(w, h);
    sync(self);
  });

  observer.observe(el);
  this.stops.push(
    function () {
      observer.disconnect();
    },
    gestures(canvas, this, function () {
      return self.input;
    }),
  );
  this.raf = requestAnimationFrame(this._frame);
};

View3D.prototype.detach = function () {
  cancelAnimationFrame(this.raf);
  this.stops.forEach(function (stop) {
    stop();
  });
  this.stops = [];
  this.marks.dispose();
  if (this.ghosts !== null) this.ghosts.dispose();
  this.ghosts = null;
  this.fader.dispose();
  this.ground.dispose();
  this.shade.dispose();
  this.cutaway.dispose();
  if (this.cast !== null) this.cast.dispose();
  this.cast = null;
  if (this.buildings !== null) this.buildings.dispose();
  if (this.trees !== null) this.trees.dispose();
  if (this.felling !== null) this.felling.dispose();
  if (this.vehicles !== null) this.vehicles.dispose();
  if (this.animals !== null) this.animals.dispose();
  if (this.words !== null) this.words.dispose();
  this.words = null;
  this.feed.dispose();
  if (this.stage !== null) this.stage.dispose();
  if (this.canvas !== null && this.canvas.parentNode)
    this.canvas.parentNode.removeChild(this.canvas);
  this.stage = this.canvas = null;
};

// whether any ground chunk is on the cast map's layer: asked of each (the
// cast map's pass, every frame), the answer here
var WALLED = false;

// @hot every frame drawn, a ground chunk
function walled(mesh) {
  if (mesh.layers.isEnabled(CAST_LAYER)) WALLED = true;
}

// a camera told nothing new: looked at again where it is (setCamera)
var AS_IT_IS = {};

/**
 * A frame: the world's changes read, chunks streamed, drawn if needed.
 * @hot every frame
 */
View3D.prototype.frame = function () {
  this.raf = requestAnimationFrame(this._frame);

  var o = this.orbit,
    feed = this.feed,
    far = this.ground.remote;

  // the ground under the point looked at came: the camera onto it
  var arrived = far !== null && far.arrived;

  if (this.rough && arrived) this.setCamera(AS_IT_IS);
  else if (arrived && this.cutaway.open !== null && this.cutaway.rough)
    grounded(this);
  if (far !== null) far.arrived = false;
  caughtUp(this, performance.now());

  // the day going by: the light as the clock has it now, every frame
  if (this.cycle && this.sun !== null)
    shine(this, o, Math.min(SHADOW_MAX, o.distance * FOG_NEAR));
  // the relief's shadow for where the view looks and the light stands
  if (this.sun !== null) {
    var sky = this.sky;

    if (
      this.shade.update(
        o.x,
        o.z,
        this.reach,
        sky.dir,
        this.cycle ? dayClock(this) : null,
        this._dirAt,
        performance.now(),
        sky.casts,
      )
    )
      this.dirty = true;
  }

  var moved = this.moved;

  if (feed.count > 0) {
    if (this.ground.read(feed)) this.dirty = true;
    for (var n = 0; n < feed.count; n++)
      for (var q = 0; q < 9; q++)
        this.cutaway.stale(
          Terrain.extractX(feed.tiles[n]) + (q % 3) - 1,
          Terrain.extractY(feed.tiles[n]) + ((q / 3) | 0) - 1,
        );
    grounded(this);
    moved = this.moved;
    this.buildings.read(feed, this.ground);
    this.trees.read(feed);
    this.felling.read(feed);
    // the ground or what stands on it changed: the marks laid on it again
    this.marks.stale();
    feed.clear();
  }
  this.camera.updateMatrixWorld();
  // the eye in the world's own axes (space.js)
  mirror(this.camera.getWorldPosition(V));
  if (moved) {
    this.ground.want(this.camera, V.x, V.z, this.reach, o.x, o.z);
    this.buildings.follow(this.ground);
    this.trees.follow(this.ground);
  }
  if (this.ground.update()) this.dirty = true;
  if (waves(this, performance.now())) this.dirty = true;
  if (this.buildings.update(V.x, V.y, V.z)) this.dirty = true;
  if (this.felling.update(performance.now(), o.x, o.z)) this.dirty = true;
  if (this.trees.update(V.x, V.y - o.y, V.z)) this.dirty = true;
  if (far !== null) far.pump();
  if (this.vehicles.setLevel(this.vehicles.levelFor(o.distance)))
    this.dirty = true;
  if (
    this.traffic !== null &&
    this.vehicles.update(this.traffic, this.getCamera(CAM).scale)
  )
    this.dirty = true;
  // the farms' animals near the point looked at, walking their pens
  if (
    this.animals.update(
      performance.now(),
      o.x,
      o.z,
      o.distance,
      this.getCamera(CAM).scale,
      this.camera,
    )
  )
    this.dirty = true;
  // the clouds' shadows drift: a frame when they have moved a pixel
  if (
    this.sky.step(
      this.core.clock || 0,
      performance.now(),
      this.height / (2 * Math.tan((FOV / 2) * RAD) * o.distance),
    )
  )
    this.dirty = true;
  if (this.marks.update()) this.dirty = true;
  if (moved || this.dirty) this.stage.render();
  if (moved || this.words.dirty || this.words.active())
    this.words.draw(this, this.getCamera(CAM).scale, performance.now());
  this.dirty = false;
  this.moved = false;
  // the shaders for a look into the ground made ready ahead of it
  // cold: its work is done once; after it, it returns at its first line
  if (this.ground.dug.size > 0) ready(this);
  if (moved && this.input !== null && typeof this.input.camera === "function")
    this.input.camera();
};

// every material's program with the cut in it, once, while there is time
function ready(self) {
  if (self.cutReady || self.cutaway.open !== null) return;
  self.cutReady = true;
  self.cutaway.shaders(true);
  self.stage.renderer.compile(self.stage.scene, self.camera);
  self.cutaway.shaders(false);
}

// the height looked at nearer to the one it is to be at (look)
// @hot every frame
function caughtUp(self, now) {
  var dt = Math.min(100, now - self.liftAt);

  self.liftAt = now;
  if (self.lift === 0 || self.onWall) return;
  self.lift *= Math.exp(-dt / CATCH_MS);
  if (Math.abs(self.lift) < 0.01) self.lift = 0;
  self.orbit.y = self.lookedAt + self.lift;
  sync(self);
}

// the ground changed under who is looked at: their floor may be gone
// @hot every frame the ground changes or comes
function grounded(self) {
  var w = self.walker,
    was = self.orbit.y;

  if (w.isUnder() && !self.core.terrain.hasCell(w.cell)) w.put(w.x, w.y);
  look(self, 0);
  if (self.orbit.y !== was) sync(self);
}

// the sea's ripples on by a frame while the world's clock goes: whether it is seen
// @hot every frame
function waves(self, now) {
  var clock = self.core.clock || 0,
    dt = Math.min(0.1, (now - self.waterAt) / 1000),
    goes = clock !== self.waterClock;

  self.waterAt = now;
  self.waterClock = clock;

  if (!goes) return false;
  self.ground.time.value = (self.ground.time.value + dt) % 3600;

  return self.ground.water.meshes.size > 0;
}

// moved since the chunks were last asked for: not all there yet; and
// what stands on them, while chunks wait for their level
/**
 * The traffic's records to draw (traffic/cars, started by the game:
 * traffic/start), or null: a 3D view's own, beyond the contract.
 */
View3D.prototype.drive = function (traffic) {
  this.traffic = traffic;
  if (this.vehicles !== null) this.vehicles.count = -1;
};

// the ground under x, y as words stand on it: the water's surface over
// the sea (2D's placeOverArea)
function floorAt(self, x, y) {
  return Math.max(0, groundAt(self, x, y));
}

/**
 * Words floating up from the ground at x, y (tiles) and gone: a cost, an
 * error, income (2D's EvaporatingText). colour a CSS colour, or white;
 * lift: from so many tiles over the ground; h: over that height, steps.
 */
View3D.prototype.say = function (x, y, text, colour, lift, h) {
  if (this.words !== null)
    this.words.say(
      x,
      y,
      (h === undefined ? floorAt(this, x, y) : h) + (lift || 0) / STEP,
      text,
      colour,
    );
};

/**
 * A label that stays over x, y under key (a price tag, what a building
 * goes without, a city's name); text null: gone. style: {colour, opacity, size,
 * lift: how high over the ground, tiles (1: 2D's, to clear what it is over)}.
 */
View3D.prototype.label = function (key, x, y, text, style) {
  if (this.words === null) return;
  if (text === null) this.words.unlabel(key);
  else
    this.words.label(
      key,
      x,
      y,
      (style && style.h !== undefined ? style.h : floorAt(this, x, y)) +
        (style && style.lift !== undefined ? style.lift : LIFT) / STEP,
      text,
      style,
    );
};

/**
 * Ghosts under key (ghost.js set): what is being placed as it would
 * stand, or the building looked at once more over its neighbours; null:
 * gone. Beyond the contract, as say and label.
 */
View3D.prototype.ghost = function (key, items) {
  if (this.ghosts === null) return;
  this.ghosts.set(key, items);
  this.dirty = true;
};

/**
 * Buildings drawn see-through (fade.js set): a Map from a tile to its
 * building's opacity, or null for none.
 */
View3D.prototype.fade = function (map) {
  this.fader.set(map);
  this.dirty = true;
};

View3D.prototype.progress = function () {
  if (this.stage === null) return 0;

  if (this.lift !== 0 && !this.onWall) return 0.99;

  var p = this.ground.progress();

  if (
    this.buildings.lod.pending > 0 ||
    this.buildings.stale.size > 0 ||
    this.trees.lod.pending > 0 ||
    this.trees.stale.size > 0
  )
    p = Math.min(p, 0.99);

  return this.moved ? Math.min(p, 0.99) : p;
};

// @hot every frame
View3D.prototype.getCamera = function (out) {
  var o = this.orbit;

  // alloc: for a caller with none of its own to fill
  if (!out) out = {};
  out.x = o.x;
  out.y = o.z;
  out.h = o.y / STEP;
  out.yaw = o.yaw;
  out.tilt = o.tilt;
  out.scale = this.height / (2 * Math.tan((FOV / 2) * RAD) * o.distance);

  return out;
};

View3D.prototype.caps = function () {
  var k = this.height / (2 * Math.tan((FOV / 2) * RAD));

  return {
    yawStep: 0,
    yaw0: 0,
    tiltMin: TILT_MIN,
    tiltMax: TILT_MAX,
    tiltSteps: false,
    scaleMin: k / FURTHEST,
    scaleMax: k / NEAREST,
  };
};

// @hot every frame the camera is moved
View3D.prototype.setCamera = function (c) {
  var o = this.orbit;

  var w = this.walker,
    x = c.x === undefined ? w.x : c.x,
    y = c.y === undefined ? w.y : c.y,
    // (told of the place it is at already it stays on its floor)
    there =
      c.cell === undefined &&
      Math.abs(x - w.x) < 1e-6 &&
      Math.abs(y - w.y) < 1e-6;

  if (!there) w.put(x, y, c.cell);
  if (c.yaw !== undefined) o.yaw = mod(c.yaw, 360);
  if (c.tilt !== undefined) o.turn(0, c.tilt - o.tilt);
  if (c.scale !== undefined && c.scale > 0)
    o.zoom(this.height / (2 * Math.tan((FOV / 2) * RAD) * c.scale));
  look(this, Infinity);
  sync(this);
};

// the camera turned or zoomed round who it looks at
function turned(self) {
  look(self, 0);
  sync(self);
}

// the camera moved by a gesture (input.js), CSS px and degrees
View3D.prototype.pan = function (dx, dy) {
  var o = this.orbit,
    k = 1 / this.getCamera(CAM).scale;

  var w = this.walker,
    x = w.x,
    y = w.y,
    ex = Math.sin(o.yaw * RAD),
    ey = Math.cos(o.yaw * RAD),
    near;

  o.pan(-dx * k, (dy * k) / Math.max(0.5, Math.sin(o.tilt * RAD)));
  near = (o.x - x) * ex + (o.z - y) * ey;
  // over the face of a wall first: as far as it is high on the screen
  if (this.onWall) {
    var steep = Math.tan(Math.min(o.tilt, 89) * RAD),
      aside = Math.abs((o.x - x) * ey - (o.z - y) * ex),
      share = near * this.lift > 0 ? Math.min(1, this.lift / steep / near) : 0;

    o.y -= share * near * steep;
    o.x -= share * near * ex;
    o.z -= share * near * ey;
    o.y -=
      Math.sign(this.lift) *
      Math.min(Math.abs(o.y - this.lookedAt), aside * steep);
  }
  // (from far off nobody goes into a hole they did not see)
  w.walk(o.x - x, o.z - y, o.distance <= this.caves);
  look(this, Math.hypot(w.x - x, w.y - y), near);
  sync(this);
};

View3D.prototype.turn = function (dx, dy) {
  this.orbit.swing(-dx * 0.3, dy * 0.2);
  turned(this);
};

// two fingers came down: the tilt they find, for theirs to be taken from
View3D.prototype.pinchStart = function () {
  this.pinchTilt = this.orbit.tilt;
};

// two fingers: dyaw the degrees they turned, clockwise on the screen - the
// ground goes round with them; tilt how far they tilted it from where
// they found it (not a step more: at a cap nothing of a wobble is kept)
View3D.prototype.pinch = function (scale, dyaw, tilt) {
  this.orbit.swing(
    dyaw,
    (this.pinchTilt === undefined ? this.orbit.tilt : this.pinchTilt) +
      tilt -
      this.orbit.tilt,
  );
  this.orbit.zoom(this.orbit.distance / scale);
  turned(this);
};

View3D.prototype.zoom = function (factor) {
  this.orbit.zoom(this.orbit.distance * factor);
  turned(this);
};

var CAM = { x: 0, y: 0, h: 0, yaw: 0, tilt: 0, scale: 0 };

View3D.prototype.toScreen = function (x, y, h, out) {
  var camera = this.camera;

  place(x, y, h, V).applyMatrix4(camera.matrixWorldInverse);
  out[2] = -V.z;
  V.applyMatrix4(camera.projectionMatrix);
  out[0] = ((V.x + 1) / 2) * this.width;
  out[1] = ((1 - V.y) / 2) * this.height;

  return out;
};

View3D.prototype.ray = function (sx, sy, out) {
  var camera = this.camera,
    p = camera.position;

  V.set((sx / this.width) * 2 - 1, 1 - (sy / this.height) * 2, 0.5).unproject(
    camera,
  );
  tiles(V.sub(p), out, 3);
  tiles(p, out, 0);

  return out;
};

View3D.prototype.footprint = function (out) {
  var b = this.ground.box;

  out[0] = b[0];
  out[1] = b[1];
  out[2] = b[2];
  out[3] = b[3];

  return out;
};

View3D.prototype.highlight = function (tiles, style) {
  var token = ++this.token;

  this.marks.add(token, Array.prototype.slice.call(tiles), style);

  return token;
};

View3D.prototype.unhighlight = function (token) {
  this.marks.remove(token);
};

/**
 * Where the world is cut open to look at what is under the ground, or null:
 * {x, y, r (tiles), h (steps)} (view/pick, cutaway.js).
 */
View3D.prototype.cutAt = function () {
  return this.cutaway.open;
};

/** The grid over the ground shown or not (the game's toggle). */
View3D.prototype.setGrid = function (on) {
  this.grid.value = on ? 1 : 0;
  this.dirty = true;
};

/**
 * The hours (beyond the contract): cycle true has the light follow the
 * world's clock, the day and the night going by; else it is held at hour
 * (0..24), or with null at 2D's still light, ten in the morning.
 */
View3D.prototype.setHours = function (cycle, hour) {
  this.cycle = cycle === true;
  this.held = this.cycle || hour === undefined ? null : hour;
  if (this.sun !== null)
    shine(
      this,
      this.orbit,
      Math.min(SHADOW_MAX, this.orbit.distance * FOG_NEAR),
    );
  this.dirty = true;
};

/** The hour the world is lit at now, and whether that is the night. */
View3D.prototype.hours = function () {
  var hour = this.cycle
    ? hourOf(dayClock(this))
    : this.held === null
      ? STILL
      : this.held;

  return {
    cycle: this.cycle,
    held: this.held,
    hour: hour,
    night: isNight(hour),
  };
};

View3D.prototype.setInput = function (input) {
  this.input = input || null;
};

// a code's picture: its model or stand-in rendered once offscreen (thumbnail.js),
// kept by code; the grey box before the view is up or for a road
View3D.prototype.thumbnail = function (code) {
  var made = this.thumbnails.get(code);

  if (made === undefined && this.stage !== null) {
    made = Promise.resolve(render(this.stage.renderer, code) || PLACEHOLDER);
    this.thumbnails.set(code, made);
  }

  return made || Promise.resolve(PLACEHOLDER);
};

View3D.prototype.probe = function (tile) {
  var flags = this.ground.shows(tile) ? SHOWS.GROUND : 0,
    b = this.core.buildingService.get(tile);

  if (b !== null && this.buildings !== null && this.buildings.shows(tile))
    flags |=
      b.data.classCode === BuildingClassCode.road ? SHOWS.ROAD : SHOWS.BUILDING;

  if (this.marks.has(tile)) flags |= SHOWS.HIGHLIGHT;

  return flags;
};

/** What the last frame drew and what is held, for tests and a readout. */
View3D.prototype.stats = function () {
  var info = this.stage === null ? null : this.stage.info();

  return {
    calls: info ? info.calls : 0,
    triangles: info ? info.triangles : 0,
    wanted: this.ground.count,
    meshed: this.ground.meshedCount,
    builds: this.ground.builds,
    // of them meshed on this thread, and come back from what was kept
    here: this.ground.here,
    hits: this.ground.hits,
    roughs: this.ground.roughs,
    kept: this.ground.remote === null ? 0 : this.ground.remote.bytes(),
    reach: this.reach,
    chunk: CHUNK,
    bytes: this.stage === null ? 0 : this.stage.bytes(),
    standing: this.buildings === null ? null : this.buildings.totals(),
    levels: this.buildings === null ? null : this.buildings.lod.stats().at,
    cars: this.vehicles === null ? 0 : Math.max(0, this.vehicles.count),
    animals: this.animals === null ? 0 : this.animals.herds.count(),
    trees: this.trees === null ? 0 : this.trees.total(),
    // fields of the relief's shadow shown so far (shade.js)
    shades: this.shade.fields,
    treeLevels: this.trees === null ? null : this.trees.lod.stats().at,
  };
};
