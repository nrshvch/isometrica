/**
 * Today's 2D view behind the view contract (view/contract): a thin layer
 * over what the client already has - its camera script, hilites, sprite
 * cache - changing nothing it draws. Deleted with the 2D view at the
 * cutover. See isometrica/docs/view.md.
 */
import engine from "engine";
import Events from "events";
import CameraScript from "./components/camerascript";
import TileAreaBorderRenderer from "./components/tileareaborderrenderer";
import CompoundBuilding from "./compoundbuilding";
import RenderLayer from "./renderlayer";
import View from "./view";
import Config from "./config";
import Terrain from "../core/terrain";
import BuildingClassCode from "../data/classcode";
import Data from "../data/buildings";
import { SHOWS } from "../view/contract";

var DEG = 180 / Math.PI,
  // the 2D camera's tilt from the side (camerascript setTop): 30 degrees;
  // from above, 90. A tilt asked for over TOP_FROM is the view from above
  SIDE_TILT = 30,
  TOP_FROM = 60,
  // the zooms the player can rest on (client/cameracontrol ZOOMS)
  ZOOM_MIN = 0.5,
  ZOOM_MAX = 2,
  // how far over the camera's ground a ray starts, steps: the 2D camera has
  // no eye, the ray none of its own beginning
  RISE = 512,
  // how far a turnView(1) takes the yaw: the contract test reads it back
  TURN_YAW = -90;

var E = new Float64Array(3),
  P = new Float64Array(3),
  CAM = { x: 0, y: 0, h: 0, yaw: 0, tilt: 0, scale: 0 },
  INPUTS = [
    ["click", CameraScript.events.inputClick],
    ["doubleTap", CameraScript.events.inputDoubleTap],
    ["dragStart", CameraScript.events.inputDragStart],
    ["drag", CameraScript.events.inputDrag],
    ["dragEnd", CameraScript.events.inputDragEnd],
    ["move", CameraScript.events.inputMove],
  ];

/**
 * @param client {Vkaria} started (Vkaria#start: it has its camera)
 */
export default function View2D(client) {
  this.client = client;
  this.kind = "2d";
  this._observer = null;
  this._canvas = null;
  this._marks = new Map();
  this._token = 0;
  this._input = null;
  this._subs = [];
  this._moved = null;
}

View2D.prototype.attach = function (el) {
  var canvas = document.createElement("canvas"),
    viewport;

  canvas.className = "block size-full";
  el.appendChild(canvas);
  viewport = this.client.game.graphics.createViewport(canvas);
  viewport.setCamera(this.client.camera);
  viewport.setSize(viewport.canvas.offsetWidth, viewport.canvas.offsetHeight);
  this._observer = new ResizeObserver(function () {
    viewport.setSize(viewport.canvas.offsetWidth, viewport.canvas.offsetHeight);
  });
  this._observer.observe(el);
  this._canvas = viewport.canvas;
};

// the engine has no way to let go of a viewport: only its canvas goes
View2D.prototype.detach = function () {
  if (this._observer !== null) this._observer.disconnect();
  if (this._canvas !== null && this._canvas.parentNode)
    this._canvas.parentNode.removeChild(this._canvas);
  this._observer = this._canvas = null;
};

View2D.prototype.progress = function () {
  var p = this.client.sprites.progress(),
    all = p.painted + p.waiting;

  if (p.shown) return 1;

  return all === 0 ? 0 : Math.min(0.99, p.painted / all);
};

function script(self) {
  return self.client.camera.cameraScript;
}

// CSS pixels a viewport pixel (engine Viewport pixelSize): the viewport
// the camera draws into, whoever attached it
function pixels(self) {
  return self.client.camera.camera.viewport.pixelSize;
}

function matrix(self) {
  return self.client.camera.camera.getWorldToScreen();
}

// the way toward the eye, a unit vector in the world into E: across the
// screen's x and y directions (the 2D camera has no depth in its matrix)
function eye(M) {
  var vx = M[4] * M[9] - M[8] * M[5],
    vy = M[8] * M[1] - M[0] * M[9],
    vz = M[0] * M[5] - M[4] * M[1],
    len = Math.sqrt(vx * vx + vy * vy + vz * vz) * (vy < 0 ? -1 : 1);

  E[0] = vx / len;
  E[1] = vy / len;
  E[2] = vz / len;

  return E;
}

View2D.prototype.getCamera = function (out) {
  var M = matrix(this),
    pos = this.client.camera.transform.getPosition(P),
    ts = Config.tileSize,
    v = eye(M),
    flat = Math.sqrt(v[0] * v[0] + v[2] * v[2]);

  out = out || {};
  out.x = pos[0] / ts + 0.5;
  out.y = pos[2] / ts + 0.5;
  out.h = pos[1] / Config.tileZStep;
  out.tilt = Math.asin(Math.min(1, v[1])) * DEG;
  // from straight above the eye stands nowhere along the ground: north up
  out.yaw = flat < 1e-9 ? 0 : (Math.atan2(v[0], v[2]) * DEG + 360) % 360;
  out.scale =
    Math.sqrt(M[0] * M[0] + M[4] * M[4] + M[8] * M[8]) * ts * pixels(this);

  return out;
};

View2D.prototype.caps = function () {
  var c = this.getCamera(CAM),
    perZoom = c.scale / this.client.camera.camera.zoom;

  return {
    yawStep: 90,
    yaw0: c.yaw % 90,
    tiltMin: SIDE_TILT,
    tiltMax: 90,
    tiltSteps: true,
    scaleMin: perZoom * ZOOM_MIN,
    scaleMax: perZoom * ZOOM_MAX,
  };
};

View2D.prototype.setCamera = function (c) {
  var client = this.client,
    cs = script(this),
    ts = Config.tileSize;

  if (c.tilt !== undefined) client.setTopView(c.tilt > TOP_FROM);

  if (c.yaw !== undefined && !View.top()) {
    var now = this.getCamera(CAM).yaw,
      quarters = Math.round((((c.yaw - now) % 360) + 360) / 90) % 4,
      // quarter turns that take the yaw there, the shorter way round
      by = (quarters * 90) / TURN_YAW;

    if (by < -2) by += 4;
    if (by !== 0) client.turnView(by);
  }

  if (c.scale !== undefined) {
    var zoom = cs.zoom(),
      to = (zoom * c.scale) / this.getCamera(CAM).scale;

    cs.zoom(Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, to)));
  }

  if (c.x !== undefined || c.y !== undefined) {
    var at = this.getCamera(CAM),
      x = c.x === undefined ? at.x : c.x,
      y = c.y === undefined ? at.y : c.y;

    cs.lookAt((x - 0.5) * ts, (y - 0.5) * ts);
  }
};

View2D.prototype.toScreen = function (x, y, h, out) {
  var M = matrix(this),
    ts = Config.tileSize,
    X = (x - 0.5) * ts,
    Y = h * Config.tileZStep,
    Z = (y - 0.5) * ts,
    k = pixels(this),
    v = eye(M);

  out[0] = (M[0] * X + M[4] * Y + M[8] * Z + M[12]) * k;
  out[1] = (M[1] * X + M[5] * Y + M[9] * Z + M[13]) * k;
  // further from the eye, in tiles
  out[2] = -(v[0] * X + v[1] * Y + v[2] * Z) / ts;

  return out;
};

View2D.prototype.ray = function (sx, sy, out) {
  var M = matrix(this),
    k = pixels(this),
    ts = Config.tileSize,
    zs = Config.tileZStep,
    v = eye(M),
    // the ray starts this high, X and Z drawn at sx, sy: solved for
    Y = (this.client.camera.transform.getPosition(P)[1] / zs + RISE) * zs,
    bx = sx / k - M[4] * Y - M[12],
    by = sy / k - M[5] * Y - M[13],
    det = M[0] * M[9] - M[8] * M[1],
    X = (bx * M[9] - M[8] * by) / det,
    Z = (M[0] * by - M[1] * bx) / det;

  out[0] = X / ts + 0.5;
  out[1] = Z / ts + 0.5;
  out[2] = Y / zs;
  out[3] = -v[0] / ts;
  out[4] = -v[2] / ts;
  out[5] = -v[1] / zs;

  return out;
};

View2D.prototype.footprint = function (out) {
  var seen = this.client.tilesman.seen,
    ts = Config.tileSize;

  out[0] = seen[0] / ts + 0.5;
  out[1] = seen[1] / ts + 0.5;
  out[2] = seen[2] / ts + 0.5;
  out[3] = seen[3] / ts + 0.5;

  return out;
};

View2D.prototype.highlight = function (tiles, style) {
  var token = ++this._token,
    fill = style.fill || "rgba(0,160,255,0.35)",
    border = style.border || "rgba(0,192,255,0.9)",
    width = style.width === undefined ? 2 : style.width,
    list = Array.prototype.slice.call(tiles),
    mark;

  if (style.outline) {
    var go = new engine.GameObject("view2d outline"),
      r = go.addComponent(
        new TileAreaBorderRenderer(this.client.core.terrain, list),
      );

    r.layer = RenderLayer.groundDrawLayer;
    r.fillColor = fill;
    r.borderColor = border;
    r.borderWidth = width;
    r.dash = style.dash || [];
    this.client.game.logic.world.addGameObject(go);
    mark = { go: go, tokens: null, tiles: new Set(list) };
  } else
    mark = {
      go: null,
      tokens: this.client.hiliteMan.hilite(
        list.map(function (tile) {
          return {
            x: Terrain.extractX(tile),
            y: Terrain.extractY(tile),
            fillColor: fill,
            borderColor: border,
            borderWidth: width,
            borderDash: style.dash,
            underwater: style.underwater === true,
          };
        }),
      ),
      tiles: new Set(list),
    };

  this._marks.set(token, mark);

  return token;
};

View2D.prototype.unhighlight = function (token) {
  var mark = this._marks.get(token);

  if (mark === undefined) return;

  this._marks.delete(token);
  if (mark.go !== null) mark.go.destroy();
  else this.client.hiliteMan.disable(mark.tokens);
};

View2D.prototype.setInput = function (input) {
  var cs = script(this),
    camera = this.client.camera.camera,
    self = this;

  this._subs.forEach(function (s) {
    Events.off(cs, s[0], s[1]);
  });
  this._subs = [];
  if (this._moved !== null)
    camera.removeEventListener(camera.events.update, this._moved);
  this._moved = null;
  this._input = input;
  if (input === null) return;

  // the camera moved: the engine camera's own update, as the HUD hears it
  if (typeof input.camera === "function") {
    this._moved = input.camera;
    camera.addEventListener(camera.events.update, this._moved);
  }

  INPUTS.forEach(function (pair) {
    var fn = input[pair[0]];

    if (typeof fn !== "function") return;

    self._subs.push([
      pair[1],
      Events.on(cs, pair[1], function (sender, e) {
        var k = pixels(self),
          ev = e.e || e;

        fn(
          ev.gameViewportX * k,
          ev.gameViewportY * k,
          e.e ? e.dx * k : 0,
          e.e ? e.dy * k : 0,
        );
      }),
    ]);
  });
};

View2D.prototype.thumbnail = function (code) {
  var data = Data[code];

  if (!data || !data.compound)
    return Promise.reject(new Error("No picture of " + code));

  return CompoundBuilding.preview(this.client.sprites, data.compound);
};

View2D.prototype.probe = function (tile) {
  var client = this.client,
    flags = client.terrain.drawn(tile) ? SHOWS.GROUND : 0,
    b = client.buildman.getBuilding(tile),
    x = Terrain.extractX(tile),
    y = Terrain.extractY(tile);

  if (b !== null && b.view)
    flags |=
      b.staticData && b.staticData.classCode === BuildingClassCode.road
        ? SHOWS.ROAD
        : SHOWS.BUILDING;

  this._marks.forEach(function (mark) {
    if (mark.tiles.has(tile)) flags |= SHOWS.HIGHLIGHT;
  });
  client.hiliteMan.hiliters.forEach(function (h) {
    var r = h.gameObject.renderer;

    if (r.x === x && r.y === y) flags |= SHOWS.HIGHLIGHT;
  });

  return flags;
};
