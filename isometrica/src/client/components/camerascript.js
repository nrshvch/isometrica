import engine from "engine";
import * as glMatrix from "gl-matrix";
import Events from "events";
import View from "../view";
import Config from "../config";
import Terrain from "../../core/terrain";
import Frames from "../frames";

var events = {
  inputMove: 0,
  inputClick: 1,
  inputDragStart: 2,
  inputDragEnd: 3,
  inputDrag: 4,
  //{gameViewportX, gameViewportY, scale}, see Viewport#events.pinch
  inputPinchStart: 5,
  inputPinch: 6,
  inputPinchEnd: 7,
  //a second tap straight after the first, in the same spot - it comes
  //instead of that second tap's inputClick
  inputDoubleTap: 8,
};

//how soon after one tap the next makes it a double tap, and how near, in
//page pixels - a finger does not land twice on the same one. A finger's
//only: a mouse has the zoom buttons, and ctrl and its wheel, and two clicks
//one after the other are two clicks - two tiles picked, a road laid end to
//end
var DOUBLE_TAP_TIME = 300,
  DOUBLE_TAP_DISTANCE = 24;

//how far the pointer goes before what it does is a drag rather than a tap,
//in page pixels - the screen's, whatever the zoom: a mouse held a little
//unsteady clicking is still clicking, and a finger more so
var DRAG_MOUSE = 6,
  DRAG_TOUCH = 10;

function CameraScript() {
  engine.Component.call(this);

  var self = this,
    lastPointerPos = null,
    moveLen = null,
    isDrag = false,
    lastPointerDownEvent = null,
    //the tap before, while the next one could still make it a double
    lastTap = null;

  function tap(e) {
    var now = Date.now(),
      zoom = self.gameObject.camera.zoom,
      isDouble =
        e.touch === true &&
        lastTap !== null &&
        now - lastTap.time <= DOUBLE_TAP_TIME &&
        Math.sqrt(
          Math.pow((e.gameViewportX - lastTap.x) * zoom, 2) +
            Math.pow((e.gameViewportY - lastTap.y) * zoom, 2),
        ) <= DOUBLE_TAP_DISTANCE;

    if (isDouble) {
      //a third tap starts over rather than making another double
      lastTap = null;
      self.dispatchEvent(self.events.inputDoubleTap, e);
    } else {
      lastTap = { time: now, x: e.gameViewportX, y: e.gameViewportY };
      self.dispatchEvent(self.events.inputClick, e);
    }
  }

  //These handlers take standard mouse\pointer events and transform them into game specific events like drag/click

  this.onPointerDown = function (sender, e) {
    lastPointerDownEvent = e;
    lastPointerPos = [e.gameViewportX, e.gameViewportY];
    moveLen = [0, 0];
    isDrag = false;
  };

  this.onPointerUp = function (sender, e) {
    if (lastPointerPos !== null) {
      if (isDrag) {
        self.dispatchEvent(self.events.inputDragEnd, e);
        isDrag = false;
      } else tap(e);

      moveLen = null;
      lastPointerPos = null;
    }
  };

  this.onPointerMove = function (sender, e) {
    if (lastPointerPos !== null) {
      var x = e.gameViewportX - lastPointerPos[0],
        y = e.gameViewportY - lastPointerPos[1];

      moveLen[0] += x;
      moveLen[1] += y;
      lastPointerPos[0] = e.gameViewportX;
      lastPointerPos[1] = e.gameViewportY;

      if (
        !isDrag &&
        Math.sqrt(Math.pow(moveLen[0], 2) + Math.pow(moveLen[1], 2)) *
          self.gameObject.camera.zoom >
          (e.touch === true ? DRAG_TOUCH : DRAG_MOUSE)
      ) {
        isDrag = true;
        //a tap, a drag and a tap is no double tap
        lastTap = null;
        self.dispatchEvent(self.events.inputDragStart, lastPointerDownEvent);
        //the way it has gone since it came down, all of it: what is dragged
        //stays under it, none of the way there lost
        x = moveLen[0];
        y = moveLen[1];
      }

      if (isDrag)
        self.dispatchEvent(self.events.inputDrag, { e: e, dx: x, dy: y });
    }

    self.dispatchEvent(self.events.inputMove, e);
  };

  this.onPointerOut = function (sender, e) {
    if (lastPointerPos !== null) {
      moveLen = null;
      lastPointerPos = null;

      if (isDrag) self.dispatchEvent(self.events.inputDragEnd, e);
    }
  };

  this.onPinchStart = function (sender, e) {
    lastTap = null;
    self.dispatchEvent(self.events.inputPinchStart, e);
  };

  this.onPinch = function (sender, e) {
    self.dispatchEvent(self.events.inputPinch, e);
  };

  this.onPinchEnd = function (sender, e) {
    self.dispatchEvent(self.events.inputPinchEnd, e);
  };
}

CameraScript.events = events;

CameraScript.prototype = Object.create(engine.Component.prototype);

CameraScript.prototype.events = events;
CameraScript.prototype.constructor = CameraScript;

//for a debug panel (engine Stats): what telling what is under the pointer
//takes - a pick runs now and then, not every frame - and how many there are
var PICK = engine.Stats.section("pick"),
  PICKS = engine.Stats.counter("picks");

var tmpctx = document.createElement("canvas").getContext("2d"),
  vec3Buffer1 = new Float32Array(3),
  vec3Buffer2 = new Float32Array(3),
  COS45 = Math.cos((45 * Math.PI) / 180);

tmpctx.canvas.width = 256;
tmpctx.canvas.height = 256;

/**
 * Whether x, y lands on the text drawn at x0, y0 - the box it takes up, as
 * wide as it is measured to be and as tall as its font, laid out the way
 * TextRenderer draws it. A label several lines tall is only known roughly,
 * by the box around the point it hangs off.
 */
function textHit(text, x0, y0, x, y) {
  if (text.lines !== undefined)
    return x >= x0 - 20 && x <= x0 + 20 && y >= y0 - 20 && y <= y0 + 20;

  tmpctx.font = text.style;

  var size = /(\d+)px/.exec(text.style),
    //the outline sticks out past the letters by half its width
    pad = text.strokeStyle ? (text.lineWidth || 4) / 2 : 0,
    w = tmpctx.measureText(text.text).width + 2 * pad,
    h = (size !== null ? +size[1] : 12) + 2 * pad,
    left =
      text.align === "left" || text.align === "start"
        ? x0
        : text.align === "right" || text.align === "end"
          ? x0 - w
          : x0 - w / 2,
    top =
      text.valign === "top" || text.valign === "hanging"
        ? y0
        : text.valign === "middle"
          ? y0 - h / 2
          : y0 - h;

  return x >= left && x <= left + w && y >= top && y <= top + h;
}

/**
 * @type {Transform}
 */
CameraScript.prototype.target = null;

CameraScript.prototype.onTargetUpdate = null;
CameraScript.prototype.onPointerMove = null;
CameraScript.prototype.onPointerDown = null;
CameraScript.prototype.onPointerUp = null;
CameraScript.prototype.onPointerOut = null;
CameraScript.prototype.onPinchStart = null;
CameraScript.prototype.onPinch = null;
CameraScript.prototype.onPinchEnd = null;
CameraScript.prototype.panSens = 1;
CameraScript.prototype._lock = false;
//held on something that moves it every frame (games/delivery): it cannot be
//dragged off it, and zooms about the middle of the screen
CameraScript.prototype.follow = false;

CameraScript.prototype.lock = function (l) {
  if (l === undefined) return this._lock;

  this._lock = l;
};

CameraScript.prototype.awake = function () {
  var camera = this.gameObject.camera,
    self = this;

  camera.addEventListener(camera.events.viewportSet, function (camera) {
    var viewport = camera.viewport;

    Events.on(viewport, viewport.events.pointerdown, self.onPointerDown);
    Events.on(viewport, viewport.events.pointerup, self.onPointerUp);
    Events.on(viewport, viewport.events.pointermove, self.onPointerMove);
    Events.on(viewport, viewport.events.pointerout, self.onPointerOut);
    Events.on(viewport, viewport.events.pinchstart, self.onPinchStart);
    Events.on(viewport, viewport.events.pinch, self.onPinch);
    Events.on(viewport, viewport.events.pinchend, self.onPinchEnd);
  });

  camera.addEventListener(camera.events.viewportRemoved, function (camera) {
    var viewport = camera.viewport;

    viewport.removeEventListener(
      viewport.events.pointerdown,
      self.onPointerDown,
    );
    viewport.removeEventListener(viewport.events.pointerup, self.onPointerUp);
    viewport.removeEventListener(
      viewport.events.pointermove,
      self.onPointerMove,
    );
    viewport.removeEventListener(viewport.events.pointerout, self.onPointerOut);
    viewport.removeEventListener(viewport.events.pinchstart, self.onPinchStart);
    viewport.removeEventListener(viewport.events.pinch, self.onPinch);
    viewport.removeEventListener(viewport.events.pinchend, self.onPinchEnd);
  });

  //this.gameObject.transform.setPosition(11585, 0, 15609);
  //this.gameObject.transform.setPosition(2784.961181640625, 0, 3594.453369140625);
  this.gameObject.transform.setPosition(1000000.123, 0, 1000000.645);
  this.gameObject.transform.rotate(30, 45, 0, "self");
};

//where the camera is, x, y and z in the world, as it was last put (place) -
//the transform has it a hair off there, on a whole pixel - and where the
//transform was put for it, to tell when something else has moved it since;
//null till it is first put
CameraScript.prototype._at = null;
CameraScript.prototype._put = null;
//the lift it is easing to, and the ground's level (groundLevel, steps;
//null off Terragen's ground) as the haze has it, easing to _levelTo
//(rise); whether it is easing
CameraScript.prototype._liftTo = null;
CameraScript.prototype.level = null;
CameraScript.prototype._levelTo = null;
CameraScript.prototype._easing = false;

var placeBuffer = [0, 0, 0];

/**
 * Where the camera is: where it was put, not the whole pixel next to it the
 * transform was put on (place) - or wherever the transform is, if something
 * else moved it meanwhile.
 *
 * @returns {number[]} x, y, z in the world
 */
function where(self) {
  var pos = self.gameObject.transform.getPosition(),
    put = self._put;

  if (
    put !== null &&
    Math.abs(pos[0] - put[0]) < 0.01 &&
    Math.abs(pos[1] - put[1]) < 0.01 &&
    Math.abs(pos[2] - put[2]) < 0.01
  )
    return self._at.slice();

  return pos;
}

/**
 * Puts the camera at x, y, z - or rather a hair off along the ground, under
 * half a pixel, where the world falls on whole pixels of the screen. The
 * pictures are put to the nearest pixel each; with the camera on a fraction
 * of one, two that are whole pixels apart could round apart, a pixel off,
 * with nothing between them. Where it was put is kept as where it is (where)
 * - panned a fraction of a pixel at a time, it still gets there.
 */
//how high the camera rides over x, z: the ground's height there, smoothed
//over LIFT_SPAN tiles each way, so the land under the middle of the screen
//is where it is drawn whatever its height (Terragen's mountains). A pan
//eases the camera there (rise), the picture never jumps (skill rendering,
//camera.md, Riding the ground)
var LIFT_SPAN = 16;

function groundLift(x, z) {
  var core = typeof vkaria !== "undefined" && vkaria.core,
    terrain = core && core.world ? core.world.terrain : null;

  if (!terrain) return 0;

  var tx = Math.round(x / Config.tileSize),
    tz = Math.round(z / Config.tileSize),
    sum = 0;

  for (var j = -1; j <= 1; j++)
    for (var i = -1; i <= 1; i++)
      sum += Math.max(
        0,
        terrain.getGridPointHeight(tx + i * LIFT_SPAN, tz + j * LIFT_SPAN),
      );

  return (sum / 9) * Config.tileZStep;
}

//how high the ground under the camera is, steps: of the tile under it and
//those round it, LEVEL_SPAN tiles off - the haze's level (Lighting begin);
//on Terragen's ground only, none on the noise's
var LEVEL_SPAN = 2;

function groundLevel(x, z) {
  var core = typeof vkaria !== "undefined" && vkaria.core,
    terrain = core && core.world ? core.world.terrain : null;

  if (!terrain || Terrain.ground() === null) return null;

  var tx = Math.round(x / Config.tileSize),
    tz = Math.round(z / Config.tileSize),
    sum = 0;

  for (var j = -1; j <= 1; j++)
    for (var i = -1; i <= 1; i++)
      sum += Math.max(
        0,
        terrain.getGridPointHeight(tx + i * LEVEL_SPAN, tz + j * LEVEL_SPAN),
      );

  return sum / 9;
}

//how long the camera takes to rise or sink most of the way (1 - 1/e) to a
//new lift, ms, and the haze's level to a new one: the level slower, its
//haze fading rather than snapping; and near enough to stop, world units
var LIFT_EASE = 140,
  LEVEL_EASE = 400,
  SETTLED = 0.05;

/**
 * The lift for a camera going to x, z - eased to (ease) from where it is
 * rather than jumped to: panned off a valley onto a cliff, the smoothed
 * ground under it changes by a share of the cliff from one tile to the
 * next. Its level too.
 *
 * @returns {number} the height to put it at now
 */
function rise(self, x, z) {
  self._liftTo = groundLift(x, z);
  self._levelTo = groundLevel(x, z);
  ease(self);

  return self._at === null ? self._liftTo : self._at[1];
}

//put right there, lift and level, nothing to ease (moveTo, lookAt)
function settle(self, x, z) {
  self._liftTo = groundLift(x, z);
  self._levelTo = groundLevel(x, z);
  self.level = self._levelTo;

  return self._liftTo;
}

//a step of the way to the lift and the level a frame, till they are there
function ease(self) {
  if (self._easing) return;

  self._easing = true;

  var last = null;

  function step(now) {
    var dt = last === null ? 16 : Math.min(100, now - last),
      going = false,
      pos = where(self),
      d = self._liftTo - pos[1];

    last = now;

    if (Math.abs(d) > SETTLED) {
      place(self, pos[0], pos[1] + d * (1 - Math.exp(-dt / LIFT_EASE)), pos[2]);
      going = true;
    } else if (d !== 0) place(self, pos[0], self._liftTo, pos[2]);

    var to = self._levelTo;

    if (to === null || self.level === null) self.level = to;
    else if (Math.abs(to - self.level) > SETTLED / Config.tileZStep) {
      self.level += (to - self.level) * (1 - Math.exp(-dt / LEVEL_EASE));
      Frames.ask("level");
      going = true;
    } else if (self.level !== to) {
      self.level = to;
      Frames.ask("level");
    }

    if (going) requestAnimationFrame(step);
    else self._easing = false;
  }

  requestAnimationFrame(step);
}

function place(self, x, y, z) {
  var transform = self.gameObject.transform,
    camera = self.gameObject.camera,
    px = x,
    pz = z;

  if (camera.viewport !== null) {
    //where the world's 0, 0, 0 would be on the screen from x, y, z - the
    //camera moved along the screen moves it the other way
    var M = camera.getWorldToScreen(),
      pos = transform.getPosition(placeBuffer),
      dx = x - pos[0],
      dy = y - pos[1],
      dz = z - pos[2],
      sx = M[12] - (M[0] * dx + M[4] * dy + M[8] * dz),
      sy = M[13] - (M[1] * dx + M[5] * dy + M[9] * dz),
      fx = sx - Math.round(sx),
      fy = sy - Math.round(sy),
      det = M[0] * M[9] - M[8] * M[1];

    //as far along the ground as takes it the rest of the way to them
    if (det !== 0) {
      px = x + (fx * M[9] - M[8] * fy) / det;
      pz = z + (M[0] * fy - M[1] * fx) / det;
    }
  }

  self._at = [x, y, z];
  self._put = [px, y, pz];
  transform.setPosition(px, y, pz);
}

//how many pixels across the screen a unit of the world is, looked at from
//straight above: a tile 64 a side, as wide as it is seen from the side
var TOP_SCALE = Math.SQRT2;

/**
 * Looks at the world from straight above, north up - x to the right and the
 * world's z up the screen, a tile 64 by 64 - or back the way it is seen from
 * the side, unturned; over the same spot of the ground. Turning it is for
 * the side view only: it is to be unturned either way.
 */
CameraScript.prototype.setTop = function (top) {
  var transform = this.gameObject.transform,
    camera = this.gameObject.camera,
    pos = where(this),
    local = transform.local,
    mat4 = glMatrix.mat4;

  mat4.identity(local);
  if (top) {
    mat4.rotateX(local, local, Math.PI / 2);
    mat4.scale(local, local, [1 / TOP_SCALE, 1 / TOP_SCALE, 1 / TOP_SCALE]);
  } else {
    mat4.rotateY(local, local, Math.PI / 4);
    mat4.rotateX(local, local, Math.PI / 6);
  }

  this.top = top;
  //higher drawn later; from the side, further away first too
  camera.depthAxes = top ? [0, -1, 0] : [1, -1, 1];
  //turned straight away, and then onto a whole pixel the way it looks now
  transform.setPosition(pos[0], pos[1], pos[2]);
  place(this, pos[0], pos[1], pos[2]);
};

CameraScript.prototype.top = false;

CameraScript.prototype.setGameObject = function (gameObject) {
  engine.Component.prototype.setGameObject.call(this, gameObject);
  gameObject.cameraScript = this;
};

/**
 * @param {Transform} target
 */
CameraScript.prototype.setTarget = function (target) {
  if (this.target !== null) {
    this.removeTarget();
  } else {
    var targetTransform = target.gameObject.transform;

    this.target = target;

    this.onTargetUpdate = function (transform) {
      CameraScript.prototype.moveTo(transform);
    };

    targetTransform.addEventListener(
      targetTransform.events.update,
      this.onTargetUpdate,
    );
  }
};

CameraScript.prototype.unsetTarget = function () {
  if (this.target !== null) {
    var targetTransform = this.target.gameObject.transform;

    this.target = null;

    targetTransform.removeEventListener(
      targetTransform.events.update,
      this.onTargetUpdate,
    );
  }
};

CameraScript.prototype.moveTo = function (transform) {
  var pos = transform.getPosition();

  this._glide = null;
  place(this, pos[0], settle(this, pos[0], pos[2]), pos[2]);
};

CameraScript.prototype.pan = function (x, y) {
  if (this._lock || this.follow) return;

  //dragged off a glide, it is let go of there
  this._glide = null;

  var d = this.panShift(x, y),
    at = where(this);

  place(
    this,
    at[0] + d[0],
    rise(this, at[0] + d[0], at[2] + d[1]),
    at[2] + d[1],
  );
};

/**
 * How far along the ground a pan by x, y moves the camera, in the world - its
 * x and z - without moving it: for where it is to end up, say, before it
 * glides there (glideTo).
 *
 * @returns {number[]}
 */
CameraScript.prototype.panShift = function (x, y) {
  //from above, x is across the screen and z up it
  if (this.top)
    return [-x / TOP_SCALE / this.panSens, y / TOP_SCALE / this.panSens];

  //the way along the ground that goes that way on screen as it is seen,
  //and in the world, the camera turned (see client/view)
  return View.unvector(
    (-x * COS45 + y / COS45) / this.panSens,
    (x * COS45 + y / COS45) / this.panSens,
  );
};

//how long the camera takes to glide somewhere, ms; and how far off it starts
//at the furthest, in tiles - from further, it jumps that near first, rather
//than have all the ground on the way painted for a moment each
var GLIDE_MS = 400,
  GLIDE_FROM = 40;

//the glide under way, if any - let go of when the camera is put elsewhere
CameraScript.prototype._glide = null;

/**
 * Takes the camera to a point of the ground over a moment, easing in - the
 * way moveTo puts it right there. Dragged meanwhile, it stops where it is.
 *
 * @param x {number} in the world
 * @param z {number}
 */
CameraScript.prototype.glideTo = function (x, z) {
  var self = this,
    pos = where(this),
    dx = pos[0] - x,
    dz = pos[2] - z,
    far = GLIDE_FROM * Config.tileSize,
    d = Math.sqrt(dx * dx + dz * dz),
    glide = (this._glide = {}),
    start = null;

  if (d > far) {
    dx *= far / d;
    dz *= far / d;
  }

  function step(now) {
    //put elsewhere, or off on another glide, meanwhile
    if (self._glide !== glide) return;

    if (start === null) start = now;

    var t = Math.min(1, (now - start) / GLIDE_MS),
      //fast to start with, and slowing down on the way in
      left = Math.pow(1 - t, 3);

    place(
      self,
      x + dx * left,
      rise(self, x + dx * left, z + dz * left),
      z + dz * left,
    );

    if (t < 1) requestAnimationFrame(step);
    else self._glide = null;
  }

  requestAnimationFrame(step);
};

/**
 * Puts the camera on a point of the ground, moved on the screen by so many
 * pixels - for keeping something in sight above a panel over the bottom of
 * the screen, say. Held on it (follow) or not.
 *
 * @param x {number} in the world
 * @param z {number}
 * @param [up] {number} how far over the middle of the screen the point is
 *        shown, in the viewport's pixels - the page's over the zoom
 */
CameraScript.prototype.lookAt = function (x, z, up) {
  var follow = this.follow;

  this._glide = null;
  place(this, x, settle(this, x, z), z);

  if (up) {
    this.follow = false;
    this.pan(0, -up);
    this.follow = follow;
  }
};

//how far the camera turns about the up axis for a quarter turn of the view,
//in degrees, the way client/view counts them
var TURN = -90;

/**
 * Turns the camera round by so many quarter turns about the ground in the
 * middle of the screen, which stays there - and the order things are drawn
 * in with it (CameraComponent#depthAxes). The world is seen from another
 * side; client/view tells what is seen of what from there.
 */
CameraScript.prototype.turn = function (by) {
  var transform = this.gameObject.transform,
    pos = where(this),
    camera = this.gameObject.camera;

  transform.setPosition(0, 0, 0);
  transform.rotate(0, TURN * by, 0, "world");
  place(this, pos[0], pos[1], pos[2]);

  View.setTurns(View.turns() + by);

  //away from the camera along the ground as it is seen: away unturned
  var away = View.unvector(1, 1);

  camera.depthAxes = [away[0], -1, away[1]];
};

/**
 * Zooms, keeping the ground that is at x, y on screen right there - the spot
 * between the fingers, or under the pointer - or else the middle of it.
 *
 * @param [zoom] {number} see engine CameraComponent#zoom
 * @param [x] {number} in viewport pixels at the zoom it is at now
 * @param [y] {number}
 * @returns {number|undefined} the zoom it is at, when not given one
 */
CameraScript.prototype.zoom = function (zoom, x, y) {
  var camera = this.gameObject.camera,
    from = camera.zoom,
    viewport = camera.viewport;

  if (zoom === undefined) return from;

  if (zoom === from || this._lock) return;

  if (viewport === null || x === undefined) {
    camera.setZoom(zoom);
    return;
  }

  //how far off the middle of the screen it is, in page pixels, which
  //are the ones that stay where they are
  var dx = (x - viewport.width / 2) * from,
    dy = (y - viewport.height / 2) * from;

  camera.setZoom(zoom);

  //the camera zooms about the middle, so that ground is still dx / from
  //of its pixels off it - and pixels of a new size, of which it should
  //be dx / zoom
  this.pan(dx / zoom - dx / from, dy / zoom - dy / from);
};

CameraScript.prototype.pickGameObject = function (x, y, resultArray) {
  engine.Stats.begin(PICK);
  engine.Stats.count(PICKS, 1);

  var result = pick(this, x, y, resultArray);

  engine.Stats.end(PICK);

  return result;
};

/**
 * Whether pixel x, y of image is there to be seen: of the picture as the
 * frame draws it - from its pictures to be lit, on a layer that is lit
 * (client/cachedsprite hitAt) - never put on a page for the asking; or, of
 * a picture that cannot tell, as it is put on a page.
 */
function hit(image, layer, x, y) {
  if (image.hitAt !== undefined)
    return image.hitAt(
      x,
      y,
      (engine.Config.litLayersMask & (1 << layer)) !== 0,
    );

  return (
    image.acquire !== undefined &&
    image.acquire() &&
    vkaria.sprites.cache.alphaAt(
      image.sourceImage,
      image.offsetX + x,
      image.offsetY + y,
    ) > 0
  );
}

//for whatever picks among pictures of its own that are not gameObjects
//(client/groundchunk)
CameraScript.hit = hit;

//what may be under the pointer, and where each picture's corner is on the
//screen (engine Canvas2dRenderer under) - kept for the next pick
var found = [],
  corners = [];

function pick(self, x, y, resultArray) {
  var result = resultArray || [],
    n = engine.Canvas2dRenderer.under(
      self.gameObject.world,
      self.gameObject.camera,
      x,
      y,
      found,
      corners,
    ),
    gameObject,
    sprite,
    i;

  for (i = 0; i < n; i++) {
    gameObject = found[i];
    found[i] = null;
    sprite = gameObject.spriteRenderer;

    //a picture whose box takes in the pointer, put where the frame puts it:
    //the pixel itself - or anything else there, looked at itself
    if (corners[2 * i] === corners[2 * i] && sprite === gameObject.renderer) {
      if (
        hit(
          sprite.sprite,
          sprite.layer,
          Math.floor(x - corners[2 * i]),
          Math.floor(y - corners[2 * i + 1]),
        )
      )
        result.push(gameObject);
    } else if (closer(self, gameObject, x, y)) result.push(gameObject);
  }

  return result;
}

/**
 * Whether what gameObject draws is under x, y on the screen - one the
 * slots could not tell about, drawn at a point (text) or culled some other
 * way, looked at itself, as every gameObject there was once was.
 */
function closer(self, gameObject, x, y) {
  var vec3 = glMatrix.vec3,
    camera = self.gameObject.camera,
    sprite = gameObject.spriteRenderer,
    text = gameObject.textRenderer,
    x0,
    y0;

  gameObject.transform.getPosition(vec3Buffer1);

  //off the screen
  vec3.transformMat4(vec3Buffer2, vec3Buffer1, camera.getWorldToViewport());
  if (Math.abs(vec3Buffer2[0]) > 1 || Math.abs(vec3Buffer2[1]) > 1)
    return false;

  vec3.transformMat4(vec3Buffer1, vec3Buffer1, camera.getWorldToScreen());

  if (sprite !== undefined && sprite.enabled) {
    x0 = vec3Buffer1[0] - sprite.pivotX;
    y0 = vec3Buffer1[1] - sprite.pivotY;

    return (
      x >= x0 &&
      x <= x0 + sprite.sprite.width &&
      y >= y0 &&
      y <= y0 + sprite.sprite.height &&
      hit(sprite.sprite, sprite.layer, Math.floor(x - x0), Math.floor(y - y0))
    );
  }

  return (
    text !== undefined &&
    text.enabled &&
    textHit(text, vec3Buffer1[0], vec3Buffer1[1], x, y)
  );
}

export default CameraScript;
