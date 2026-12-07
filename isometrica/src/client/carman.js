import engine from "engine";
import Lighting from "./lighting";
import Core from "../core/main";
import Config from "./config";
import View from "./view";
import Traffic from "./traffic";
import Road from "./road";
import RenderLayer from "./renderlayer";
import Pathfinder from "./pathfinding/pathfinder";
import Smoke from "./smoke";
import VTime from "../core/vtime";
import CoreConfig from "../core/config";
import BuildingClassCode from "../data/classcode";
import BuildingData from "../data/buildings";
import BuildingState from "../core/buildingstate";
import GLView from "./glview";
import CoreRoads from "./coreroads";
import { NEAR, VIEW, COARSE as COARSE_LEVEL } from "shared/interest";
import { COARSE, DORMANT, FULL, Scheduler } from "shared/schedule";
import { Store } from "shared/typed";
import { Reader, Writer } from "shared/replica";
import { Records } from "shared/records";
import {
  SIZE as SAVED,
  cornerX as savedX,
  cornerY as savedY,
  readRow,
  regionOf as savedRegionOf,
  rowOf,
} from "../core/persistence/regions";
import { GridIndex } from "shared/spatial";

var Terrain = Core.Terrain;

//Cars driving about the roads, for the look of it - they carry nothing and
//nobody waits for them.
//
//There is one for every four road tiles of the city's in the chunks drawn
//through the day - the roads that join its buildings, not the ones leading
//nowhere - and more in the rush hours: one for every two and a half at eight
//in the morning and at five in the evening. A gravel lane counts for a
//quarter of a road, a village's being quiet, and is as much less likely to
//be one set out from (GRAVEL_SHARE). No city, no traffic. Each is out for
//a reason (PURPOSES): it sets out from a place of some kind - a house, a
//shop, any building - and goes to another in the city it can reach, and on
//from there to the next once it gets there - never turning back in the
//middle of a street to get there, only at a junction or the end of a road
//(Traffic.route). Whenever the roads under one go it finds another way, or
//is put on some other road. Once the rush is over, the light cars more than
//the hour wants are done when they get where they are going.
//
//Each is a record kept by its region, stepped by the traffic system on the
//roads the core knows, seen or not - fully near the camera, coarsely further
//out, not at all beyond - and its game object is only its view, there while
//it is in view (CarAgent, Carman track; skill traffic, agents.md).
//
//How they drive is client/traffic's: each keeps to the right hand side of the
//road, in its lane, and keeps its distance from what is in front of it; they
//take turns at the junctions, queue - and jam - and go round a bus at its
//stop one at a time.
//
//Each one is some body type - a sedan, a van, a bus... - in some colour, with
//a picture for each of the eight ways it can drive - along x and y and half
//way between, which is how it goes round a corner - all painted by
//shared/gen/vehicles as they are first drawn (see client/generator). Bigger
//ones drive slower.
//
//Where one goes depends on what it is. A light car drives by the clock: to
//work in the morning, home in the evening, wherever in the afternoon. Between
//midnight and six it is on its way off the roads: it finishes the trip it is
//on, and is taken off when it gets there rather than setting out again. One
//still driving at six carries on and heads to work like the rest.
//
//The buses run from one bus stop to the next (client/road, a road with a
//stop on it), a round of a few of them near each other, standing at each for
//a few seconds in its lane - what comes up behind it waits, or goes round it
//where the other lane is clear.
//There are as many buses out as one for every two stops loaded, and none
//where there are fewer than two. They stop for the night too: one that is at
//a stop between midnight and six is done, and goes back out in the morning.
//
//A few light cars do go out in the small hours, from anywhere to anywhere, and
//at that time of night they are in a hurry. Those are out for the night: they
//keep driving until it is over, rather than stopping at the first place they
//get to the way the evening's traffic does.
//Vans and lorries are about their own business and go wherever, at any hour.
//Only the choice of a new destination goes by any of this - one already on
//its way keeps its route.
//
//Every so many tiles one breaks down: it pulls over to the kerb, out of the
//traffic's way, and stands there with thick black smoke pouring out of its
//engine - quicker and far more of it than out of a chimney - for a few
//hours of the game's time, then pulls back out once the lane behind it is
//clear and goes on. It gives some warning:
//for the last few tiles before it goes it crawls along, its engine already
//smoking - thinner, three puffs a second - and it only gives out on a street,
//clear of the junctions, where it can pull over: until it gets to one it
//crawls on. Every one can puff a little smoke out of its tailpipe as it
//drives too - two puffs a second, thinner than a chimney - but that is
//switched off (EXHAUST).
//
//Positions here are in tiles: the middle of tile (x, y) is at (x, y), which is
//where the game puts the tile in the world too, and its edges are half a tile
//off it.

var CARS_PER_ROAD = 1 / 4,
  //and at the height of the rush hours
  RUSH_PER_ROAD = 0.4,
  //how much of a road a tile of gravel counts for, in how many cars there
  //are and where they set out from
  GRAVEL_SHARE = 0.25,
  //tiles picked to find one to set out from, gravel turned down but for its
  //share, before the last one picked will do
  PICK_TRIES = 8,
  //how long one waits in a queue that does not move before it gives up on
  //it, ms
  STUCK_FOR = 60000,
  //how long one stands first at a junction it cannot get out of the way it
  //goes before it looks for another way, ms - and how often it looks again
  DETOUR_AFTER = 4000,
  DETOUR_EVERY = 1500,
  //how often a car looks over the next so many tiles of its way, for a road
  //gone or made one way against it, ms
  WAY_CHECK = 1000,
  WAY_LOOK = 6,
  //lost: how much slower it goes, how many tiles at a time it wanders,
  //how far it looks for a road off the edge of one gone, and how long it is
  //given before it is given up on, ms
  LOST_SPEED = 0.5,
  WANDER_TILES = 6,
  ROAD_NEAR = 8,
  LOST_FOR = 90000,
  //how long a bus stands at a stop, ms
  BUS_DWELL = 6000,
  //how many stops it calls at on its round
  BUS_ROUND = 4,
  //tiles a second
  SPEED = 1.4,
  //how far a destination can be, in road tiles looked at to find it
  REACH = 400,
  //how often the number of cars is set right, ms
  RECONCILE_INTERVAL = 500,
  //cars put on the roads at a time, so a city just loaded fills up gradually
  SPAWN_BATCH = 8,
  //light cars out in the small hours, as a share of a full day's traffic
  NIGHT_LIGHT_SHARE = 0.05,
  //how much faster than the rest of the day those few drive
  SPEEDING = 2,
  //destinations of the hour to try before falling back on any road at all
  DESTINATION_TRIES = 3,
  //how long the roads outside the shops and houses are taken as found, ms
  DESTINATIONS_TTL = 2000,
  //how far a car drives between breakdowns, in tiles
  BREAKDOWN_EVERY = 2000,
  //how many tiles before that it starts to give out: it slows down and its
  //engine smokes
  FAILING_FOR = 20,
  //what share of its speed it still makes then
  FAILING_SPEED = 0.5,
  //and how often a puff comes out of the engine, ms
  FAILING_SMOKE_EVERY = 300,
  //how long one stands broken down, in minutes of the game's time - give or
  //take
  BREAKDOWN_MINUTES = 60,
  //whether smoke comes out of the tailpipe as it drives
  EXHAUST = false,
  //how often a puff of it does, ms
  EXHAUST_EVERY = 500,
  //and out of the engine while it stands broken down - thick and black, far
  //more often than out of a chimney
  BREAKDOWN_SMOKE_EVERY = 180,
  //how long a police car's lamp stays blue before it turns red, ms
  LAMP_EVERY = 240,
  //a car done for the day: how long it stands at the kerb before it is gone,
  //and how long it takes to go - dissolving a pixel at a time, ms; and how
  //far on past where it was going it drives at most for a straight bit of
  //street to pull in at, tiles
  LEAVE_STAND = 1500,
  LEAVE_FADE = 1200,
  LEAVE_ON = 6,
  //a police car or a fire engine called out (client/police): how much
  //faster than on its rounds it goes; how far off a police car on its
  //rounds is sent, at most, tiles - or else where a new one is put on the
  //roads, at the least and the most; and how far round a building the road
  //it pulls in at is looked for
  CALL_SPEED = 1.8,
  CALL_NEAR = 30,
  CALL_FROM = [10, 26],
  SCENE_NEAR = 3,
  //the coarse tier, out beyond the near ring: how often a region's cars are
  //stepped, ms, the longest step they take at once, and the most a frame
  //they may take, ms (shared/schedule Scheduler)
  COARSE_EVERY = 250,
  COARSE_STEP = 100,
  COARSE_BUDGET = 1;

//game time that goes by in a millisecond of the real thing - as long as a
//tick of the clock is in the game played (core/vtime)
function gameSpeed() {
  return VTime.millisecondsPerTick / CoreConfig.tickDelay;
}

var MINUTE = 60000;

//what a car drives to, and sets out from: a road outside a building with
//work in it, a house, a house or a shop (where a van calls), any of the
//city's buildings - or anywhere on the city's roads (Carman#cityRoads)
var WORK = "work",
  HOME = "home",
  CALL = "call",
  PLACE = "place",
  CITY = "city";

//how a body type picks where to go: by the time of day, at random, or back
//and forth between the two stops it was given
var COMMUTER = 0,
  ERRAND = 1,
  SHUTTLE = 2;

//the body types sent out on a call (client/police): the police on their
//rounds, the fire engines from their stations; and the building a fire
//engine comes from (shared/gen/civic firehouse)
var POLICE = "police",
  FIRE_ENGINE = "firetruck",
  FIRE_STATION = "firehouse";

//everything not named here is a light car, and drives by the clock
var TRAFFIC = {
  van: ERRAND,
  truck: ERRAND,
  lorry: ERRAND,
  //a cab, a police car and a fire engine go where they are called, at any
  //hour
  taxi: ERRAND,
  police: ERRAND,
  firetruck: ERRAND,
  bus: SHUTTLE,
};

function wanted(kind, data) {
  var c = data.classCode;

  switch (kind) {
    case HOME:
      return c === BuildingClassCode.house;
    case CALL:
      return c === BuildingClassCode.house || c === BuildingClassCode.commerce;
    case PLACE:
      return (
        c === BuildingClassCode.house ||
        c === BuildingClassCode.commerce ||
        c === BuildingClassCode.industry ||
        c === BuildingClassCode.municipal
      );
    default:
      //anywhere anybody works: the shops, the industry, the town hall
      return data.jobs > 0;
  }
}

/*
 * Every car is out for a reason: it sets out from somewhere and goes
 * somewhere - only ever into the city, onto the roads that join its buildings
 * (core/city/cityroads inNetwork), never down a road that leads nowhere.
 * Where there is no city there is no traffic: nowhere to go, nowhere to come
 * from.
 *
 * - a light car by the clock: from a house to work in the morning, from work
 *   home in the evening; the rest of the day from one of the city's buildings
 *   to another - and the few out in the small hours tearing about the city's
 *   streets;
 * - a van from a house or a shop to another, calling;
 * - a cab from any building to any other, at any hour, with its fares;
 * - a truck or a lorry from wherever it comes from - any road - to anywhere
 *   in the city: it is passing through, with something to drop off;
 * - a police car about the city's streets, on its rounds;
 * - a bus round its stops.
 */
var PURPOSES = {
  van: [CALL, CALL],
  taxi: [PLACE, PLACE],
  truck: [null, CITY],
  lorry: [null, CITY],
  police: [CITY, CITY],
};

//from this hour to that one, light cars set out from buildings of one kind
//and drive to buildings of the other
var HOURS = [
  { from: 6, to: 12, origin: HOME, kind: WORK },
  { from: 18, to: 24, origin: WORK, kind: HOME },
];

//until this hour a light car that arrives somewhere stays there
var LIGHTS_OUT_UNTIL = 6;

var position = new Float32Array(3);

var DIRECTIONS = Traffic.DIRECTIONS;

/**
 * How much of a road a road tile counts for: a tile of gravel its share,
 * anything else all of one.
 */
function shareOf(roadman, tile) {
  var road = roadman.getRoad(tile),
    look = road !== null && road.data ? road.data.look : null;

  return look && look.material === "gravel" ? GRAVEL_SHARE : 1;
}

/**
 * How many roads the city's road tiles in the chunks drawn count for,
 * gravel at its share - the traffic there is goes by them.
 */
function roadCount(man) {
  var roadman = man.roads,
    tiles = man.cityRoads(),
    n = 0;

  for (var i = 0; i < tiles.length; i++) n += shareOf(roadman, tiles[i]);

  return n;
}

/**
 * One of the road tiles to set out from, a tile of gravel only so often as
 * its share has it - or -1 when there are none.
 */
function pickStart(roadman, tiles) {
  var tile = -1;

  for (var i = 0; i < PICK_TRIES && tiles.length > 0; i++) {
    tile = tiles[(Math.random() * tiles.length) | 0];

    if (Math.random() < shareOf(roadman, tile)) break;
  }

  return tile;
}

function distance(a, b) {
  return Pathfinder.manhattan(
    Terrain.extractX(a),
    Terrain.extractY(a),
    Terrain.extractX(b),
    Terrain.extractY(b),
  );
}

/**
 * Some road tile of the city's other than this one that can be driven to
 * from it, or -1. Picked among the ones nearest to it, so a car on a big
 * network stays about the same part of town.
 *
 * @param city {Set<number>} the city's roads in the chunks drawn
 *        (Carman#cityRoads)
 */
function pickDestination(root, start, city) {
  var seen = new Set([start]),
    queue = [start],
    next = [],
    closed = closedOf(root),
    tile,
    i;

  for (var head = 0; head < queue.length && queue.length < REACH; head++) {
    next.length = 0;
    Traffic.neighbours(roadsOf(root), queue[head], next);
    if (closed !== null) open(next, closed, -1);

    for (i = 0; i < next.length; i++) {
      tile = next[i];

      if (!seen.has(tile)) {
        seen.add(tile);
        queue.push(tile);
      }
    }
  }

  var ends = queue.filter(function (t) {
    return t !== start && city.has(t);
  });

  return ends.length === 0 ? -1 : ends[(Math.random() * ends.length) | 0];
}

//whether the road goes straight through tile: two roads joined to it,
//across from each other - somewhere to pull in at the kerb
function straightTile(roadman, tile) {
  var ways = DIRECTIONS.filter(function (d) {
    return (
      Traffic.canDrive(roadman, tile, d) ||
      Traffic.canDrive(roadman, tile + d[2], [-d[0], -d[1], -d[2]])
    );
  });

  return (
    ways.length === 2 &&
    ways[0][0] === -ways[1][0] &&
    ways[0][1] === -ways[1][1]
  );
}

/**
 * The tiles on from tile, come into it going din, to the first one the road
 * goes straight through - none if tile is one - going straight on where it
 * can; or null when there is none within LEAVE_ON tiles.
 */
function straightOn(roadman, tile, din) {
  var out = [],
    next = [];

  for (var n = 0; n <= LEAVE_ON; n++) {
    if (straightTile(roadman, tile)) return out;

    next.length = 0;
    Traffic.neighbours(roadman, tile, next);

    var pick = null;

    for (var i = 0; i < next.length; i++) {
      var d = Traffic.direction(tile, next[i]);

      if (d[0] === -din[0] && d[1] === -din[1]) continue;
      if (pick === null || (d[0] === din[0] && d[1] === din[1])) pick = next[i];
    }

    if (pick === null) return null;

    din = Traffic.direction(tile, pick);
    tile = pick;
    out.push(tile);
  }

  return null;
}

//the roads the traffic drives on: the core's (client/coreroads), or the
//loaded ones before there is any traffic
function roadsOf(root) {
  return root.carman && root.carman.roads ? root.carman.roads : root.roadman;
}

/**
 * The way from one road tile to another, or an empty array when there is
 * none - never turning back in the middle of a street (Traffic.route).
 *
 * @param [from] {number[]} the way it is going on start
 */
function routeTo(root, start, end, from, through) {
  var roads = roadsOf(root),
    closed = through ? null : closedOf(root);

  return Traffic.route(start, from || null, end, function (tile, out) {
    Traffic.neighbours(roads, tile, out);
    if (closed !== null) open(out, closed, end);

    return out;
  });
}

/**
 * The way there of a car on a call: round the roads shut (Carman closed)
 * where it can be, else through them (letThrough).
 */
function callRoute(root, start, end, from) {
  var route = routeTo(root, start, end, from);

  return route.length > 1 ? route : routeTo(root, start, end, from, true);
}

//the roads shut by the police at a call (CarAgent block), or null for none
function closedOf(root) {
  var closed = root.carman ? root.carman.closed : null;

  return closed && closed.size > 0 ? closed : null;
}

//tiles without the ones shut - but where it is going
function open(tiles, closed, end) {
  var n = 0;

  for (var i = 0; i < tiles.length; i++)
    if (tiles[i] === end || !closed.has(tiles[i])) tiles[n++] = tiles[i];
  tiles.length = n;

  return tiles;
}

/**
 * Whether light cars take to the roads at this hour - between midnight and six
 * in the morning they do not.
 */
function lightAllowed(root) {
  return root.core.time.hour >= LIGHTS_OUT_UNTIL;
}

/**
 * What light cars are driving to at this time of day, or null when it is one
 * of the hours they just drive about.
 */
function hoursNow(root) {
  var hour = root.core.time.hour,
    i;

  for (i = 0; i < HOURS.length; i++) {
    if (hour >= HOURS[i].from && hour < HOURS[i].to) return HOURS[i];
  }

  return null;
}

function wantedKind(root) {
  var hours = hoursNow(root);

  return hours === null ? null : hours.kind;
}

/**
 * Road tiles from start to some other one it is connected to, both included,
 * or an empty array when there is nowhere to go. A road by a building of that
 * kind is tried first, if one is asked for; when there is no getting to one,
 * or none is wanted, it is any road within reach.
 *
 * @param [from] {number[]} the way it is going on start
 */
function findRoute(man, start, kind, from) {
  var root = man.root,
    tiles,
    end,
    found,
    i;

  if (kind !== null && kind !== CITY) {
    tiles = man.getDestinations(kind);

    for (i = 0; i < DESTINATION_TRIES && tiles.length > 0; i++) {
      end = tiles[(Math.random() * tiles.length) | 0];

      if (end !== start) {
        found = routeTo(root, start, end, from);

        if (found.length > 1) return found;
      }
    }
  }

  end = pickDestination(root, start, man.citySet());

  return end === -1 ? [] : routeTo(root, start, end, from);
}

/**
 * The height of the ground at a point, in tiles, the way the terrain is drawn:
 * straight between the heights of the tile's corners - or of a road's own
 * surface there (client/road).
 */
function groundHeight(root, x, y) {
  var terrain = root.core.terrain,
    //the corners of tile (x, y) are half a tile off its middle
    gx = x + 0.5,
    gy = y + 0.5,
    x0 = Math.floor(gx),
    y0 = Math.floor(gy),
    fx = gx - x0,
    fy = gy - y0,
    tile = Terrain.convertToIndex(x0, y0),
    //on a road, its own surface - on its concrete, if it is on any; and only
    //off one, which a car hardly ever is, the ground's: every corner of it
    //worked out afresh, from the noise the land is made of
    road = root.roadman.anyRoad(tile),
    surface,
    a,
    b,
    c,
    d;

  if (road !== null) {
    surface = road.surface();
    a = surface[0];
    b = surface[1];
    c = surface[2];
    d = surface[3];
  } else {
    a = terrain.getGridPointHeight(x0, y0);
    b = terrain.getGridPointHeight(x0 + 1, y0);
    c = terrain.getGridPointHeight(x0, y0 + 1);
    d = terrain.getGridPointHeight(x0 + 1, y0 + 1);
  }

  return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy;
}

/**
 * A car of the traffic: its driver and what it is out for - a record kept by
 * its region, stepped by the traffic system (stepRegion), not by a game
 * object; its game object (Car) is only its view, there while its region is
 * in view. Skill traffic, agents.md.
 */
function CarAgent(man) {
  this.man = man;
  this.driver = null;
  //its view while its region is in view (Carman show), or null
  this.view = null;
  //its row in the traffic's store (Carman admit), -1 till it is on the roads
  this.slot = -1;
  //asleep: its region beyond the coarse ring, its driver out of the traffic
  this.asleep = false;
  //its headlights go on at a time of its own (client/lighting lampsOn) -
  //undefined while it stands with them off; and how it is drawn going
  this.lamps = Math.random();
  this.opacity = 1;
  this.dither = false;
}

//on its way off the roads for the day, and how much longer it is there for
//once it is parked, ms (leave)
CarAgent.prototype.leaving = false;
CarAgent.prototype.fading = 0;

CarAgent.prototype.man = null;
//how it drives the roads, among everything else on them (client/traffic)
CarAgent.prototype.driver = null;
//what it drives at when it is not in a hurry
CarAgent.prototype.baseSpeed = SPEED;
//its pictures, one for each way it drives: {"x+": sprite, ...}
CarAgent.prototype.looks = null;
CarAgent.prototype.heading = null;
//whether its picture is the one from straight above
CarAgent.prototype.fromAbove = false;
//which way it is about to turn: -1 left, 1 right, 0 neither (client/traffic
//Driver signal)
CarAgent.prototype.signal = 0;
//lost - its way gone, wandering about with its hazard lights going - since
//how long, ms; off the road altogether, on its way back to one; and how
//long since its way was last looked over, ms
CarAgent.prototype.lost = false;
CarAgent.prototype.lostFor = 0;
CarAgent.prototype.offRoad = false;
CarAgent.prototype.sinceCheck = 0;
//since it last saw whether it is better off in the other lane, ms
CarAgent.prototype.sinceLane = 0;
//whether it is on the brakes (client/traffic Driver braking)
CarAgent.prototype.braking = false;
CarAgent.prototype.traffic = COMMUTER;
//out for a drive in the small hours rather than on its way home for the night
CarAgent.prototype.nightRider = false;
CarAgent.prototype.type = null;
CarAgent.prototype.color = null;
//a bus's stops, in the order it calls at them, and which it is going to
CarAgent.prototype.stops = null;
CarAgent.prototype.stop = 0;
//how long it has stood at the stop it is at, ms
CarAgent.prototype.dwelt = 0;
//how long it has waited in traffic without moving, ms
CarAgent.prototype.waited = 0;
//since it last looked for another way out of a jam, ms
CarAgent.prototype.sinceDetour = 0;
//real time left before it drives on again when it has broken down, ms; none
//when it is running
CarAgent.prototype.stalled = 0;
//how far it has driven since it last broke down, in tiles
CarAgent.prototype.driven = 0;
//since the last puff of smoke out of it, ms
CarAgent.prototype.sinceSmoke = 0;
//which flash of its lamp is showing, and how long it has been, ms
CarAgent.prototype.lamp = 0;
CarAgent.prototype.sinceLamp = 0;
//a police car's or a fire engine's call (client/police: its post at a
//scene, {road}), and whether it is there, standing by; and the road
//outside the fire station a fire engine came from, to go back to (-1:
//none)
CarAgent.prototype.call = null;
CarAgent.prototype.onScene = false;
CarAgent.prototype.station = -1;
//the road a police car at a call has shut, standing across it (block); -1
CarAgent.prototype.blocking = -1;

/**
 * The Driver for it, made as it is first put on the roads, and the same one
 * whenever it is put somewhere else - it takes its place among the traffic
 * once and for all.
 */
CarAgent.prototype.driverFor = function () {
  var self = this,
    type = this.type,
    traffic = this.man.traffic;

  if (this.driver === null)
    this.driver = traffic.add(
      new Traffic.Driver(traffic, type.length, type.width, {
        nearEnd: function () {
          self.extend();
        },
        end: function () {
          self.arrive();
        },
      }),
    );

  this.driver.length = type.length;
  this.driver.width = type.width;

  return this.driver;
};

/**
 * Puts the car on the roads, off on a route. A light car starts where the
 * people in it would be at this hour - outside a house in the morning, outside
 * work in the evening; a bus at one of its stops; anything else on a road
 * picked at random. Never on top of something already there.
 *
 * @returns {boolean} false when there was no road to put it on
 */
CarAgent.prototype.spawn = function (traffic) {
  var man = this.man,
    root = man.root,
    origin,
    tile,
    route,
    wps,
    driver,
    attempt;

  //it is put on the new road running, some way off its next breakdown - not
  //the same way off as everything put out with it, or they would all go at once
  this.stalled = 0;
  this.driven = Math.random() * (BREAKDOWN_EVERY - FAILING_FOR);
  //and does not puff in step with everything put out with it
  this.sinceSmoke = Math.random() * EXHAUST_EVERY;
  this.dress(traffic);

  //all there again, if it was going - and on no call: one taken off the
  //roads on its way is let go of (client/police sends another)
  this.leaving = false;
  this.fading = 0;
  this.unblock();
  this.call = null;
  this.onScene = false;
  this.station = -1;
  this.opacity = 1;
  this.dither = false;
  if (this.lamps === undefined) this.lamps = Math.random();

  driver = this.driverFor();
  driver.passable = driver.letThrough = false;
  driver.stopAtEnd = driver.pullIn = false;

  if (this.traffic === SHUTTLE) return this.startRound();

  origin = this.purpose()[0];

  for (attempt = 0; attempt < 4; attempt++) {
    tile = origin === null ? -1 : man.pickRoadBy(origin);

    //from anywhere at all - a lorry come from afar - or, nowhere of that
    //kind to start from, anywhere in the city
    if (tile === -1)
      tile = pickStart(
        man.roads,
        origin === null ? root.roadman.getRoadTiles() : man.cityRoads(),
      );

    if (tile === -1) return false;

    route = this.nextRoute(tile);

    if (route.length < 2) continue;

    wps = Traffic.routeWaypoints(route, null);

    if (!man.traffic.roomAt(wps[0].x, wps[0].y, driver.length)) continue;

    driver.setPath(wps);
    driver.v = driver.v0 * 0.5;
    man.traffic.enter(driver);

    return true;
  }

  return false;
};

/**
 * A bus going out: a round of the stops near one of them, which it starts
 * from, standing at it in its lane.
 */
CarAgent.prototype.startRound = function () {
  var man = this.man,
    stops = man.busStops(),
    driver = this.driver,
    first,
    d;

  if (stops.length < 2) return false;

  first = stops[(Math.random() * stops.length) | 0];
  d = man.kerbSide(first);

  if (d === null) return false;

  this.stops = man.round(first, stops);
  this.stop = 1 % this.stops.length;
  this.dwelt = Math.random() * BUS_DWELL;

  var r = Traffic.rightOf(d);

  if (
    !man.traffic.roomAt(
      Terrain.extractX(first) + r[0] * Traffic.LANE,
      Terrain.extractY(first) + r[1] * Traffic.LANE,
      driver.length,
    )
  )
    return false;

  driver.parkAt(first, d, true);
  driver.passable = true;
  man.traffic.enter(driver);

  return true;
};

/**
 * Whether it is to be taken off the roads when it gets where it is going. In
 * the small hours the buses stop running and the evening's light cars are done
 * for the day; the few out driving about through the night are not.
 */
CarAgent.prototype.retires = function () {
  if (lightAllowed(this.man.root)) return false;

  return (
    this.traffic === SHUTTLE || (this.traffic === COMMUTER && !this.nightRider)
  );
};

/**
 * Whether, a light car, it is one more than the hour wants: it goes no
 * further than where it is going.
 */
CarAgent.prototype.done = function () {
  return this.traffic === COMMUTER && this.man.surplus() > 0;
};

/**
 * Whether a light car is where the hour has it go: outside work in the
 * morning, a house in the evening.
 */
CarAgent.prototype.home = function (tile) {
  var kind = wantedKind(this.man.root);

  return (
    this.traffic === COMMUTER &&
    kind !== null &&
    this.man.getDestinations(kind).indexOf(tile) !== -1
  );
};

/**
 * Pulls in at the end of its way, done for the day (pullInAtEnd), to be
 * gone from there (leave).
 */
CarAgent.prototype.parkToLeave = function () {
  if (this.pullInAtEnd()) this.leaving = true;
};

/**
 * Its last stretch planned again to pull in at the kerb at the end of it -
 * on a straight bit of street, a little further on if it ends in a junction
 * or round a bend, where what turns would cut through it. Where there is no
 * such bit near, it is left as it is, to stop in its lane at the end.
 *
 * @param [inLane] {boolean} to stop there in its lane, not at the kerb
 * @returns {boolean} whether it was
 */
CarAgent.prototype.pullInAtEnd = function (inLane) {
  var driver = this.driver,
    roadman = this.man.roads,
    wps = driver.wps,
    here = driver.here(),
    k = driver.target,
    tiles = [],
    i;

  //past the tile it is on and the junctions it has been let into
  while (
    k < wps.length &&
    (wps[k].tile === here || driver.grants.indexOf(wps[k].tile) !== -1)
  )
    k++;

  if (k >= wps.length || wps[k].din === null || driver.passBack !== -1)
    return false;

  for (i = k; i < wps.length; i++)
    if (tiles[tiles.length - 1] !== wps[i].tile) tiles.push(wps[i].tile);

  var on = straightOn(
    roadman,
    tiles[tiles.length - 1],
    wps[wps.length - 1].din,
  );

  if (on === null) return false;

  driver.divert(
    k,
    Traffic.routeWaypoints(tiles.concat(on), wps[k].din, !inLane, true, 1),
  );
  driver.stopAtEnd = true;
  driver.pullIn = !inLane;

  return true;
};

/**
 * At the end of its last way, parked - or standing in its lane, where it
 * could not pull in: its lamps off, and in a moment gone (fade).
 */
CarAgent.prototype.leave = function () {
  this.leaving = true;
  //standing in its lane, it does not stand about in the way
  this.fading = (this.driver.parked ? LEAVE_STAND : 0) + LEAVE_FADE;
  this.signal = 0;
  this.braking = false;
  //its lights off, as a parked car's are
  this.lamps = undefined;
  this.dither = true;
};

//standing a moment, then dissolving a pixel at a time; and gone
CarAgent.prototype.fade = function (dt) {
  this.fading -= dt;
  this.opacity = Math.max(0, Math.min(1, this.fading / LEAVE_FADE));

  if (this.fading <= 0) this.man.remove(this);
};

/**
 * Got there. A light car that arrives between midnight and six is off the
 * roads for the night; a bus stands at its stop; anything else sets off again
 * from where it stands - one that was still driving at six among them, which
 * now has the morning's run to work ahead of it like any other.
 */
CarAgent.prototype.arrive = function () {
  var driver = this.driver,
    last = driver.last(),
    route;

  //on a call, and there: pulled in, standing by (attend) - anywhere else,
  //on its way there again (nextRoute)
  if (
    this.call !== null &&
    !this.leaving &&
    (driver.stopAtEnd || last.tile === this.call.road)
  ) {
    this.attend();
    return;
  }

  //done for the night - or, the rush over, done for the day where it got to;
  //or at work, or home, where it was going: parked there, and gone a moment
  //later - somebody else sets out in its place. A fire engine on no call is
  //never out but to go back
  if (
    this.leaving ||
    this.retires() ||
    this.done() ||
    this.home(last.tile) ||
    (this.type.onCall && this.call === null)
  ) {
    this.leave();
    return;
  }

  //at the stop, standing in its lane: it waits there for its time (tick),
  //and what comes up behind it goes round it if it can
  if (this.traffic === SHUTTLE) {
    driver.passable = true;
    this.dwelt = 0;
    this.stop = (this.stop + 1) % this.stops.length;
    return;
  }

  route = this.nextRoute(last.tile, last.din);

  //nowhere to go from here: about the roads there are, lost
  if (route.length < 2) {
    this.wander();
    return;
  }

  //found its way again
  this.lost = this.offRoad = false;

  //it stands still at the end of the old route, so that is where the new one
  //starts from - no jump onto its first point
  driver.setPath(
    [
      { tile: last.tile, x: driver.x, y: driver.y, din: last.din, dout: null },
    ].concat(Traffic.routeWaypoints(route, last.din, false, true, last.lo)),
  );
};

/* --- Called out --------------------------------------------------------- */

/**
 * A police car on its rounds sent on a call (client/police): from the
 * first tile on its way it can still turn off at - past the one it is on
 * and the junctions it has been let into - straight there, in a hurry, its
 * siren going. Whether it could be.
 */
CarAgent.prototype.answer = function (call) {
  var driver = this.driver,
    wps = driver.wps,
    here = driver.here(),
    k = driver.target,
    route;

  if (driver.parked || driver.passBack !== -1 || this.lost || this.offRoad)
    return false;

  while (
    k < wps.length &&
    (wps[k].tile === here || driver.grants.indexOf(wps[k].tile) !== -1)
  )
    k++;

  if (k >= wps.length || wps[k].din === null) return false;

  route = callRoute(this.man.root, wps[k].tile, call.road, wps[k].din);

  if (route.length < 2) return false;

  driver.divert(
    k,
    Traffic.routeWaypoints(route, wps[k].din, false, true, wps[k].li || 1),
  );
  driver.stopAtEnd = driver.pullIn = false;
  driver.letThrough = true;
  this.call = call;
  this.onScene = false;
  //in good order: nothing gives out on the way
  this.driven = 0;

  return true;
};

/**
 * A police car or a fire engine put on the roads for a call, none on its
 * rounds near enough: a police car on a road of the city's some streets off
 * (CALL_FROM); a fire engine where from has it set out (Carman
 * stationStart: outside its station, or where its way from there comes in).
 * Off there at once. Whether it could be.
 *
 * @param name {string} the body type: POLICE or FIRE_ENGINE
 * @param [from] {{station, start}} a fire engine's
 */
CarAgent.prototype.callOut = function (call, name, from) {
  var man = this.man,
    type = man.typeNamed(name),
    near = [],
    driver,
    i;

  if (type === null || (name === FIRE_ENGINE && !from)) return false;

  this.stalled = this.driven = 0;
  this.sinceSmoke = Math.random() * EXHAUST_EVERY;
  this.dress(ERRAND, type);
  driver = this.driverFor();
  driver.passable = false;
  driver.stopAtEnd = driver.pullIn = false;
  driver.letThrough = true;
  this.call = call;
  this.onScene = false;

  if (from) near.push(from.start);
  else {
    var tiles = man.cityRoads();

    for (i = 0; i < tiles.length; i++) {
      var d = distance(tiles[i], call.road);

      if (d >= CALL_FROM[0] && d <= CALL_FROM[1]) near.push(tiles[i]);
    }

    //a town too small for that: anywhere in it, but where it is going
    if (near.length === 0)
      near = tiles.filter(function (t) {
        return t !== call.road;
      });
  }

  for (i = 0; i < 4 && near.length > 0; i++) {
    var tile = near[(Math.random() * near.length) | 0],
      route = callRoute(man.root, tile, call.road);

    if (route.length < 2) continue;

    var wps = Traffic.routeWaypoints(route, null);

    if (!man.traffic.roomAt(wps[0].x, wps[0].y, driver.length)) continue;

    this.station = from ? from.station : -1;
    driver.setPath(wps);
    driver.v0 = this.baseSpeed * CALL_SPEED;
    driver.v = driver.v0 * 0.5;
    man.traffic.enter(driver);

    return true;
  }

  return false;
};

/**
 * There, on its call, till it is over (standDown), its lamp going: a fire
 * engine pulled in at the kerb - or, where it could not, standing in its
 * lane for the traffic to go round, as a bus at its stop - its siren off;
 * a police car across the road, its siren going, the road shut (block).
 */
CarAgent.prototype.attend = function () {
  this.onScene = true;
  this.signal = 0;
  this.braking = false;
  if (this.type.name === POLICE) this.block();
  else if (!this.driver.parked) this.driver.passable = true;
};

/**
 * A police car at a call: turned across the road where it stands, its
 * middle on the middle of it, in the way of both lanes - and the road shut
 * there (Carman closed): the traffic's ways go round it (routeTo), and
 * what comes up to it turns off, or back (wayOpen, wander); only what is
 * on a call goes through (letThrough).
 */
CarAgent.prototype.block = function () {
  var driver = this.driver,
    tile = driver.here(),
    d = headingOf(driver);

  if (driver.parked) return;

  driver.passable = false;
  driver.blocks = true;
  if (d[0] !== 0) driver.y = Terrain.extractY(tile);
  else driver.x = Terrain.extractX(tile);
  driver.hx = -d[1];
  driver.hy = d[0];
  this.blocking = tile;
  this.man.closed.add(tile);
};

/**
 * The road it shut open again.
 */
CarAgent.prototype.unblock = function () {
  if (this.blocking === -1) return;

  this.man.closed.delete(this.blocking);
  this.blocking = -1;
  if (this.driver !== null) this.driver.blocks = false;
};

/**
 * The call over: there, it is gone from where it stands (leave) - a fire
 * engine from a station back there first (goBack); on its way still, it is
 * gone where its way ends.
 */
CarAgent.prototype.standDown = function () {
  var there = this.onScene;

  this.unblock();
  this.call = null;
  this.onScene = false;
  if (this.driver !== null) this.driver.letThrough = false;

  if (this.driver === null || this.fading > 0) return;

  if (there && this.goBack()) return;
  if (there) this.leave();
  else this.leaving = true;
};

/**
 * A fire engine done at a fire: back to its station at its own pace, no
 * siren, to pull in outside it and be gone there (extend, arrive). At the
 * kerb, it pulls out once there is room (rejoin, nextRoute); standing in
 * its lane, it is off from there at once. Whether there is a way back.
 */
CarAgent.prototype.goBack = function () {
  var driver = this.driver,
    root = this.man.root,
    last,
    route;

  if (this.station === -1) return false;

  if (driver.parked) {
    route = routeTo(root, driver.tile(), this.station, [
      Math.round(driver.hx),
      Math.round(driver.hy),
    ]);
    if (route.length < 2) return false;
    this.leaving = true;
    return true;
  }

  last = driver.last();
  route = routeTo(root, last.tile, this.station, last.din);

  if (route.length < 2) return false;

  driver.passable = false;
  driver.setPath(
    [
      { tile: last.tile, x: driver.x, y: driver.y, din: last.din, dout: null },
    ].concat(Traffic.routeWaypoints(route, last.din, false, true, last.lo)),
  );
  this.leaving = true;

  return true;
};

/**
 * Whether its siren is going: on a call, on its way there - and a police
 * car standing across the road there (block).
 */
CarAgent.prototype.siren = function () {
  if (this.call === null || this.driver === null) return false;

  return this.onScene ? this.blocking !== -1 : !this.driver.parked;
};

/* --- Lost --------------------------------------------------------------- */

/**
 * Keeps it on its way however the roads change under it - whether it can go
 * on with its tick:
 *
 * - its road gone from under it, it drives slowly off the edge of it,
 *   straight to the nearest road there is, its hazard lights going, and
 *   finds its way from there (offRoad);
 * - the way it goes gone - a road on it pulled up, or made one way against
 *   it - it finds another from where it is (reroute);
 * - and nowhere to go at all, it wanders about the roads it can get to, its
 *   hazard lights going, slowly, finding its way again whenever it can -
 *   given up on after a while (LOST_FOR).
 *
 * A car broken down at the kerb whose road goes is gone too.
 */
CarAgent.prototype.findWay = function (dt) {
  var driver = this.driver,
    roadman = this.man.roads,
    here = driver.here();

  if (this.lost) {
    this.lostFor += dt;
    if (this.lostFor > LOST_FOR) {
      this.man.remove(this);
      return false;
    }
  }

  //the roads are the core's, loaded or not: one out of sight drives on
  var ahead =
    driver.target < driver.wps.length ? driver.wps[driver.target].tile : here;

  if (roadman.getRoad(here) === null) {
    if (driver.parked || this.stalled > 0) {
      this.man.remove(this);
      return false;
    }
    if (!this.offRoad && !this.toRoad()) return false;
    return true;
  }

  if (this.offRoad) return true;

  var wps = driver.wps;

  //what it is heading for gone: another way now; and every so often, the
  //next few tiles of its way looked over - or, lost and standing with
  //nowhere to go, its way looked for again
  this.sinceCheck += dt;

  var look = this.sinceCheck > WAY_CHECK;

  if (look) this.sinceCheck = 0;

  if (
    roadman.getRoad(ahead) === null ||
    (look && (!wayOpen(this) || (this.lost && driver.target >= wps.length)))
  ) {
    this.reroute();
    return true;
  }

  //a road shut by the police ahead (CarAgent block): off another way, or
  //back the way it came
  if (look && shutAhead(this)) {
    this.reroute(true);
    return true;
  }

  //on a one-way road, into the other lane if it is better off there - but a
  //bus keeps to the right, for its stops
  this.sinceLane += dt;

  if (
    this.sinceLane > Traffic.Driver.LANE_EVERY &&
    this.traffic !== SHUTTLE &&
    !this.lost
  ) {
    this.sinceLane = 0;
    driver.switchLane();
  }

  return true;
};

//whether the next few tiles of its way are still there and can still be
//driven the way it goes - not made one way against it
function wayOpen(self) {
  var roadman = self.man.roads,
    driver = self.driver,
    wps = driver.wps,
    last = driver.here(),
    n = 0;

  for (var i = driver.target; i < wps.length && n < WAY_LOOK; i++) {
    var t = wps[i].tile;

    if (t === last) continue;
    if (roadman.getRoad(t) === null) return false;

    var dir = Traffic.DIRECTIONS.find(function (d) {
      return d[2] === t - last;
    });

    if (dir && !Traffic.canDrive(roadman, last, dir)) return false;

    last = t;
    n++;
  }

  return true;
}

//whether a road shut by the police (CarAgent block) is in the next few
//tiles of its way - but where it is going; for a car on a call, only if
//there is a way round it (callRoute: else it goes through)
function shutAhead(self) {
  var closed = closedOf(self.man.root),
    driver = self.driver,
    wps = driver.wps,
    here = driver.here(),
    end = self.call !== null ? self.call.road : -1,
    n = 0;

  if (closed === null || self.onScene) return false;

  for (var i = driver.target; i < wps.length && n < WAY_LOOK; i++) {
    var t = wps[i].tile;

    if (t === here) continue;
    if (closed.has(t) && t !== end)
      return (
        self.call === null ||
        routeTo(self.man.root, here, end, headingOf(driver)).length > 1
      );
    n++;
  }

  return false;
}

//which way it is going, along x or y
function headingOf(driver) {
  return Math.abs(driver.hx) >= Math.abs(driver.hy)
    ? [driver.hx >= 0 ? 1 : -1, 0]
    : [0, driver.hy >= 0 ? 1 : -1];
}

/**
 * Another way from where it is, the way it is going - or, there being
 * none, about the roads it can get to, lost.
 */
CarAgent.prototype.reroute = function (blocked) {
  var driver = this.driver,
    here = driver.here(),
    d = headingOf(driver),
    route = this.nextRoute(here, d);

  if (route.length < 2 || route[0] !== here) return this.wander(blocked);

  driver.redirect(
    Traffic.routeWaypoints(
      route,
      d,
      false,
      this.traffic !== SHUTTLE,
      driver.lane(),
    ),
  );
  this.lost = false;

  return true;
};

/**
 * About the roads it can get to from where it is, a few tiles at random -
 * never back the way it came where it can go on - slowly, its hazard lights
 * going (lost) - or, turned off by a road shut (blocked), at its own pace;
 * and from the end of that, its way found again if it can be.
 * Where it can go nowhere at all, it stands there, lost, till it is given up
 * on.
 */
CarAgent.prototype.wander = function (blocked) {
  var driver = this.driver,
    roadman = this.man.roads,
    closed = this.call === null ? closedOf(this.man.root) : null,
    here = driver.here(),
    d = headingOf(driver),
    route = [here],
    din = d,
    out = [];

  for (var k = 0; k < WANDER_TILES; k++) {
    var at = route[route.length - 1];

    out.length = 0;
    Traffic.neighbours(roadman, at, out);
    if (closed !== null) open(out, closed, -1);

    var on = out.filter(function (t) {
        var step = Traffic.direction(at, t);

        return !(step[0] === -din[0] && step[1] === -din[1]);
      }),
      pick = on.length > 0 ? on : out;

    if (pick.length === 0) break;

    var next = pick[(Math.random() * pick.length) | 0];

    din = Traffic.direction(at, next);
    route.push(next);
  }

  //turned back at a road shut it is not lost: it goes on at its own pace
  if (!blocked || route.length < 2) {
    if (!this.lost) this.lostFor = 0;
    this.lost = true;
  }
  this.offRoad = false;

  //nowhere at all: it stands where it is - its way at an end, nothing to
  //arrive at - till it can go somewhere or is given up on
  if (route.length < 2) {
    driver.redirect([]);
    driver.target = driver.wps.length;
    return false;
  }

  driver.redirect(
    Traffic.routeWaypoints(
      route,
      d,
      false,
      this.traffic !== SHUTTLE,
      driver.lane(),
    ),
  );

  return true;
};

/**
 * Off the edge of a road that is gone from under it: straight to the
 * nearest road tile there is, slowly, its hazard lights going - and on from
 * there (arrive). Whether there is one near enough.
 */
CarAgent.prototype.toRoad = function () {
  var driver = this.driver,
    roadman = this.man.roads,
    x = driver.x,
    y = driver.y,
    best = -1,
    far = Infinity;

  for (var r = 1; r <= ROAD_NEAR && best === -1; r++)
    for (var dx = -r; dx <= r; dx++)
      for (var dy = -r; dy <= r; dy++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;

        var t = Terrain.convertToIndex(Math.round(x) + dx, Math.round(y) + dy),
          d = dx * dx + dy * dy;

        if (roadman.getRoad(t) !== null && d < far) {
          best = t;
          far = d;
        }
      }

  if (best === -1) {
    this.man.remove(this);
    return false;
  }

  var tx = Terrain.extractX(best),
    ty = Terrain.extractY(best),
    way =
      Math.abs(tx - x) >= Math.abs(ty - y)
        ? [tx >= x ? 1 : -1, 0]
        : [0, ty >= y ? 1 : -1];

  driver.setPath([
    { tile: driver.here(), x: x, y: y, din: way, dout: way },
    { tile: best, x: tx, y: ty, din: way, dout: null },
  ]);
  driver.stopAtEnd = driver.pullIn = false;

  if (!this.lost) this.lostFor = 0;
  this.lost = this.offRoad = true;

  return true;
};

/**
 * Where it sets out from and where it goes, as kinds of place (PURPOSES): a
 * light car by the clock - and between the city's buildings at the hours it
 * is not going to work or home, or about the city's streets in the small
 * hours. null to set out from, for anywhere.
 *
 * @returns {Array}
 */
CarAgent.prototype.purpose = function () {
  var root = this.man.root,
    fixed = PURPOSES[this.type.name];

  if (fixed) return fixed;

  if (this.nightRider || !lightAllowed(root)) return [CITY, CITY];

  var hours = hoursNow(root);

  return hours === null ? [PLACE, PLACE] : [hours.origin, hours.kind];
};

/**
 * Where it goes from here, as road tiles - for what it is out for
 * (purpose).
 *
 * @param [din] {number[]} the way it is going on tile from
 */
CarAgent.prototype.nextRoute = function (from, din) {
  var man = this.man;

  //on a call: there, in a hurry
  if (this.call !== null) {
    this.driver.v0 = this.baseSpeed * CALL_SPEED;
    return callRoute(man.root, from, this.call.road, din);
  }

  //a fire engine done with its call: back to its station (goBack)
  if (this.leaving && this.station !== -1)
    return routeTo(man.root, from, this.station, din);

  //come the morning the night's drivers are off to work like everybody else,
  //and at everybody else's speed
  if (lightAllowed(man.root)) this.nightRider = false;

  //whoever is out in a light car in the small hours is in no mood to hang about
  this.driver.v0 = this.nightRider ? this.baseSpeed * SPEEDING : this.baseSpeed;

  return findRoute(man, from, this.purpose()[1], din);
};

/**
 * A body type picked at random - the common ones more often - in a random
 * colour, and the speed that goes with it.
 *
 * @param [traffic] {number} COMMUTER, ERRAND or SHUTTLE to have one of those;
 *        leave it out for any type but a bus
 * @param [given] {Object} that type, not one picked
 */
CarAgent.prototype.dress = function (traffic, given) {
  var type = given || this.man.pickType(traffic),
    colors = Object.keys(type.frames),
    color = colors[(Math.random() * colors.length) | 0];

  this.type = type;
  this.color = color;
  this.looks = type.frames[color];
  this.heading = null;
  this.lamp = type.lamps === null ? 0 : (Math.random() * type.lamps.length) | 0;
  this.sinceLamp = 0;
  this.baseSpeed = SPEED * type.speed * (0.9 + Math.random() * 0.2);
  this.traffic = type.traffic;
  this.stops = null;
  //a light car that goes out at this hour is out for the night, not on its
  //way off the roads
  this.nightRider = type.traffic === COMMUTER && !lightAllowed(this.man.root);
};

/**
 * On the way to the last point of the route - the middle of where it goes to -
 * the next route is joined on, so the car drives straight on into it instead
 * of stopping there first.
 */
CarAgent.prototype.extend = function () {
  var driver = this.driver,
    wps = driver.wps,
    last = wps[wps.length - 1],
    route;

  //a fire engine nearly back: it pulls in at the kerb outside its station
  if (
    this.leaving &&
    this.station !== -1 &&
    last.din !== null &&
    last.tile === this.station
  ) {
    this.pullInAtEnd();
    return;
  }

  if (this.traffic === SHUTTLE || last.din === null || this.leaving) return;

  //on a call, nearly there: a fire engine pulls in at the kerb there; a
  //police car stops in its lane on a straight bit, to stand across it
  if (this.call !== null && last.tile === this.call.road) {
    this.pullInAtEnd(this.type.name === POLICE);
    return;
  }

  //in the small hours nothing is joined on for a light car on its way home -
  //nor for one at work, or home, or one more than the hour wants: it pulls
  //in at the kerb at the end of this route, and is gone from there (leave)
  if (this.retires() || this.done() || this.home(last.tile)) {
    this.parkToLeave();
    return;
  }

  route = this.nextRoute(last.tile, last.din);

  if (route.length < 2) return;

  //the rest of the way it is on - past the tile it is on and the junctions
  //it has been let into - planned again with the new route joined on, so
  //that it is in the lane for a turn at the start of that
  var k = driver.target,
    here = driver.here(),
    tiles = [],
    i;

  while (
    k < wps.length &&
    (wps[k].tile === here || driver.grants.indexOf(wps[k].tile) !== -1)
  )
    k++;

  for (i = k; i < wps.length; i++)
    if (tiles[tiles.length - 1] !== wps[i].tile) tiles.push(wps[i].tile);

  if (
    driver.passBack === -1 &&
    tiles.length > 0 &&
    tiles[tiles.length - 1] === route[0] &&
    wps[k].din !== null
  ) {
    driver.divert(
      k,
      Traffic.routeWaypoints(
        tiles.concat(route.slice(1)),
        wps[k].din,
        false,
        true,
        wps[k].li || 1,
      ),
    );
    return;
  }

  //the new route starts in that same tile, the way the car came into it
  driver.extend(Traffic.routeWaypoints(route, last.din, false, true, last.lo));
};

/**
 * Off another way from the junction it stands at, the way it goes out of it
 * jammed (Driver jammedAt): a new route on from any of the other ways out of
 * it with their lanes clear - wherever that takes it, as a route picked
 * there would. A bus keeps to its round. Whether it found one.
 */
CarAgent.prototype.detour = function () {
  if (this.traffic === SHUTTLE) return false;

  var driver = this.driver,
    jam = driver.jammedAt();

  if (jam === null) return false;

  var outs = jam.outs,
    first = (Math.random() * outs.length) | 0,
    //the lane it comes into the junction in - on a one-way road, the left
    //for straight on or left, the right for straight on or right
    p = driver.wps[jam.at],
    lane = (p && p.li) || 1,
    din = jam.din,
    road = this.man.roads.getRoad(
      jam.tile -
        Traffic.DIRECTIONS.find(function (e) {
          return e[0] === din[0] && e[1] === din[1];
        })[2],
    ),
    oneWay = road !== null && Road.wayOf(road.data) >= 0;

  for (var i = 0; i < outs.length; i++) {
    var d = outs[(first + i) % outs.length],
      right = d[0] === din[1] && d[1] === -din[0],
      left = d[0] === -din[1] && d[1] === din[0];

    if ((lane < 0 && right) || (oneWay && lane > 0 && left)) continue;

    var step = Traffic.DIRECTIONS.find(function (e) {
        return e[0] === d[0] && e[1] === d[1];
      })[2],
      route = this.nextRoute(jam.tile + step, d);

    if (route.length < 2 || route[0] !== jam.tile + step) continue;

    driver.divert(
      jam.at,
      Traffic.routeWaypoints(
        [jam.tile].concat(route),
        jam.din,
        false,
        true,
        lane,
      ),
    );
    this.man.detours++;

    return true;
  }

  return false;
};

/**
 * Gives out: pulls over to the kerb, out of the traffic's way, and stands
 * there smoking for a while. Only where it can pull over - on a street,
 * clear of the junctions - so it crawls on, smoking, until it gets to one.
 *
 * @returns {boolean} whether it did
 */
CarAgent.prototype.breakDown = function () {
  if (!this.driver.canPullOver()) return false;

  this.stalled =
    (BREAKDOWN_MINUTES * MINUTE * (0.6 + Math.random() * 0.8)) / gameSpeed();
  this.driven = 0;
  this.driver.pullOver();

  return true;
};

/**
 * Going again after a breakdown, from the kerb: back out into the traffic
 * once the lane behind it is clear, on to wherever it goes now.
 */
CarAgent.prototype.rejoin = function () {
  var driver = this.driver,
    d = [Math.round(driver.hx), Math.round(driver.hy)],
    route;

  if (this.retires() || this.done()) {
    this.man.remove(this);
    return;
  }

  if (!driver.canPullOut()) return;

  route = this.nextRoute(driver.tile(), d);

  if (route.length < 2) {
    this.man.respawn(this);
    return;
  }

  driver.pullOut(route, false);
};

/**
 * Whether it is in its last few tiles before it breaks down - slow, and
 * smoking already.
 */
CarAgent.prototype.failing = function () {
  return this.stalled <= 0 && this.driven >= BREAKDOWN_EVERY - FAILING_FOR;
};

/**
 * A bus at its stop: once it has stood there long enough, and nobody is
 * going round it, off to the next one.
 */
CarAgent.prototype.atStop = function (dt) {
  var driver = this.driver,
    man = this.man,
    here = driver.tile(),
    next = this.stops[this.stop],
    d = [Math.round(driver.hx), Math.round(driver.hy)],
    route;

  this.dwelt += dt;

  if (this.dwelt < BUS_DWELL) return;

  //the night is no time for a bus
  if (this.retires()) {
    man.remove(this);
    return;
  }

  //whoever is going round it is let get back in to its lane first
  if (driver.passer !== null && driver.passer.alive) return;

  route = routeTo(man.root, here, next, d);

  if (route.length < 2) {
    //that stop is gone, or cannot be got to: another round
    man.respawn(this);
    return;
  }

  driver.driveOn(route, true);
};
/**
 * A puff of smoke every so often: out of the tailpipe while it drives, out of
 * the engine, black, when it is about to break down, and more often still
 * while it stands broken down. Each rises from where it came out, so a car
 * driving leaves a trail of them behind.
 */
CarAgent.prototype.smoke = function (dt) {
  var broken = this.stalled > 0,
    failing = this.failing(),
    engine = broken || failing,
    frame = this.looks[this.heading || "x+"],
    at = engine ? frame.engine : frame.tailpipe;

  if (!engine && !EXHAUST) return;

  this.sinceSmoke += dt;

  if (
    this.sinceSmoke <
    (broken
      ? BREAKDOWN_SMOKE_EVERY
      : failing
        ? FAILING_SMOKE_EVERY
        : EXHAUST_EVERY)
  )
    return;

  this.sinceSmoke = 0;
  where(this, position);

  //off the car as its picture has it, the camera turned (see client/view)
  var off = View.unvector(at[0], at[2]);

  Smoke.puff(
    this.man.root.game.logic.world,
    position[0] + off[0] * Config.tileSize,
    position[1] + at[1] * Config.tileZStep,
    position[2] + off[1] * Config.tileSize,
    engine ? Smoke.soot : Smoke.steam,
  );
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
 * Which way it is about to turn, for its indicators - its hazard lights
 * while it is lost - and whether it is on the brakes, for its brake lights:
 * after it has driven, while it is seen.
 */
CarAgent.prototype.orient = function () {
  if (this.view === null) return;

  this.signal = this.lost ? Lighting.HAZARD : this.driver.signal();
  this.braking = this.driver.braking;
};

/**
 * Its view put where it is now, the way it is going, its lamps as they are
 * - once a frame while it has one (Carman show).
 */
CarAgent.prototype.place = function () {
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
CarAgent.prototype.showLamp = function () {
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
 * Blue, then red, and round again - for as long as there is more than one
 * flash to show. A cab's sign has only the one and never changes.
 */
CarAgent.prototype.blink = function (dt) {
  var lamps = this.type.lamps;

  if (lamps === null || lamps.length < 2) return;

  this.sinceLamp += dt;

  if (this.sinceLamp < LAMP_EVERY) return;

  this.sinceLamp = 0;
  this.lamp = (this.lamp + 1) % lamps.length;
  this.showLamp();
};

//whether what it queues behind - or what that queues behind, and so on -
//is a bus at its stop: a queue that will move once it is gone
function behindBus(driver) {
  for (var d = driver.leader, n = 0; d !== null && n < 12; d = d.leader, n++)
    if (d.passable) return true;

  return false;
}

/**
 * A step of dt ms of its driving, and of everything it is about: full, as
 * every frame in the regions near the camera (smoking, its lamp flashing),
 * or coarse, a few times a second further out, in longer steps
 * (COARSE_STEP). Skill traffic, agents.md.
 */
CarAgent.prototype.step = function (dt, full) {
  var driver = this.driver,
    wps = driver === null ? [] : driver.wps,
    most = full ? undefined : COARSE_STEP,
    x,
    y;

  if (wps.length === 0) return;

  //the road it is on gone from under it, or the way it goes no more
  if (!this.findWay(dt)) return;

  if (full) {
    this.smoke(dt);
    this.blink(dt);
  }

  //broken down: on its way over to the kerb, crawling, then standing there
  if (this.stalled > 0) {
    //stood at the kerb, its hazard lights going
    if (driver.parked) {
      this.stalled -= dt;
      this.signal = Lighting.HAZARD;
      this.braking = false;
    } else {
      driver.v0 = this.baseSpeed * FAILING_SPEED;
      driver.update(dt, most);
      this.orient();
    }

    return;
  }

  //done, and going: standing a moment, then dissolving
  if (this.fading > 0) {
    this.fade(dt);
    return;
  }

  //on a call, there: standing by till it is over (client/police)
  if (this.onScene) return;

  //going again, from the kerb
  if (driver.parked) {
    this.rejoin();
    return;
  }

  if (this.traffic === SHUTTLE && driver.standing()) {
    this.atStop(dt);
    if (this.driver === null || this.slot < 0) return;
  }

  //crawling along on its last legs - or lost, feeling its way
  driver.v0 =
    (this.nightRider ? this.baseSpeed * SPEEDING : this.baseSpeed) *
    (this.failing() ? FAILING_SPEED : 1) *
    (this.lost ? LOST_SPEED : 1) *
    (this.call !== null ? CALL_SPEED : 1);

  x = driver.x;
  y = driver.y;
  driver.update(dt, most);

  if (driver.wps.length === 0 || this.driver === null) return;

  //stuck for good - a block of streets locked solid, which a city's traffic
  //does now and then: it turns off somewhere out of sight, and is put on
  //some other road
  this.waited =
    driver.v < 0.05 &&
    driver.held !== "" &&
    driver.held !== "stop" &&
    !behindBus(driver)
      ? this.waited + dt
      : 0;

  if (this.waited > STUCK_FOR) {
    this.waited = 0;
    this.man.unstuck++;
    this.man.respawn(this);
    return;
  }

  //stood a while at a junction it cannot get out of the way it goes: off
  //another way, if there is one clear
  this.sinceDetour = this.waited > 0 ? this.sinceDetour + dt : 0;
  if (this.waited > DETOUR_AFTER && this.sinceDetour > DETOUR_EVERY) {
    this.sinceDetour = 0;
    this.detour();
  }

  this.driven += Math.abs(driver.x - x) + Math.abs(driver.y - y);
  this.orient();

  if (this.driven >= BREAKDOWN_EVERY) this.breakDown();
};

/**
 * Brought up to date on waking, its region asleep for ms: whatever it was
 * waiting out - a breakdown, a bus's stand at its stop, fading away - has
 * gone on meanwhile; its driving takes up where it stopped, not played over.
 */
CarAgent.prototype.advance = function (ms) {
  if (ms <= 0) return;

  if (this.stalled > 0 && this.driver.parked) this.stalled -= ms;
  //gone by now: the next step sees it gone (fade)
  if (this.fading > 0) this.fading = Math.max(1, this.fading - ms);
  if (this.traffic === SHUTTLE) this.dwelt += ms;
};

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
  layer.standsAt =
    engine.Config.gl.elevation(self.gameObject) + Lighting.CAR_LAMP_HIGH + 2;
  layer.fillStyle = color;
  for (var b = 0; b < points.length; b += 2)
    layer.fillRect(Math.floor(points[b]), Math.floor(points[b + 1]), 1, 1);
  layer.restore();
}

/**
 * A lamp on a vehicle - a police car's - as it is drawn over it: its colours
 * as painted, glowing at every hour, and at night its own light too
 * (client/glview).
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
  d[o + 3] = GLView.FROM;
  //looking up; glowing as bright as its colours by day and by night alike,
  //never darkened by the dusk - and at night shining on top of that
  d[o + 7] = lit ? GLView.DARK : GLView.SKIP;
  d[o + 11] = lit ? GLView.GLOW : GLView.SKIP;
  d[o + 15] = night ? GLView.FROM : GLView.SKIP;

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

/**
 * How many cars a road tile takes at this hour: more in the rush hours, the
 * most at eight in the morning and five in the evening.
 */
function perRoad(root) {
  var time = root.core.time,
    h = time.hour + (time.minute || 0) / 60,
    rush = Math.max(
      Math.max(0, 1 - Math.abs(h - 8) / 1.5),
      Math.max(0, 1 - Math.abs(h - 17) / 1.75),
    );

  return CARS_PER_ROAD + (RUSH_PER_ROAD - CARS_PER_ROAD) * rush;
}

/**
 * The cars in the regions whose chunks are drawn - the ones the traffic
 * there is counted by - into self.out.
 */
function counted(self) {
  var tm = self.root.tilesman,
    list = tm.list,
    out = self.out;

  out.length = 0;
  for (var i = 0; i < list.count; i++) {
    var n = carsIn(self, list.items[i]);

    for (var k = 0; k < n; k++) out.push(self.bySlot[self.found[k]]);
  }

  return out;
}

function reconcile(self) {
  if (self.types === null) return;

  //the traffic as it was left, before anything new is put out - once the
  //roads it was on are there (the core's, as the city opens), or a few
  //tries on, whatever is there by then
  if (!self.restored) {
    if (!restore(self, ++self.restoreTries >= RESTORE_TRIES)) return;
    self.restored = true;
  }

  var light = lightAllowed(self.root),
    roads = roadCount(self),
    //as many as the roads take - though in the small hours the buses are
    //not running and the light cars are down to a few tearing about, so
    //what is left is the vans and the lorries
    most = Math.floor(roads * CARS_PER_ROAD),
    target,
    cars = counted(self),
    car,
    i;

  self.most = most;
  self.speeders =
    light || roads === 0
      ? 0
      : Math.max(1, Math.round(most * NIGHT_LIGHT_SHARE));
  //a bus for every two stops, while they are running - and there is a city
  //for them to run in
  self.buses = light && roads > 0 ? Math.floor(self.busStops().length / 2) : 0;

  target = light
    ? Math.floor(roads * perRoad(self.root))
    : Math.floor((most * self.nightWeight) / self.totalWeight) + self.speeders;
  self.target = target;

  //the few light cars of the night have their places kept for them, however
  //much else is out - the rest of the traffic is not turned out for them
  for (i = 0; i < SPAWN_BATCH; i++) {
    if (cars.length >= target && self.countLight() >= self.speeders) break;

    car = new CarAgent(self);

    if (!car.spawn(self.wantsTraffic())) {
      if (car.driver !== null) self.traffic.remove(car.driver);
      break;
    }

    self.admit(car);
    cars.push(car);
  }

  //only when the roads themselves are gone - the night thins the traffic out
  //by letting the light cars finish and stay where they got to
  while (cars.length > Math.floor(roads * RUSH_PER_ROAD) + self.buses)
    self.remove(cars.pop());
}

/* --- The traffic system: cars by region and tier ------------------------- */

//the cars in a region, by slot, into self.found; how many
function carsIn(self, key) {
  var tm = self.root.tilesman,
    x = tm.cornerX(key),
    y = tm.cornerY(key),
    s = tm.chunkSize - 1,
    n = self.index.query(x, y, x + s, y + s, self.found);

  if (n > self.found.length) {
    self.found = new Int32Array(n * 2);
    n = self.index.query(x, y, x + s, y + s, self.found);
  }

  return n;
}

//what a region's level (shared/interest) makes it to the traffic
function tierOf(level) {
  return level >= NEAR ? FULL : level === COARSE_LEVEL ? COARSE : DORMANT;
}

/**
 * Steps the cars of a region (the scheduler's system): each once a frame
 * however many regions it drives through, by the time since its own last
 * step - and then where it is now seen to.
 */
function stepRegion(self, key, tier) {
  //nothing a car does on its step looks for a region's cars, so found
  //stays as it is through the loop
  var n = carsIn(self, key),
    found = self.found,
    cols = self.store.cols,
    full = tier === FULL;

  for (var i = 0; i < n; i++) {
    var slot = found[i],
      car = self.bySlot[slot];

    if (car === undefined || car === null || car.asleep) continue;
    if (cols.stamp[slot] === self.stamp) continue;
    cols.stamp[slot] = self.stamp;

    var dt = self.clock - cols.at[slot];

    cols.at[slot] = self.clock;
    if (full) self.stepped++;
    else self.coarseSteps++;
    car.step(dt, full);

    //taken off the roads on the way
    if (car.slot === slot) self.track(car);
  }
}

/**
 * Where a car is now, after it has driven or been put somewhere: under its
 * tile in the index, asleep if its region is beyond the coarse ring, and
 * with a view while it is in view.
 */
Carman.prototype.track = function (car) {
  var driver = car.driver,
    tm = this.root.tilesman,
    x = Math.round(driver.x),
    y = Math.round(driver.y),
    key = tm.regionOf(x, y),
    level = tm.levelOf(key);

  this.index.set(car.slot, x, y);
  this.store.cols.region[car.slot] = key;

  //driven, or put down: its region is kept again, and the one it left
  var kept = savedRegionOf(x, y),
    was = this.store.cols.kept[car.slot];

  if (was !== kept && was >= 0) this.kept.mark(was);
  this.store.cols.kept[car.slot] = kept;
  this.kept.mark(kept);

  if (tierOf(level) === DORMANT) this.sleep(car);
  if (level === VIEW) this.show(car);
  else this.hide(car);
};

/**
 * A car put on the roads: a row of the traffic's, under its tile, stepped
 * from now.
 */
Carman.prototype.admit = function (car) {
  var h = this.store.add(),
    slot = this.store.slot(h);

  car.slot = slot;
  this.bySlot[slot] = car;
  this.store.cols.at[slot] = this.clock;
  this.store.cols.stamp[slot] = this.stamp;
  this.store.cols.kept[slot] = -1;
  this.agents.push(car);
  this.track(car);
};

//out of the traffic for now, its region beyond the coarse ring
Carman.prototype.sleep = function (car) {
  if (car.asleep) return;

  car.asleep = true;
  this.traffic.sleep(car.driver);
  this.hide(car);
};

//back in the traffic, brought up to date for the time it slept
Carman.prototype.wake = function (car) {
  if (!car.asleep) return;

  var at = this.store.cols.at;

  car.asleep = false;
  this.traffic.wake(car.driver);
  car.advance(this.clock - at[car.slot]);
  at[car.slot] = this.clock;
};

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

/**
 * A region's level changed (client/tilesman listen): its tier, and its
 * cars woken or put to sleep, their views made or let go of.
 */
function levelChanged(self, key, from, to) {
  var tier = tierOf(to),
    n = carsIn(self, key),
    found = self.found;

  self.scheduler.set(key, tier, VIEW - to, performance.now());

  for (var i = 0; i < n; i++) {
    var car = self.bySlot[found[i]];

    if (!car) continue;
    if (tier === DORMANT) self.sleep(car);
    else self.wake(car);
    if (to === VIEW && tier !== DORMANT) self.show(car);
    else self.hide(car);
  }
}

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

/**
 * The traffic system, once a frame: where everything awake is, the full
 * regions' cars stepped, the coarse ones due within their budget, the views
 * put where their cars are; and every so often the number of cars set
 * right.
 */
CarManScript.prototype.tick = function (time) {
  var man = this.man,
    Stats = engine.Stats;

  this.elapsed += time.dt;
  this.saved += time.dt;
  man.clock += time.dt;
  man.stamp = (man.stamp + 1) >>> 0 || 1;
  man.stepped = man.coarseSteps = 0;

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

  if (this.elapsed >= RECONCILE_INTERVAL) {
    this.elapsed = 0;
    reconcile(man);
  }

  Stats.gauge(CARS, man.agents.length);
  Stats.gauge(AWAKE, man.traffic.drivers.length);
  Stats.count(STEPPED, man.stepped);
  Stats.count(COARSE_STEPPED, man.coarseSteps);
  Stats.gauge(VIEWS, man.cars.length);
};

function Carman(root) {
  var self = this;

  this.root = root;
  //every car, awake or asleep (CarAgent)
  this.agents = [];
  //the views of those in view, for whatever draws or lights them
  this.cars = [];
  //the cars by region: a row each - its region, when it was last stepped
  //and on which frame - the car itself by its slot, and an index of where
  //they are by tile, cells a chunk across, so a region's cars are a cell's
  this.store = Store(
    {
      region: Float64Array,
      at: Float64Array,
      stamp: Uint32Array,
      //the region it is saved in (core/persistence/regions), not the
      //chunk's: the same whatever the screen
      kept: Float64Array,
    },
    64,
  );
  //the cars kept by that region: those whose cars drove, or came or went,
  //since the traffic was last kept are written again, no others (#save)
  this.kept = Records(64);
  this.bySlot = [];
  this.index = GridIndex(root.tilesman.chunkSize, 64);
  this.found = new Int32Array(64);
  //full regions stepped every frame, coarse ones a few times a second
  //within a budget, dormant ones not at all (shared/schedule)
  this.scheduler = Scheduler({ period: COARSE_EVERY, budget: COARSE_BUDGET });
  this.scheduler.system("traffic", function (key, dt, tier) {
    stepRegion(self, key, tier);
  });
  //the roads the police have shut at a call, standing across them
  //(CarAgent block): the traffic goes round
  this.closed = new Set();
  //the traffic's own time, ms, and the frame it is on
  this.clock = 0;
  this.stamp = 0;
  this.stepped = 0;
  this.coarseSteps = 0;
  //the cars in the regions drawn, as last counted (reconcile)
  this.out = [];
  this.types = null;
  this.totalWeight = 0;
  //of that, what still runs between midnight and six
  this.nightWeight = 0;
  //as many as the roads take, which is what a type's share is of
  this.most = 0;
  //light cars allowed out at this hour of the night
  this.speeders = 0;
  //how many cars there are to be now, and how many of them buses
  this.target = 0;
  this.buses = 0;
  //what else drives the roads with them, to be lit as they are at night
  //(client/lighting) - the courier's car
  this.extras = [];
  //how many have given up on a queue that would not move (CarAgent#step)
  this.unstuck = 0;
  //how many have gone another way out of a jam
  this.detours = 0;
  //the roads the traffic drives on: the core's, every one, loaded or not
  this.roads = new CoreRoads(root.core, function (x, y) {
    return root.tilesman.regionOf(x, y);
  });
  //everything on the roads, these and whatever else drives them
  //(client/traffic)
  this.traffic = new Traffic(this.roads);
  //whether keeping the traffic waits for a moment to spare (saveSoon)
  this.saving = false;
  //the bus stops loaded, as last found
  this._stops = null;
  this._stopsAt = 0;
  //roads by the places people drive to, by kind
  this.destinations = {};
  //whether the traffic kept from the last time has been put back yet, and
  //how many times it has been tried
  this.restored = false;
  this.restoreTries = 0;
}

Carman.prototype.init = function () {
  var go = new engine.GameObject("carman"),
    self = this;

  go.addComponent(new CarManScript(this));
  this.root.game.logic.world.addGameObject(go);

  //the regions round the camera, as their levels change
  this.root.tilesman.listen(function (key, from, to) {
    levelChanged(self, key, from, to);
  });

  loadTypes(this);
  ensureStops(this.root);

  //the traffic is left as it is, jams and all, whenever the game is
  if (typeof window !== "undefined")
    window.addEventListener("beforeunload", function () {
      self.save();
    });
};

/* --- Kept ------------------------------------------------------------- */

//how often the traffic is kept, ms - and on the way out. Kept by region
//since step 8 (SAVE_VERSION 2): "<saves>.traffic.<id>" lists the regions,
//{version, keys}, each "<saves>.traffic.<id>.<key>" a frame of its cars
//(shared/replica, a CAR record each); version 1 was every car in that row
var SAVE_EVERY = 5000,
  SAVE_VERSION = 2,
  //a car: its numbers, and the rest as JSON; then its way, packed (WAY) -
  //or as JSON, for a way of another shape (WAY_JSON)
  CAR = 1,
  WAY = 2,
  WAY_JSON = 3;

var writer = Writer(4096),
  reader = Reader(),
  //what of a kept car (keep) goes as numbers, in this order
  NUMS = [
    "x",
    "y",
    "hx",
    "hy",
    "v",
    "v0",
    "target",
    "speed",
    "lamps",
    "dwelt",
    "stalled",
    "driven",
    "stop",
  ],
  nums = new Float64Array(NUMS.length),
  //a waypoint's fields, as traffic.js makes them
  WP = ["tile", "x", "y", "din", "dout", "li", "lo"],
  NO = -128;

//a kept car into the writer (keep has it as an object)
function writeCar(k) {
  var rest = {},
    i;

  for (i = 0; i < NUMS.length; i++)
    nums[i] = typeof k[NUMS[i]] === "number" ? k[NUMS[i]] : NaN;
  for (var name in k)
    if (name !== "wps" && NUMS.indexOf(name) === -1) rest[name] = k[name];
  writer.text(CAR, nums, NUMS.length, JSON.stringify(rest));

  var way = packWay(k.wps);

  if (way !== null) writer.record(WAY, nums, 0, way);
  else writer.text(WAY_JSON, nums, 0, JSON.stringify(k.wps));
}

//a way as columns - tiles (Int32), x and y (Float64), the ways in and out
//(Int8, NO for none), the lanes (Int8, NO for none) - or null for one that
//does not fit them
function packWay(wps) {
  var n = wps.length,
    buffer = new ArrayBuffer(n * 4 + n * 16 + n * 4 + n * 2),
    xy = new Float64Array(buffer, 0, n * 2),
    tiles = new Int32Array(buffer, n * 16, n),
    dirs = new Int8Array(buffer, n * 20, n * 4),
    lanes = new Int8Array(buffer, n * 24, n * 2);

  for (var i = 0; i < n; i++) {
    var wp = wps[i];

    for (var key in wp) if (WP.indexOf(key) === -1) return null;
    if (
      (wp.tile | 0) !== wp.tile ||
      typeof wp.x !== "number" ||
      typeof wp.y !== "number"
    )
      return null;
    tiles[i] = wp.tile;
    xy[2 * i] = wp.x;
    xy[2 * i + 1] = wp.y;
    if (!small(wp.din, dirs, 4 * i) || !small(wp.dout, dirs, 4 * i + 2))
      return null;
    if (!lane(wp, "li", lanes, 2 * i) || !lane(wp, "lo", lanes, 2 * i + 1))
      return null;
  }

  return new Uint8Array(buffer);
}

function small(d, out, at) {
  if (d === null) {
    out[at] = out[at + 1] = NO;
    return true;
  }
  if (!Array.isArray(d) || d.length !== 2) return false;
  out[at] = d[0];
  out[at + 1] = d[1];

  return out[at] === d[0] && out[at + 1] === d[1] && d[0] !== NO && d[1] !== NO;
}

function lane(wp, name, out, at) {
  if (!(name in wp)) {
    out[at] = NO;
    return true;
  }
  out[at] = wp[name];

  return out[at] === wp[name] && wp[name] !== NO;
}

function unpackWay(bytes) {
  var b = bytes.slice(),
    n = b.length / 26,
    xy = new Float64Array(b.buffer, 0, n * 2),
    tiles = new Int32Array(b.buffer, n * 16, n),
    dirs = new Int8Array(b.buffer, n * 20, n * 4),
    lanes = new Int8Array(b.buffer, n * 24, n * 2),
    out = [];

  for (var i = 0; i < n; i++) {
    var wp = {
      tile: tiles[i],
      x: xy[2 * i],
      y: xy[2 * i + 1],
      din: dirs[4 * i] === NO ? null : [dirs[4 * i], dirs[4 * i + 1]],
      dout: dirs[4 * i + 2] === NO ? null : [dirs[4 * i + 2], dirs[4 * i + 3]],
    };

    if (lanes[2 * i] !== NO) wp.li = lanes[2 * i];
    if (lanes[2 * i + 1] !== NO) wp.lo = lanes[2 * i + 1];
    out.push(wp);
  }

  return out;
}

//the cars of a region's frame, as keep had them
function readCars(bytes, out) {
  var car = null;

  reader.open(bytes);
  while (reader.next() >= 0) {
    if (reader.kind === CAR) {
      car = JSON.parse(reader.text());
      for (var i = 0; i < NUMS.length; i++)
        if (!isNaN(reader.nums[i])) car[NUMS[i]] = reader.nums[i];
      out.push(car);
    } else if (car !== null && reader.kind === WAY)
      car.wps = unpackWay(reader.bytes());
    else if (car !== null && reader.kind === WAY_JSON)
      car.wps = JSON.parse(reader.text());
  }

  return out;
}

/**
 * Where the traffic of the city being played is kept, beside its save
 * (core/persistence/citystore sideKey) - null for a city not saved yet.
 */
function trafficKey(self) {
  var persistence = self.root.core.persistence,
    id = persistence ? persistence.cityId() : null,
    store = persistence ? persistence.store() : null;

  if (!id || !store || store.storage === null) return null;

  return { storage: store.storage, key: store.sideKey("traffic", id) };
}

//everything about a car to put it back as it was: what it is, where it is
//on its way and the rest of the way, how fast, and what it is about
function keep(s) {
  var d = s.driver;

  //nothing of a call is kept: a fire engine is not out but on one, and a
  //call still going when the city opens calls them again (client/police)
  if (
    d === null ||
    s.type === null ||
    s.type.onCall ||
    s.call !== null ||
    d.wps.length === 0
  )
    return null;

  var from = Math.max(0, d.target - 1);

  return {
    type: s.type.name,
    color: s.color,
    lamps: s.lamps,
    speed: s.baseSpeed,
    night: s.nightRider,
    stops: s.stops,
    stop: s.stop,
    dwelt: s.dwelt,
    stalled: s.stalled,
    driven: s.driven,
    wps: d.wps.slice(from),
    target: d.target - from,
    x: d.x,
    y: d.y,
    hx: d.hx,
    hy: d.hy,
    v: d.v,
    v0: d.v0,
    passable: d.passable,
    parked: d.parked,
    stopAtEnd: d.stopAtEnd,
    pullIn: d.pullIn,
    pullingOver: d.pullingOver,
  };
}

/**
 * Keeps the cars on the roads where they are, beside the city's save - so
 * the traffic is found where it was left, jams and all, not put out afresh:
 * by region (core/persistence/regions), and only the regions whose cars
 * drove, came or went since - not those asleep out of sight.
 */
Carman.prototype.save = function () {
  var at = trafficKey(this);

  if (at === null || !this.restored) return;

  var self = this,
    storage = at.storage;

  try {
    this.kept.collect(
      function (key) {
        return keptIn(self, key);
      },
      function (key, version, bytes) {
        if (bytes === null) storage.removeItem(at.key + "." + key);
        else storage.setItem(at.key + "." + key, rowOf(version, bytes));
      },
    );
    if (this.kept.keysChanged) {
      storage.setItem(
        at.key,
        JSON.stringify({ version: SAVE_VERSION, keys: this.kept.keys() }),
      );
      this.kept.keysChanged = false;
    }
  } catch (e) {
    console.warn("Could not keep the traffic", e);
  }
};

//the cars kept in a region, as a frame - or null for none
function keptIn(self, key) {
  var x = savedX(key),
    y = savedY(key),
    n = self.index.query(x, y, x + SAVED - 1, y + SAVED - 1, self.found),
    cols = self.store.cols,
    any = false;

  if (n > self.found.length) {
    self.found = new Int32Array(n * 2);
    n = self.index.query(x, y, x + SAVED - 1, y + SAVED - 1, self.found);
  }

  writer.begin(-1);
  for (var i = 0; i < n; i++) {
    var slot = self.found[i],
      car = self.bySlot[slot],
      k = car ? keep(car) : null;

    if (k === null || cols.kept[slot] !== key) continue;
    writeCar(k);
    any = true;
  }

  return any ? writer.end(0) : null;
}

//how many times, half a second apart, the roads the kept traffic was on
//are waited for before it is put back without those not there
var RESTORE_TRIES = 6;

/**
 * Puts the traffic back as it was kept - every car whose way is all still
 * road, the kind of car still about, where it was and going where it went.
 *
 * @param last {boolean} put back whatever can be, whether every road it
 *        was on is there yet or not
 * @returns {boolean} false to be tried again a little later: roads it was
 *          on are not there yet
 */
function restore(self, last) {
  var at = trafficKey(self),
    kept = null;

  if (at === null) return true;

  try {
    kept = JSON.parse(at.storage.getItem(at.key) || "null");
  } catch {
    kept = null;
  }

  if (kept === null) return true;

  //by region: every region's cars - each known to be written already, and
  //made again at the next save (one whose cars cannot be put back goes)
  var rows = [];

  if (kept.version === SAVE_VERSION && Array.isArray(kept.keys)) {
    var cars = [];

    kept.keys.forEach(function (key) {
      var row = null;

      try {
        row = readRow(at.storage.getItem(at.key + "." + key));
      } catch {
        row = null;
      }
      if (row === null) return;
      rows.push([key, row[0], row[1]]);
      readCars(row[1], cars);
    });
    kept = { cars: cars };
  }
  //version 1 kept every car in the one row: put back, and kept by region
  //from the next save on, which writes the list over it
  else if (kept.version !== 1) return true;

  var byName = {},
    roadman = self.roads;

  //the roads come in as the chunks round the camera load
  if (
    !last &&
    (kept.cars || []).some(function (k) {
      return (k.wps || []).some(function (wp) {
        return roadman.getRoad(wp.tile) === null;
      });
    })
  )
    return false;

  self.types.forEach(function (t) {
    byName[t.name] = t;
  });

  (kept.cars || []).forEach(function (k) {
    var type = byName[k.type];

    if (type === undefined || !k.wps || k.wps.length === 0) return;

    //a way over a road that is gone - or a bus round stops that are - is
    //not driven any more
    var gone = k.wps.some(function (wp) {
      return roadman.getRoad(wp.tile) === null;
    });

    if (!gone && k.stops)
      gone = k.stops.some(function (tile) {
        return roadman.getRoad(tile) === null;
      });

    if (gone) return;

    var s = new CarAgent(self),
      color = type.frames[k.color] ? k.color : Object.keys(type.frames)[0];

    s.type = type;
    s.color = color;
    s.looks = type.frames[color];
    s.heading = null;
    s.lamp = type.lamps === null ? 0 : (Math.random() * type.lamps.length) | 0;
    s.baseSpeed = k.speed || SPEED * type.speed;
    s.traffic = type.traffic;
    s.nightRider = !!k.night;
    s.stops = k.stops || null;
    s.stop = k.stop || 0;
    s.dwelt = k.dwelt || 0;
    s.stalled = k.stalled || 0;
    s.driven = k.driven || 0;
    s.sinceSmoke = Math.random() * EXHAUST_EVERY;
    if (typeof k.lamps === "number") s.lamps = k.lamps;

    var d = s.driverFor();

    d.setPath(k.wps);
    d.target = Math.min(k.target, k.wps.length - 1);
    d.x = k.x;
    d.y = k.y;
    d.hx = k.hx;
    d.hy = k.hy;
    d.v = k.v;
    d.v0 = k.v0;
    d.passable = !!k.passable;
    d.parked = !!k.parked;
    d.stopAtEnd = !!k.stopAtEnd;
    d.pullIn = !!k.pullIn;
    d.pullingOver = !!k.pullingOver;

    self.traffic.enter(d);
    self.admit(s);
  });

  rows.forEach(function (r) {
    self.kept.known(r[0], r[1], r[2]);
    self.kept.mark(r[0]);
  });
  //what was one row is a list of regions from now on
  if (rows.length === 0) self.kept.keysChanged = true;

  return true;
}

//how far apart the stops put in a city are, at the least, in tiles - and how
//many road tiles of it there are to a stop
var STOP_APART = 7,
  ROADS_TO_A_STOP = 45;

/**
 * A city with no bus stops in it - one built before there were any - is
 * given a few: on straight streets of its road network with something built
 * along them, the nearest the middle of town first, none too close to
 * another. Kept with the roads in the save, like anything else about them.
 */
function ensureStops(root) {
  var city = root.core.cities.getCities()[0];

  if (!city) return;

  var buildings = city.buildings.getBuildings(),
    roads = new Map(),
    built = new Set(),
    i;

  for (i = 0; i < buildings.length; i++) {
    var b = buildings[i],
      data = BuildingData[b.buildingCode];

    if (data && data.classCode === BuildingClassCode.road) {
      if (b.look && b.look.stop) return;
      roads.set(b.tile, b);
    } else if (data && data.classCode !== BuildingClassCode.tree)
      built.add(b.tile);
  }

  function near(tile) {
    for (var dx = -2; dx <= 2; dx++)
      for (var dy = -2; dy <= 2; dy++)
        if (built.has(tile + dx + dy * Terrain.dy)) return true;

    return false;
  }

  function flat(b) {
    return (
      !Array.isArray(b.surface) ||
      b.surface.every(function (h) {
        return h === b.surface[0];
      })
    );
  }

  var c = city.center(),
    candidates = [];

  roads.forEach(function (b, tile) {
    var l = roads.has(tile - 1),
      r = roads.has(tile + 1),
      u = roads.has(tile - Terrain.dy),
      d = roads.has(tile + Terrain.dy);

    if (((l && r && !u && !d) || (u && d && !l && !r)) && flat(b) && near(tile))
      if (city.roads.inNetwork(tile)) candidates.push(tile);
  });

  candidates.sort(function (a, b) {
    return (
      Math.abs(Terrain.extractX(a) - c.x) +
      Math.abs(Terrain.extractY(a) - c.y) -
      (Math.abs(Terrain.extractX(b) - c.x) +
        Math.abs(Terrain.extractY(b) - c.y))
    );
  });

  var picked = [],
    most = Math.max(2, Math.min(6, Math.floor(roads.size / ROADS_TO_A_STOP)));

  for (i = 0; i < candidates.length && picked.length < most; i++) {
    var tile = candidates[i];

    if (
      picked.every(function (p) {
        return distance(p, tile) >= STOP_APART;
      })
    )
      picked.push(tile);
  }

  if (picked.length < 2) return;

  picked.forEach(function (tile) {
    var b = roads.get(tile),
      road = root.roadman.getRoad(tile);

    var look = Object.assign({}, b.look || {}, { stop: true });

    //the world keeps it (core/commands look)
    root.look(b, look);

    if (road !== null) {
      if (road.data !== b) road.data.look = look;
      road.updateProfile();
    }
  });
}

/**
 * Takes the car off the road it is on and puts it on another - or off the map
 * altogether, when there is no road left to put it on.
 */
Carman.prototype.respawn = function (car) {
  if (!car.spawn(this.wantsTraffic())) this.remove(car);
  else this.track(car);
};

/**
 * What the next one out should be. By day they all take their turn; in the
 * small hours it is vans and lorries, and the few light cars driving about -
 * no bus, they are not running at that hour.
 *
 * @returns {number|undefined}
 */
Carman.prototype.wantsTraffic = function () {
  if (lightAllowed(this.root))
    return this.countTraffic(SHUTTLE) < this.buses ? SHUTTLE : undefined;

  return this.countLight() < this.speeders ? COMMUTER : ERRAND;
};

/**
 * How many light cars are out over what the hour wants - which are done
 * when they get where they are going.
 */
Carman.prototype.surplus = function () {
  //not counting those on their way out already
  var leaving = 0;

  for (var i = 0; i < this.out.length; i++) if (this.out[i].leaving) leaving++;

  return this.out.length - leaving - this.target;
};

/**
 * The bus stops loaded: road tiles with a stop on them (client/road). Found
 * again every so often, as roads come and go.
 */
Carman.prototype.busStops = function () {
  var now = Date.now();

  if (this._stops !== null && now - this._stopsAt < DESTINATIONS_TTL)
    return this._stops;

  this._stops = this.root.roadman.getStops();
  this._stopsAt = now;

  return this._stops;
};

/**
 * Which way something pulled in at the kerb of a stop faces: along the road,
 * either way it runs - or null when it is not a straight piece of road.
 */
Carman.prototype.kerbSide = function (tile) {
  var roadman = this.roads,
    ways = DIRECTIONS.filter(function (d) {
      return Traffic.canDrive(roadman, tile, d);
    }),
    d;

  if (ways.length === 0) return null;

  d = ways[(Math.random() * ways.length) | 0];

  return [d[0], d[1]];
};

/**
 * A bus's round: from the first stop on to the nearest one not called at
 * yet, and so on - a few stops, all of them ones it can get to.
 */
Carman.prototype.round = function (first, stops) {
  var root = this.root,
    out = [first],
    left = stops.filter(function (s) {
      return s !== first;
    }),
    at = first;

  while (out.length < BUS_ROUND && left.length > 0) {
    left.sort(function (a, b) {
      return distance(at, a) - distance(at, b);
    });

    var next = left.shift();

    if (routeTo(root, at, next).length > 1) {
      out.push(next);
      at = next;
    }
  }

  return out;
};

/**
 * Takes the car off the roads for good. Whatever it is wanted for, another one
 * goes out in its place when there is room for it.
 */
Carman.prototype.remove = function (car) {
  car.unblock();

  if (car.driver !== null) {
    this.traffic.remove(car.driver);
    car.driver = null;
  }

  this.hide(car);

  if (car.slot >= 0) {
    //gone from the region it is kept in
    if (this.store.cols.kept[car.slot] >= 0)
      this.kept.mark(this.store.cols.kept[car.slot]);
    this.index.remove(car.slot);
    this.store.remove(this.store.handle(car.slot));
    this.bySlot[car.slot] = null;
    car.slot = -1;

    var i = this.agents.indexOf(car);

    if (i !== -1) this.agents.splice(i, 1);
  }

  //no more counted with the cars out
  var o = this.out.indexOf(car);

  if (o !== -1) this.out.splice(o, 1);
};

/**
 * A police car or a fire engine sent on a call (client/police: its post at
 * a scene, {road}): the nearest on its rounds within CALL_NEAR tiles - a
 * police car; a fire engine is out on none - or a new one put on the roads
 * (callOut). The car, or null when none could be.
 *
 * @param name {string} the body type: POLICE or FIRE_ENGINE
 * @param [from] {{station, start}} where a fire engine sets out from
 *        (stationStart)
 */
Carman.prototype.dispatch = function (call, name, from) {
  var best = null,
    most = CALL_NEAR + 1,
    car,
    i;

  for (i = 0; i < this.agents.length; i++) {
    car = this.agents[i];

    if (
      car.type === null ||
      car.type.name !== name ||
      car.driver === null ||
      car.call !== null ||
      car.asleep ||
      car.leaving ||
      car.fading > 0 ||
      car.stalled > 0
    )
      continue;

    var d = distance(car.driver.here(), call.road);

    if (d < most) {
      best = car;
      most = d;
    }
  }

  if (best !== null && best.answer(call)) return best;

  car = new CarAgent(this);

  if (!car.callOut(call, name, from)) {
    if (car.driver !== null) this.traffic.remove(car.driver);
    return null;
  }

  this.admit(car);

  return car;
};

/**
 * The road a police car or a fire engine pulls in at to be by a building of
 * these tiles - or a fire engine sets out from, outside its station: one of
 * the city's next to it - where the road goes straight through, if one
 * does - or a little further off (SCENE_NEAR); -1 when there is none.
 *
 * @param [taken] {number[]} roads not to pick: another's there already
 * @param [roads] {{has: function(number): boolean}} the roads to pick
 *        from: the city's in the chunks drawn if left out
 */
Carman.prototype.sceneRoad = function (tiles, taken, roads) {
  var city = roads || this.citySet(),
    best = -1,
    r,
    i,
    dx,
    dy;

  for (r = 1; r <= SCENE_NEAR; r++) {
    for (i = 0; i < tiles.length; i++) {
      var x = Terrain.extractX(tiles[i]),
        y = Terrain.extractY(tiles[i]);

      for (dx = -r; dx <= r; dx++)
        for (dy = -r; dy <= r; dy++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;

          var t = Terrain.convertToIndex(x + dx, y + dy);

          if (!city.has(t) || (taken && taken.indexOf(t) !== -1)) continue;
          if (straightTile(this.roads, t)) return t;
          if (best === -1) best = t;
        }
    }

    if (best !== -1) return best;
  }

  return -1;
};

/**
 * Where a fire engine sent on a call (client/police: its post, {road})
 * sets out from: outside the fire station of the city's nearest it - a
 * finished one, however far (sceneRoad) - and, that out where the traffic
 * is not driven (its region dormant), where its way from there comes in to
 * where it is, after as long as it takes to get there; and where it pulls
 * in: the first road of its way by what happened, short of the others'
 * there - not round a road the police shut there, nor through it: {station,
 * start, after: ms, post}. null when the city has no fire station, or none
 * with a way there.
 *
 * @param city {City} the city of what burns (core/city)
 * @param [tiles] {number[]} what happened: its post by them (call's if not)
 * @param [taken] {number[]} the roads the others there stand at
 */
Carman.prototype.stationStart = function (call, city, tiles, taken) {
  var self = this,
    buildings = city ? city.buildingService.getBuildings() : [],
    best = null,
    most = Infinity,
    i;

  for (i = 0; i < buildings.length; i++) {
    var b = buildings[i],
      data = b.data;

    if (
      !data ||
      !data.compound ||
      data.compound.footprint !== FIRE_STATION ||
      b.getState() !== BuildingState.ready ||
      b.demolishing
    )
      continue;

    var d = distance(b.tile, call.road);

    if (d < most) {
      best = b;
      most = d;
    }
  }

  if (best === null) return null;

  var station = this.sceneRoad(best.tiles(), null, {
    has: function (t) {
      return city.roads.inNetwork(t) && self.roads.getRoad(t) !== null;
    },
  });

  if (station === -1) return null;

  var route = routeTo(this.root, station, call.road, null, true),
    tm = this.root.tilesman,
    type = this.typeNamed(FIRE_ENGINE),
    end = route.length - 1;

  if (route.length < 2 || type === null) return null;

  //at the kerb where the road goes straight through, as sceneRoad
  for (i = 1; i < route.length - 1 && tiles; i++) {
    if (taken && taken.indexOf(route[i]) !== -1) {
      for (var k = i - 1; k > 1 && !straightTile(this.roads, route[k]); k--);
      if (k > 0) end = k;
      break;
    }
    if (byTiles(route[i], tiles) && straightTile(this.roads, route[i])) {
      end = i;
      break;
    }
  }
  route.length = end + 1;

  for (i = 0; i < route.length - 2; i++) {
    var key = tm.regionOf(
      Terrain.extractX(route[i]),
      Terrain.extractY(route[i]),
    );

    if (tierOf(tm.levelOf(key)) !== DORMANT) break;
  }

  return {
    station: station,
    start: route[i],
    after: (i * 1000) / (SPEED * type.speed * CALL_SPEED),
    post: route[end],
  };
};

//whether a tile is next to one of these, or on it
function byTiles(t, tiles) {
  var x = Terrain.extractX(t),
    y = Terrain.extractY(t);

  for (var i = 0; i < tiles.length; i++)
    if (
      Math.abs(Terrain.extractX(tiles[i]) - x) <= 1 &&
      Math.abs(Terrain.extractY(tiles[i]) - y) <= 1
    )
      return true;

  return false;
}

//the body type of that name, or null
Carman.prototype.typeNamed = function (name) {
  var types = this.types || [];

  for (var i = 0; i < types.length; i++)
    if (types[i].name === name) return types[i];

  return null;
};

/**
 * The roads of the city in the chunks drawn that run past a place of a kind
 * cars drive to - somewhere with work in it, a house, a house or a shop, any
 * of the city's buildings (wanted). Worked out again every so often, as roads and
 * buildings come and go.
 *
 * @param kind {string} WORK, HOME, CALL or PLACE
 * @returns {number[]}
 */
Carman.prototype.getDestinations = function (kind) {
  var found = this.destinations[kind],
    now = Date.now();

  if (
    found !== undefined &&
    now - found.at < DESTINATIONS_TTL &&
    found.drawn === this.root.tilesman.version
  )
    return found.tiles;

  var buildings = this.root.core.buildingService,
    roads = this.cityRoads(),
    tiles = [],
    tile,
    building,
    i,
    j;

  for (i = 0; i < roads.length; i++) {
    tile = roads[i];

    for (j = 0; j < DIRECTIONS.length; j++) {
      building = buildings.get(tile + DIRECTIONS[j][2]);

      if (building !== null && wanted(kind, building.data)) {
        tiles.push(tile);
        break;
      }
    }
  }

  this.destinations[kind] = {
    tiles: tiles,
    at: now,
    drawn: this.root.tilesman.version,
  };

  return tiles;
};

/**
 * The roads of the city - of any city: the roads that join its buildings
 * (core/city/cityroads inNetwork), not those that lead nowhere - the core's,
 * in the regions whose chunks are drawn. Worked out again every so often, as
 * roads and buildings come and go.
 *
 * @returns {number[]}
 */
Carman.prototype.cityRoads = function () {
  var found = this.destinations[CITY],
    now = Date.now();

  if (
    found !== undefined &&
    now - found.at < DESTINATIONS_TTL &&
    found.drawn === this.root.tilesman.version
  )
    return found.tiles;

  //the core's, in the regions whose chunks are drawn
  var list = this.root.tilesman.list,
    tiles = this.roads.cityTiles(list.items, list.count, []);

  this.destinations[CITY] = {
    tiles: tiles,
    at: now,
    set: new Set(tiles),
    drawn: this.root.tilesman.version,
  };

  return tiles;
};

//the same, as a set
Carman.prototype.citySet = function () {
  this.cityRoads();

  return this.destinations[CITY].set;
};

/**
 * A road in the chunks drawn that runs past a building of that kind, or -1
 * when there is none - where a light car setting out is put: gravel only so
 * often as its share has it (pickStart).
 */
Carman.prototype.pickRoadBy = function (kind) {
  return pickStart(this.roads, this.getDestinations(kind));
};

/**
 * A body type, picked by how common it is, out of the ones wanted.
 *
 * Whatever is short of its share goes first. Traffic only leaves the roads at
 * night - and not all of it, the buses and the light cars rather than the vans
 * - so picking purely at random would let the vans that took their places keep
 * them for good, and a city that had had one night would never see a bus again.
 *
 * @param [traffic] {number} COMMUTER, ERRAND or SHUTTLE to have one of those;
 *        leave it out for any type at all
 */
Carman.prototype.pickType = function (traffic) {
  var types = this.types,
    counts = this.countTypes(),
    short = [],
    wanted = [],
    type,
    i;

  for (i = 0; i < types.length; i++) {
    type = types[i];

    if (!allowed(type, traffic)) continue;

    wanted.push(type);

    if (counts[type.name] < (type.weight / this.totalWeight) * this.most)
      short.push(type);
  }

  return byWeight(short.length > 0 ? short : wanted);
};

//anything but a bus, unless a bus is asked for: a bus only goes out when
//there are stops for it - and never what only goes out on a call
function allowed(type, traffic) {
  if (type.onCall) return false;

  return traffic === undefined
    ? type.traffic !== SHUTTLE
    : type.traffic === traffic;
}

//one of them, the common ones more often
function byWeight(types) {
  var weight = 0,
    r,
    i;

  for (i = 0; i < types.length; i++) weight += types[i].weight;

  r = Math.random() * weight;

  for (i = 0; i < types.length - 1; i++) {
    r -= types[i].weight;

    if (r < 0) break;
  }

  return types[i];
}

/**
 * How many of each body type are out right now, by name - in the regions
 * drawn, as last counted (reconcile).
 */
Carman.prototype.countTypes = function () {
  var cars = this.out,
    counts = {},
    types = this.types,
    name,
    i;

  for (i = 0; i < types.length; i++) counts[types[i].name] = 0;

  for (i = 0; i < cars.length; i++) {
    name = cars[i].type.name;
    counts[name]++;
  }

  return counts;
};

/**
 * How many of that kind of traffic are out right now (countTypes).
 */
Carman.prototype.countTraffic = function (traffic) {
  var cars = this.out,
    n = 0;

  for (var i = 0; i < cars.length; i++) if (cars[i].traffic === traffic) n++;

  return n;
};

/**
 * How many light cars are out right now (countTypes).
 */
Carman.prototype.countLight = function () {
  var cars = this.out,
    n = 0,
    i;

  for (i = 0; i < cars.length; i++) {
    if (cars[i].traffic === COMMUTER) n++;
  }

  return n;
};

/**
 * The body types, as the generator described them at build time
 * (gfx/generated/vehicles.json), with the sprites of every colour and heading
 * - each painted the first time a car of it is drawn. No car goes out without
 * them.
 */
function loadTypes(self) {
  var sprites = self.root.sprites,
    generated = self.root.generated,
    types = [],
    total = 0,
    night = 0;

  if (generated === null) return;

  function look(f) {
    return {
      sprite: sprites.getSprite(f.sprite),
      pivotX: f.pivotX,
      pivotY: f.pivotY,
      //for its picture from straight above (seenAs)
      name: f.sprite,
    };
  }

  Object.keys(generated.vehicles).forEach(function (name) {
    //what works on building sites stays there
    if (generated.vehicles[name].street === false) return;

    var data = generated.vehicles[name],
      type = {
        name: name,
        speed: data.speed,
        //in tiles - a tile is 32 units
        length: (data.length || 13) / 32,
        width: (data.width || 6) / 32,
        weight: data.weight,
        traffic: TRAFFIC[name] !== undefined ? TRAFFIC[name] : COMMUTER,
        frames: {},
        //what is lit on it, a flash at a time: [{"x+": picture, ...}]
        lamps: null,
        //and every flash by the way it faces: {"x+": [picture, ...]}
        flashes: null,
        //the light each flash throws round it at night, 0..255, if any
        //(client/lighting)
        glows: data.glows || null,
        //out only when called out (client/police) - a fire engine
        onCall: data.onCall === true,
      };

    Object.keys(data.colors).forEach(function (color) {
      var looks = (type.frames[color] = {});

      Object.keys(data.colors[color]).forEach(function (heading) {
        var f = data.colors[color][heading],
          l = (looks[heading] = look(f));

        l.engine = f.engine;
        l.tailpipe = f.tailpipe;
      });
    });

    if (data.lamps !== undefined) {
      type.lamps = data.lamps.map(function (phase) {
        var pictures = {};

        Object.keys(phase).forEach(function (heading) {
          pictures[heading] = look(phase[heading]);
        });

        return pictures;
      });

      type.flashes = {};
      Object.keys(type.lamps[0]).forEach(function (heading) {
        type.flashes[heading] = type.lamps.map(function (phase) {
          return phase[heading];
        });
      });
    }

    types.push(type);
    total += type.weight;

    //what still runs in the small hours: the vans and the lorries,
    //the cabs and the police
    if (type.traffic === ERRAND) night += type.weight;
  });

  self.types = types;
  self.totalWeight = total;
  self.nightWeight = night;
}

/**
 * The pictures of a body type in a colour, one for each way it drives -
 * {"x+": {sprite, pivotX, pivotY}, ...} - or null when there is no such thing
 * or the vehicles are not loaded.
 */
Carman.prototype.looksOf = function (name, color) {
  var types = this.types || [],
    i;

  for (i = 0; i < types.length; i++)
    if (types[i].name === name) return types[i].frames[color] || null;

  return null;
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
//the body types sent out on a call (client/police)
Carman.POLICE = POLICE;
Carman.FIRE_ENGINE = FIRE_ENGINE;

export default Carman;
