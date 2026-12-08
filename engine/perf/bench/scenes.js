/**
 * The bench's scenes (skill engine-perf §5): generated, no assets, each by
 * an id and set by N, zoom, motion, churn, idleness, viewport, dpr and the
 * display's rate. Built from the engine's own API, so a browser page can
 * build them the same (step 03).
 *
 * The world: sprites over a stretch `screens` times the viewport's area,
 * seen by an unturned camera at its middle, on five layers shaped like
 * isometrica's Config - ground (lit, flat, not sorted) tiling it all,
 * decals (lit, flat, sorted), objects (lit, sorted), movers (lit, sorted),
 * labels (not lit, sorted); depthAxes [0, 1, 0]: higher on the screen is
 * further. Seeded (shared/random): the same scene every time.
 *
 * A scene with `pages` (step 05e): the objects drawn from that many
 * pictures of their own, as a city's are, and everything through glsink's
 * model of isometrica's sprite pages (pages.js) - painted when first drawn,
 * within a budget; `halfFrom`, the city's pixels a frame pixel from which
 * the variants are drawn (halfSprites; 2, zoom 0.5, unless given).
 */
import Random from "shared/random";

export var LAYERS = {
  count: 5,
  names: ["ground", "decals", "objects", "movers", "labels"],
  //layers 0-3 lit, 0-1 flat, 0 not depth-sorted
  litMask: 0b1111,
  flatMask: 0b0011,
  noSortMask: 0b0001,
};

var GROUND = 0,
  DECALS = 1,
  OBJECTS = 2,
  MOVERS = 3,
  LABELS = 4;

//the pictures: sizes as a city's, packed on one 1024² page
var PICTURES = [
  ["tile", 64, 32],
  ["decal", 32, 16],
  ["small", 32, 48],
  ["house", 48, 64],
  ["tall", 64, 96],
  ["tower", 96, 128],
  ["anim0", 48, 64],
  ["anim1", 48, 64],
  ["anim2", 48, 64],
  ["anim3", 48, 64],
  ["car", 24, 16],
  ["label", 40, 12],
];

//how often each object picture is drawn - a mean area of ~2,200 px
var OBJECT_MIX = [
  ["small", 0.4],
  ["house", 0.35],
  ["tall", 0.2],
  ["tower", 0.05],
];

/**
 * The atlas glsink paints and the sprites the scenes use: {page, pages,
 * entries, sprite: {name: sprite}} - a sprite {width, height, u, v, page}.
 */
/**
 * Picture n of PICTURES, w by h, painted at a scale into rgba - its model a
 * flat colour of its own, opaque but for a see-through corner 2 by 2: at
 * 0.5 the same model on a grid half as big, a pixel's middle where two of
 * the full one's meet (isometrica shared/gen/scale; pages.js).
 */
export function paint(n, w, h, scale, rgba) {
  var W = Math.ceil(w * scale),
    H = Math.ceil(h * scale);

  for (var j = 0; j < H; j++)
    for (var i = 0; i < W; i++) {
      var o = (j * W + i) * 4;

      rgba[o] = (n * 53) & 255;
      rgba[o + 1] = (n * 97) & 255;
      rgba[o + 2] = (n * 31) & 255;
      rgba[o + 3] = (i + 0.5) / scale < 2 && (j + 0.5) / scale < 2 ? 0 : 255;
    }

  return rgba;
}

export function atlas() {
  var page = 1024,
    x = 0,
    y = 0,
    row = 0,
    entries = [],
    sprite = {};

  PICTURES.forEach(function (pic, n) {
    var w = pic[1],
      h = pic[2],
      rgba = new Uint8Array(w * h * 4);

    if (x + w > page) {
      x = 0;
      y += row;
      row = 0;
    }
    paint(n, w, h, 1, rgba);
    sprite[pic[0]] = { width: w, height: h, u: x, v: y, page: 0 };
    entries.push({ u: x, v: y, width: w, height: h, page: 0, rgba: rgba });
    x += w;
    row = Math.max(row, h);
  });

  return { page: page, pages: 1, entries: entries, sprite: sprite };
}

function scene(id, fields) {
  var s = {
    id: id,
    //sprites in the world, and over how many viewports' area
    n: 10000,
    screens: 4,
    zoom: 1,
    //the page's size in CSS pixels, and its device pixel ratio (the bench
    //sets window.devicePixelRatio to it; the engine reads it only with
    //screenPixels, the frame enlarged onto the device's pixels)
    viewport: [1280, 800],
    dpr: 1,
    //the display's refresh rate - how often rAF wakes
    hz: 60,
    //what changes: "still", "pan" (the camera, px/s), "movers" (that many
    //of the movers move), "anim" (that many objects animate, 4 frames),
    //"churn" (that many objects taken out and others put in, a frame),
    //"blink" (one object's picture swapped every that many ms of time,
    //asking for a frame for each - the idle loop's differential test),
    //"pinch" (the camera's zoom swept and settled, PINCH)
    motion: "still",
    pan: 0,
    movers: 0,
    anim: 0,
    churn: 0,
    blink: 0,
    seed: 1,
  };

  for (var k in fields) s[k] = fields[k];

  return s;
}

export var SCENES = [
  scene("still-10k", {}),
  scene("still-10k-h120", { hz: 120 }),
  scene("pan-10k", { motion: "pan", pan: 240 }),
  scene("movers-10k-1k", { motion: "movers", movers: 1000 }),
  scene("anim-10k-1k", { motion: "anim", anim: 1000 }),
  scene("churn-10k-100", { motion: "churn", churn: 100 }),
  scene("blink-10k", { motion: "blink", blink: 500 }),
  scene("zoom-10k-z1", { zoom: 1 }),
  scene("zoom-10k-z05", { zoom: 0.5 }),
  scene("zoom-10k-z025", { zoom: 0.25 }),
  //the rest of the zoom sweep (step 05): the game's 0.667, and the smooth
  //turn's 0.333 (0.5 zoomed out by 1.5, isometrica turner OVER)
  scene("zoom-10k-z0667", { zoom: 0.667 }),
  scene("zoom-10k-z0333", { zoom: 0.333 }),
  //and in: the pinch's steps 1.5 and 2 (step 05c)
  scene("zoom-10k-z15", { zoom: 1.5 }),
  scene("zoom-10k-z2", { zoom: 2 }),
  //~10k of them on the screen
  scene("big-100k", { n: 100000, screens: 10 }),
  //a pinch: the zoom swept through 0.4-2.4 and settled on 2 (step 05c)
  scene("pinch-10k", { motion: "pinch" }),
].concat(onDevices(), onPages());

//the sprite pages (step 05e): 1000 pictures of the objects', at zoom 1,
//0.5 and 0.667 - its variants from 0.667 too, to weigh them there - and a
//sweep 1 → 0.5 → 1 (SWEEP)
function onPages() {
  return [
    scene("pages-10k-z1", { pages: 1000 }),
    scene("pages-10k-z05", { pages: 1000, zoom: 0.5 }),
    scene("pages-10k-z0667", { pages: 1000, zoom: 0.667 }),
    scene("pages-10k-z0667-half", { pages: 1000, zoom: 0.667, halfFrom: 1.5 }),
    scene("pages-10k-sweep", { pages: 1000, motion: "sweep" }),
  ];
}

/**
 * The pictures a scene with pages has (sprite.key): the atlas' own, then
 * its objects'. 0 without.
 */
export function pageKeys(s) {
  return s.pages ? PICTURES.length + s.pages : 0;
}

/**
 * The sweep's zoom at time ms: 1, then 0.5 from 0.5 s, then 1 again from
 * 1.75 s - the bench counts 1-3 s.
 */
export function sweepAt(ms) {
  return ms < 500 ? 1 : ms < 1750 ? 0.5 : 1;
}

//a device's ratio (steps 05d, 05f; with screenPixels the frame enlarged
//onto the device's pixels): the owner's desktop's 1.25, phones' 2 and 3,
//at the zooms 0.5, 0.667, 1 and 2 - zoom-10k-z<zoom>-dpr<d>
function onDevices() {
  var out = [];

  [
    ["125", 1.25],
    ["2", 2],
    ["3", 3],
  ].forEach(function (d) {
    [
      ["05", 0.5],
      ["0667", 0.667],
      ["1", 1],
      ["2", 2],
    ].forEach(function (z) {
      out.push(
        scene("zoom-10k-z" + z[0] + "-dpr" + d[0], { zoom: z[1], dpr: d[1] }),
      );
    });
  });
  //and a pinch on a phone: no target made again in it (counted)
  out.push(scene("pinch-10k-dpr2", { motion: "pinch", dpr: 2 }));

  return out;
}

/**
 * A pinch's zoom at time ms: a cycle of 2 s - 1 out to 0.4 (0.5 s), in to
 * 2.4 (1 s), let go: settles on 2 eased out (0.2 s), still (0.3 s). The
 * bench counts 1-3 s: the whole of one cycle.
 */
export function pinchAt(ms) {
  var u = (ms / 1000) % 2;

  if (u < 0.5) return Math.pow(0.4, u / 0.5);
  if (u < 1.5) return 0.4 * Math.pow(6, u - 0.5);
  if (u < 1.7) return 2.4 * Math.pow(2 / 2.4, 1 - Math.pow(1 - (u - 1.5) / 0.2, 3));

  return 2;
}

/**
 * Puts the scene into game (an Engine.Game whose Config the caller set):
 * the camera and its viewport, then every sprite. Returns {camera,
 * viewport, world: [w, h]}.
 */
export function build(Engine, game, s, pictures) {
  var random = Random(s.seed),
    world = game.scene,
    W = Math.round(s.viewport[0] * Math.sqrt(s.screens)),
    H = Math.round(s.viewport[1] * Math.sqrt(s.screens)),
    sprites = pictures.sprite,
    cols = Math.floor(W / 64),
    rows = Math.floor(H / 32),
    tiles = cols * rows,
    decals = Math.round(s.n * 0.1),
    movers = Math.round(s.n * 0.1),
    labels = Math.round(s.n * 0.02),
    objects = s.n - tiles - decals - movers - labels,
    camera = new Engine.Camera(),
    viewport = game.graphics.createViewport(),
    churnable = [],
    i,
    j;

  W = cols * 64;
  H = rows * 32;
  components(Engine);

  //with pages, every picture one of its own (its key): the atlas' each
  //once, and the objects' s.pages of them
  var distinct = null,
    picks = null;

  if (s.pages) {
    var own = {};

    PICTURES.forEach(function (pic, k) {
      own[pic[0]] = Object.assign({ key: k }, sprites[pic[0]]);
    });
    sprites = own;
    picks = random.fork(2);
    distinct = [];
    for (i = 0; i < s.pages; i++)
      distinct.push(
        Object.assign({}, mixOf(picks.next()), { key: PICTURES.length + i }),
      );
  }

  camera.camera.depthAxes = [0, 1, 0];
  camera.transform.setPosition(W / 2, H / 2, 50);
  world.addGameObject(camera);
  viewport.setCamera(camera);
  camera.camera.setZoom(s.zoom);

  function sprite(picture, layer, x, y, renderer) {
    var o = new Engine.GameObject("sprite"),
      r = renderer || new Engine.SpriteRenderer();

    o.addComponent(r);
    r.layer = layer;
    r.setSprite(picture);
    r.setPivot(picture.width >> 1, picture.height);
    o.transform.setPosition(x, y, 0);
    world.addGameObject(o);

    return o;
  }

  function mixOf(r) {
    var k;

    for (k = 0; k < OBJECT_MIX.length - 1; k++) {
      r -= OBJECT_MIX[k][1];
      if (r < 0) break;
    }

    return sprites[OBJECT_MIX[k][0]];
  }

  function mix() {
    if (distinct !== null) return distinct[picks.int(0, distinct.length - 1)];

    return mixOf(random.next());
  }

  //the ground, every 64×32 of it
  for (j = 0; j < rows; j++)
    for (i = 0; i < cols; i++)
      sprite(sprites.tile, GROUND, i * 64 + 32, (j + 1) * 32);

  for (i = 0; i < decals; i++)
    sprite(sprites.decal, DECALS, random.int(0, W), random.int(0, H));

  for (i = 0; i < objects; i++) {
    var animated = i < s.anim,
      r = null;

    if (animated) {
      r = new Engine.AnimatedSpriteRenderer();
      for (j = 0; j < 4; j++) r.addFrame(sprites["anim" + j]);
    }

    var o = sprite(
      animated ? sprites.anim0 : mix(),
      OBJECTS,
      random.int(0, W),
      random.int(0, H),
      r,
    );

    if (!animated) churnable.push(o);
  }

  for (i = 0; i < movers; i++) {
    var m = sprite(sprites.car, MOVERS, random.int(0, W), random.int(0, H));

    if (i < s.movers)
      m.addComponent(
        new Mover(
          Engine,
          m,
          W,
          H,
          random.range(-120, 120),
          random.range(-80, 80),
        ),
      );
  }

  for (i = 0; i < labels; i++)
    sprite(sprites.label, LABELS, random.int(0, W), random.int(0, H));

  if (s.pan > 0) camera.addComponent(new Pan(Engine, camera, W, H, s.pan));
  if (s.motion === "pinch") camera.addComponent(new Pinch(Engine));
  if (s.motion === "sweep") camera.addComponent(new Sweep(Engine));

  if (s.churn > 0) {
    var driver = new Engine.GameObject("churn");

    driver.addComponent(
      new Churn(Engine, world, churnable, s.churn, W, H, random.fork(1)),
    );
    world.addGameObject(driver);
  }

  if (s.blink > 0) {
    var blinker = sprite(sprites.small, OBJECTS, W / 2, H / 2);

    blinker.addComponent(
      new Blink(Engine, blinker, sprites.small, sprites.house, s.blink),
    );
  }

  return { camera: camera, viewport: viewport, world: [W, H] };
}

//the components that make things change - each its own ticker, as a
//game's would be

function components(Engine) {
  [
    [Mover, moverTick],
    [Pan, panTick],
    [Churn, churnTick],
    [Blink, blinkTick],
    [Pinch, pinchTick],
    [Sweep, sweepTick],
  ].forEach(function (pair) {
    var Type = pair[0];

    if (Type.prototype.tick === pair[1]) return;
    Type.prototype = Object.create(Engine.Component.prototype);
    Type.prototype.constructor = Type;
    Type.prototype.tick = pair[1];
  });
}

//a sprite going straight, turning back at the world's edges, by the time
function Mover(Engine, o, W, H, vx, vy) {
  Engine.Component.call(this);
  var at = o.transform.getLocalPosition([]);

  this.x = at[0];
  this.y = at[1];
  this.vx = vx;
  this.vy = vy;
  this.W = W;
  this.H = H;
}

function moverTick(time) {
  var dt = time.dt / 1000;

  this.x += this.vx * dt;
  this.y += this.vy * dt;
  if (this.x < 0 || this.x > this.W) {
    this.vx = -this.vx;
    this.x = Math.min(this.W, Math.max(0, this.x));
  }
  if (this.y < 0 || this.y > this.H) {
    this.vy = -this.vy;
    this.y = Math.min(this.H, Math.max(0, this.y));
  }
  this.gameObject.transform.setPosition(this.x, this.y, 0);
}

//the camera going to and fro along x, speed px a second, a quarter of the
//world's width either side of its middle
function Pan(Engine, camera, W, H, speed) {
  Engine.Component.call(this);
  this.mid = W / 2;
  this.y = H / 2;
  this.reach = W / 4;
  this.speed = speed;
}

function panTick(time) {
  var span = 4 * this.reach,
    s = ((time.time / 1000) * this.speed) % span,
    //a triangle wave: 0 → reach → 0 → -reach → 0
    off =
      s < this.reach
        ? s
        : s < 3 * this.reach
          ? 2 * this.reach - s
          : s - 4 * this.reach;

  this.gameObject.transform.setPosition(this.mid + off, this.y, 50);
}

//the camera zoomed by a pinch, about the middle (pinchZoom)
function Pinch(Engine) {
  Engine.Component.call(this);
}

function pinchTick(time) {
  var camera = this.gameObject.camera,
    zoom = pinchAt(time.time),
    u = (time.time / 1000) % 2;

  if (zoom !== camera.zoom) camera.setZoom(zoom);
  //fingers moving ask for every frame; still, for the next cycle's start
  this.gameObject.world.logic.requestFrame(
    "pinch",
    u < 1.7 ? 0 : (2 - u) * 1000,
  );
}

//the camera zoomed out and in again by steps (sweepAt)
function Sweep(Engine) {
  Engine.Component.call(this);
}

function sweepTick(time) {
  var camera = this.gameObject.camera,
    zoom = sweepAt(time.time);

  if (zoom !== camera.zoom) camera.setZoom(zoom);
  //and the frame of the next step
  if (time.time < 1750)
    this.gameObject.world.logic.requestFrame(
      "sweep",
      (time.time < 500 ? 500 : 1750) - time.time,
    );
}

//that many objects out of the world a frame, the longest in first, and as
//many put back in elsewhere (the same gameObjects, as a pool would)
function Churn(Engine, world, live, count, W, H, random) {
  Engine.Component.call(this);
  this.world = world;
  this.live = live;
  this.next = 0;
  this.count = count;
  this.out = [];
  this.W = W;
  this.H = H;
  this.random = random;
}

function churnTick() {
  var live = this.live,
    out = this.out,
    i,
    o;

  for (i = 0; i < this.count; i++) {
    o = live[this.next];
    this.world.removeGameObject(o);
    out.push(o);
    this.next = (this.next + 1) % live.length;
  }
  for (i = 0; i < out.length; i++) {
    o = out[i];
    o.transform.setPosition(
      this.random.int(0, this.W),
      this.random.int(0, this.H),
      0,
    );
    this.world.addGameObject(o);
  }
  out.length = 0;
}

//one sprite showing a, then b, by turns, every period ms of the game's
//time - and asking for the frame of its next turn (Game#requestFrame)
function Blink(Engine, o, a, b, period) {
  Engine.Component.call(this);
  this.a = a;
  this.b = b;
  this.period = period;
  this.turn = -1;
}

function blinkTick(time) {
  var turn = Math.floor(time.time / this.period),
    game = this.gameObject.world.logic;

  if (turn !== this.turn) {
    this.turn = turn;
    this.gameObject.spriteRenderer.setSprite(turn % 2 === 0 ? this.a : this.b);
  }
  game.requestFrame("blink", (turn + 1) * this.period - time.time);
}
