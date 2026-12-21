/**
 * The world's 3D view behind the view contract (view/contract): one Stage
 * (engine-three) on a canvas, the camera an Orbit about a point on the
 * ground, the ground streamed in chunks to where the fog closes the view
 * (ground.js), highlights (marks.js), gestures (input.js). It draws when
 * its camera, the world's Feed or its chunks changed, nothing otherwise.
 * What stands on it (buildings.js: stand-ins, sites, rubble, roads as
 * strips) in the same chunks; the grid while a tool asks for it; the
 * traffic's cars as stand-ins (cars.js), read from their records once a
 * frame (drive). See isometrica/docs/view.md.
 */
import {
  Color,
  DirectionalLight,
  Fog,
  Group,
  HemisphereLight,
  PerspectiveCamera,
  Vector3,
} from "three";
import { Stage, Orbit } from "engine-three";
import Terrain from "../core/terrain";
import Feed from "../view/feed";
import { SHOWS } from "../view/contract";
import BuildingClassCode from "../data/classcode";
import Ground, { STEP, CHUNK } from "./ground";
import Buildings from "./buildings";
import Vehicles from "./cars";
import Trees from "./trees";
import Words from "./words";
import { render } from "./thumbnail";
import { withDetail } from "./detail";
import { mark, dispose as disposeMark } from "./marks";
import gestures from "./input";

var RAD = Math.PI / 180,
  // the camera's field of view, degrees (engine-three Stage)
  FOV = 40,
  // the tilt's caps (the owner: fixed 30 hides the horizon; straight down)
  TILT_MIN = 30,
  TILT_MAX = 90,
  // how near and far the eye stands from the point looked at, tiles
  NEAREST = 10,
  FURTHEST = 120,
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

// how high over the ground words stand, steps
var LIFT = 4;
// the sun's shadow: a map this many texels across, over a square round
// the point looked at as wide as the view's reach, but no wider than SHADOW_MAX
var SHADOW_MAP = 2048,
  SHADOW_MAX = 40,
  SUN = new Vector3(-0.45, 1, 0.3).normalize();

var V = new Vector3(),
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

// the fog a fragment is in: its distance from the eye rather than the
// depth along the view, so nothing past FOG_FAR shows at the screen's edges
// either - or, where that is further, as far as its ray would run to flat
// ground from the lowest tilt (fogFloor: the eye's height there). So a ray
// near level is closed whatever it meets: high ground ahead never shows
// over the fog (the owner: the tilt cap fixed, fog always on the horizon)
var FOG_FRAGMENT =
  "#ifdef USE_FOG\n" +
  "\tfloat fogLen = length( vFogRay );\n" +
  "\tfloat fogDepth = max( fogLen, fogFloor * fogLen / max( - vFogRay.y, 1e-4 * fogLen ) );\n" +
  "\tgl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, smoothstep( fogNear, fogFar, fogDepth ) );\n" +
  "#endif";

// that fog on a material (floor: the view's { value }); with grid, the
// tiles' edges drawn over it while grid.value is 1 (a shader, no geometry)
function radialFog(material, floor, grid) {
  var before = material.onBeforeCompile,
    key = material.customProgramCacheKey;

  material.onBeforeCompile = function (shader, renderer) {
    if (before) before.call(this, shader, renderer);
    shader.uniforms.fogFloor = floor;
    // the ray from the eye in the world's axes (the view's rotation undone)
    shader.vertexShader = shader.vertexShader
      .replace("void main() {", "varying vec3 vFogRay;\nvoid main() {")
      .replace(
        "#include <fog_vertex>",
        "vFogRay = ( vec4( mvPosition.xyz, 0.0 ) * viewMatrix ).xyz;",
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "void main() {",
        "uniform float fogFloor;\nvarying vec3 vFogRay;\nvoid main() {",
      )
      .replace(
        "#include <fog_fragment>",
        (grid
          ? "vec2 gridF = abs(fract(vTile + 0.5) - 0.5) / max(fwidth(vTile), vec2(1e-6));\n" +
            "\tfloat gridL = 1.0 - min(min(gridF.x, gridF.y), 1.0);\n" +
            "\tgl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.08), 0.35 * gridL * gridOn);\n"
          : "") + FOG_FRAGMENT,
      );
    if (!grid) return;
    shader.uniforms.gridOn = grid;
    shader.vertexShader = shader.vertexShader
      .replace("void main() {", "varying vec2 vTile;\nvoid main() {")
      .replace(
        "#include <project_vertex>",
        "#include <project_vertex>\n\tvTile = (modelMatrix * vec4(transformed, 1.0)).xz;",
      );
    shader.fragmentShader = shader.fragmentShader.replace(
      "void main() {",
      "uniform float gridOn;\nvarying vec2 vTile;\nvoid main() {",
    );
  };
  material.customProgramCacheKey = function () {
    return (
      (key ? key.call(this) : "") +
      (grid ? "view3d-radial-fog-grid" : "view3d-radial-fog")
    );
  };
}

/**
 * @param core {Object} the world (core/logic Logic), started
 */
export default function View3D(core) {
  this.core = core;
  this.kind = "3d";
  this.feed = new Feed(core);
  this.ground = new Ground(core);
  // the grid over the ground: 1 while a tool wants it (setGrid)
  this.grid = { value: 0 };
  // the eye's height over flat ground at the lowest tilt (FOG_FRAGMENT)
  this.fogFloor = { value: 0 };
  radialFog(this.ground.material, this.fogFloor, this.grid);
  radialFog(this.ground.waterMaterial, this.fogFloor);
  this.buildings = null;
  this.trees = null;
  // the traffic's records drawn (drive), and their stand-ins
  this.traffic = null;
  this.vehicles = null;
  // words over the city (words.js), once attached
  this.words = null;
  this.thumbnails = new Map();
  this.orbit = new Orbit({
    yaw: 45,
    tilt: 45,
    distance: 40,
    minTilt: TILT_MIN,
    maxTilt: TILT_MAX,
    minDistance: NEAREST,
    maxDistance: FURTHEST,
  });
  this.width = W0;
  this.height = H0;
  this.stage = null;
  this.canvas = null;
  this.marks = new Map();
  this.markGroup = new Group();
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
  this.reach = 0;
  this._frame = this.frame.bind(this);
  sync(this);
}

// the ground under x, y, steps: its tile's corners' middle
function groundAt(self, x, y) {
  if (x < 0 || y < 0 || x >= 65536 || y >= 65536) return 0;

  var c = self.core.terrain.tileCorners(
    Terrain.convertToIndex(Math.floor(x), Math.floor(y)),
    CORNERS,
  );

  return (c[0] + c[1] + c[2] + c[3]) / 4;
}

// the camera, the fog and the far plane put where the orbit says, now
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
  camera.aspect = self.width / self.height;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  if (self.sun) shine(self.sun, o, Math.min(SHADOW_MAX, d * FOG_NEAR));
  self.moved = true;
}

// the sun over the point looked at, its shadow box r round it
function shine(sun, o, r) {
  var c = sun.shadow.camera;

  sun.target.position.set(o.x, o.y, o.z);
  sun.position.set(o.x + SUN.x * 200, o.y + SUN.y * 200, o.z + SUN.z * 200);
  sun.target.updateMatrixWorld();
  sun.updateMatrixWorld();
  c.left = c.bottom = -r;
  c.right = c.top = r;
  c.near = 1;
  c.far = 400;
  c.updateProjectionMatrix();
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
  this.stage = Stage({
    canvas: canvas,
    width: this.width,
    height: this.height,
    pixelRatio: window.devicePixelRatio || 1,
    shadows: true,
  });

  var scene = this.stage.scene,
    sun = new DirectionalLight(0xffffff, 1.6);

  this.camera = this.stage.camera;
  this.camera.fov = FOV;
  this.buildings = new Buildings(this.core, FOV, this.height);
  radialFog(this.buildings.material, this.fogFloor);
  withDetail(this.buildings.material);
  this.trees = new Trees(this.core);
  radialFog(this.trees.material, this.fogFloor);
  this.vehicles = new Vehicles();
  radialFog(this.vehicles.material, this.fogFloor);
  scene.background = new Color(SKY);
  scene.fog = this.fog;
  sun.castShadow = true;
  sun.shadow.mapSize.set(SHADOW_MAP, SHADOW_MAP);
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.02;
  this.sun = sun;
  shine(sun, this.orbit, Math.min(SHADOW_MAX, this.orbit.distance * FOG_NEAR));
  scene.add(new HemisphereLight(0xdce8f4, 0x5a5040, 1.4), sun, sun.target);
  scene.add(
    this.ground.group,
    this.buildings.group,
    this.trees.group,
    this.vehicles.group,
    this.markGroup,
  );
  this.setCamera({});

  var observer = new ResizeObserver(function () {
    var w = canvas.offsetWidth,
      h = canvas.offsetHeight;

    if (w === 0 || h === 0 || (w === self.width && h === self.height)) return;
    self.width = w;
    self.height = h;
    self.stage.resize(w, h);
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
  this.marks.forEach(function (m) {
    disposeMark(m);
  });
  this.marks.clear();
  this.ground.dispose();
  if (this.buildings !== null) this.buildings.dispose();
  if (this.trees !== null) this.trees.dispose();
  if (this.vehicles !== null) this.vehicles.dispose();
  if (this.words !== null) this.words.dispose();
  this.words = null;
  this.feed.dispose();
  if (this.stage !== null) this.stage.dispose();
  if (this.canvas !== null && this.canvas.parentNode)
    this.canvas.parentNode.removeChild(this.canvas);
  this.stage = this.canvas = null;
};

/** A frame: the world's changes read, chunks streamed, drawn if needed. */
View3D.prototype.frame = function () {
  this.raf = requestAnimationFrame(this._frame);

  var o = this.orbit,
    moved = this.moved,
    feed = this.feed;

  if (feed.count > 0) {
    if (this.ground.read(feed)) this.dirty = true;
    this.buildings.read(feed, this.ground);
    this.trees.read(feed);
    feed.clear();
  }
  this.camera.updateMatrixWorld();
  this.camera.getWorldPosition(V);
  if (moved) {
    this.ground.want(this.camera, V.x, V.z, this.reach, o.x, o.z);
    this.buildings.follow(this.ground);
    this.trees.follow(this.ground);
  }
  if (this.ground.update()) this.dirty = true;
  if (this.buildings.update(V.x, V.y, V.z)) this.dirty = true;
  if (this.trees.update(V.x, V.y, V.z)) this.dirty = true;
  if (this.vehicles.setLevel(this.vehicles.levelFor(o.distance)))
    this.dirty = true;
  if (
    this.traffic !== null &&
    this.vehicles.update(this.traffic, this.getCamera(CAM).scale)
  )
    this.dirty = true;
  if (moved || this.dirty) this.stage.render();
  if (moved || this.words.dirty) this.words.place(this);
  this.dirty = false;
  this.moved = false;
  if (moved && this.input !== null && typeof this.input.camera === "function")
    this.input.camera();
};

// moved since the chunks were last asked for: not all there yet; and
// what stands on them, while chunks wait for their level
/**
 * The traffic's records to draw (view/traffic/cars, started by the game:
 * view/traffic/start), or null: a 3D view's own, beyond the contract.
 */
View3D.prototype.drive = function (traffic) {
  this.traffic = traffic;
  if (this.vehicles !== null) this.vehicles.count = -1;
};

/**
 * Words floating up over x, y (tiles; at the ground there) and gone: a
 * cost, an error, income. colour a CSS colour, or white.
 */
View3D.prototype.say = function (x, y, text, colour) {
  if (this.words !== null)
    this.words.say(x, y, groundAt(this, x, y) + LIFT, text, colour);
};

/** A label that stays over x, y under key (a city's name); text null: gone. */
View3D.prototype.label = function (key, x, y, text) {
  if (this.words === null) return;
  if (text === null) this.words.unlabel(key);
  else this.words.label(key, x, y, groundAt(this, x, y) + LIFT, text);
};

View3D.prototype.progress = function () {
  if (this.stage === null) return 0;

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

View3D.prototype.getCamera = function (out) {
  var o = this.orbit;

  out = out || {};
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

View3D.prototype.setCamera = function (c) {
  var o = this.orbit;

  if (c.x !== undefined) o.x = c.x;
  if (c.y !== undefined) o.z = c.y;
  if (c.yaw !== undefined) o.yaw = ((c.yaw % 360) + 360) % 360;
  if (c.tilt !== undefined) o.turn(0, c.tilt - o.tilt);
  if (c.scale !== undefined && c.scale > 0)
    o.zoom(this.height / (2 * Math.tan((FOV / 2) * RAD) * c.scale));
  o.y = groundAt(this, o.x, o.z) * STEP;
  sync(this);
};

// the camera moved by a gesture (input.js), CSS px and degrees
View3D.prototype.pan = function (dx, dy) {
  var o = this.orbit,
    k = 1 / this.getCamera(CAM).scale;

  o.pan(-dx * k, (dy * k) / Math.max(0.5, Math.sin(o.tilt * RAD)));
  this.setCamera({});
};

View3D.prototype.turn = function (dx, dy) {
  this.orbit.turn(-dx * 0.3, dy * 0.2);
  this.setCamera({});
};

View3D.prototype.pinch = function (scale, dyaw, dtilt) {
  this.orbit.turn(dyaw, dtilt);
  this.orbit.zoom(this.orbit.distance / scale);
  this.setCamera({});
};

View3D.prototype.zoom = function (factor) {
  this.orbit.zoom(this.orbit.distance * factor);
  this.setCamera({});
};

var CAM = { x: 0, y: 0, h: 0, yaw: 0, tilt: 0, scale: 0 };

View3D.prototype.toScreen = function (x, y, h, out) {
  var camera = this.camera;

  V.set(x, h * STEP, y).applyMatrix4(camera.matrixWorldInverse);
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
  out[0] = p.x;
  out[1] = p.z;
  out[2] = p.y / STEP;
  out[3] = V.x - p.x;
  out[4] = V.z - p.z;
  out[5] = (V.y - p.y) / STEP;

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
  var token = ++this.token,
    m = mark(this.core.terrain, Array.prototype.slice.call(tiles), style);

  this.marks.set(token, m);
  this.markGroup.add(m.group);
  this.dirty = true;

  return token;
};

View3D.prototype.unhighlight = function (token) {
  var m = this.marks.get(token);

  if (m === undefined) return;
  this.marks.delete(token);
  this.markGroup.remove(m.group);
  disposeMark(m);
  this.dirty = true;
};

/** The grid over the ground on or off (a tool's: 2D's terrain setGrid). */
View3D.prototype.setGrid = function (on) {
  this.grid.value = on ? 1 : 0;
  this.dirty = true;
};

View3D.prototype.setInput = function (input) {
  this.input = input || null;
};

// a code's picture: its stand-in rendered once offscreen (thumbnail.js),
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

  this.marks.forEach(function (m) {
    if (m.tiles.has(tile)) flags |= SHOWS.HIGHLIGHT;
  });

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
    reach: this.reach,
    chunk: CHUNK,
    bytes: this.stage === null ? 0 : this.stage.bytes(),
    standing: this.buildings === null ? null : this.buildings.totals(),
    levels: this.buildings === null ? null : this.buildings.lod.stats().at,
    cars: this.vehicles === null ? 0 : Math.max(0, this.vehicles.count),
    trees: this.trees === null ? 0 : this.trees.total(),
    treeLevels: this.trees === null ? null : this.trees.lod.stats().at,
  };
};
