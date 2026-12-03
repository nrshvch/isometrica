import engine from "engine";
import Events from "events";
import Core from "../core/main";
import CoreBuilding from "../core/building";

var Terrain = Core.Terrain;

/*
 * The police called out to what happens in the city: a building set on fire
 * - by the player or by itself, a blast's damage - or blown up. A police car
 * rushes there, its siren going (client/audio/soundman sirens), pulls in at
 * the kerb by it and stands by, its lamp going: till the fire is out, or a
 * while after a blast; then it is gone. What is near a scene already is the
 * same call. The cars are the traffic's (client/carman dispatch, CarAgent
 * answer); this keeps the calls. Skill traffic, cars.md.
 */

var HOUR = 3600000;

//how often the buildings on fire and the calls are looked over, ms
var LOOK_EVERY = 1000,
  //a blast: how long the police stand by once there, of the game's time, ms
  BLAST_STAY = 3 * HOUR,
  //what happens this near a call's road, tiles, is that call
  SAME_SCENE = 6,
  //how often a call with no car on it is sent one again, ms - and how long
  //a blast is waited on before it is given up, no car to be had
  CALL_AGAIN = 4000,
  BLAST_GIVE_UP = 30000;

function manhattan(a, b) {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}

/**
 * A call: where the police go - the road they pull in at (Carman
 * sceneRoad) - what happened there, and the car sent.
 */
function Scene(road, x, y) {
  this.road = road;
  this.x = x;
  this.y = y;
  //{kind: "fire"|"blast", tile, fire, key, at}
  this.incidents = [];
  this.car = null;
  //when the car got there, of the game's time; and when one was last sent,
  //real time
  this.arrived = null;
  this.sent = -Infinity;
}

function Police(root) {
  this.root = root;
  this.scenes = [];
  //what has been called in, by key: its scene
  this.known = new Map();
  this.look = LOOK_EVERY;
  //real time, ms
  this.clock = 0;
}

Police.prototype.init = function () {
  var self = this,
    go = new engine.GameObject("police"),
    service = this.root.core.buildingService;

  go.addComponent(new PoliceScript(this));
  this.root.game.logic.world.addGameObject(go);

  //a building set on fire: looked for at once
  Events.on(service, service.events.buildingUpdated, function () {
    self.look = LOOK_EVERY;
  });
};

//the game's time now, ms - as the fires go by it (client/fires now)
Police.prototype.now = function () {
  var fires = this.root.fires;

  return fires ? fires.now() : this.root.core.time.now;
};

/**
 * A building blown up (client/buildman explode): the police called to it.
 *
 * @param tile {number} the building's
 * @param tiles {number[]} what of it went up
 */
Police.prototype.blast = function (tile, tiles) {
  var now = this.now();

  this.report(
    {
      kind: "blast",
      tile: tile,
      fire: null,
      key: "b" + tile + ":" + now,
      at: this.clock,
    },
    tiles,
  );
};

/**
 * Something called in: onto the call already near it, or a new one - none
 * where there is no road of the city's by it to pull in at.
 */
Police.prototype.report = function (incident, tiles) {
  var carman = this.root.carman,
    road = carman ? carman.sceneRoad(tiles) : -1,
    scene = null;

  this.known.set(incident.key, null);
  if (road === -1) return;

  var where = { x: Terrain.extractX(road), y: Terrain.extractY(road) };

  for (var i = 0; i < this.scenes.length && scene === null; i++)
    if (manhattan(this.scenes[i], where) <= SAME_SCENE) scene = this.scenes[i];

  if (scene === null) {
    scene = new Scene(road, where.x, where.y);
    this.scenes.push(scene);
  }

  scene.incidents.push(incident);
  this.known.set(incident.key, scene);
};

/**
 * Every building on fire in the chunks drawn called in, once a fire; and
 * each call seen to - sent a car if it has none, over once nothing of it
 * is left going.
 */
function look(self) {
  var views = self.root.buildman.getBuildingViews(),
    now = self.now();

  views.forEach(function (b) {
    var model = b.data;

    if (!model || !alight(model, now)) return;

    var key = "f" + model.tile + ":" + model.fire;

    if (!self.known.has(key))
      self.report(
        {
          kind: "fire",
          tile: model.tile,
          fire: model.fire,
          key: key,
          at: self.clock,
        },
        model.tiles(),
      );
  });

  //a fire turned away from (no road by it) is forgotten once it is out
  self.known.forEach(function (scene, key) {
    if (scene === null && key.charAt(0) === "f" && !burning(self, key, now))
      self.known.delete(key);
  });

  self.scenes = self.scenes.filter(function (scene) {
    scene.incidents = scene.incidents.filter(function (inc) {
      var on = going(self, scene, inc, now);

      if (!on) self.known.delete(inc.key);

      return on;
    });

    var car = scene.car;

    //the car taken off the roads, or put somewhere else: another sent
    if (car !== null && (car.slot < 0 || car.call !== scene))
      car = scene.car = null;

    if (scene.incidents.length === 0) {
      if (car !== null) car.standDown();
      return false;
    }

    if (car === null && self.clock - scene.sent >= CALL_AGAIN) {
      scene.sent = self.clock;
      scene.car = self.root.carman.dispatch(scene);
    }

    if (scene.car !== null && scene.car.onScene && scene.arrived === null)
      scene.arrived = now;

    return true;
  });
}

//whether a building is on fire still - burning, or what is left of it
//(core/building BURNS, REMAINS) - not smouldering
function alight(model, now) {
  return (
    typeof model.fire === "number" &&
    !model.demolishing &&
    now >= model.fire &&
    now - model.fire < CoreBuilding.REMAINS
  );
}

//whether the fire of a key ("f<tile>:<when>") is burning still, in the
//world
function burning(self, key, now) {
  var at = key.indexOf(":"),
    tile = Number(key.slice(1, at)),
    fire = Number(key.slice(at + 1)),
    model = self.root.core.buildingService.get(tile);

  return model !== null && model.fire === fire && alight(model, now);
}

//whether what was called in is going on still: a fire till it is out; a
//blast till the police have stood by a while - or, none to be had, given up
function going(self, scene, inc, now) {
  if (inc.kind === "fire") return burning(self, inc.key, now);

  if (scene.arrived === null)
    return scene.car !== null || self.clock - inc.at < BLAST_GIVE_UP;

  return now - scene.arrived < BLAST_STAY;
}

function PoliceScript(police) {
  engine.Component.call(this);
  this.police = police;
}

PoliceScript.prototype = Object.create(engine.Component.prototype);
PoliceScript.prototype.profileName = "police";

PoliceScript.prototype.tick = function (time) {
  var police = this.police;

  police.clock += time.dt;
  police.look += time.dt;

  if (police.look >= LOOK_EVERY) {
    police.look = 0;
    look(police);
  }
};

export default Police;
