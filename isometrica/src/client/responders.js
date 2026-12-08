import engine from "engine";
import Core from "../core/main";
import CoreResponders from "../core/responders";
import BuildingState from "../core/buildingstate";
import Config from "./config";
import View from "./view";
import RenderLayer from "./renderlayer";
import Carman from "./carman";
import BuildingView from "./buildingview";
import { NEAR, VIEW } from "shared/interest";

var Terrain = Core.Terrain;

/*
 * The world's police cars and fire engines on screen (core/responders: the
 * world decides where they go and what they do, the same for every
 * player). Each record near the camera is drawn as a car of the traffic's
 * (Carman#responder) driving its record's way, kept up with it - faster
 * when it falls behind, slower when it gets ahead (band) - the cars ahead
 * of it pulling over for its siren; standing where its record stands,
 * across the road where it shuts it. A fire station's engines at home
 * stand on its apron, a picture each, gone while that one is out. Skill
 * traffic, cars.md (Called out).
 */

//how much faster a view goes for every tile it is behind its record - or
//slower ahead of it - and the least and the most of its own pace it goes
var BAND = 0.35,
  BAND_LEAST = 0.25,
  BAND_MOST = 2.2;

//how far a view may be off its record, tiles, before it is put where the
//record is: out of sight, and in sight - one stuck in a jam the record is
//not
var JUMP = 4,
  JUMP_SEEN = 12;

//how far ahead of a siren the cars in its way pull over, tiles, and how
//many of them
var MAKE_WAY = 4,
  MAKE_WAY_CARS = 3;

//how often the fire stations in sight are looked over, ms
var STATIONS_EVERY = 500;

//the body type of a fire station's engines (data/responders)
var ENGINE = "firetruck",
  ENGINE_COLOR = "red";

//how much nearer the camera an engine at home is drawn from than the tile
//it stands on, world units: just after that tile's piece of its station,
//far short of the tile in front (CameraComponent#depthAxes, seat)
var NEARER = 1;

var OUT = CoreResponders.OUT,
  THERE = CoreResponders.THERE;

function Responders(root) {
  this.root = root;
  //the world's records (core/responders)
  this.world = root.core.responders || null;
  //the view of each record near the camera, by the record's name: a car of
  //the traffic's (CarAgent)
  this.views = new Map();
  //views whose records are gone, on to where their way ends (finish)
  this.finishing = [];
  //the engines at home, by the fire station's tile: a picture by space,
  //null for none there
  this.parked = new Map();
  //the way the camera looked when they were seated: its depth axes and the
  //world onto the screen along the ground (seat)
  this.sight = new Float64Array(6).fill(NaN);
  this.looked = STATIONS_EVERY;
  this.seen = new Set();
}

Responders.prototype.init = function () {
  var go = new engine.GameObject("responders");

  go.addComponent(new RespondersScript(this));
  this.root.game.logic.world.addGameObject(go);
};

//how near the camera a point is, tiles: its region's level (shared/interest)
function levelAt(self, x, y) {
  var tm = self.root.tilesman;

  return tm.levelOf(tm.regionOf(Math.round(x), Math.round(y)));
}

//the road its way goes to, of a record: the last of it, but a fire
//station's space after it
function goalOf(world, slot) {
  return world.store.cols.goal[slot];
}

//how far a record has to go yet, tiles, to the road its way goes to
function recordLeft(world, slot) {
  var cols = world.store.cols,
    route = world.routes[slot];

  return Math.max(
    0,
    route.length - 1 - cols.pos[slot] - (cols.tail[slot] !== -1 ? 1 : 0),
  );
}

//how far a view has to go yet, tiles, along what is left of its way
function viewLeft(driver) {
  var wps = driver.wps,
    x = driver.x,
    y = driver.y,
    n = 0;

  for (var i = driver.target; i < wps.length; i++) {
    n += Math.abs(wps[i].x - x) + Math.abs(wps[i].y - y);
    x = wps[i].x;
    y = wps[i].y;
  }

  return n;
}

/**
 * Every record near the camera drawn, driven after its record; the views
 * of those gone on to the end of their way; the cars in the way of a siren
 * pulled over; and the engines at home on their stations' aprons.
 */
function tick(self, dt) {
  var carman = self.root.carman,
    world = self.world;

  if (!carman || carman.types === null || world === null) return;

  var store = world.store,
    cols = store.cols,
    seen = self.seen;

  seen.clear();

  for (var i = 0; i < store.count; i++) {
    var slot = store.live[i],
      name = cols.name[slot],
      agent = self.views.get(name);

    seen.add(name);

    //taken off the roads by the traffic (Carman remove)
    if (agent !== undefined && agent.slot < 0) {
      self.views.delete(name);
      agent = undefined;
    }

    var near = levelAt(self, cols.x[slot], cols.y[slot]) >= NEAR;

    if (agent === undefined) {
      if (near) show(self, slot, false);
      continue;
    }

    //out of sight, the record goes on by itself
    if (!near && levelAt(self, agent.driver.x, agent.driver.y) < NEAR) {
      drop(self, name, agent);
      continue;
    }

    follow(self, slot, agent);
  }

  //records gone: their views on to where their way ends, gone there
  self.views.forEach(function (agent, name) {
    if (seen.has(name)) return;

    self.views.delete(name);
    if (agent.slot < 0) return;
    agent.finish();
    if (agent.slot >= 0) self.finishing.push(agent);
  });

  self.finishing = self.finishing.filter(function (agent) {
    if (agent.slot < 0) return false;
    if (levelAt(self, agent.driver.x, agent.driver.y) >= NEAR) return true;

    carman.remove(agent);
    return false;
  });

  self.views.forEach(function (agent) {
    if (agent.siren() && !agent.onScene) makeWay(agent);
  });

  //seated the way the camera looks now (seat)
  var moved = looks(self);

  self.looked += dt;
  if (self.looked >= STATIONS_EVERY) {
    self.looked = 0;
    stations(self);
  }
  self.parked.forEach(function (spaces) {
    spaces.forEach(function (p) {
      if (p === null) return;
      if (moved) seat(self, p);
      facing(self, p);
    });
  });
}

//whether the camera has turned, or looks from above or from the side again,
//since the engines at home were seated
function looks(self) {
  var camera = self.root.camera.camera,
    D = camera.depthAxes,
    M = camera.getWorldToScreen(),
    moved = false;

  moved = see(self.sight, 0, D[0]) || moved;
  moved = see(self.sight, 1, D[2]) || moved;
  moved = see(self.sight, 2, M[0]) || moved;
  moved = see(self.sight, 3, M[1]) || moved;
  moved = see(self.sight, 4, M[8]) || moved;
  moved = see(self.sight, 5, M[9]) || moved;

  return moved;
}

function see(sight, i, v) {
  if (sight[i] === v) return false;
  sight[i] = v;
  return true;
}

/**
 * A record's view put on the roads where the record is - on a road, not on
 * its fire station's apron yet - driving the rest of its way; on its last
 * tile, standing there.
 *
 * @param force {boolean} put there even with something in the way
 */
function show(self, slot, force) {
  var world = self.world,
    cols = world.store.cols,
    kind = world.kinds[cols.kind[slot]],
    route = world.routes[slot],
    roads = self.root.carman.roads,
    at = Math.min(Math.floor(cols.pos[slot]), route.length - 1),
    way = [];

  if (!kind.roads || roads.getRoad(route[at]) === null) return null;

  for (var k = at; k < route.length && roads.getRoad(route[k]) !== null; k++)
    way.push(route[k]);

  var din = at > 0 ? stepOf(route[at - 1], route[at]) : null,
    agent = self.root.carman.responder(
      kind.name,
      way,
      din,
      force || cols.phase[slot] === THERE,
    );

  if (agent === null) return null;

  agent.responder = cols.name[slot];
  agent.followed = route;
  agent.goal = goalOf(world, slot);
  agent.station = cols.station[slot];
  agent.spot = cols.station[slot] !== -1 ? cols.spot[slot] : -1;
  agent.calling = cols.phase[slot] === OUT;
  self.views.set(agent.responder, agent);

  return agent;
}

//the way from one tile to the next one, [dx, dy] - or null for one not
//next to it
function stepOf(from, to) {
  var dx = Terrain.extractX(to) - Terrain.extractX(from),
    dy = Terrain.extractY(to) - Terrain.extractY(from);

  return Math.abs(dx) + Math.abs(dy) === 1 ? [dx, dy] : null;
}

//a view let go of, its record out of sight
function drop(self, name, agent) {
  self.views.delete(name);
  self.root.carman.remove(agent);
}

/**
 * A view kept to its record: the record's new way taken from where the view
 * is (headFor); its siren going as the record's would; across the road
 * where the record shuts it; and as fast as keeps it up with the record -
 * or, too far off, put where the record is.
 */
function follow(self, slot, agent) {
  var world = self.world,
    cols = world.store.cols,
    phase = cols.phase[slot],
    route = world.routes[slot],
    driver = agent.driver;

  if (driver === null) return;

  agent.calling = phase === OUT || (phase === THERE && cols.shuts[slot] !== -1);

  if (route !== agent.followed) {
    agent.followed = route;
    if (!agent.headFor(goalOf(world, slot))) {
      replace(self, slot, agent);
      return;
    }
  }

  if (agent.onScene) {
    if (phase === THERE && cols.shuts[slot] !== -1) agent.standAcross();
    return;
  }

  var gap = viewLeft(driver) - recordLeft(world, slot),
    seen = levelAt(self, driver.x, driver.y) >= VIEW;

  if (Math.abs(gap) > (seen ? JUMP_SEEN : JUMP)) {
    replace(self, slot, agent);
    return;
  }

  agent.band =
    (phase === OUT ? CoreResponders.CALL_SPEED : 1) *
    Math.min(BAND_MOST, Math.max(BAND_LEAST, 1 + BAND * gap));
}

//a view put where its record is now
function replace(self, slot, agent) {
  drop(self, agent.responder, agent);
  show(self, slot, true);
}

/**
 * The cars in a siren's way - the one it keeps its distance from, and the
 * ones in front of that, near - pulled over to the kerb where they can be
 * (CarAgent makeWay).
 */
function makeWay(agent) {
  var driver = agent.driver,
    d = driver.leader;

  for (var n = 0; d !== null && n < MAKE_WAY_CARS; n++, d = d.leader) {
    if (Math.abs(d.x - driver.x) + Math.abs(d.y - driver.y) > MAKE_WAY) break;
    if (d.owner && d.owner.car) d.owner.car.makeWay();
  }
}

/* --- The engines at home ------------------------------------------------- */

/**
 * Every fire station in sight with its engines at home drawn on its apron,
 * one to a space (data/civic station bays) - not those out, nor one on its
 * way out still in sight; and the pictures of those no longer in sight, or
 * out, let go of.
 */
function stations(self) {
  var world = self.world,
    cities = self.root.core.cities.getCities(),
    found = new Set();

  for (var c = 0; c < cities.length; c++) {
    var buildings = cities[c].buildingService.getBuildings();

    for (var i = 0; i < buildings.length; i++) {
      var b = buildings[i],
        station = b.data && b.data.station;

      if (
        !station ||
        !station.bays ||
        b.getState() !== BuildingState.ready ||
        b.demolishing ||
        levelAt(self, Terrain.extractX(b.tile), Terrain.extractY(b.tile)) < VIEW
      )
        continue;

      found.add(b.tile);

      var spaces = self.parked.get(b.tile);

      if (spaces === undefined) {
        spaces = station.bays.map(function () {
          return null;
        });
        self.parked.set(b.tile, spaces);
      }

      for (var k = 0; k < spaces.length; k++) {
        var home = !world.spotOut(b.tile, k) && !viewOf(self, b.tile, k);

        if (home && spaces[k] === null) spaces[k] = park(self, b, k);
        else if (!home && spaces[k] !== null) {
          spaces[k].destroy();
          spaces[k] = null;
        }
      }
    }
  }

  self.parked.forEach(function (spaces, tile) {
    if (found.has(tile)) return;

    spaces.forEach(function (p) {
      if (p !== null) p.destroy();
    });
    self.parked.delete(tile);
  });
}

//whether a view of a station's engine in that space is about, driving
function viewOf(self, station, spot) {
  var on = false;

  self.views.forEach(function (a) {
    if (a.station === station && a.spot === spot) on = true;
  });
  self.finishing.forEach(function (a) {
    if (a.station === station && a.spot === spot) on = true;
  });

  return on;
}

/**
 * The picture of an engine standing in a space of a fire station's apron:
 * where its bay is on the station's picture (data/civic station bays,
 * pixels as painted, facing its front), turned the way the station is.
 */
function park(self, building, k) {
  var data = building.data,
    bay = data.station.bays[k],
    turns = building.rotation & 3,
    X = (data.sizeX || 1) * 32,
    Y = (data.sizeY || 1) * 32,
    at = [
      [bay[0], bay[1]],
      [bay[1], X - bay[0]],
      [X - bay[0], Y - bay[1]],
      [Y - bay[1], bay[0]],
    ][turns],
    //its front, -y as painted, a quarter turn at a time
    h = [0, -1];

  for (var t = 0; t < turns; t++) h = [h[1], -h[0]];

  var pictures = self.root.carman.looksOf(ENGINE, ENGINE_COLOR);

  if (pictures === null) return null;

  var go = new engine.GameObject("parked engine"),
    renderer = new Carman.VehicleRenderer();

  renderer.layer = RenderLayer.buildingsLayer;
  renderer.lamps = undefined;
  go.addComponent(renderer);
  go.looks = pictures;
  go.hx = h[0];
  go.hy = h[1];
  go.heading = null;
  go.fromAbove = false;
  go.x = Terrain.extractX(building.tile) + at[0] / 32 - 0.5;
  go.y = Terrain.extractY(building.tile) + at[1] / 32 - 0.5;
  //the tile it stands on, wholly (data/civic station bays), and the level
  //its station stands on
  go.tileX = Math.round(go.x);
  go.tileY = Math.round(go.y);
  go.z =
    BuildingView.drawnAt(
      data,
      building.tile,
      building.rotation,
      building.surface,
    ).z * Config.tileZStep;
  go.frame = null;
  go.shiftX = 0;
  go.shiftY = 0;

  seat(self, go);
  facing(self, go);
  self.root.game.logic.world.addGameObject(go);

  return go;
}

/**
 * Where an engine at home is drawn from: the order things are drawn in is
 * by where each is drawn from (CameraComponent#depthAxes), and a station is
 * drawn a piece a tile (client/buildingview) - so from NEARER in front of
 * the tile it stands on, along the depth axes, after that tile's piece and
 * the ones behind and beside it, before the ones in front; its picture
 * moved back on the screen by as much (its pivot), to show where it stands.
 * Seen from above, as it stands.
 */
function seat(self, go) {
  var T = Config.tileSize,
    D = self.sight,
    x = go.x * T,
    z = go.y * T,
    along = D[0] * D[0] + D[1] * D[1],
    k =
      along > 0
        ? (D[0] * (go.tileX * T - x) + D[1] * (go.tileY * T - z) - NEARER) /
          along
        : 0,
    dx = D[0] * k,
    dz = D[1] * k;

  go.transform.setPosition(x + dx, go.z, z + dz);
  //the screen's x and y of a step dx, dz along the ground
  go.shiftX = D[2] * dx + D[4] * dz;
  go.shiftY = D[3] * dx + D[5] * dz;
  if (go.frame !== null) pivot(go);
}

function pivot(go) {
  go.spriteRenderer.pivotX = go.frame.pivotX + go.shiftX;
  go.spriteRenderer.pivotY = go.frame.pivotY + go.shiftY;
}

//a parked engine's picture the way it faces as it is seen now, the camera
//turned (client/view)
function facing(self, go) {
  var heading = View.heading(View.headingOf(go.hx, go.hy)),
    look = go.looks[heading];

  if (look === undefined) return;
  if (heading === go.heading && View.top() === go.fromAbove) return;

  var frame = Carman.seenAs(self.root.sprites, look);

  go.heading = heading;
  go.fromAbove = View.top();
  go.frame = frame;
  go.spriteRenderer.setSprite(frame.sprite);
  pivot(go);
}

function RespondersScript(responders) {
  engine.Component.call(this);
  this.responders = responders;
}

RespondersScript.prototype = Object.create(engine.Component.prototype);
RespondersScript.prototype.profileName = "responders";

RespondersScript.prototype.tick = function (time) {
  tick(this.responders, time.dt);
};

export default Responders;
