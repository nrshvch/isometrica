/**
 * What the game sounds like: music, the place, the church, the hum of the
 * town, the wind of the north and the desert, thunder, blasts, buildings on
 * fire, the cars near the camera - each its engine (live, ./motor.worklet)
 * and horn - made in workers once the screen is painted; all but the music
 * and the thunder heard as far off as the camera is (./distance), what moves
 * bent as it comes and goes. Music and thunder kept quiet (QUIET).
 * See isometrica/.claude/skills/sound/in-game.md.
 */
import engine from "engine";
import * as glMatrix from "gl-matrix";
import Config from "../config";
import Weather from "../weather";
import BuildingClassCode from "../../data/classcode";
import BuildingState from "../../core/buildingstate";
import TerrainType from "../../core/terraintype";
import Terrain from "../../core/terrain";
import Climate from "../../core/climate";
import Maker from "./maker";
import Explosion from "../explosion";
import { BLAST_SOUND } from "../../shared/gen/blast.js";
import { FIRE_SOUND, fireBlend } from "../../shared/gen/fire.js";
import { WIND } from "../../shared/gen/wind.js";
import { POLAR } from "../../shared/gen/whistle.js";
import { CALLS } from "../../shared/gen/calls.js";
import { MOTORS, Gearbox } from "../../shared/gen/motors.js";
import { carhornWay } from "../../shared/gen/horns.js";
import MOTOR_WORKLET from "./motor.worklet.js?worker&url";
import MusicPlayer from "./music";
import { far, further, gainAt, Voice, BEND } from "./distance";
import { sleep, wake } from "./wake";

//what is kept quiet for now (each Soundman's quiet: a bench may keep more)
var QUIET = {
  music: true,
  places: false,
  skyline: false,
  bells: false,
  thunder: true,
  horns: false,
  motors: false,
  blasts: false,
  fires: false,
  animals: false,
  sirens: false,
};

//how loud each of them is, under everything
var LOUD = { music: 0.42, places: 0.6, events: 0.75 };

//how often what is on screen is looked over, ms, and over how many points a
//side
var SURVEY_EVERY = 500,
  SURVEY_GRID = 11;

//how long before the flash the thunder starts, and how far ahead flashes are
//looked for, ms
var THUNDER_LEAD = 280,
  THUNDER_AHEAD = 1500;

//horns: how long a car stands in a jam before it may honk, ms, and the
//chance it does, each time it may; how long it waits before it may again;
//the chance two cars going by each other toot; how far apart two horns are,
//at least, ms; and how often the cars are looked over for them
var JAM_AFTER = 3500,
  JAM_ODDS = 0.3,
  HONK_AGAIN = 9000,
  PASS_ODDS = 0.06,
  HORN_GAP = 1200,
  HORNS_EVERY = 250;

//the loops of the places: which sound, by what share of the screen it
//plays (Soundman#survey) and when - the town has its own, the skyline -
//and whether the rain drowns it out a bit (the birds). The woods are the
//green's alone; the cold and the dry have only their wind (wilds), the far
//north its storm whistling (shared/gen/whistle POLAR), its two kinds taken
//in turns (Soundman#turns), more of it the further north
var PLACES = [
  { name: "woods/0", by: "wild", when: "day", wet: true },
  { name: "woods/1", by: "wild", when: "night", wet: true },
  { name: "offshore/0", by: "sea", when: "calm" },
  { name: "offshore/1", by: "sea", when: "rough" },
  { name: WIND.north.bed, by: "cold", when: "always" },
  { name: WIND.desert.bed, by: "dry", when: "always" },
  { name: POLAR.beds[0], by: "polar0", when: "always" },
  { name: POLAR.beds[1], by: "polar1", when: "always" },
];

//the wind's gusts (shared/gen/wind WIND; the far north's squalls, POLAR),
//scattered over the bed of a
//place: by what share of the screen; and how little of it there is before
//none come
var WILDS = { north: "cold", desert: "dry", polar: "polar" },
  WILDS_FROM = 0.02;

//the zones of the climate (core/climate ZONES) as the places have them:
//the green, its woods and fields; the cold, snow and ice; the dry, sand
//and the savannah's dust
var GROUND = {
  temperate: "green",
  arctic: "cold",
  polar: "cold",
  desert: "dry",
  savannah: "dry",
};

//how long a loop takes to come in once it is made, s - it is turned up to
//what is wanted of it while it is still being made, and would start loud
var LOOP_FADE_IN = 2;

//the old town's church bell: how long between one ringing and the next,
//ms, from .. to - and before the first, once a church is first seen; how
//likely it is tolled rather than rung; and how loud
var BELLS_EVERY = [40000, 90000],
  BELLS_FIRST = [4000, 12000],
  TOLL_ODDS = 0.3,
  BELLS_LOUD = 0.55;

//the farms' animals calling (shared/gen/calls, sound-design round 09):
//how long till the next moo or bleat, s, with one cow or sheep on screen -
//with more, as much sooner as the root of how many (counted to
//ANIMALS_MOST); the first a few seconds after they are first seen; two
//calls at least so far apart, ms; how loud one is in the middle of the
//screen, zoomed all the way in; and how far out they are heard - faded out
//zooming out, barely at 3x, gone by d ANIMALS_GONE (the owner, 2026-12-09)
var ANIMALS_EVERY = { moo: [15, 40], baa: [10, 25] },
  ANIMALS_MOST = 16,
  ANIMALS_FIRST = [2, 6],
  ANIMALS_GAP = 1200,
  ANIMALS_LOUD = 0.5,
  ANIMALS_GONE = 0.75;

//the designs of the old town with a church in them (shared/gen/oldtown)
var CHURCHES = /^oldtown\/(church22|square23|town33)\//;

//how much of the woods' sound the open fields have - the air and the birds,
//only fewer of them; and how much of it the town on screen hushes
var FIELDS = 0.6,
  TOWN_HUSH = 0.6;

//the hum of the town: by day, at rush hour and by night
var SKYLINE = { day: "skyline/0", rush: "skyline/1", night: "skyline/2" };

//the hum of the town: how far round the screen the town is looked for, to
//be heard far off - so many times as far as the screen reaches; how much
//of the screen being shops, offices and works, and how many cars going on
//it a tile, is as busy as it gets; how loud it is far off, next to over
//the busy middle; how much of the top of it is left far off, and over the
//busy middle, Hz; and how loud it is zoomed all the way in, next to from
//the sky - the town's hum is what is heard from up high, the streets close
//up (the owner, 2026-12-02)
var AROUND = 2.5,
  BUSY_BUILT = 0.2,
  BUSY_CARS = 0.02,
  FAR_OFF = 0.28,
  FAR_DULL = 700,
  NEAR_DULL = 18000,
  HUM_IN = 0.35;

//a building blown up: its blast, one of its ways at random - and how far
//into each it goes up, s (shared/gen/blast); how
//loud it is, in the middle of the screen, zoomed in; how far off the
//screen it is still heard (1 its edge); how late it may still start, s of
//the game's clock -
//as soon as it can, the boom a little after the pieces fly - and how far
//apart two are at least, ms: blown up together, they are heard as one
var BLASTS = BLAST_SOUND.ways.map(function (w, way) {
    return "blast/" + way;
  }),
  BLAST_AT = BLAST_SOUND.at,
  BLAST_LOUD = 0.95,
  BLAST_OFF = 2.5,
  BLAST_LATE = 0.5,
  BLAST_GAP = 150;

//buildings on fire (shared/gen/fire): four loops by how big a fire is -
//one window's crackle .. a church ablaze - faded by fireBlend as it grows
//and dies; how many are heard at once, the loudest; how loud a church all
//ablaze is, zoomed all the way in; how far off the screen one is still
//heard (1 its edge); how long one takes to come in, and to go; how fast its
//loops follow the fire, s; how long one stays started silent; and how many
//windows a tile counts as of a ruin first seen down, its windows not known
var FIRES = FIRE_SOUND.ways.map(function (w, way) {
    return "fire/" + way;
  }),
  FIRES_HEARD = 4,
  FIRE_LOUD = 1,
  FIRE_OFF = 2,
  FIRE_IN = 1.5,
  FIRE_OUT = 1,
  FIRE_FOLLOW = 0.6,
  FIRE_IDLE = 4,
  FIRE_DOWN = 4;

//the cars near the camera (shared/gen/motors, horns): the engine and the
//horn each kind of car has; how many engines are heard at once - the
//nearest the middle of the screen; how loud each is cruising
//(each made as loud as the town's hum); how far out the cars are heard -
//faded out zooming out, gone by d CARS_GONE (the owner: heard zoomed in,
//almost none zoomed out); how often which are heard is looked at, ms; how
//long one takes to come in or go, s; how long a tile is, m - for the
//bend going by (distance.js BEND)
var MOTOR_OF = {
    sedan: "petrol",
    hatchback: "petrol",
    taxi: "petrol",
    police: "petrol",
    pickup: "van",
    van: "van",
    truck: "big",
    lorry: "big",
    bus: "big",
    firetruck: "big",
  },
  HORN_OF = {
    sedan: "car",
    hatchback: "car",
    taxi: "car",
    police: "car",
    pickup: "car",
    van: "van",
    truck: "lorry",
    lorry: "lorry",
    bus: "bus",
    firetruck: "lorry",
  },
  MOTORS_HEARD = 8,
  MOTOR_LOUD = { petrol: 0.58, van: 0.75, big: 1.17 },
  CARS_GONE = 0.85,
  MOTORS_EVERY = 250,
  MOTOR_FADE = 0.3,
  TILE = 11;

//police cars and fire engines called out with their sirens going
//(client/responders): the two-tone horns (shared/gen/siren, round 13's B), the
//same for both, the loudest few on or near the screen, each its own voice,
//bent as it comes and goes as the engines are (bend: distance.js BEND) -
//how loud, near (as a church ablaze); how many half-screens off one is
//heard still (a siren carries); how fast it comes in and goes, s (switched
//off as the car pulls in); each car's horns a little higher or lower
var SIREN = "police/0",
  SIRENS_HEARD = 3,
  SIREN_LOUD = 1,
  SIREN_OFF = 3,
  SIREN_IN = 0.15,
  SIREN_OUT = 0.5,
  SIREN_RATE = [0.97, 1.03];

//where each is kept on or off in the browser - and where both were, before
//they were turned on and off on their own
//how long turning it all off takes to fade out, ms, before it is put to
//sleep (toggle)
var FADE_OUT = 400;

var STORE = { music: "isometrica.music", sounds: "isometrica.sounds" },
  STORE_BOTH = "isometrica.sound",
  vec3 = glMatrix.vec3,
  at = new Float32Array(3),
  onScreen = new Float32Array(3);

function clamp(x) {
  return x < 0 ? 0 : x > 1 ? 1 : x;
}

function smooth(k) {
  k = clamp(k);

  return k * k * (3 - 2 * k);
}

//how much of the cars - or what else goes by `gone` - is heard as far off
//as d: all of it zoomed all the way in, none from d `gone` out
function close(d, gone) {
  return 1 - smooth(d / (gone || CARS_GONE));
}

function stored(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function store(key, v) {
  try {
    localStorage.setItem(key, v);
  } catch {
    //not kept: as it is now, then
  }
}

//whether the music or the sounds are wanted: as asked in the address, or
//as kept, or as both were kept, or on
function wanted(which) {
  var q = location.search,
    asked = new RegExp("[?&]" + which + "=(on|off)").exec(q),
    both = /[?&]sound=(on|off)/.exec(q),
    kept = stored(STORE[which]);

  if (asked) return asked[1] === "on";
  if (both) return both[1] === "on";
  if (kept !== null) return kept !== "off";

  return stored(STORE_BOTH) !== "off";
}

export default function Soundman(root) {
  this.root = root;
  this.quiet = Object.assign({}, QUIET);
  //the music and the sounds, each on or off - and on, if either is
  //(the music never, while it is kept quiet)
  this.wants = {
    music: !QUIET.music && wanted("music"),
    sounds: wanted("sounds"),
  };
  this.on = this.wants.music || this.wants.sounds;
  this.context = null;
  this.out = null;
  this.buses = null;
  this.maker = null;
  this.music = null;
  this.loops = {};
  this.surveyed = -Infinity;
  this.heard = -Infinity;
  this.thunders = {};
  this.lastHorn = -Infinity;
  //the buildings blown up, their boom still to come: {e, wall}
  this.blasting = [];
  this.lastBlast = -Infinity;
  //what plays at a place in the city, kept as far off as the camera is
  //(distance): one-shots {voice, level, side}; and the buildings on fire
  //heard, by blaze: {voice, fade, source}; and the beds - the places, the
  //town's hum - all through one
  this.placed = new Set();
  this.beds = null;
  //the wilds' gusts: when the next of each place comes, and the last few
  this.gusts = { north: null, desert: null, polar: null };
  this.gusted = { north: [], desert: [], polar: [] };
  //the far north's two kinds taken in turns: the one wanted (0, 1), how far
  //the bed has gone over to it (0..1), when the next turn comes (wall)
  this.turn = { k: 0, a: 0, next: null };
  this.burning = new Map();
  //the cars' engines heard, by driver: {node, voice, box, motor, fade,
  //wanted, ...}; the worklet they run in - null not loaded yet, "loading",
  //true, or false (none in this browser)
  this.running = new Map();
  this.worklet = null;
  this.motorsAt = -Infinity;
  this.motorWall = null;
  //and the police cars' sirens heard, by car: {voice, source, fade}
  this.wailing = new Map();
  this.honked = new WeakMap();
  this.stood = new WeakMap();
  this.pitch = new WeakMap();
  this.kinds = new WeakMap();
  this.kindsAt = -Infinity;
  this.land = {
    sea: 0,
    shore: 0,
    forest: 0,
    wild: 0,
    cold: 0,
    polar: 0,
    polar0: 0,
    polar1: 0,
    dry: 0,
    city: 0,
    busy: 0,
    cars: 0,
    around: 0,
    oldtown: 0,
    church: 0,
    churchPan: 0,
  };
  //the animals' calls: when the next of each comes, and the last few
  this.calls = { moo: null, baa: null };
  this.called = { moo: [], baa: [] };
  this.lastCall = -Infinity;
  this.churches = new WeakMap();
  this.bellAt = null;
  this.dull = null;
  this.listeners = [];
}

Soundman.events = { change: "change" };

/**
 * Starts listening for the first touch, click or key, and ticking along with
 * the game.
 */
Soundman.prototype.init = function () {
  var self = this,
    go = new engine.GameObject("soundman");

  go.addComponent(new SoundScript(this));
  this.root.game.logic.world.addGameObject(go);

  //the first touch wakes it - and every one after, in case the phone put it
  //to sleep (a call, the lock)
  ["pointerdown", "touchend", "keydown"].forEach(function (type) {
    window.addEventListener(
      type,
      function () {
        if (self.on) self.start();
      },
      true,
    );
  });

  window.addEventListener("keydown", function (e) {
    var target = e.target && e.target.tagName;

    if (target === "INPUT" || target === "TEXTAREA" || e.repeat) return;
    if (e.key === "s" || e.key === "S") self.toggle("sounds");
  });

  document.addEventListener("visibilitychange", function () {
    if (self.context === null) return;

    if (document.hidden) self.context.suspend();
    else if (self.on) self.context.resume();
  });
};

/**
 * Turns the music or the sounds on or off, and keeps it so for next time.
 * Call it from a tap or a click, so that a phone lets it play.
 *
 * @param which {"music"|"sounds"}
 * @param [on] {boolean} on or off; the other way round from now, unless
 *        given
 */
Soundman.prototype.toggle = function (which, on) {
  this.wants[which] = on === undefined ? !this.wants[which] : on;
  this.on = this.wants.music || this.wants.sounds;
  store(STORE[which], this.wants[which] ? "on" : "off");

  if (this.on) this.start();
  else if (this.context !== null) {
    var self = this;

    this.out.gain.setTargetAtTime(0, this.context.currentTime, 0.05);
    //and with nothing to be heard, to sleep once it has faded - not kept
    //going silent, on the battery; turned back on, start wakes it
    setTimeout(function () {
      if (!self.on) sleep();
    }, FADE_OUT);
  }

  this.listeners.forEach(function (fn) {
    fn();
  });
};

//the music and the sounds turned up or down to what is wanted of each
Soundman.prototype.level = function () {
  var now = this.context.currentTime;

  for (var k in LOUD)
    this.buses[k].gain.setTargetAtTime(
      LOUD[k] * (this.wants[k === "music" ? "music" : "sounds"] ? 1 : 0),
      now,
      0.05,
    );
};

//told whenever the music or the sounds are turned on or off
Soundman.prototype.onChange = function (fn) {
  this.listeners.push(fn);
};

//from a touch: the context made and running, and turned up
Soundman.prototype.start = function () {
  var ctx = wake();

  if (this.context === null) {
    this.context = ctx;

    var limit = ctx.createDynamicsCompressor();

    limit.threshold.value = -10;
    limit.ratio.value = 6;
    limit.connect(ctx.destination);

    this.out = ctx.createGain();
    this.out.gain.value = 0;
    this.out.connect(limit);

    this.buses = {};
    for (var k in LOUD) {
      this.buses[k] = ctx.createGain();
      this.buses[k].gain.value = 0;
      this.buses[k].connect(this.out);
    }

    this.maker = new Maker(ctx, this.painted.bind(this));
    this.music = new MusicPlayer(ctx, this.maker, this.buses.music);
    this.beds = new Voice(ctx, this.buses.places);
    this.beds.set(1, this.distance(), 0, true);
  }

  //the boom made ready, for the first building blown up not to wait for it
  if (this.wants.sounds && !this.quiet.blasts)
    for (var b = 0; b < BLASTS.length; b++) this.maker.get("sound", BLASTS[b]);

  this.level();
  this.out.gain.setTargetAtTime(1, ctx.currentTime, 0.3);
};

/**
 * Whether the pictures on screen are all painted - the generated ones, the
 * ground, the cars, the stones (client/generator) - for the sounds to be
 * made only then: they come after, never in the way of, what is seen.
 */
Soundman.prototype.painted = function () {
  var sprites = this.root.sprites,
    generator = sprites && sprites.generator;

  //(nothing painted: nothing to wait for)
  if (!generator) return true;

  return generator.painted > 0 && generator.idle();
};

//whether anything is to be heard now
Soundman.prototype.live = function () {
  return (
    this.on &&
    this.context !== null &&
    this.context.state === "running" &&
    !document.hidden
  );
};

/**
 * Once a frame.
 */
Soundman.prototype.frame = function () {
  if (!this.live()) return;

  //what waits to be made, once the pictures are in
  this.maker.pump();

  var wall = performance.now(),
    lighting = this.root.lighting,
    weather = lighting && lighting.weather,
    sounds = this.wants.sounds;

  if (!weather || !this.root.camera) return;

  if (wall - this.surveyed >= SURVEY_EVERY) {
    this.surveyed = wall;
    this.survey();
    if (sounds && !this.quiet.places) {
      this.turns(wall);
      this.places(weather);
      this.wilds(wall);
    }
    if (sounds && !this.quiet.skyline) this.skyline();
    if (sounds && !this.quiet.bells) this.bells(wall);
    if (sounds && !this.quiet.animals) this.animals(wall);
    //(nothing new made for what is turned off)
    if (this.wants.music) this.music.update(this.place(), this.time(), weather);
  }

  if (sounds && !this.quiet.thunder) this.thunder(wall, weather);
  if (sounds && !this.quiet.blasts) this.blasts(wall);
  else this.blasting.length = 0;
  if (sounds && !this.quiet.fires) this.fires();
  if (sounds && !this.quiet.sirens) this.sirens(wall);

  //what plays at a place, and the beds, as far off as the camera is now; a
  //car's horn where the car has got to, bent as it comes or goes
  var d = this.distance(),
    toViewport = null,
    self = this;

  this.beds.set(1, d, 0);
  this.placed.forEach(function (p) {
    if (p.from) {
      var at = p.from.alive
        ? self.where(
            p.from,
            toViewport ||
              (toViewport = self.root.camera.camera.getWorldToViewport()),
          )
        : null;

      if (at !== null) p.side = Math.max(-1, Math.min(1, at.x * 0.8));
      self.bend(p.voice, p.from, p, wall);
    }
    p.voice.set(p.level * (p.close ? close(d, p.close) : 1), d, p.side);
  });

  if (wall - this.heard >= HORNS_EVERY) {
    var dt = wall - this.heard;

    this.heard = wall;
    if (sounds && dt < 1000 && !this.quiet.horns && close(d) > 0.01)
      this.horns(wall, dt);
  }

  if (sounds && !this.quiet.motors) this.motors(wall, d);
  else if (this.running.size > 0) this.motorsOff();
};

/* ------------------------------------------------------------------------
 * What is on screen
 * --------------------------------------------------------------------- */

//how far off the camera hears the city, 0 all the way in .. 1 from the sky
Soundman.prototype.distance = function () {
  return far(this.root.camera.camera.zoom || 1);
};

//the tile at the middle of the screen, and how many tiles it is from there
//to a corner of it
Soundman.prototype.view = function () {
  var camera = this.root.camera,
    p = camera.transform.getPosition(at),
    corner = camera.camera.frustumSize[1],
    width = Config.tileSize * Math.SQRT2;

  return {
    x: p[0] / Config.tileSize,
    y: p[2] / Config.tileSize,
    reach: corner[0] / width + corner[1] / (width / 2),
    zoom: camera.camera.zoom || 1,
  };
};

/**
 * How much of what is on screen is sea, shore, woods and town - and of the
 * land out of town, the green's, the cold's and the dry's (core/climate):
 * the share of a grid of points over it each is.
 */
Soundman.prototype.survey = function () {
  var core = this.root.core,
    terrain = core.terrain,
    buildings = core.buildingService,
    env = core.envService,
    roads = this.root.roadman,
    v = this.view(),
    r = v.reach * 0.55,
    count = {
      sea: 0,
      shore: 0,
      forest: 0,
      //the green's woods and fields; the cold's and the dry's land
      woods: 0,
      fields: 0,
      cold: 0,
      polar: 0,
      dry: 0,
      city: 0,
      busy: 0,
      around: 0,
    },
    n = 0,
    x,
    y,
    b;

  for (var j = 0; j < SURVEY_GRID; j++)
    for (var i = 0; i < SURVEY_GRID; i++) {
      x = Math.round(v.x + r * ((2 * i) / (SURVEY_GRID - 1) - 1));
      y = Math.round(v.y + r * ((2 * j) / (SURVEY_GRID - 1) - 1));

      var tile = Terrain.convertToIndex(x, y),
        type = terrain.getTerrainType(tile),
        //the sea frozen over is the cold's land, as its snow is
        frozen =
          (type === TerrainType.water || type === TerrainType.shore) &&
          Climate.frozenAt(x, y);

      n++;

      if (type === TerrainType.water && !frozen) {
        count.sea++;
        continue;
      }
      if (type === TerrainType.shore && !frozen) {
        count.shore++;
        continue;
      }

      b = buildings.get(tile);

      var cls = b && b.data ? b.data.classCode : -1;

      if (town(cls, tile, roads)) {
        count.city++;
        //the busy middle of a town: its shops, offices and works - not the
        //old town, with no cars in its lanes (see below)
        if (
          !oldtown(b) &&
          (cls === BuildingClassCode.commerce ||
            cls === BuildingClassCode.industry ||
            cls === BuildingClassCode.municipal)
        )
          count.busy++;
        continue;
      }

      var tree = b === null && env.hasTree(tile),
        ground = GROUND[Climate.zoneAt(x, y).id] || "green";

      //(any trees hush the town far off, the snow's too)
      if (tree) count.forest++;
      if (ground === "cold") {
        //the further north, the more of it the far north's storm
        var north = northness(x, y);

        count.cold += 1 - north;
        count.polar += north;
      } else if (ground !== "green") count[ground]++;
      else if (tree) count.woods++;
      else count.fields++;
    }

  //the town round about, off the screen too - heard from afar
  var far = r * AROUND,
    m = 0;

  for (j = 0; j < SURVEY_GRID; j++)
    for (i = 0; i < SURVEY_GRID; i++) {
      x = Math.round(v.x + far * ((2 * i) / (SURVEY_GRID - 1) - 1));
      y = Math.round(v.y + far * ((2 * j) / (SURVEY_GRID - 1) - 1));
      m++;

      var t = Terrain.convertToIndex(x, y);

      b = buildings.get(t);
      if (town(b && b.data ? b.data.classCode : -1, t, roads)) count.around++;
    }

  //the cars going about on screen, a tile
  var traffic = this.root.carman && this.root.carman.traffic,
    cars = 0;

  if (traffic)
    for (i = 0; i < traffic.drivers.length; i++) {
      var d = traffic.drivers[i];

      if (
        d.alive &&
        !d.parked &&
        Math.abs(d.x - v.x) <= r &&
        Math.abs(d.y - v.y) <= r
      )
        cars++;
    }

  //the old town on screen, and its church if it has one - and the town's
  //own churches: looked for block by block - one is small enough for the
  //grid to miss - by where each is on screen, as many tiles of it as there
  //are
  var toViewport = this.root.camera.camera.getWorldToViewport(),
    old = 0,
    church = 0,
    churchX = 0;

  for (var id in buildings.buildings) {
    b = buildings.buildings[id];

    var inOld = oldtown(b),
      own = civicChurch(b);

    if (!inOld && !own) continue;

    var size = b.data.sizeX * b.data.sizeY,
      at = this.where(
        {
          x: Terrain.extractX(b.tile) + b.data.sizeX / 2,
          y: Terrain.extractY(b.tile) + b.data.sizeY / 2,
        },
        toViewport,
      );

    if (at === null) continue;

    if (inOld) old += size;
    if (own || this.church(b)) {
      church += size;
      churchX += at.x * size;
    }
  }

  //the shore is a thin line: where there is sea and land both, it is there
  var shore = Math.min(
    1,
    (count.shore / n) * 4 +
      Math.min(count.sea, n - count.sea - count.shore) / n,
  );

  this.land = {
    sea: count.sea / n,
    shore: shore,
    forest: count.forest / n,
    //the green's woods, and the fields round them
    wild: Math.min(1, (count.woods + count.fields * FIELDS) / n),
    cold: count.cold / n,
    polar: count.polar / n,
    polar0: (count.polar / n) * (1 - this.turn.a),
    polar1: (count.polar / n) * this.turn.a,
    dry: count.dry / n,
    city: count.city / n,
    busy: count.busy / n,
    cars: cars / (4 * r * r),
    around: count.around / m,
    oldtown: old / (4 * r * r),
    church: church / (4 * r * r),
    //where the church is, across the screen, -1..1
    churchPan: church > 0 ? churchX / church : 0,
  };
};

//how far into the far north tile x, y is: 0 where its storm starts, 1
//where it is at its hardest (POLAR cold, °C)
function northness(x, y) {
  var c = POLAR.cold;

  return smooth(Climate.coldAt(x, y, c[0], c[1]));
}

//whether a building is a block of the old town, standing finished
function oldtown(b) {
  return (
    b !== null &&
    !!b.data &&
    !!b.data.compound &&
    b.data.compound.gen === "oldtown" &&
    b.getState() === BuildingState.ready
  );
}

//whether a building is one of the town's own churches, standing finished
function civicChurch(b) {
  return (
    b !== null &&
    !!b.data &&
    !!b.data.compound &&
    b.data.compound.gen === "civic" &&
    b.data.compound.footprint === "church" &&
    b.getState() === BuildingState.ready
  );
}

//whether a block of the old town has a church in it, by its look - known
//once it has been drawn (client/compoundbuilding lookOf)
Soundman.prototype.church = function (b) {
  if (this.churches.has(b)) return this.churches.get(b);
  if (!b.look || !Array.isArray(b.look.tiles)) return false;

  var has = b.look.tiles.some(function (tile) {
    return (tile.parts || []).some(function (part) {
      return CHURCHES.test(part);
    });
  });

  this.churches.set(b, has);

  return has;
};

//whether a tile is the town's: a building of it, or a paved road
function town(cls, tile, roads) {
  return (
    cls === BuildingClassCode.house ||
    cls === BuildingClassCode.commerce ||
    cls === BuildingClassCode.industry ||
    cls === BuildingClassCode.municipal ||
    (cls === BuildingClassCode.road && !!roads && roads.paved(tile))
  );
}

//how much of daylight there is: 1 the day, 0 the night, between at dawn and
//dusk - by the hour the city is drawn at, so all day while the day and the
//night do not go by
Soundman.prototype.daylight = function () {
  var lighting = this.root.lighting,
    h = lighting.shownHour();

  //by the hour - and night by day too where it is dark, in the north's
  //polar night (client/lighting dark: under 0.3 all day in the warm)
  return (
    smooth((h - 5) / 1.5) *
    smooth((21 - h) / 1.5) *
    (1 - smooth((lighting.dark - 0.3) / 0.4))
  );
};

Soundman.prototype.time = function () {
  return this.daylight() > 0.5 ? "day" : "night";
};

//the music's place: the city, a small town, or out of town
Soundman.prototype.place = function () {
  var city = this.land.city;

  return city > 0.3 ? "city" : city > 0.06 ? "town" : "outside";
};

/**
 * The loops of the places turned up and down to what is on screen, the time
 * and the weather - each made the first time it is wanted; as far off as
 * the camera is (beds).
 */
Soundman.prototype.places = function (weather) {
  var land = this.land,
    day = this.daylight(),
    rough = smooth((weather.wind - 0.9) / 1.2),
    //rain and storm drown the birds out a bit
    wet = 1 - 0.6 * clamp(weather.rain),
    //the town on screen has the country quieter under its hum
    hush = 1 - TOWN_HUSH * smooth(land.city / 0.3),
    when = {
      day: day,
      night: 1 - day,
      calm: 1 - rough,
      rough: rough,
      always: 1,
    },
    self = this;

  PLACES.forEach(function (p) {
    //one into the next by power, so it does not dip in between
    var share = Math.sqrt(land[p.by]),
      gain = share * Math.sqrt(clamp(when[p.when]));

    if (p.by === "wild") gain *= hush;
    if (p.wet) gain *= wet;

    self.loop(p.name, gain);
  });
};

/**
 * The far north's two kinds (shared/gen/whistle POLAR: A's few whistles
 * near, C's all round) taken in turns: one held a minute or two, then the
 * beds handed over to the other over a few seconds, its gusts from then on.
 */
Soundman.prototype.turns = function (wall) {
  var t = this.turn;

  if (t.next === null) {
    t.k = Math.random() < 0.5 ? 0 : 1;
    t.a = t.k;
    t.next = wall + between(POLAR.hold) * 1000;
  } else if (wall >= t.next) {
    t.k = 1 - t.k;
    t.next = wall + (POLAR.turn + between(POLAR.hold)) * 1000;
  }

  var step = SURVEY_EVERY / (POLAR.turn * 1000);

  t.a += Math.max(-step, Math.min(step, t.k - t.a));
};

/**
 * The wind's gusts over the open north and the desert (shared/gen/wind,
 * sound-design round 08's C), and the far north's squalls (shared/gen/
 * whistle, round 14), scattered as the rounds played them: after a while
 * (every) the next, not one of the last few, as loud as there is of the
 * place on screen, a little to one side - the wind's pitched a little, the
 * squalls' not (their pitch is the wind's) - through the beds' voice, as
 * far off as the camera is. Each place's made ready once it is on screen
 * (the far north's both kinds); one not made yet comes the next time.
 */
Soundman.prototype.wilds = function (wall) {
  for (var place in WILDS) {
    var polar = place === "polar",
      w = polar ? POLAR : WIND[place],
      pool = polar ? POLAR.gusts[this.turn.k] : w.gusts,
      share = this.land[WILDS[place]];

    if (share < WILDS_FROM) {
      this.gusts[place] = null;
      continue;
    }

    //first seen: the gusts made ready, the first a little way off
    if (this.gusts[place] === null) {
      var all = polar ? POLAR.gusts[0].concat(POLAR.gusts[1]) : w.gusts;

      for (var k = 0; k < all.length; k++) this.maker.get("sound", all[k]);
      this.gusts[place] = wall + Math.random() * w.every[1] * 0.5 * 1000;
      continue;
    }

    if (wall < this.gusts[place]) continue;

    var last = this.gusted[place],
      avoid = polar ? POLAR.avoid : WIND.avoid,
      name;

    do name = pool[Math.floor(Math.random() * pool.length)];
    while (last.includes(name));

    var buf = this.maker.ready("sound", name);

    if (buf === null) continue;

    last.push(name);
    if (last.length > avoid) last.shift();
    this.gusts[place] = wall + between(w.every) * 1000;
    this.play(buf, {
      gain: between(w.gain) * Math.sqrt(share),
      pan: (2 * Math.random() - 1) * (polar ? POLAR.pan : WIND.pan),
      rate: polar
        ? 1
        : Math.pow(2, ((2 * Math.random() - 1) * WIND.pitch) / 12),
      into: this.beds.input,
    });
  }
};

/**
 * The hum of the town, from above: full over the busy middle of one - the
 * shops, offices and works on screen, and the cars going about it - and far
 * off, faint and dull, wherever there is any of the town on screen or round
 * about it; hushed in the woods. The day's, the rush hour's and the night's
 * by the clock, one into the next. As far off as the camera is (beds): as
 * dull, but quieter zoomed in, where the streets are heard instead, and
 * fullest from the sky (HUM_IN; the beds' fall in gain made up for).
 */
Soundman.prototype.skyline = function () {
  var land = this.land,
    ctx = this.context,
    built = smooth(land.busy / BUSY_BUILT),
    going = smooth(land.cars / BUSY_CARS),
    //as busy as it gets: the middle of a town, with its traffic
    busy = smooth(0.55 * built + 0.45 * going) * smooth(land.city / 0.3),
    //any of the town about, near or a little way off
    about = smooth(Math.max(land.city, land.around) / 0.12),
    //the woods hush what is far off, not the town itself on screen
    woods = smooth((land.forest - 0.25) / 0.35) * (1 - busy),
    //from the sky all of it, zoomed in less - the beds' voice dulls it,
    //its gain made up for
    high =
      (HUM_IN + (1 - HUM_IN) * Math.pow(this.distance(), 0.8)) /
      gainAt(this.distance()),
    gain = Math.max(FAR_OFF * about, busy) * (1 - woods) * high,
    day = this.daylight(),
    rush = day * this.rush(),
    self = this;

  if (this.dull === null) {
    this.dull = ctx.createBiquadFilter();
    this.dull.type = "lowpass";
    this.dull.Q.value = 0.5;
    this.dull.frequency.value = FAR_DULL;
    this.dull.connect(this.beds.input);
  }

  //far off, only the low of it comes through
  this.dull.frequency.setTargetAtTime(
    FAR_DULL * Math.pow(NEAR_DULL / FAR_DULL, busy),
    ctx.currentTime,
    0.8,
  );

  //one into the next by power, so the hum does not dip in between
  [
    [SKYLINE.day, day - rush],
    [SKYLINE.rush, rush],
    [SKYLINE.night, 1 - day],
  ].forEach(function (w) {
    self.loop(w[0], gain * Math.sqrt(clamp(w[1])), self.dull);
  });
};

/**
 * A church's bell - the old town's, or the town's own - now and then by
 * day: a little while after a
 * church is first seen, then every minute or so (BELLS_FIRST, BELLS_EVERY)
 * - rung for a service, or tolled - from where the church is across the
 * screen, as far off as the camera is. Its time goes on with no church on screen: one
 * due meanwhile rings as soon as a church is on screen again. Made ready
 * when a church is first seen.
 */
Soundman.prototype.bells = function (wall) {
  var land = this.land;

  if (land.church === 0) return;

  if (this.bellAt === null) {
    this.maker.get("sound", "bells/0");
    this.maker.get("sound", "bells/1");
    this.bellAt = wall + between(BELLS_FIRST);
    return;
  }

  if (wall < this.bellAt || this.daylight() < 0.5) return;

  var buf = this.maker.ready(
    "sound",
    Math.random() < TOLL_ODDS ? "bells/1" : "bells/0",
  );

  //(not made yet: the next time it is looked)
  if (buf === null) return;

  this.bellAt = wall + between(BELLS_EVERY);
  this.play(buf, {
    gain: BELLS_LOUD * (0.6 + 0.4 * smooth(land.oldtown / 0.06)),
    pan: land.churchPan * 0.8,
    far: true,
  });
};

/**
 * The farms' cows and sheep on screen (client/herds) calling now and then:
 * a moo or a bleat (shared/gen/calls) from one of them - one looking up, if
 * any is - the next as much sooner as there are more of them, never one of
 * the last few again, a little higher or lower, from where it is across the
 * screen, quieter off its middle, as far off as the camera is. Made ready
 * once they are first seen.
 */
Soundman.prototype.animals = function (wall) {
  var herds = this.root.herds;

  if (!herds) return;

  var toViewport = this.root.camera.camera.getWorldToViewport(),
    seen = { moo: [], baa: [] },
    self = this;

  herds.inView(function (kind, x, y, up, call) {
    if (seen[call] === undefined) return;

    var p = self.where({ x: x, y: y }, toViewport);

    if (p !== null) seen[call].push({ x: p.x, y: p.y, up: up });
  });

  for (var call in seen) {
    var them = seen[call],
      c = CALLS[call];

    if (them.length === 0) {
      this.calls[call] = null;
      continue;
    }

    if (this.calls[call] === null) {
      for (var k = 0; k < c.names.length; k++)
        this.maker.get("sound", c.names[k]);
      this.calls[call] = wall + between(ANIMALS_FIRST) * 1000;
      continue;
    }

    if (wall < this.calls[call] || wall - this.lastCall < ANIMALS_GAP) continue;

    var last = this.called[call],
      name;

    do name = c.names[Math.floor(Math.random() * c.names.length)];
    while (last.includes(name));

    var buf = this.maker.ready("sound", name);

    //(not made yet: the next time it is looked)
    if (buf === null) continue;

    last.push(name);
    if (last.length > CALLS.avoid) last.shift();
    this.lastCall = wall;
    this.calls[call] =
      wall +
      (between(ANIMALS_EVERY[call]) * 1000) /
        Math.sqrt(Math.min(them.length, ANIMALS_MOST));

    var up = them.filter(function (a) {
        return a.up;
      }),
      from = up.length > 0 ? up : them,
      p = from[Math.floor(Math.random() * from.length)];

    this.play(buf, {
      gain:
        ANIMALS_LOUD *
        between(c.gain) *
        (1 - 0.45 * clamp(Math.sqrt(p.x * p.x + p.y * p.y))),
      pan: p.x * 0.8,
      rate: Math.pow(2, ((2 * Math.random() - 1) * CALLS.pitch) / 12),
      far: true,
      close: ANIMALS_GONE,
    });
  }
};

//a number between from and to
function between(range) {
  return range[0] + Math.random() * (range[1] - range[0]);
}

//how much of the rush hour it is: 0..1, most from 7:30 to 9 in the morning
//and from 16:30 to 18:30 of an evening
Soundman.prototype.rush = function () {
  var h = this.root.lighting.shownHour(),
    morning = smooth((h - 6.75) / 0.75) * smooth((9.75 - h) / 0.75),
    evening = smooth((h - 15.75) / 0.75) * smooth((19.25 - h) / 0.75);

  return Math.max(morning, evening);
};

Soundman.prototype.loop = function (name, gain, into) {
  var l = this.loops[name],
    ctx = this.context,
    self = this;

  if (l === undefined) {
    if (gain < 0.02) return;

    l = this.loops[name] = { gain: ctx.createGain(), source: null };
    l.gain.gain.value = 0;
    l.gain.connect(into || this.beds.input);

    this.maker.get("sound", name).then(function (buf) {
      var s = self.context.createBufferSource(),
        //from nothing, under the loop's own gain - which goes on going up
        //and down meanwhile
        fade = self.context.createGain(),
        now = self.context.currentTime;

      fade.gain.setValueAtTime(0, now);
      fade.gain.linearRampToValueAtTime(1, now + LOOP_FADE_IN);
      fade.connect(l.gain);

      s.buffer = buf;
      s.loop = true;
      s.connect(fade);
      //somewhere into it, so two of the same do not start together
      s.start(0, Math.random() * buf.duration);
      l.source = s;
    });
  }

  l.gain.gain.setTargetAtTime(gain, ctx.currentTime, 0.8);
};

/* ------------------------------------------------------------------------
 * Thunder
 * --------------------------------------------------------------------- */

/**
 * Every flash of lightning to come in a little while has its thunder
 * started a moment before it - the rumble coming up and the crack of it as
 * the sky lights up.
 */
Soundman.prototype.thunder = function (wall, weather) {
  var flashes = Weather.flashesAhead(wall, weather.storm, THUNDER_AHEAD),
    ctx = this.context,
    self = this;

  flashes.forEach(function (f) {
    if (self.thunders[f.slot]) return;

    var name = "thunder/" + (f.slot % 4),
      buf = self.maker.ready("sound", name);

    //made in time for the next one, if not this one
    if (buf === null) {
      self.maker.get("sound", name, true);
      return;
    }

    self.thunders[f.slot] = true;

    var when = ctx.currentTime + (f.at - THUNDER_LEAD - wall) / 1000;

    self.play(buf, {
      when: Math.max(ctx.currentTime, when),
      gain: 0.7 + 0.3 * weather.storm,
      pan: ((f.slot * 0.618) % 1) * 1.2 - 0.6,
    });
  });

  //forget the old ones
  for (var slot in this.thunders)
    if (+slot < Math.floor(wall / 1700) - 4) delete this.thunders[slot];

  //before the storm breaks, make the thunder ready
  if (weather.storm > 0.15 && this.maker.ready("sound", "thunder/0") === null)
    for (var i = 0; i < 4; i++) this.maker.get("sound", "thunder/" + i);
};

/* ------------------------------------------------------------------------
 * Buildings blown up
 * --------------------------------------------------------------------- */

/**
 * A building blown up, its fuse just lit (client/explosion light): its
 * boom to come as it goes up.
 *
 * @param e {Explosion}
 */
Soundman.prototype.blast = function (e) {
  if (!this.live() || !this.wants.sounds || this.quiet.blasts) return;

  var way = Math.floor(Math.random() * BLASTS.length);

  this.blasting.push({ e: e, wall: performance.now(), way: way });
  //(made already, as a rule: start)
  this.maker.get("sound", BLASTS[way], true);
};

/**
 * Every building blown up with its fuse burning: its boom started once
 * there is no longer till it goes up than the boom has before it - worked
 * out by how fast the game's clock has gone since its fuse was lit, so it
 * comes as the pieces fly however fast the game goes, and waits while it
 * stands still.
 */
Soundman.prototype.blasts = function (wall) {
  var left = [],
    toViewport = null;

  for (var i = 0; i < this.blasting.length; i++) {
    var b = this.blasting[i],
      e = b.e,
      buf = this.maker.ready("sound", BLASTS[b.way]),
      lead = BLAST_AT[b.way],
      //game ms since its fuse was lit
      gone =
        e.state === "fuse"
          ? e.t
          : e.state === "blown"
            ? Explosion.Explosion.FUSE_MS + e.t
            : null;

    //turned round, or over - or the game standing still since it was lit
    if (gone === null || e.over()) continue;
    if (gone <= 0 || wall <= b.wall) {
      left.push(b);
      continue;
    }

    //real seconds till it goes up, by how fast the game has gone since
    var till =
      ((Explosion.Explosion.FUSE_MS - gone) * (wall - b.wall)) / gone / 1000;

    //how long since it went up, by the game's clock - not the real one: a
    //slow frame stepping well past it still has it heard
    var late = (gone - Explosion.Explosion.FUSE_MS) / 1000;

    if (till > lead || buf === null) {
      if (late < BLAST_LATE) left.push(b);
      continue;
    }
    if (late > BLAST_LATE || wall - this.lastBlast < BLAST_GAP) continue;

    if (toViewport === null)
      toViewport = this.root.camera.camera.getWorldToViewport();

    at[0] = e.mx;
    at[1] = 0;
    at[2] = e.mz;
    vec3.transformMat4(onScreen, at, toViewport);

    var off = Math.max(Math.abs(onScreen[0]), Math.abs(onScreen[1]));

    if (off > BLAST_OFF) continue;

    this.lastBlast = wall;
    this.play(buf, {
      gain: BLAST_LOUD * (1 - 0.6 * smooth((off - 0.6) / (BLAST_OFF - 0.6))),
      pan: clamp((onScreen[0] + 1) / 2) * 1.2 - 0.6,
      //into it as far as it is late, at most to its boom
      offset: Math.min(lead, Math.max(0, lead - till)),
      far: true,
    });
  }

  this.blasting = left;
};

/* ------------------------------------------------------------------------
 * Buildings on fire
 * --------------------------------------------------------------------- */

/**
 * The buildings on fire about the screen, the loudest few heard
 * (FIRES_HEARD), each by how much of it burns (client/fires Blaze#burns,
 * times its windows): its fire's loops faded by fireBlend - the crackle of
 * a window or two catching, growing to a house or a church ablaze as more
 * catch, and back as they burn out, the last crackle going out with it -
 * from where it is across the screen, quieter off it, as far off as the
 * camera is. One no longer among them fades out. Each loop made once one
 * burns big enough for it, the next one up made ready.
 */
Soundman.prototype.fires = function () {
  var blazes = this.root.fires ? this.root.fires.blazes : null,
    heard = [],
    toViewport = null;

  for (var tile in blazes) {
    var b = blazes[tile],
      burns = b.burns();

    if (burns < 0.01) continue;

    if (toViewport === null)
      toViewport = this.root.camera.camera.getWorldToViewport();
    vec3.transformMat4(onScreen, b.middle, toViewport);

    var off = Math.max(Math.abs(onScreen[0]), Math.abs(onScreen[1]));

    if (off > FIRE_OFF) continue;

    var windows =
        b.windows && b.windows.length
          ? b.windows.length
          : FIRE_DOWN * b.built.length,
      gains = fireBlend(burns * windows),
      level = FIRE_LOUD * (1 - smooth((off - 0.6) / (FIRE_OFF - 0.6)));

    heard.push({
      blaze: b,
      gains: gains,
      level: level,
      loud: level * Math.hypot.apply(Math, gains),
      side: Math.max(-1, Math.min(1, onScreen[0])) * 0.6,
    });
  }

  heard.sort(function (x, y) {
    return y.loud - x.loud;
  });
  if (heard.length > FIRES_HEARD) heard.length = FIRES_HEARD;

  var ctx = this.context,
    d = this.distance(),
    self = this;

  this.burning.forEach(function (f, blaze) {
    for (var i = 0; i < heard.length; i++) if (heard[i].blaze === blaze) return;

    self.unburn(blaze);
  });

  heard.forEach(function (h) {
    var f = self.burning.get(h.blaze);

    if (f === undefined) {
      var now = ctx.currentTime;

      f = {
        voice: new Voice(ctx, self.buses.events),
        fade: ctx.createGain(),
        loops: FIRES.map(function () {
          return null;
        }),
      };
      f.fade.gain.setValueAtTime(0, now);
      f.fade.gain.linearRampToValueAtTime(1, now + FIRE_IN);
      f.fade.connect(f.voice.input);
      f.voice.set(h.level, d, h.side, true);
      self.burning.set(h.blaze, f);
    }

    f.voice.set(h.level, d, h.side);
    self.burn(f, h.gains);
  });
};

/**
 * A fire's loops, each as loud as fireBlend has it: started from somewhere
 * into it (two fires not crackling together) once it is wanted and made,
 * the one above made ready meanwhile; let go once it has been silent
 * FIRE_IDLE s.
 */
Soundman.prototype.burn = function (f, gains) {
  var ctx = this.context,
    now = ctx.currentTime;

  for (var k = 0; k < FIRES.length; k++) {
    var g = gains[k],
      loop = f.loops[k];

    if (g > 0 && k + 1 < FIRES.length && f.loops[k + 1] === null)
      if (this.maker.ready("sound", FIRES[k + 1]) === null)
        this.maker.get("sound", FIRES[k + 1]);

    if (loop === null) {
      if (g < 0.001) continue;

      var buf = this.maker.ready("sound", FIRES[k]);

      if (buf === null) {
        this.maker.get("sound", FIRES[k]);
        continue;
      }

      loop = f.loops[k] = {
        source: ctx.createBufferSource(),
        gain: ctx.createGain(),
        was: 0,
        silent: null,
      };
      loop.gain.gain.setValueAtTime(0, now);
      loop.source.buffer = buf;
      loop.source.loop = true;
      loop.source.connect(loop.gain);
      loop.gain.connect(f.fade);
      loop.source.start(0, Math.random() * buf.duration);
    }

    if (Math.abs(g - loop.was) > 0.002) {
      loop.gain.gain.setTargetAtTime(g, now, FIRE_FOLLOW);
      loop.was = g;
    }

    if (g >= 0.001) loop.silent = null;
    else if (loop.silent === null) loop.silent = now;
    else if (now - loop.silent > FIRE_IDLE) {
      loop.source.stop();
      loop.gain.disconnect();
      f.loops[k] = null;
    }
  }
};

//a building on fire no longer heard: faded out, and let go
Soundman.prototype.unburn = function (blaze) {
  var f = this.burning.get(blaze),
    g = f.fade.gain,
    now = this.context.currentTime,
    left = 0;

  this.burning.delete(blaze);

  if (g.cancelAndHoldAtTime) g.cancelAndHoldAtTime(now);
  else {
    g.cancelScheduledValues(now);
    g.setValueAtTime(g.value, now);
  }
  g.linearRampToValueAtTime(0, now + FIRE_OUT);

  function gone() {
    if (--left > 0) return;
    f.fade.disconnect();
    f.voice.stop();
  }

  f.loops.forEach(function (loop) {
    if (loop === null) return;
    left++;
    loop.source.onended = gone;
    loop.source.stop(now + FIRE_OUT);
  });

  if (left === 0) {
    left = 1;
    gone();
  }
};

/* ------------------------------------------------------------------------
 * Sirens
 * --------------------------------------------------------------------- */

/**
 * The world's police cars and fire engines with their sirens going
 * (client/responders, CarAgent#siren), the loudest SIRENS_HEARD of those on or
 * near the screen: each its loop from somewhere into it, a little higher or
 * lower, panned to where the car is and as far off as the camera is, bent
 * as it comes and goes (bend); one switched off - pulled in, or gone -
 * fades out.
 */
Soundman.prototype.sirens = function (wall) {
  var carman = this.root.carman,
    agents = carman ? carman.agents : [],
    heard = [],
    toViewport = null,
    ctx = this.context,
    d = this.distance(),
    self = this,
    i;

  for (i = 0; i < agents.length; i++) {
    var car = agents[i];

    if (car.responder === -1 || car.asleep || !car.siren()) continue;

    //the siren made as soon as a car is called out, not when it first
    //comes near: a car on its rounds can be there in seconds
    if (toViewport === null) {
      this.maker.get("sound", SIREN, true);
      toViewport = this.root.camera.camera.getWorldToViewport();
    }
    at[0] = car.driver.x * Config.tileSize;
    at[1] = 0;
    at[2] = car.driver.y * Config.tileSize;
    vec3.transformMat4(onScreen, at, toViewport);

    var off = Math.max(Math.abs(onScreen[0]), Math.abs(onScreen[1]));

    if (off > SIREN_OFF) continue;

    heard.push({
      car: car,
      level: SIREN_LOUD * (1 - smooth((off - 0.6) / (SIREN_OFF - 0.6))),
      side: Math.max(-1, Math.min(1, onScreen[0])) * 0.6,
    });
  }

  heard.sort(function (x, y) {
    return y.level - x.level;
  });
  if (heard.length > SIRENS_HEARD) heard.length = SIRENS_HEARD;

  this.wailing.forEach(function (w, car) {
    for (var k = 0; k < heard.length; k++) if (heard[k].car === car) return;

    self.unwail(car);
  });

  heard.forEach(function (h) {
    var w = self.wailing.get(h.car);

    if (w === undefined) {
      var buf = self.maker.ready("sound", SIREN),
        now = ctx.currentTime;

      if (buf === null) return;

      w = {
        voice: new Voice(ctx, self.buses.events, true),
        fade: ctx.createGain(),
        source: ctx.createBufferSource(),
      };
      w.fade.gain.setValueAtTime(0, now);
      w.fade.gain.linearRampToValueAtTime(1, now + SIREN_IN);
      w.fade.connect(w.voice.input);
      w.source.buffer = buf;
      w.source.loop = true;
      w.source.playbackRate.value =
        SIREN_RATE[0] + Math.random() * (SIREN_RATE[1] - SIREN_RATE[0]);
      w.source.connect(w.fade);
      w.source.start(0, Math.random() * buf.duration);
      w.voice.set(h.level, d, h.side, true);
      self.wailing.set(h.car, w);
    }

    self.bend(w.voice, h.car.driver, w, wall);
    w.voice.set(h.level, d, h.side);
  });
};

//a siren no longer heard: faded out, and let go
Soundman.prototype.unwail = function (car) {
  var w = this.wailing.get(car),
    g = w.fade.gain,
    now = this.context.currentTime;

  this.wailing.delete(car);

  if (g.cancelAndHoldAtTime) g.cancelAndHoldAtTime(now);
  else {
    g.cancelScheduledValues(now);
    g.setValueAtTime(g.value, now);
  }
  g.linearRampToValueAtTime(0, now + SIREN_OUT);
  w.source.onended = function () {
    w.fade.disconnect();
    w.voice.stop();
  };
  w.source.stop(now + SIREN_OUT);
};

/* ------------------------------------------------------------------------
 * Horns
 * --------------------------------------------------------------------- */

//where a driver is on screen: x, y -1..1 across it, or null if well off it
Soundman.prototype.where = function (d, toViewport) {
  at[0] = d.x * Config.tileSize;
  at[1] = 0;
  at[2] = d.y * Config.tileSize;
  vec3.transformMat4(onScreen, at, toViewport);

  if (Math.abs(onScreen[0]) > 1.2 || Math.abs(onScreen[1]) > 1.2) return null;

  return { x: onScreen[0], y: onScreen[1] };
};

//the kind of car a driver drives, if it is one of the town's cars
Soundman.prototype.kind = function (d, wall) {
  var carman = this.root.carman;

  if (wall - this.kindsAt > 2000) {
    this.kindsAt = wall;
    for (var i = 0; i < carman.agents.length; i++) {
      var car = carman.agents[i];

      if (car && car.driver) this.kinds.set(car.driver, car.type.name);
    }
  }

  return this.kinds.get(d);
};

/**
 * The cars on screen looked over: one stood in a jam a while may honk, and
 * two going by each other may give a toot.
 */
Soundman.prototype.horns = function (wall, dt) {
  var carman = this.root.carman,
    traffic = carman && carman.traffic;

  if (!traffic) return;

  var toViewport = this.root.camera.camera.getWorldToViewport(),
    drivers = traffic.drivers,
    moving = [],
    i,
    d,
    p;

  for (i = 0; i < drivers.length; i++) {
    d = drivers[i];
    if (!d.alive || d.parked) continue;

    p = this.where(d, toViewport);
    if (p === null) continue;

    //stood in a queue or at a junction, not at a stop or by the kerb
    var jammed =
        d.v < 0.05 &&
        (d.held === "queue" || d.held === "junction" || d.held === "merge"),
      stood = jammed ? (this.stood.get(d) || 0) + dt : 0;

    this.stood.set(d, stood);

    if (
      stood > JAM_AFTER &&
      wall - (this.honked.get(d) || -Infinity) > HONK_AGAIN
    ) {
      this.honked.set(d, wall);
      if (Math.random() < JAM_ODDS) this.honk(d, p, wall, false);
    }

    if (d.v > 0.5) moving.push({ d: d, p: p });
  }

  //going by each other: close, and heading opposite ways
  for (i = 0; i < moving.length; i++)
    for (var j = i + 1; j < moving.length; j++) {
      var a = moving[i].d,
        b = moving[j].d,
        dx = a.x - b.x,
        dy = a.y - b.y;

      if (dx * dx + dy * dy > 1.2 || a.hx * b.hx + a.hy * b.hy > -0.7) continue;

      var who = Math.random() < 0.5 ? moving[i] : moving[j];

      if (wall - (this.honked.get(who.d) || -Infinity) < HONK_AGAIN * 2)
        continue;

      this.honked.set(a, wall);
      this.honked.set(b, wall);
      if (Math.random() < PASS_ODDS) this.honk(who.d, who.p, wall, true);
    }
};

Soundman.prototype.honk = function (d, p, wall, friendly) {
  if (wall - this.lastHorn < HORN_GAP) return;

  var kind = HORN_OF[this.kind(d, wall)] || "car",
    //a toot going by, a tap or two; in a jam, leant on
    how = friendly
      ? Math.random() < 0.5
        ? "tap"
        : "beep-beep"
      : Math.random() < 0.6
        ? "lean"
        : "tap-tap-lean",
    name = "carhorn/" + carhornWay(kind, how),
    buf = this.maker.ready("sound", name);

  if (buf === null) {
    this.maker.get("sound", name, true);
    return;
  }

  this.lastHorn = wall;

  var off = Math.sqrt(p.x * p.x + p.y * p.y);

  //each car its own pitch, a little
  if (!this.pitch.has(d)) this.pitch.set(d, 0.97 + Math.random() * 0.07);

  this.play(buf, {
    gain: (friendly ? 0.8 : 1) * (1 - 0.45 * clamp(off)),
    pan: p.x * 0.8,
    rate: this.pitch.get(d),
    far: true,
    close: true,
    from: d,
  });
};

/* ------------------------------------------------------------------------
 * Engines
 * --------------------------------------------------------------------- */

/**
 * The cars near the camera, each its engine, live: the loudest few on
 * screen - the nearest the middle - by kind (MOTOR_OF), each from where it
 * is, as far off as the camera is and faded out zooming out (close); its
 * speed through its gearbox (shared/gen/motors) to the engine's rpm and
 * load, a little higher coming than going. The worklet loaded once the
 * pictures are in; none in a browser without one.
 */
Soundman.prototype.motors = function (wall, d) {
  var ctx = this.context,
    self = this;

  if (this.worklet === null) {
    if (!this.painted()) return;
    if (!ctx.audioWorklet) {
      this.worklet = false;
      return;
    }

    this.worklet = "loading";
    ctx.audioWorklet.addModule(MOTOR_WORKLET).then(
      function () {
        self.worklet = true;
      },
      function () {
        self.worklet = false;
      },
    );
    return;
  }

  if (this.worklet !== true) return;

  var dt =
      this.motorWall === null
        ? 0
        : Math.min(0.5, (wall - this.motorWall) / 1000),
    //heard a zoom step further off than the rest (the owner, 2026-12-09)
    dm = further(d),
    near = close(dm);

  this.motorWall = wall;

  if (wall - this.motorsAt >= MOTORS_EVERY) {
    this.motorsAt = wall;
    this.pickMotors(wall, near);
  }

  var toViewport = this.root.camera.camera.getWorldToViewport(),
    now = ctx.currentTime;

  this.running.forEach(function (c, driver) {
    c.fade = clamp(c.fade + ((c.wanted ? 1 : -1) * dt) / MOTOR_FADE);
    if (c.fade <= 0 && !c.wanted) {
      self.motorOff(driver, c);
      return;
    }

    var p = driver.alive ? self.where(driver, toViewport) : null;

    c.box.step(speedOf(driver), dt);
    self.bend(c.voice, driver, c, wall);

    c.node.parameters.get("rpm").setTargetAtTime(c.box.rpm, now, 0.03);
    c.node.parameters.get("load").setTargetAtTime(c.box.load, now, 0.03);

    if (p !== null) {
      c.side = Math.max(-1, Math.min(1, p.x * 0.8));
      c.on = onScreenGain(p);
    } else c.on = 0;

    c.voice.set(MOTOR_LOUD[c.motor] * c.on * c.fade * near, dm, c.side);
  });
};

//how fast a driver goes, of its own cruise: 0 standing .. 1 cruising
/**
 * A car's voice bent as it comes or goes (distance.js BEND): how far it is
 * from the ear over the screen's middle, and how much of that its own
 * going since `track` last saw it - the camera's moving not counted.
 */
Soundman.prototype.bend = function (voice, driver, track, wall) {
  var v = this.view(),
    x = driver.x,
    y = driver.y,
    r = Math.hypot((x - v.x) * TILE, (y - v.y) * TILE, BEND.ear),
    was =
      track.bentAt === undefined
        ? r
        : Math.hypot(
            (track.bentX - v.x) * TILE,
            (track.bentY - v.y) * TILE,
            BEND.ear,
          ),
    dt =
      track.bentAt === undefined
        ? 0
        : Math.min(0.5, (wall - track.bentAt) / 1000);

  voice.away(r, r - was, dt);
  track.bentX = x;
  track.bentY = y;
  track.bentAt = wall;
};

function speedOf(driver) {
  if (!driver.alive || driver.parked || !(driver.v0 > 0)) return 0;

  return Math.min(1.4, driver.v / driver.v0);
}

//how loud from where on screen: quieter off the middle, gone off the edge
function onScreenGain(p) {
  return (
    (1 - 0.45 * clamp(Math.hypot(p.x, p.y))) *
    (1 - smooth((Math.abs(p.x) - 0.95) / 0.25))
  );
}

//which cars' engines are heard: the loudest on screen, so many
Soundman.prototype.pickMotors = function (wall, near) {
  var traffic = this.root.carman && this.root.carman.traffic,
    toViewport = this.root.camera.camera.getWorldToViewport(),
    heard = [],
    self = this;

  if (traffic && near > 0.01)
    traffic.drivers.forEach(function (driver) {
      if (!driver.alive || driver.parked) return;

      var motor = MOTOR_OF[self.kind(driver, wall)],
        p = motor ? self.where(driver, toViewport) : null;

      if (p === null) return;

      heard.push({
        driver: driver,
        motor: motor,
        //the nearest the middle, whatever kind: as many lorries as there are
        loud: onScreenGain(p),
      });
    });

  heard.sort(function (a, b) {
    return b.loud - a.loud;
  });
  heard.length = Math.min(heard.length, MOTORS_HEARD);

  var wanted = new Set();

  heard.forEach(function (h) {
    if (h.loud <= 0) return;
    wanted.add(h.driver);
    if (!self.running.has(h.driver)) self.motorOn(h.driver, h.motor);
  });

  this.running.forEach(function (c, driver) {
    c.wanted = wanted.has(driver);
  });
};

//a car's engine started, silent, to come in
Soundman.prototype.motorOn = function (driver, motor) {
  var ctx = this.context,
    node;

  try {
    node = new AudioWorkletNode(ctx, "motor", {
      numberOfInputs: 0,
      numberOfOutputs: 1,
      outputChannelCount: [1],
      processorOptions: { motor: motor, seed: (driver.id || 0) * 7919 + 1 },
    });
  } catch {
    this.worklet = false;
    return;
  }

  var voice = new Voice(ctx, this.buses.events, true),
    box = new Gearbox(MOTORS[motor]);

  box.at(speedOf(driver));
  node.parameters.get("rpm").value = box.rpm;
  node.parameters.get("load").value = box.load;
  node.connect(voice.input);
  voice.set(0, this.distance(), 0, true);

  var c = {
    node: node,
    voice: voice,
    box: box,
    motor: motor,
    fade: 0,
    wanted: true,
    on: 0,
    side: 0,
  };

  this.bend(voice, driver, c, performance.now());
  this.running.set(driver, c);
};

Soundman.prototype.motorOff = function (driver, c) {
  c.node.port.postMessage("stop");
  c.node.disconnect();
  c.voice.stop();
  this.running.delete(driver);
};

//every engine stopped: the sounds turned off
Soundman.prototype.motorsOff = function () {
  var self = this;

  this.running.forEach(function (c, driver) {
    self.motorOff(driver, c);
  });
  this.motorWall = null;
};

/* ------------------------------------------------------------------------ */

//plays a buffer once: {when, gain, pan, rate, offset, into} - and with
//`far`, at a place in the city: as far off as the camera is, all the while
//it plays; with `close` too, one of the cars' sounds: faded out zooming
//out; with `from`, its car: bent and panned as it goes
Soundman.prototype.play = function (buf, o) {
  var ctx = this.context,
    s = ctx.createBufferSource(),
    gain = o.gain === undefined ? 1 : o.gain,
    self = this;

  s.buffer = buf;
  if (o.rate) s.playbackRate.value = o.rate;

  if (o.far) {
    var d = this.distance(),
      placed = {
        voice: new Voice(ctx, this.buses.events, !!o.from),
        level: gain,
        side: Math.max(-1, Math.min(1, o.pan || 0)),
        close: o.close === true ? CARS_GONE : o.close || 0,
        from: o.from || null,
      };

    if (o.from) this.bend(placed.voice, o.from, placed, performance.now());
    placed.voice.set(
      placed.level * (placed.close ? close(d, placed.close) : 1),
      d,
      placed.side,
      true,
    );
    s.connect(placed.voice.input);
    this.placed.add(placed);
    s.onended = function () {
      placed.voice.stop();
      self.placed.delete(placed);
    };
    s.start(o.when || 0, o.offset || 0);
    return;
  }

  var g = ctx.createGain(),
    last = g;

  g.gain.value = gain;
  s.connect(g);

  if (o.pan && ctx.createStereoPanner) {
    var pan = ctx.createStereoPanner();

    pan.pan.value = Math.max(-1, Math.min(1, o.pan));
    g.connect(pan);
    last = pan;
  }

  last.connect(o.into || this.buses.events);
  s.onended = function () {
    last.disconnect();
  };
  s.start(o.when || 0, o.offset || 0);
};

function SoundScript(man) {
  engine.Component.call(this);
  this.man = man;
}

SoundScript.prototype = Object.create(engine.Component.prototype);
SoundScript.prototype.profileName = "sound";

SoundScript.prototype.tick = function () {
  this.man.frame();
};
