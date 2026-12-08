/**
 * Turning the camera between sides as one smooth turn about the spot in the
 * middle of the screen, over a picture of each side laid on a lifted mesh.
 * See isometrica/.claude/skills/rendering/camera.md (The smooth turn).
 */
import engine from "engine";
import View from "./view";
import Carman from "./carman";
import Config from "./config";
import Frames from "./frames";

//the turn's GL, the engine's (render/turn)
var TurnView = engine.TurnView;

//how much more of the city each picture of it takes in than the screen
//shows, across and down
var OVER = 1.5;

//how long a turn from Q or E takes, ms - quick at first, easing out as it
//comes round (a key pressed meanwhile turning it on from wherever it is,
//as long again); how long a turn takes to settle on the nearest side once
//the finger lets go, and how long the picture takes to fade into the game
var TURN_MS = 600,
  //how far round a turn dragged has to go, degrees, to land on the next
  //side once the finger lets go - short of that, back on the one it set
  //off from
  COMMIT = 30,
  SETTLE_MS = 300,
  FADE_MS = 120;

//how many frames the game is let draw after it turns, or zooms out, before
//a picture is taken - no time to wait for whatever it has still to paint:
//each side's picture is taken once, as it is then
var WAIT = 2;

//how blurred the picture is halfway between two sides, page pixels
var BLUR = 6;

function smooth(k) {
  k = Math.max(0, Math.min(1, k));

  return k * k * (3 - 2 * k);
}

/**
 * @param root {Vkaria}
 */
function Turner(root) {
  this.root = root;
  this.active = false;
  //its GL (engine TurnView), made the first time
  this.gpu = null;
  //quarter turns asked for while one was ending, to go on with after
  this.next = 0;
}

Turner.prototype.camera = function () {
  return this.root.camera.cameraScript;
};

Turner.prototype.viewport = function () {
  return this.camera().gameObject.camera.viewport;
};

/**
 * Starts a turn from the side the camera is on, about x, y on the screen,
 * page pixels - the middle of it unless said: the picture laid over the
 * game as soon as the game has drawn the next frame, and the pictures taken
 * of the city.
 */
Turner.prototype.begin = function (x, y) {
  var viewport = this.viewport(),
    lighting = this.root.lighting;

  //from above, the map stays north up
  if (this.active || !viewport || !lighting || View.top()) return;

  var self = this,
    canvas = viewport.canvas,
    w = canvas.offsetWidth,
    h = canvas.offsetHeight;

  this.active = true;
  //the zoom it is drawn at, and the side it starts from
  this.zoom = this.camera().zoom();
  this.base = View.turns();
  //where the camera is now, a quarter turn at a time from there
  this.at = 0;
  this.zoomedOut = false;
  //how far it is turned, and about what - the ground, flat, under what is
  //at the spot on the screen once the first picture says how high that
  //stands (take); how much bigger it is shown about
  //where - the fingers pinching - and the pictures by the side they are of
  this.deg = 0;
  this.spot = x === undefined ? [w / 2, h / 2] : [x, y];
  this.grow = 1;
  this.pivot = [w / 2, h / 2];
  this.pictures = {};
  //the picture being taken - the first one quick, of what is on the
  //screen, the city drawn bare - and those to take after it
  this.job = { side: 0, wait: 0, quick: true };
  this.queue = [0];
  this.ending = null;
  this.chase = null;
  lighting.calm = true;
  //and the chunks of the world kept as they are till the turn is over
  if (this.root.tilesman) this.root.tilesman.hold(true);

  this.build(canvas);
  lighting.onFrame = function () {
    self.frame();
  };
};

//what is laid over the game: a box the size and place of the game's own
//canvas, the turner's canvas in it, blurred
Turner.prototype.build = function (canvas) {
  var box = document.createElement("div"),
    view = this.gpu ? this.gpu.canvas : document.createElement("canvas"),
    w = canvas.offsetWidth,
    h = canvas.offsetHeight;

  box.style.cssText =
    "position:absolute;overflow:hidden;pointer-events:none;" +
    "background:#1b1f24;visibility:hidden;" +
    "left:" +
    canvas.offsetLeft +
    "px;top:" +
    canvas.offsetTop +
    "px;width:" +
    w +
    "px;height:" +
    h +
    "px;transition:opacity " +
    FADE_MS +
    "ms linear";
  view.style.cssText = "position:absolute;left:0;top:0;width:100%;height:100%";
  view.width = w;
  view.height = h;

  box.appendChild(view);
  //over the canvas, and under whatever stands over it - the buttons, the
  //bar at the top: before them, the first of all that is laid out over it
  //(which the canvas itself is not)
  canvas.parentNode.insertBefore(box, canvas.parentNode.firstChild);

  this.box = box;
  this.shown = view;
  this.size = [w, h];
  if (this.gpu === null) this.gpu = new TurnView(view);
  this.gpu.targets(w, h);
};

/**
 * The game has drawn a frame: a picture taken of it, if one is due, and the
 * next one set up - the camera on that side, zoomed out to take in OVER
 * more, drawn bare - and once there is nothing more to take, the camera
 * back to its zoom; and the turn done with, if it is ending.
 */
Turner.prototype.frame = function () {
  var job = this.job;

  if (job !== null) {
    if (job.wait-- > 0) return;

    this.take(job.side);
    this.job = null;
  }

  while (this.queue.length > 0 && this.job === null) {
    var side = this.queue.shift();

    if (this.pictures[side] && !this.pictures[side].quick) continue;

    if (!this.zoomedOut) {
      this.camera().zoom(this.zoom / OVER);
      this.zoomedOut = true;
    }

    this.turnTo(side);
    this.job = { side: side, wait: WAIT };
  }

  //all there is taken: the side the camera is on taken once more, if it was
  //taken with some of it still to be painted, once it all is - and nothing
  //more to do then till more is wanted, or it ends
  var here = this.pictures[this.at];

  if (
    this.job === null &&
    this.ending === null &&
    here &&
    here.missing &&
    this.root.sprites.generator.idle()
  ) {
    here.missing = false;
    this.job = { side: this.at, wait: 0, again: true };
  }

  if (this.job !== null || this.ending === null) return;

  if (this.zoomedOut) {
    this.camera().zoom(this.zoom);
    this.zoomedOut = false;
  }

  if (this.ending !== null && this.ending.settled) this.close();
};

/**
 * The camera turned to side, a quarter turn at a time from where it started
 * - and moved for the spot it is turned about to be where it was on the
 * screen: it turns about the middle of the screen (Vkaria turnView), which
 * would put that elsewhere. So each side's picture is of what is round the
 * spot once the turn lands there, and the game is where the turn lands.
 */
Turner.prototype.turnTo = function (side) {
  if (side === this.at) return;

  var cam = this.camera(),
    was = this.shift(this.at),
    to = this.shift(side);

  cam.pan(-was[0], -was[1]);
  this.root.turnView(side - this.at);
  cam.pan(to[0], to[1]);
  this.at = side;
};

//how far the camera is moved on side for the spot to be where it was,
//pixels of the world (CameraScript pan): as much as turning about the
//middle of the screen rather than about the spot puts it elsewhere
Turner.prototype.shift = function (side) {
  var dx = this.spot[0] - this.size[0] / 2,
    dy = this.spot[1] - this.size[1] / 2,
    seen = TurnView.turned(side * 90, dx, dy);

  return [(dx - seen[0]) / this.zoom, (dy - seen[1]) / this.zoom];
};

//a picture of the side the camera is on, from the frame just drawn - its
//colours and how high each pixel of it stands
Turner.prototype.take = function (side) {
  var gpu = this.gpu,
    source = this.viewport().canvas,
    heights = this.root.lighting.view.readHeights(),
    old = this.pictures[side],
    taken = gpu.take(source, heights);

  //how high the ground is, by the camera that drew it: the same for every
  //picture of a side, at a zoom
  var quick = this.job !== null && this.job.quick === true,
    elevs =
      old && old.quick === quick && old.w === heights.w && old.h === heights.h
        ? old.elevs
        : elevations(gpu, this.root, heights.w, heights.h);

  if (old) gpu.forget(old, elevs);

  //the first picture: what is at the spot the turn is about, and how high
  //it stands - the turn is about the ground under it, for that to keep its
  //place, whatever it stands on, not the ground under it as if it were flat
  if (this.job !== null && this.job.quick === true)
    this.spot[1] += lift(this.root, heights, this.spot, this.zoom);

  this.pictures[side] = {
    colours: taken.colours,
    heights: taken.heights,
    elevs: elevs,
    w: heights.w,
    h: heights.h,
    quick: this.job !== null && this.job.quick === true,
    //with some of what is there still to be painted (frame) - once only
    missing:
      !(this.job !== null && this.job.again === true) &&
      !this.root.sprites.generator.idle(),
  };

  this.box.style.visibility = "visible";
  this.show();
};

/**
 * How far down the screen, page pixels, the ground as low as the sea is,
 * under what is at spot (page pixels, at zoom): as high as that stands over
 * what it stands on - its picture of how high it stands says (engine
 * DeferredRenderer readHeights) - and as high as the ground there is, or the road, over the
 * sea (client/carman groundHeight). The camera turns about that, flat, the
 * middle of the screen (client/components/camerascript turn).
 */
function lift(root, heights, spot, zoom) {
  var x = Math.floor(spot[0] / zoom),
    y = Math.floor(spot[1] / zoom),
    own = 0;

  if (x >= 0 && y >= 0 && x < heights.w && y < heights.h) {
    var i = ((heights.h - 1 - y) * heights.w + x) * 4;

    if (heights.data[i + 3] > 127) own = heights.data[i];
  }

  //the world onto the canvas, pixels - and where on the ground, as low as
  //the sea, a pixel of it is
  var M = root.camera.camera.getWorldToScreen(),
    det = M[0] * M[9] - M[8] * M[1],
    up = -M[5] * Config.tileZStep,
    down = own;

  //how high the ground is where the spot is depends on where that is, which
  //depends on how high it is: a few goes round settle it
  for (var k = 0; k < 4; k++) {
    var sx = spot[0] / zoom - M[12],
      sy = spot[1] / zoom + down - M[13],
      X = (sx * M[9] - M[8] * sy) / det,
      Z = (M[0] * sy - M[1] * sx) / det,
      ground = Math.max(
        0,
        Carman.groundHeight(root, X / Config.tileSize, Z / Config.tileSize),
      );

    down = own + ground * up;
  }

  return down * zoom;
}

/**
 * How high the ground is over the sea - or the road, as cars have it (client/
 * carman groundHeight) - where the ground as low as the sea is seen on a
 * picture w by h the camera draws now, every ELEV_STEP pixels of it (engine
 * TurnView), pixels: a texture of it.
 */
function elevations(gpu, root, w, h) {
  var ELEV_STEP = TurnView.ELEV_STEP,
    M = root.camera.camera.getWorldToScreen(),
    det = M[0] * M[9] - M[8] * M[1],
    up = -M[5] * Config.tileZStep,
    cols = Math.ceil(w / ELEV_STEP) + 1,
    rows = Math.ceil(h / ELEV_STEP) + 1,
    data = new Float32Array(cols * rows);

  for (var j = 0; j < rows; j++)
    for (var i = 0; i < cols; i++) {
      var sx = i * ELEV_STEP - M[12],
        sy = j * ELEV_STEP - M[13],
        X = (sx * M[9] - M[8] * sy) / det,
        Z = (M[0] * sy - M[1] * sx) / det;

      data[j * cols + i] =
        Math.max(
          0,
          Carman.groundHeight(root, X / Config.tileSize, Z / Config.tileSize),
        ) * up;
    }

  return gpu.elevations(cols, rows, data);
}

/**
 * How it is shown: turned deg degrees from the side it started on - +90
 * the next side round, as View +1 - and grow times bigger than the zoom it
 * started at, about x, y on the screen (the fingers pinching).
 */
Turner.prototype.view = function (deg, grow, x, y) {
  if (!this.active || this.ending !== null) return;

  this.deg = deg;
  if (grow !== undefined) this.grow = grow;
  if (x !== undefined) this.pivot = [x, y];

  //the pictures of the two sides it is between, to be taken
  var k = Math.floor(deg / 90);

  this.want(k);
  this.want(k + 1);
  this.show();
};

Turner.prototype.want = function (side) {
  if (!this.pictures[side] && this.queue.indexOf(side) === -1)
    this.queue.push(side);
};

//each side's picture turned into its own target, then the two into one on
//the screen, blurred the more the further it is from either side
Turner.prototype.show = function () {
  var deg = this.deg,
    k = Math.floor(deg / 90),
    t = deg / 90 - k,
    //the next side's picture coming in over this side's, halfway
    mixed = smooth((t - 0.3) / 0.4),
    a = this.pictures[k],
    b = this.pictures[k + 1];

  if (!a && !b) return;

  //(the engine TurnView: each turned, then the two mixed)
  this.gpu.show(this, a, b, k, mixed);

  var off = Math.abs(Math.sin((deg * Math.PI) / 90));

  this.shown.style.filter =
    off > 0.02 ? "blur(" + (BLUR * Math.pow(off, 0.7)).toFixed(2) + "px)" : "";
};

/**
 * Ends the turn: it settles on the nearest side - and, pinched, on the zoom
 * the fingers let go at, about where they were (zoom, x, y) - the camera
 * is put there, and the picture fades into the game drawn from there.
 */
Turner.prototype.end = function (zoom, x, y) {
  if (!this.active || this.ending !== null) return;

  var self = this,
    from = this.deg,
    //the side it set off from, unless it went COMMIT or more round
    to = Math.sign(from) * Math.floor((Math.abs(from) + 90 - COMMIT) / 90) * 90,
    grow = this.grow,
    goal = zoom === undefined ? 1 : zoom / this.zoom,
    start = performance.now();

  this.chase = null;
  this.ending = { side: to / 90, zoom: zoom, x: x, y: y, settled: false };
  //nothing more to take: what there is of it will do
  this.queue.length = 0;
  if (this.job !== null && !this.pictures[this.job.side]) this.job.wait = 0;
  else this.job = null;

  function step() {
    if (self.ending === null) return;

    var t = Math.min(1, (performance.now() - start) / SETTLE_MS),
      e = 1 - Math.pow(1 - t, 3);

    self.deg = from + (to - from) * e;
    self.grow = grow + (goal - grow) * e;
    self.show();

    //done once the game has drawn a frame
    if (t < 1) requestAnimationFrame(step);
    else self.ending.settled = true;
  }

  requestAnimationFrame(step);
};

//the camera where the turn ended - on that side, moved for the spot it
//turned about to be where it was on the screen, at the zoom it ended on -
//the game drawn from there for a frame or two, and the picture faded away
//into it
Turner.prototype.close = function () {
  var self = this,
    e = this.ending,
    cam = this.camera();

  if (e.placed === undefined) {
    this.turnTo(e.side);

    if (e.zoom !== undefined && e.zoom !== cam.zoom())
      cam.zoom(e.zoom, e.x / this.zoom, e.y / this.zoom);

    this.root.lighting.calm = false;
    e.placed = WAIT;
    return;
  }

  if (e.placed-- > 0) return;

  this.root.lighting.onFrame = null;
  this.box.style.opacity = "0";
  setTimeout(function () {
    if (self.box.parentNode) self.box.parentNode.removeChild(self.box);
    if (self.root.tilesman) self.root.tilesman.hold(false);
    //the chunks caught up, and the game seen again: a frame (client/frames)
    Frames.ask("turn");
    self.active = false;

    //a key pressed while it was ending: on to that
    if (self.next !== 0) {
      var by = self.next;

      self.next = 0;
      self.turn(by);
    }
  }, FADE_MS);
  this.ending = null;
  for (var side in this.pictures) this.gpu.forget(this.pictures[side]);
  this.pictures = {};
};

/**
 * A quarter turn of the world - by 1 or -1 - from Q or E: on top of any
 * turn still going, each key a quarter turn more, the turn going on till it
 * gets there, quickly, slowing as it does.
 */
Turner.prototype.turn = function (by) {
  if (View.top()) return;

  if (this.active && (this.ending !== null || this.chase === null)) {
    this.next += by;
    return;
  }

  if (!this.active) {
    this.begin();

    if (!this.active) {
      this.root.turnView(by);
      return;
    }
  }

  var fresh = this.chase === null;

  if (fresh) this.chase = { goal: 0 };

  //on from wherever it is now, to the side past the one it was going to
  this.chase.goal += by * 90;
  this.chase.from = this.deg;
  this.chase.start = performance.now();
  if (fresh) this.run();

  //the side it turns to first, needed by halfway
  var side = Math.round(this.chase.goal / 90);

  if (!this.pictures[side] && this.queue.indexOf(side) === -1)
    this.queue.unshift(side);
};

//the turn from the keys going on, a frame at a time, towards its goal: in
//TURN_MS, quick at first and easing out as it comes round
Turner.prototype.run = function () {
  var self = this;

  function step(now) {
    var c = self.chase;

    if (c === null || !self.active) return;

    var t = Math.min(1, (now - c.start) / TURN_MS),
      e = 1 - Math.pow(1 - t, 3);

    self.view(c.from + (c.goal - c.from) * e);

    if (t >= 1) {
      self.deg = c.goal;
      self.end();
    } else requestAnimationFrame(step);
  }

  requestAnimationFrame(step);
};

//how much more of the city than the screen shows its pictures take in -
//for what is got ready ahead of a turn to take in as much (client/preloader)
Turner.prototype.over = OVER;

export default Turner;
