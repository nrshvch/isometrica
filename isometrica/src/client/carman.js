/**
 * The cars drawn on 2D: the records and the traffic system are kept
 * (view/traffic/cars, both views'); here their game objects - a Car with a
 * VehicleRenderer, put where its record is once a frame - their lamps and
 * smoke, the frames the traffic asks for, and the system's tick on the
 * engine's loop. Skill traffic, agents.md.
 */
import engine from "engine";
import Lighting from "./lighting";
import Config from "./config";
import View from "./view";
import Traffic from "../view/traffic/traffic";
import RenderLayer from "./renderlayer";
import Smoke from "./smoke";
import Frames from "./frames";
import Cars, {
  CATCH_UP,
  CarAgent,
  FIRE_ENGINE,
  POLICE,
  RECONCILE_INTERVAL,
  SAVE_EVERY,
  ensureStops,
  groundHeight,
  routeTo,
} from "../view/traffic/cars";

var position = new Float32Array(3);

/** A car of the traffic with a view on 2D: its picture, lamps and smoke. */
function Agent(man) {
  CarAgent.call(this, man);
}

Agent.prototype = Object.create(CarAgent.prototype);
Agent.prototype.constructor = Agent;

//a puff out of its picture's point at, the camera turned (see client/view)
Agent.prototype.puff = function (at, engine) {
  where(this, position);

  var off = View.unvector(at[0], at[2]);

  Smoke.puff(
    this.man.root.game.logic.world,
    position[0] + off[0] * Config.tileSize,
    position[1] + at[1] * Config.tileZStep,
    position[2] + off[1] * Config.tileSize,
    engine ? Smoke.soot : Smoke.steam,
  );
};

/**
 * The traffic on 2D: the kept records (view/traffic/cars) with their views
 * and the engine's loop ticking them.
 */
function Carman(root) {
  Cars.call(this, root);
}

Carman.prototype = Object.create(Cars.prototype);
Carman.prototype.constructor = Carman;
Carman.prototype.Agent = Agent;

//a picture of a body type, its sprite from the sprite cache
Carman.prototype.lookOf = function (f) {
  return {
    sprite: this.root.sprites.getSprite(f.sprite),
    pivotX: f.pivotX,
    pivotY: f.pivotY,
    //for its picture from straight above (seenAs)
    name: f.sprite,
  };
};

Carman.prototype.init = function () {
  var go = new engine.GameObject("carman");

  go.addComponent(new CarManScript(this));
  this.root.game.logic.world.addGameObject(go);
  Cars.prototype.init.call(this);
};

//where it is in the world, x, y, z - on the ground under it
function where(self, out) {
  var driver = self.driver;

  out[0] = driver.x * Config.tileSize;
  out[1] = groundHeight(self.man.root, driver.x, driver.y) * Config.tileZStep;
  out[2] = driver.y * Config.tileSize;

  return out;
}

/**
 * Its view put where it is now, the way it is going, its lamps as they are
 * - once a frame while it has one (Carman show).
 */
Agent.prototype.place = function () {
  var root = this.man.root,
    driver = this.driver,
    view = this.view,
    //which way it goes as it is seen, the camera turned (see client/view)
    heading = View.heading(View.headingOf(driver.hx, driver.hy) || "x+"),
    renderer,
    frame;

  if (
    (heading !== this.heading || View.top() !== this.fromAbove) &&
    this.looks[heading] !== undefined
  ) {
    this.heading = heading;
    this.fromAbove = View.top();
    frame = seenAs(root.sprites, this.looks[heading]);
    renderer = view.spriteRenderer;
    renderer.setSprite(frame.sprite);
    renderer.pivotX = frame.pivotX;
    renderer.pivotY = frame.pivotY;
    this.showLamp();
  }

  renderer = view.spriteRenderer;
  renderer.lamps = this.lamps;
  renderer.opacity = this.opacity;
  renderer.dither = this.dither;
  where(this, position);
  view.transform.setPosition(position[0], position[1], position[2]);
};

/**
 * Lays this flash of its lamp - or its sign, which is always the same one -
 * over the car, the way it is facing now.
 */
Agent.prototype.showLamp = function () {
  var lamps = this.type.lamps,
    heading = this.heading;

  if (this.view === null) return;

  if (lamps === null) {
    this.view.spriteRenderer.setLit(null);
    return;
  }

  var sprites = this.man.root.sprites;

  this.view.spriteRenderer.setLit(
    seenAs(sprites, lamps[this.lamp][heading]),
    this.type.flashes[heading].map(function (f) {
      return seenAs(sprites, f);
    }),
  );
};

/**
 * A look of a vehicle - {sprite, pivotX, pivotY} - as it is drawn now: as
 * it is, or seen from straight above (client/view top), made the first time
 * it is wanted.
 */
function seenAs(sprites, look) {
  if (!View.top() || look.name === undefined) return look;

  if (look.fromAbove === undefined) {
    var top = sprites.topOf(look.name);

    look.fromAbove = { sprite: top, pivotX: top.pivotX, pivotY: top.pivotY };
  }

  return look.fromAbove;
}

/**
 * Draws a vehicle, and over it whatever gives off light of its own - a police
 * car's lamp, a cab's sign. The lit part is a picture of its own laid on top
 * rather than a picture of the whole car per flash, and it is drawn by this
 * one renderer so that it is sorted, and moves, with the car itself and
 * nothing can come between the two.
 *
 * It is also where a darkened car will part company with its lamp: night
 * shading belongs on the draw below, not on this one.
 */
//an indicator's colour, lit - and a brake light's, a brighter red than the
//tail lights painted on it
var BLINKER = "#ffb21e",
  BRAKE_LIGHT = "#ff2a1c";

function VehicleRenderer() {
  engine.SpriteRenderer.call(this);
}

VehicleRenderer.prototype = Object.create(engine.SpriteRenderer.prototype);

VehicleRenderer.prototype.constructor = VehicleRenderer;

//{sprite, pivotX, pivotY}, or null for a vehicle with nothing lit on it
VehicleRenderer.prototype.lit = null;

//every flash of it the way the vehicle is facing, the one showing among them
VehicleRenderer.prototype.flashes = null;

/**
 * @param lit {Object|null} what is lit on it now
 * @param [flashes] {Object[]} every flash it goes through, lit among them -
 *        kept cached while the one showing is drawn, so that none of them is
 *        put away between one flash and the next
 */
VehicleRenderer.prototype.setLit = function (lit, flashes) {
  this.lit = lit;
  this.flashes = flashes || null;
};

VehicleRenderer.prototype.render = function (
  layer,
  viewportRenderer,
  viewport,
  self,
) {
  //not at all while the city is drawn bare for a picture of it (client/
  //turner): it would be somewhere else by the time the picture is gone
  if (engine.Config.gl && engine.Config.gl.calm) return;

  engine.SpriteRenderer.prototype.render.call(
    self,
    layer,
    viewportRenderer,
    viewport,
    self,
  );

  //its indicators, blinking amber at its corners as it turns, and its
  //brake lights red at the back as it slows down and stands: glowing,
  //whatever the light (client/lighting blinkers, brakeLights)
  var at = self.buf;

  lamps(
    self,
    layer,
    Lighting.blinkers(self.gameObject, at[0], at[1], true),
    BLINKER,
  );
  lamps(
    self,
    layer,
    Lighting.brakeLights(self.gameObject, at[0], at[1], true),
    BRAKE_LIGHT,
  );

  var lit = self.lit;

  if (lit === null) return;

  var sprite = lit.sprite,
    flashes = self.flashes;

  if (flashes !== null)
    for (var i = 0; i < flashes.length; i++)
      if (flashes[i] !== lit) flashes[i].sprite.keep();

  if (sprite.width === 0) return;

  //where the vehicle itself was just drawn; the lamp was painted standing on
  //the car, about the same point, so its own pivot puts it back there
  var buffer = self.buf;

  engine.SpriteRenderer.picture(
    layer,
    self,
    lit.glow || (lit.glow = new Lamp(sprite)),
    Math.floor(buffer[0] - lit.pivotX + 0.5),
    Math.floor(buffer[1] - lit.pivotY + 0.5),
  );
};

//a pixel of colour at each of points, [x, y, x, y], on the screen: hidden
//behind whatever stands in front of the car, as high as its lamps - and a
//little nearer, not to be lost in the car's own corner
function lamps(self, layer, points, color) {
  if (points === null) return;

  layer.save();
  layer.glow = true;
  var lighting = engine.Config.gl;

  layer.standsAt =
    lighting.elevation(self.gameObject) + Lighting.CAR_LAMP_HIGH + 2;
  layer.fillStyle = color;
  for (var b = 0; b < points.length; b += 2)
    layer.fillRect(Math.floor(points[b]), Math.floor(points[b + 1]), 1, 1);
  layer.restore();
}

/**
 * A lamp on a vehicle - a police car's - as it is drawn over it: its colours
 * as painted, glowing at every hour, and at night its own light too
 * (engine render/deferred).
 */
function Lamp(sprite) {
  this.sprite = sprite;
  this.width = sprite.width;
  this.height = sprite.height;
}

Lamp.prototype.glQuad = function (renderer, flat, lit, night, d, o) {
  var s = this.sprite;

  if (!s.acquire()) return false;

  d[o] = d[o + 4] = d[o + 12] = s.sourceImage;
  d[o + 1] = d[o + 5] = d[o + 13] = s.offsetX;
  d[o + 2] = d[o + 6] = d[o + 14] = s.offsetY;
  d[o + 3] = engine.DeferredRenderer.FROM;
  //looking up; glowing as bright as its colours by day and by night alike,
  //never darkened by the dusk - and at night shining on top of that
  d[o + 7] = lit ? engine.DeferredRenderer.DARK : engine.DeferredRenderer.SKIP;
  d[o + 11] = lit ? engine.DeferredRenderer.GLOW : engine.DeferredRenderer.SKIP;
  d[o + 15] = night
    ? engine.DeferredRenderer.FROM
    : engine.DeferredRenderer.SKIP;

  return true;
};

/**
 * A car's view: its game object, made as its region comes into view and let
 * go of as it leaves (Carman show, hide); `car` is the CarAgent it shows.
 * Nothing on it ticks - the traffic system puts it where its car is.
 */
function Car(agent) {
  engine.GameObject.init(this, "car");

  //on the buildings layer rather than the one named after vehicles: a whole
  //layer is drawn over the one under it, so a car on its own layer goes
  //behind every building there is - including the porch or the fence of one
  //standing behind it, which is drawn over the road in front of it. Among
  //the buildings a car is sorted by where it actually is instead.
  var renderer = new VehicleRenderer();
  renderer.layer = RenderLayer.buildingsLayer;
  //its headlights and tail lights go on and off at its own time, a while
  //after the street lights (client/lighting lampsOn)
  renderer.lamps = agent.lamps;
  this.addComponent(renderer);

  this.car = agent;
}

Car.prototype = Object.create(engine.GameObject.prototype);

//its view made, where it is
Carman.prototype.show = function (car) {
  if (car.view !== null) return;

  car.view = new Car(car);
  car.heading = null;
  car.orient();
  car.place();
  this.cars.push(car.view);
  this.root.game.logic.world.addGameObject(car.view);
};

//and let go of
Carman.prototype.hide = function (car) {
  if (car.view === null) return;

  var i = this.cars.indexOf(car.view);

  if (i !== -1) this.cars.splice(i, 1);
  car.view.destroy();
  car.view = null;
};

function CarManScript(man) {
  engine.Component.call(this);
  this.man = man;
}

CarManScript.prototype = Object.create(engine.Component.prototype);
CarManScript.prototype.profileName = "traffic";

CarManScript.prototype.elapsed = 0;

CarManScript.prototype.saved = 0;

//for a debug panel (engine Stats): how many cars there are, awake, stepped
//a frame in full and coarse, and seen; what each tier's steps and the views
//take; and what keeping the traffic takes (Carman#save)
var CARS = engine.Stats.counter("cars", true),
  AWAKE = engine.Stats.counter("cars awake", true),
  STEPPED = engine.Stats.counter("cars stepped"),
  COARSE_STEPPED = engine.Stats.counter("cars stepped coarse"),
  VIEWS = engine.Stats.counter("car views", true),
  FULL_TIME = engine.Stats.section("traffic: full"),
  COARSE_TIME = engine.Stats.section("traffic: coarse"),
  VIEW_TIME = engine.Stats.section("traffic: views"),
  SAVE = engine.Stats.section("traffic save");

/**
 * Keeps the traffic once the page has a moment to spare - not in the
 * middle of a frame, which every car's way put into words and written out
 * would hold up - and within a second of being asked, whatever.
 */
function saveSoon(man) {
  if (man.saving) return;

  man.saving = true;

  function save() {
    man.saving = false;
    engine.Stats.begin(SAVE);
    man.save();
    engine.Stats.end(SAVE);
  }

  if (typeof requestIdleCallback === "function")
    requestIdleCallback(save, { timeout: 1000 });
  else setTimeout(save, 0);
}

//the longest it catches up at once, ms (Driver update takes no more), and
//so the longest it waits for a look with nothing to see; how soon it looks
//again with a car seen standing, for it to move off; how far off the
//screen a car is still seen, pixels; and how slowly one is standing, tiles
//a second
var WATCH = 250,
  MARGIN = 96,
  STANDING = 0.01;

/**
 * The frames the traffic asks for (client/frames), its moves on the views
 * asking for none (Frames pace): at the rate the fastest car on the screen
 * goes a pixel a frame; with none moving, a look WATCH on while one stands
 * on the screen, else when the nearest could have driven onto it - CATCH_UP
 * at the most. Nothing awake, nothing asked. Skill rendering, camera.md
 * (Frames).
 */
function ask(man) {
  var drivers = man.traffic.drivers,
    lighting = man.root.lighting,
    M = lighting ? lighting.M : null;

  Frames.pace("traffic");
  if (M === null || M === undefined) {
    Frames.every("traffic", drivers.length > 0 ? Infinity : 0);
    return;
  }

  var T = Config.tileSize,
    w = lighting.width,
    h = lighting.height,
    //the screen's pixels a tile along x and along y goes
    ax = Math.hypot(M[0], M[1]) * T,
    ay = Math.hypot(M[8], M[9]) * T,
    fastest = 0,
    standing = false,
    soonest = Infinity;

  for (var i = 0; i < drivers.length; i++) {
    var d = drivers[i],
      x = (M[0] * d.x + M[8] * d.y) * T + M[12],
      y = (M[1] * d.x + M[9] * d.y) * T + M[13],
      off = Math.max(-MARGIN - x, x - w - MARGIN, -MARGIN - y, y - h - MARGIN);

    if (off <= 0) {
      if (d.v > STANDING)
        fastest = Math.max(
          fastest,
          d.v *
            T *
            Math.hypot(M[0] * d.hx + M[8] * d.hy, M[1] * d.hx + M[9] * d.hy),
        );
      else standing = true;
    } else {
      var v = Math.max(d.v, d.v0) * Math.max(ax, ay);

      if (v > 0) soonest = Math.min(soonest, (off / v) * 1000);
    }
  }

  Frames.moves("traffic", fastest);
  if (fastest > 0) return;
  if (standing) Frames.ask("traffic", WATCH);
  else if (drivers.length > 0)
    Frames.ask("traffic", Math.max(WATCH, Math.min(CATCH_UP, soonest)));
}

/**
 * The traffic system, once a frame: where everything awake is, the full
 * regions' cars stepped, the coarse ones due within their budget, the views
 * put where their cars are; and every so often the number of cars set
 * right.
 */
CarManScript.prototype.tick = function (time) {
  var man = this.man,
    Stats = engine.Stats;

  this.elapsed += time.gone;
  this.saved += time.gone;
  //all the time gone since it was last ticked, its frames asked seldom
  //(ask): a car out of sight moves on by its records, with no frame of its
  //own - a bench's clock by its own (Vkaria frameClock)
  man.begin(man.root.frameClock ? time.dt : Math.min(time.gone, CATCH_UP));

  if (this.saved >= SAVE_EVERY) {
    this.saved = 0;
    saveSoon(man);
  }

  //where everything is, for everything to look at as it drives
  man.traffic.frame(man.clock);

  Stats.begin(FULL_TIME);
  man.scheduler.full(time.dt);
  Stats.end(FULL_TIME);
  Stats.begin(COARSE_TIME);
  man.scheduler.coarse(performance.now());
  Stats.end(COARSE_TIME);

  Stats.begin(VIEW_TIME);
  for (var i = 0; i < man.cars.length; i++) man.cars[i].car.place();
  Stats.end(VIEW_TIME);
  ask(man);

  if (this.elapsed >= RECONCILE_INTERVAL) {
    this.elapsed = 0;
    man.reconcile();
  }

  Stats.gauge(CARS, man.agents.length);
  Stats.gauge(AWAKE, man.traffic.drivers.length);
  Stats.count(STEPPED, man.stepped);
  Stats.count(COARSE_STEPPED, man.coarseSteps);
  Stats.gauge(VIEWS, man.cars.length);
};

/**
 * The pictures of the cars there are for which near(x, z) holds, the way
 * each is going as it is seen now - with View peek, from another side - and
 * what is lit on it, into out (client/preloader).
 */
Carman.prototype.seenSprites = function (out, near) {
  var cars = this.cars || [],
    at = [0, 0, 0];

  for (var i = 0; i < cars.length; i++) {
    var car = cars[i].car;

    if (!car || !car.driver || !car.looks) continue;

    cars[i].transform.getPosition(at);
    if (!near(at[0], at[2])) continue;

    var heading = View.heading(
        View.headingOf(car.driver.hx, car.driver.hy) || "x+",
      ),
      look = car.looks[heading];

    if (look !== undefined) out.push(look.sprite);
    if (car.type && car.type.lamps)
      car.type.lamps.forEach(function (phase) {
        if (phase[heading]) out.push(phase[heading].sprite);
      });
  }
};

//for anything else that drives the roads the way the traffic does - the
//courier's car (games/delivery)
Carman.routeWaypoints = Traffic.routeWaypoints;
Carman.groundHeight = groundHeight;
Carman.VehicleRenderer = VehicleRenderer;
Carman.seenAs = seenAs;
Carman.LANE = Traffic.LANE;
Carman.routeTo = routeTo;
Carman.ensureStops = ensureStops;
//the body types the world sends out on a call (core/responders)
Carman.POLICE = POLICE;
Carman.FIRE_ENGINE = FIRE_ENGINE;

export default Carman;
