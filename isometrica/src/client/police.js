import engine from "engine";
import Events from "events";
import Core from "../core/main";
import CoreBuilding from "../core/building";
import Carman from "./carman";

var Terrain = Core.Terrain;

/*
 * The police and the fire engines called out to what happens in the city: a
 * building set on fire - by the player or by itself, a blast's damage - or
 * blown up. A police car rushes there, siren going (client/audio/soundman
 * sirens), and stands across the road by it, shutting it to the traffic,
 * siren going still; a fire engine from the city's fire station, if it has
 * one, pulls in at the kerb beside it - there in time, it puts the fire out
 * (core/city putOut), too late, it stands by as it burns. They stay till the
 * fire is out, or a while after a blast; then they are gone - a fire engine
 * back to its station first. What is near a scene already is the same call.
 * The cars are the traffic's (client/carman dispatch, CarAgent answer,
 * block); this keeps the calls. Skill traffic, cars.md.
 */

var HOUR = 3600000;

//what is sent to every call, by body type (client/carman dispatch) - and
//which of them is the fire engine
var UNITS = [Carman.POLICE, Carman.FIRE_ENGINE],
  ENGINE = 1;

//how often the buildings on fire and the calls are looked over, ms
var LOOK_EVERY = 1000,
  //a blast: how long they stand by once the last of them is there - and a
  //fire once it is put out - of the game's time, ms
  BLAST_STAY = 3 * HOUR,
  OUT_STAY = 1 * HOUR,
  //what happens this near a call's road, tiles, is that call
  SAME_SCENE = 6,
  //how often a call with no car of a kind on it is sent one again, ms - and
  //how long a blast is waited on before it is given up, no car to be had
  CALL_AGAIN = 4000,
  BLAST_GIVE_UP = 30000;

function manhattan(a, b) {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}

/**
 * A call: where the police and the fire engine go - the road they pull in
 * at (Carman sceneRoad), each its own (posts) - what happened there, and
 * the cars sent.
 */
function Scene(road, x, y, posts, city, tiles) {
  this.road = road;
  this.x = x;
  this.y = y;
  //what of the building it is
  this.tiles = tiles;
  //the city of what happened (core/city): its fire station's engine comes
  this.city = city;
  //where the fire engine sets out from (Carman stationStart), and when, real
  //time - its station out where the traffic is not driven, so long after
  this.from = null;
  this.due = 0;
  //{kind: "fire"|"blast", tile, fire, key, at}
  this.incidents = [];
  //where each of UNITS is sent, {road} - the call it is on (CarAgent
  //call); the car sent, and whether it is there
  this.posts = posts;
  this.cars = UNITS.map(function () {
    return null;
  });
  this.there = UNITS.map(function () {
    return false;
  });
  //when the last of them got there, of the game's time; and when one of
  //each was last sent, real time
  this.arrived = null;
  this.sent = UNITS.map(function () {
    return -Infinity;
  });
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
 * A building blown up (client/buildman explode): the police and the fire
 * engine called to it.
 *
 * @param tile {number} the building's
 * @param tiles {number[]} what of it went up
 * @param city {City} its city (core/city)
 */
Police.prototype.blast = function (tile, tiles, city) {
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
    city,
  );
};

/**
 * Something called in: onto the call already near it, or a new one - none
 * where there is no road of the city's by it to pull in at.
 */
Police.prototype.report = function (incident, tiles, city) {
  var carman = this.root.carman,
    road = carman ? carman.sceneRoad(tiles) : -1,
    scene = null;

  this.known.set(incident.key, null);
  if (road === -1) return;

  var where = { x: Terrain.extractX(road), y: Terrain.extractY(road) };

  for (var i = 0; i < this.scenes.length && scene === null; i++)
    if (manhattan(this.scenes[i], where) <= SAME_SCENE) scene = this.scenes[i];

  if (scene === null) {
    scene = new Scene(
      road,
      where.x,
      where.y,
      posts(carman, road, tiles),
      city || null,
      tiles,
    );
    this.scenes.push(scene);
  }

  //a fire: whether the fire engine has tried to put it out, is putting it
  //out (the world's answer awaited), and when it was out, game time
  incident.tried = incident.putting = false;
  incident.out = null;
  scene.incidents.push(incident);
  this.known.set(incident.key, scene);
};

//where each of UNITS pulls in at a new call: the first at the road found,
//each after it at another by the building if there is one - not on top of
//one another at the kerb
function posts(carman, road, tiles) {
  var taken = [];

  return UNITS.map(function () {
    var r = taken.length === 0 ? road : carman.sceneRoad(tiles, taken);

    if (r === -1) r = road;
    taken.push(r);

    return { road: r };
  });
}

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
        model.getCity(),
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

    var u, car;

    //a car taken off the roads, or put somewhere else: another sent
    for (u = 0; u < UNITS.length; u++) {
      car = scene.cars[u];

      if (car !== null && (car.slot < 0 || car.call !== scene.posts[u])) {
        scene.cars[u] = null;
        scene.there[u] = false;
      }
    }

    if (scene.incidents.length === 0) {
      scene.cars.forEach(function (c) {
        if (c !== null) c.standDown();
      });
      return false;
    }

    for (u = 0; u < UNITS.length; u++) {
      if (scene.cars[u] === null && self.clock - scene.sent[u] >= CALL_AGAIN) {
        var sent =
          u === ENGINE ? sendEngine(self, scene) : send(self, scene, u);

        //a fire engine on its way out of sight is not sent again meanwhile
        if (sent !== undefined) {
          scene.sent[u] = self.clock;
          scene.cars[u] = sent;
        }
      }

      car = scene.cars[u];

      if (car !== null && car.onScene && !scene.there[u]) {
        scene.there[u] = true;
        scene.arrived = now;
      }
    }

    //the fire engine there: every fire of the call put out, if it is not
    //too late (core/city putOut) - the world says
    if (scene.there[ENGINE])
      scene.incidents.forEach(function (inc) {
        if (inc.kind === "fire" && !inc.tried) putOut(self, inc);
      });

    return true;
  });
}

//the car of UNITS[u] sent to a scene, or null when none could be
function send(self, scene, u) {
  return self.root.carman.dispatch(scene.posts[u], UNITS[u]);
}

//the fire engine sent to a scene from the city's fire station - or none,
//the city having none (null); undefined while it is on its way out where
//the traffic is not driven, to come in where its way does (scene due), or
//waiting for room to come out
function sendEngine(self, scene) {
  var carman = self.root.carman;

  if (scene.from === null) {
    scene.from = carman.stationStart(
      scene.posts[ENGINE],
      scene.city,
      scene.tiles,
      scene.posts.slice(0, ENGINE).map(function (p) {
        return p.road;
      }),
    );
    if (scene.from === null) return null;
    scene.due = self.clock + scene.from.after;
    //its post where its way comes by first (stationStart)
    scene.posts[ENGINE] = { road: scene.from.post };
  }

  if (self.clock < scene.due) return undefined;

  var car = carman.dispatch(scene.posts[ENGINE], UNITS[ENGINE], scene.from);

  //no room outside the station just now (the engine is long): looked at
  //again the next time round; sent again later, it sets out afresh
  if (car === null) return undefined;
  scene.from = null;

  return car;
}

//a fire's put out (client/buildman putOut), once: in time, the call stays
//on a while (OUT_STAY); too late, the fire burns on, the call with it
function putOut(self, inc) {
  inc.tried = inc.putting = true;
  self.root.buildman.putOut(inc.tile, function (error) {
    inc.putting = false;
    if (error === 0) inc.out = self.now();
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

//whether what was called in is going on still: a fire till it is out - put
//out, a while after; a blast till they have stood by a while once the last
//of them got there - or, none to be had, given up
function going(self, scene, inc, now) {
  if (inc.kind === "fire")
    return inc.out !== null
      ? now - inc.out < OUT_STAY
      : inc.putting || burning(self, inc.key, now);

  if (scene.arrived === null)
    return (
      scene.cars.some(function (c) {
        return c !== null;
      }) || self.clock - inc.at < BLAST_GIVE_UP
    );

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
