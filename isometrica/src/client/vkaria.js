//TODO fix dissapearing saved buildings
//TODO fix road build on slopes
//TODO path finding using waypoints on tiles.

//    var Core = require("core/main"),
import engine from "engine";
import BuildMan from "./buildman";
import TilesMan from "./tilesman";
import HiliteMan from "./hiliteman";
import PathMan from "./pathfinding/pathman";
import CameraScript from "./components/camerascript";
import RenderLayer from "./renderlayer";
import Smoke from "./smoke";
import Terrain from "./terrain";
import EnvMan from "./envman";
import ChunkMan from "./chunkman";
import Cityman from "./cityman";
import Roadman from "./roadman";
import ServiceMan from "./serviceman";
import CameraControl from "./cameracontrol";
import Player from "./player";
import CameraMan from "./cameraman";
import Carman from "./carman";
import Roadworks from "./roadworks";
import Clearworks from "./clearworks";
import Herds from "./herds";
import Fires from "./fires";
import Responders from "./responders";
import SpriteCache from "./spritecache";
import Lighting from "./lighting";
import Soundman from "./audio/soundman";
import View from "./view";
import Host from "./host";
import Frames from "./frames";

//how long the world's ticks take (core/logic timed), for a debug panel
//(engine Stats): a tick of the clock, or the ticks made up for at once when
//the game comes back to it
var CITY_TICK = engine.Stats.section("city tick"),
  CATCH_UP = engine.Stats.section("city catch-up");

function timedTick(took, catchingUp) {
  engine.Stats.add(catchingUp ? CATCH_UP : CITY_TICK, took);
}

/**
 * @param core {Logic} the world (core/logic)
 * @param ui {UIManager}
 * @param [play] {{create, init, start}} the game played's own part of the
 *        client (games/*): create(vkaria) as it is put together - its own
 *        managers hung on it - init(vkaria) as the services come up, before
 *        the camera goes onto the city, and start(vkaria) once they are all
 *        up
 * @param [host] {Object} where the world runs (client/host): in the page
 *        unless said
 */
function Vkaria(core, ui, play, host) {
  // Vkaria is not trully isometric, it's dimetric with 2:1 ratio (Transport Tycoon used this).
  // It means, that when point goes about 1px by X, it moves 1/2 pixel by Y.
  // We can calculate camera angle around X axis like this: Math.asin(1/2)*180/Math.PI = 30deg, where 1/2 is our
  // x to y ratio.
  // Distance between tiles in 3D space can be calculated like this:
  // 1/cos(45)*TILE_WIDTH/2 = 32*sqrt(2) = 45.2548... (Config.tileSize, exactly), where 45deg angle is rotation about Y axis.

  //Tile Z is amount of how much units tile should be elevated in one step by z axis.
  //it's calculated: tileZStep = x/cos(30deg); where x is height of elevation step on image, in pixels,
  //and 30deg angle - is pitch angle of camera

  //register itself in global namespace
  window.isometrica = window.vkariaApp = window.vkaria = this;

  //start game logic
  this.core = core; //new Core.CoreInterface();   //rename to core
  this.ui = ui;
  //and how long the world's ticks take, for a debug panel (engine Stats)
  core.timed = timedTick;
  //where the world runs (client/host): commands to it, its frames back -
  //moved on by real time a frame at a time (start, CoreClock), or on a
  //worker by its own
  this.host =
    host ||
    (typeof core.advance === "function"
      ? new Host.InThread(core)
      : new Host.Still());

  var self = this;

  //a look picked for something of the world's, kept by it (core/commands
  //look); a copy of a world on a worker has it at once, as it will be
  this.look = function (building, look) {
    self.host.command({ type: "look", tile: building.tile, look: look });
    if (!self.host.inThread) building.look = look;
  };

  //TODO there should be renderer layers and logical layers, and tags too
  //configure layers (render layers)
  vkaria.layers = RenderLayer;
  engine.Config.layersCount = Object.keys(RenderLayer).length;
  //by name, for a debug panel (engine Stats)
  engine.Config.layerNames = Object.keys(RenderLayer).map(function (name) {
    return name.replace(/Layer$/, "");
  });
  engine.Config.noLayerDepthSortingMask = 3;
  engine.Config.noLayerClearMask = 0;

  //init engine; the engine's flags as asked in the address (?engine=a,b:
  //engine/engine/flags.js) - to measure them in the game (tools/world)
  engineFlags();
  this.game = new engine.Game();
  //whatever changes the picture by itself asks this game for frames
  Frames.game = this.game;

  //every picture there is, by name - see prepare. What is on screen is kept
  //on a few big canvases, and what has gone unseen longest is put away from
  //there first, going by the frames the game counts
  this.sprites = new SpriteCache(this.game.time, {
    //every picture painted out of boxes is kept as its colours and the ways
    //it looks too, and at night as what of it shines, the light it throws
    //round it and how high it stands (see client/lighting) - room to spare
    maxPages: 32,
  });
  //the light the city is drawn in, by the hour (client/lighting)
  this.lighting = new Lighting(this, this.sprites.cache);
  this.lighting.install();
  //the smoke, worked out a frame at a time and drawn after the buildings -
  //and the farms' animals with it (herds, below)
  this.smoke = Smoke;
  this.lighting.particles = [Smoke];
  //what was worked out painting the pictures the game paints for itself
  this.generated = null;

  this.hiliteMan = new HiliteMan(this);
  this.buildman = new BuildMan(this);
  this.tilesman = new TilesMan(this);
  this.terrain = new Terrain(this);
  this.envman = new EnvMan(this);
  this.chunkman = new ChunkMan(this);
  this.cityman = new Cityman(this);
  this.roadman = new Roadman(this);
  this.serviceman = new ServiceMan(this);
  this.pathman = new PathMan();
  this.carman = new Carman(this);
  this.roadworks = new Roadworks(this);
  //the ground being cleared, and the bulldozers clearing it
  this.clearworks = new Clearworks(this);
  //buildings on fire, burning down
  this.fires = new Fires.Fires(this);
  //the farms' animals about their pens
  this.herds = new Herds(this);
  this.lighting.particles.push(this.herds);
  //the world's police cars and fire engines, drawn (core/responders)
  this.responders = new Responders(this);
  this.cameraControl = new CameraControl(this);
  this.cameraman = new CameraMan(this);
  this.player = new Player(this);
  //what it sounds like: the music, the places, thunder, horns
  //(client/audio/soundman)
  this.sound = new Soundman(this);

  //and whatever the game played brings of its own: the city builder's land
  //and ground shaping, the courier
  this.play = play || {};
  if (this.play.create) this.play.create(this);
}

/**
 * Gets every picture ready to be drawn by name, and starts the game once it
 * is: the hand-drawn ones are listed in gfx/manifest.json and load as they
 * are first drawn; the ones the game paints for itself - the ground, the
 * cars, the stones - are listed with their sizes by what each generator
 * described at build time, and are painted as they are first drawn, off the
 * main thread (client/generator). Nothing is painted before the game starts.
 */
Vkaria.prototype.prepare = function (callback) {
  var self = this;

  this.sprites
    .load()
    .then(
      function () {
        self.generated = self.sprites.generated;
      },
      //the game goes on without whatever is missing, and draws nothing for it
      function (e) {
        console.error("Sprites not ready:", e);
      },
    )
    .then(function () {
      callback && callback();
    });
};

/**
 * Turns the camera round by so many quarter turns, about the ground in the
 * middle of the screen - at any time, in the middle of placing a building or
 * reshaping the land too: whatever is drawn for the camera as it was is
 * drawn again for it as it is (see client/view events).
 *
 * @param by {number}
 */
Vkaria.prototype.turnView = function (by) {
  if (View.top()) return;

  this.camera.cameraScript.turn(by);
};

/**
 * Looks at the world from straight above, as a map - north up, at the zoom
 * it is at, over the same spot - or back from the side it was seen from
 * before. Everything is drawn again the way it is seen from there (client/
 * view events), from above with pictures painted from above.
 *
 * @param top {boolean}
 */
Vkaria.prototype.setTopView = function (top) {
  var cam = this.camera.cameraScript;

  top = top === true;
  //not halfway through a turn: once it is done
  if (
    top === View.top() ||
    (this.cameraControl && this.cameraControl.turner.active)
  )
    return;

  if (top) {
    //north up: unturned first, and turned back again after
    this.turnsBeforeTop = View.turns();
    if (this.turnsBeforeTop !== 0) cam.turn(-this.turnsBeforeTop);
    this.sprites.top = true;
    cam.setTop(true);
    View.setTop(true);
  } else {
    this.sprites.top = false;
    cam.setTop(false);
    View.setTop(false);
    if (this.turnsBeforeTop) cam.turn(this.turnsBeforeTop);
    this.turnsBeforeTop = 0;
  }
};

Vkaria.prototype.topView = function () {
  return View.top();
};

Vkaria.prototype.turnsBeforeTop = 0;

Vkaria.prototype.start = function () {
  //first of all, so that whatever is stepped a frame finds the world
  //already on to it (client/clearworks)
  this.host.open();
  this.clock = new CoreClock(this);

  var clock = new engine.GameObject("coreclock");

  clock.addComponent(this.clock);
  this.game.scene.addGameObject(clock);

  this.camera = new engine.Camera("mainCamera");
  this.camera.addComponent(new CameraScript());
  this.game.scene.addGameObject(this.camera);

  this.game.run();
  pauseHidden(this);
};

/**
 * Moves the world on by the real time since the last frame, however few
 * frames there are (client/host frame, core/server steps) - or, with
 * frameClock (a bench's), by the game's own time, as fast, as slowly or not
 * at all as it goes.
 */
function CoreClock(root) {
  engine.Component.call(this);
  this.root = root;
  //real ms when the last frame was, none since the game was held
  this.last = -1;
}

CoreClock.prototype = Object.create(engine.Component.prototype);
CoreClock.prototype.profileName = "coreclock";

CoreClock.prototype.tick = function (time) {
  var now = performance.now(),
    ms = this.root.frameClock ? time.dt : this.last < 0 ? 0 : now - this.last;

  this.last = now;
  this.root.host.frame(ms);
  coreDue(this.root);
};

//the world in the page goes on only in frames: the next one asked for when
//it next does anything of its own - its tick, or a building due to finish
//(core/logic advance) - a world on a worker or a server sends its own
function coreDue(root) {
  var core = root.core;

  if (!root.host.inThread || !core || core.follows || !core.buildings) return;

  var due = core.untilTick,
    heap = core.buildings.dueAt;

  if (heap && heap.size > 0) due = Math.min(due, heap.peekKey() - core.clock);
  Frames.ask("coreclock", Math.max(0, due));
}

//the engine's switches named in the address, ?engine=animFrames,idleSkip
function engineFlags() {
  var m =
    typeof location !== "undefined" &&
    /[?&]engine=([\w,]+)/.exec(location.search);

  if (m)
    m[1].split(",").forEach(function (name) {
      if (name) engine.Flags.set(name, true);
    });
}

/**
 * Whether the world goes by the game's time (time.dt: a bench's speed)
 * rather than the real clock.
 *
 * @type {boolean}
 */
Vkaria.prototype.frameClock = false;

/**
 * Holds the game while the page is out of sight - another tab, another app,
 * the phone locked - the world's clock and the drawing both, so it costs
 * nothing then; and lets it go again once it is back.
 */
function pauseHidden(self) {
  document.addEventListener("visibilitychange", function () {
    if (document.hidden) {
      self.game.pause();
      self.host.pause();
    } else {
      self.game.resume();
      if (self.clock) self.clock.last = -1;
      self.host.resume();
    }
  });
}

Vkaria.prototype.startServices = function () {
  this.pathman.start();
  this.buildman.start();
  this.tilesman.start();
  this.terrain.init();
  this.chunkman.init();
  this.envman.init();

  //everything that watches building views comes up before anything that can
  //make one. tilesman streams chunks the moment the camera moves, and the
  //camera moves while the client is still starting - cityman puts it on the
  //city it just loaded - so a listener that starts after that misses the
  //whole city. They all catch up on what is already there as well, so the
  //order below is no longer the only thing holding this together.
  this.roadman.init();
  this.serviceman.init();
  if (this.play.init) this.play.init(this);

  //moves the camera onto a loaded city, which streams that city's chunks in
  this.cityman.init();

  //and this puts up the views for a city standing in chunks that were loaded
  //before anybody was listening for them
  this.buildman.init();

  this.cameraControl.init();

  this.carman.init();
  this.roadworks.init();
  this.clearworks.init();
  this.fires.init();
  this.herds.init();
  this.responders.init();
  this.sound.init();

  if (this.play.start) this.play.start(this);
};

/**
 * engine.Game instance
 * @type {Game}
 */
Vkaria.prototype.game = null;

export default Vkaria;
