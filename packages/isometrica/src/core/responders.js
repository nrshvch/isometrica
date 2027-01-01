/**
 * What answers a fire or a blast, as the world's agents: the fire engines of the
 * fire stations of its network's owner (core/networks) and the police - records on the world's
 * clock, as core/works' bulldozers are: called out, there, and back, done
 * whether anybody looks or not, the same for every player, saved with the
 * world. A fire engine there fights the fire (core/fire fight); a police car
 * there stands across the road, shutting it (core/closures). They go at the
 * pace the roads are driven at then (core/congestion), by the way they knew
 * when they set out, finding a road gone only when they come up to it. In
 * sight, the traffic draws them (client/responders). Skill traffic, cars.md
 * (Called out).
 */
import Terrain from "./terrain";
import BuildingState from "./buildingstate";
import ErrorCode from "./errorcode";
import Fire from "./fire";
import Closures from "./closures";
import { networkAt, networkNamed, networkOf } from "./networks";
import RoadGraph from "./roadgraph";
import * as RoadRules from "./roadrules";
import KINDS from "../data/responders";
import { Router } from "shared/route";
import { Store } from "shared/typed";

var HOUR = 3600000;

//how fast a car goes at its own pace, tiles a second (client/carman SPEED),
//and how much faster on a call, siren going
var SPEED = 1.4,
  CALL_SPEED = 1.8;

//how often the buildings are looked over for fires, and a call with nobody on
//it sent somebody again, of the world's clock, ms
var LOOK_EVERY = 1000,
  CALL_AGAIN = 4000;

//how long they stand by once a fire is put out - and the last of them is
//there - and once the last of them is at a blast, of the game's time, ms;
//and how long a blast nobody could be sent to is waited on, of the world's
//clock
var OUT_STAY = 1 * HOUR,
  BLAST_STAY = 3 * HOUR,
  BLAST_GIVE_UP = 30000;

//how far off a call a police car is sent from, tiles, out of sight there;
//how far it drives off once done; and how near a building the road it pulls
//in at is, at most
var POLICE_FROM = [16, 28],
  LEAVE_FAR = [8, 14],
  SCENE_NEAR = 3;

//how many tiles of its way ahead it sees: a road gone further on it does not
//know of yet
var WAY_LOOK = 3;

//how much time gone by a save is brought up to date for at most, ms
var MOST_AWAY = 600000;

//the most of a search for a way
var ROUTE_LIMIT = 40000;

//what one is doing: on its way there, there, on its way back to its station
//(a fire engine), driving off to be gone (a police car)
var OUT = 0,
  THERE = 1,
  BACK = 2,
  AWAY = 3;

//what was called in
var FIRE = 0,
  BLAST = 1;

//the end of a search, whichever way it comes into the tile it is going to
var END = 2 ** 40;

function kindOf(name) {
  for (var i = 0; i < KINDS.length; i++) if (KINDS[i].name === name) return i;

  return -1;
}

var ENGINE = kindOf("firetruck"),
  POLICE = kindOf("police"),
  //what every call is sent of its own accord
  SENT = [POLICE, ENGINE];

function X(t) {
  return Terrain.extractX(t);
}

function Y(t) {
  return Terrain.extractY(t);
}

function distance(a, b) {
  var dx = X(a) - X(b),
    dy = Y(a) - Y(b);

  return Math.sqrt(dx * dx + dy * dy);
}

/**
 * @param world {Logic} its networks, buildings, roads, closures and clock
 */
function Responders(world) {
  this.world = world;
  this.kinds = KINDS;
  //its own count of the world's clock, ms (#tick)
  this.clock = 0;
  this.looked = 0;
  this.roads = new RoadGraph(world);
  this.router = Router(1024);
  //a row a car out: its name (Logic#name), kind (data/responders), what
  //it is doing (OUT...) and since when, game time; the fire station it is
  //from and its space there (a fire engine) or -1; the call it is on (the
  //building's tile) and the road it pulls in at there; where it is, tiles,
  //and how far along its way (an index into it, and a share of the next
  //step); where its way goes - a road, and a fire station's space after
  //it (tail) or -1; the road it shuts (-1 for none); how fast it goes now, tiles a
  //second; and when it was last stepped, of the clock
  this.store = Store(
    {
      name: Float64Array,
      kind: Uint8Array,
      phase: Uint8Array,
      since: Float64Array,
      station: Float64Array,
      spot: Uint8Array,
      call: Float64Array,
      post: Float64Array,
      x: Float64Array,
      y: Float64Array,
      pos: Float64Array,
      goal: Float64Array,
      tail: Float64Array,
      shuts: Float64Array,
      speed: Float64Array,
      at: Float64Array,
    },
    8,
  );
  //its way by slot, tiles; and, not knowing a way, where it has been
  this.routes = [];
  this.tried = [];
  //what was called in, by the building's tile: Call
  this.calls = new Map();
}

Responders.OUT = OUT;
Responders.THERE = THERE;
Responders.BACK = BACK;
Responders.AWAY = AWAY;
Responders.FIRE = FIRE;
Responders.BLAST = BLAST;
Responders.ENGINE = ENGINE;
Responders.POLICE = POLICE;
Responders.SPEED = SPEED;
Responders.CALL_SPEED = CALL_SPEED;
Responders.OUT_STAY = OUT_STAY;

/**
 * Something called in: a building on fire, or blown up - the road by it the
 * police pull in at, what of it there was, who is sent and who is there.
 */
function Call(kind, tile, tiles, network, at, clock) {
  this.kind = kind;
  this.tile = tile;
  this.tiles = tiles;
  //the id of the network it is answered by
  this.network = network;
  //when it was called in, game time - and of the world's clock
  this.at = at;
  this.calledAt = clock;
  //a fire: when it started; whether it was fought, and when it was put out
  //(game time, -1 not)
  this.fire = -1;
  this.fought = false;
  this.out = -1;
  //where each kind pulls in (-1 none yet), the name of the one sent (-1
  //none), when one was last sent (clock), and when the last of them got
  //there (game time, -1 not yet)
  this.posts = KINDS.map(function () {
    return -1;
  });
  this.cars = KINDS.map(function () {
    return -1;
  });
  this.sent = KINDS.map(function () {
    return -Infinity;
  });
  this.arrived = -1;
}

//the game's time now, ms
function now(self) {
  return self.world.time.now;
}

//whether a tile is this world's to work: every tile, but in a share's
function owned(self, tile) {
  var owns = self.world.owns;

  return owns === null || owns === undefined || owns(tile);
}

/**
 * Moves the clock on, ms: every car driven on as far as it gets, and now
 * and then the buildings looked over for fires and every call seen to.
 */
Responders.prototype.tick = function (dt) {
  var store = this.store;

  this.clock += dt;
  this.looked += dt;

  for (var i = store.count - 1; i >= 0; i--) {
    var slot = store.live[i];

    advance(this, slot, this.clock);
  }

  if (this.looked >= LOOK_EVERY) {
    this.looked = 0;
    look(this);
  }
};

/**
 * Brings them on by ms of time gone by at once - a save opened again, a page
 * back in sight (Logic#away).
 */
Responders.prototype.catchUp = function (ms) {
  var by = Math.min(MOST_AWAY, ms > 0 ? ms : 0),
    store = this.store;

  if (by === 0) return;

  this.clock += by;
  for (var i = store.count - 1; i >= 0; i--)
    advance(this, store.live[i], this.clock);
  look(this);
};

/**
 * A building blown up (core/blast explode): the police and a fire engine
 * called to it, by the network of whoever blew it up - nobody, for none.
 *
 * @param tile {number} its corner
 * @param tiles {number[]} what of it went up
 * @param owner {number} (core/networks)
 */
Responders.prototype.blast = function (tile, tiles, owner) {
  var network = networkNamed(this.world, owner);

  if (network === null || !owned(this, tile) || this.calls.has(tile)) return;

  var call = new Call(
    BLAST,
    tile,
    tiles.slice(),
    network.id,
    now(this),
    this.clock,
  );

  call.posts[POLICE] = sceneRoad(this, tiles, network);
  this.calls.set(tile, call);
};

/**
 * One of a kind sent to what was called in at tile, from start - for what is
 * sent another way than the fire stations and the police: a fire
 * helicopter, a game's own (data/responders: by the roads, or straight over
 * them to the building). Fighting fires, it fights this one as an engine
 * does (core/fire fight).
 *
 * @returns {number} its name, or -1: nothing called in there, no such
 *          kind, or no way there
 */
Responders.prototype.dispatch = function (name, start, tile) {
  var call = this.calls.get(tile),
    kind = kindOf(name);

  if (call === undefined || kind === -1) return -1;

  var roads = KINDS[kind].roads,
    post = roads ? call.posts[POLICE] : tile,
    route = roads ? findWay(this, start, -1, post, null) : [start, post];

  if (post === -1 || route.length < 2) return -1;

  var slot = add(this, {
    kind: kind,
    station: -1,
    spot: 0,
    call: tile,
    post: post,
    route: route,
  });

  call.cars[kind] = this.store.cols.name[slot];

  return call.cars[kind];
};

//how many there are out
Responders.prototype.count = function () {
  return this.store.count;
};

/**
 * How many of a fire station's engines are out, by its tile.
 */
Responders.prototype.outOf = function (station) {
  var store = this.store,
    cols = store.cols,
    n = 0;

  for (var i = 0; i < store.count; i++)
    if (cols.station[store.live[i]] === station) n++;

  return n;
};

/**
 * Whether a fire station's space (0, 1, ...) is empty, its engine out.
 */
Responders.prototype.spotOut = function (station, spot) {
  var store = this.store,
    cols = store.cols;

  for (var i = 0; i < store.count; i++) {
    var slot = store.live[i];

    if (cols.station[slot] === station && cols.spot[slot] === spot) return true;
  }

  return false;
};

/**
 * Where a fire station's engines stand, by space: the tiles of its apron, a
 * tile of it next to the road it comes out onto, the nearest first - or
 * none for no road.
 *
 * @param station {Building}
 * @param network {Network} (core/networks)
 * @returns {{road: number, spots: number[]}|null}
 */
Responders.prototype.apronOf = function (station, network) {
  var road = stationRoad(this, station, network);

  if (road === -1) return null;

  var tiles = station
    .tiles()
    .slice()
    .sort(function (a, b) {
      return distance(a, road) - distance(b, road) || a - b;
    });

  return { road: road, spots: tiles.slice(0, Math.min(2, tiles.length)) };
};

//------------------------------------------------------------------ calls

//every fire of a network's a call, once; and each call seen to - somebody sent
//to it, or, it over, everybody sent back
function look(self) {
  var t = now(self),
    networks = self.world.networks,
    buildings = self.world.buildings.all,
    i;

  for (i = 0; i < networks.length; i++) {
    for (var k = 0; k < buildings.length; k++) {
      var b = buildings[k];

      //nearly all of them, and nothing read of one but whether it burns
      if (!Fire.alight(b, t)) continue;
      if (self.calls.has(b.tile) || !owned(self, b.tile)) continue;
      if (Fire.of(b, t) === null) continue;
      if (networkOf(self.world, b) !== networks[i]) continue;

      var call = new Call(
        FIRE,
        b.tile,
        b.tiles(),
        networks[i].id,
        t,
        self.clock,
      );

      call.fire = b.fire;
      call.posts[POLICE] = sceneRoad(self, call.tiles, networks[i]);
      self.calls.set(b.tile, call);
    }
  }

  //no call on, as nearly always: nothing to see to
  if (self.calls.size === 0) return;

  var over = [];

  self.calls.forEach(function (call) {
    if (!going(self, call, t)) over.push(call);
    else send(self, call);
  });

  for (i = 0; i < over.length; i++) {
    standDown(self, over[i]);
    self.calls.delete(over[i].tile);
  }
}

//whether a call is still on: a fire till it is out - put out, a while
//after, and after the last of them got there; a blast till they have stood
//by a while once the last of them got there - or, none to be had, given up
function going(self, call, t) {
  if (call.kind === FIRE) {
    if (call.out >= 0) return t - Math.max(call.out, call.arrived) < OUT_STAY;

    var b = self.world.buildingService.get(call.tile);

    return b !== null && b.fire === call.fire && Fire.of(b, t) !== null;
  }

  if (call.arrived < 0)
    return (
      call.cars.some(function (c) {
        return c !== -1;
      }) || self.clock - call.calledAt < BLAST_GIVE_UP
    );

  return t - call.arrived < BLAST_STAY;
}

//somebody of each kind sent to a call that has nobody of it, now and then
function send(self, call) {
  if (call.posts[POLICE] === -1) return;

  var network = networkNamed(self.world, call.network);

  if (network === null) return;

  for (var n = 0; n < SENT.length; n++) {
    var k = SENT[n];

    if (call.cars[k] !== -1 || self.clock - call.sent[k] < CALL_AGAIN) continue;
    //a fire fought: no other engine for it
    if (k === ENGINE && call.fought) continue;

    call.sent[k] = self.clock;

    var slot =
      k === ENGINE
        ? sendEngine(self, call, network)
        : sendPolice(self, call, network);

    if (slot !== -1) call.cars[k] = self.store.cols.name[slot];
  }
}

/**
 * A fire engine sent to a call from the nearest of its network's fire stations
 * that reaches it (data/civic station reach) with an engine in and a way
 * there by its roads - not one on an island. It pulls in where its
 * way first comes by the building, short of the police's road. -1 for none.
 */
function sendEngine(self, call, network) {
  var buildings = self.world.buildings.all,
    stations = [],
    i;

  for (i = 0; i < buildings.length; i++) {
    var b = buildings[i],
      station = b.data && b.data.station;

    if (
      !station ||
      b.getState() !== BuildingState.ready ||
      b.demolishing ||
      !owned(self, b.tile) ||
      distance(b.tile, call.tile) > station.reach ||
      self.outOf(b.tile) >= station.engines ||
      networkOf(self.world, b) !== network
    )
      continue;

    stations.push(b);
  }

  stations.sort(function (a, b) {
    return (
      distance(a.tile, call.tile) - distance(b.tile, call.tile) ||
      a.tile - b.tile
    );
  });

  for (i = 0; i < stations.length; i++) {
    var apron = self.apronOf(stations[i], network);

    if (apron === null) continue;

    var way = findWay(self, apron.road, -1, call.posts[POLICE], null);

    if (way.length === 0) continue;

    var spot = 0;

    while (spot < apron.spots.length && self.spotOut(stations[i].tile, spot))
      spot++;
    if (spot >= apron.spots.length) continue;

    var end = postOn(self, way, call),
      route = [apron.spots[spot]].concat(way.slice(0, end + 1));

    call.posts[ENGINE] = route[route.length - 1];

    return add(self, {
      kind: ENGINE,
      station: stations[i].tile,
      spot: spot,
      call: call.tile,
      post: call.posts[ENGINE],
      route: route,
    });
  }

  return -1;
}

//where on its way a fire engine pulls in: the first road of it by the
//building, short of the police's road - not round it nor through it - at
//the kerb where the road goes straight; its end if none
function postOn(self, way, call) {
  var police = call.posts[POLICE],
    end = way.length - 1;

  for (var i = 1; i < way.length - 1; i++) {
    if (way[i] === police) {
      for (var k = i - 1; k > 1 && !straight(self.roads, way[k]); k--);

      return k > 0 ? k : end;
    }
    if (byTiles(way[i], call.tiles) && straight(self.roads, way[i])) return i;
  }

  //short of the police's road, at its end
  return way[end] === police && end > 1 ? end - 1 : end;
}

/**
 * A police car sent to a call from out of sight: a road of its network's
 * POLICE_FROM tiles off, one of them by chance - the same for everybody -
 * with a way to it. -1 for none.
 */
function sendPolice(self, call, network) {
  var roads = network.tiles(),
    near = [],
    i;

  for (i = 0; i < roads.length; i++) {
    var d = distance(roads[i], call.posts[POLICE]);

    if (d >= POLICE_FROM[0] && d <= POLICE_FROM[1] && owned(self, roads[i]))
      near.push(roads[i]);
  }

  //none that far: the furthest there are
  if (near.length === 0)
    near = roads
      .filter(function (t) {
        return owned(self, t) && t !== call.posts[POLICE];
      })
      .sort(function (a, b) {
        return (
          distance(b, call.posts[POLICE]) - distance(a, call.posts[POLICE]) ||
          a - b
        );
      })
      .slice(0, 8);

  near.sort(function (a, b) {
    return a - b;
  });

  for (var n = 0; n < Math.min(4, near.length); n++) {
    var pick = Math.floor(
        self.world.chance(call.tile, n, call.at, 7) * near.length,
      ),
      start = near[Math.min(pick, near.length - 1)],
      way = findWay(self, start, -1, call.posts[POLICE], null);

    if (way.length < 2) continue;

    return add(self, {
      kind: POLICE,
      station: -1,
      spot: 0,
      call: call.tile,
      post: call.posts[POLICE],
      route: way,
    });
  }

  return -1;
}

//everybody on a call over sent back, or off to be gone
function standDown(self, call) {
  for (var k = 0; k < KINDS.length; k++) {
    var slot = slotNamed(self, call.cars[k]);

    if (slot !== -1) goBack(self, slot);
  }
}

function slotNamed(self, name) {
  if (name === -1) return -1;

  var store = self.store,
    cols = store.cols;

  for (var i = 0; i < store.count; i++)
    if (cols.name[store.live[i]] === name) return store.live[i];

  return -1;
}

//a car done with its call: a fire engine back to its station, a police
//car off a way to be gone - or gone at once, with no way to go
function goBack(self, slot) {
  var cols = self.store.cols,
    here = hereOf(self, slot),
    network =
      networkOfCall(self, cols.call[slot]) || networkAt(self.world, here),
    route = [];

  openUp(self, slot);
  cols.since[slot] = now(self);

  if (cols.station[slot] !== -1) {
    var station = self.world.buildingService.get(cols.station[slot]),
      apron =
        station !== null && network !== null
          ? self.apronOf(station, network)
          : null;

    if (apron !== null && apron.spots.length > cols.spot[slot]) {
      route = findWay(self, here, headingOf(self, slot), apron.road, null);
      if (route.length > 0) route.push(apron.spots[cols.spot[slot]]);
    }
    if (route.length > 1) {
      cols.phase[slot] = BACK;
      setRoute(self, slot, route);
      return;
    }
  }

  route = awayFrom(self, slot, here, network);
  if (route.length < 2) {
    remove(self, slot);
    return;
  }

  cols.phase[slot] = AWAY;
  setRoute(self, slot, route);
}

//a way off from where it is to a road of the network's LEAVE_FAR tiles off
function awayFrom(self, slot, here, network) {
  if (network === null) return [];

  var roads = network.tiles(),
    far = [],
    cols = self.store.cols;

  for (var i = 0; i < roads.length; i++) {
    var d = distance(roads[i], here);

    if (d >= LEAVE_FAR[0] && d <= LEAVE_FAR[1] && owned(self, roads[i]))
      far.push(roads[i]);
  }

  far.sort(function (a, b) {
    return a - b;
  });

  for (var n = 0; n < Math.min(4, far.length); n++) {
    var pick = Math.floor(
        self.world.chance(here, cols.name[slot], cols.since[slot], 11 + n) *
          far.length,
      ),
      way = findWay(self, here, headingOf(self, slot), far[pick], null);

    if (way.length > 1) return way;
  }

  return [];
}

function networkOfCall(self, tile) {
  var call = self.calls.get(tile);

  return call ? networkNamed(self.world, call.network) : null;
}

//------------------------------------------------------------------ driving

/**
 * Brings a car up to time on the clock: driving on along its way, as far as
 * it gets; there, what it does there.
 */
function advance(self, slot, to) {
  var cols = self.store.cols,
    dt = to - cols.at[slot];

  cols.at[slot] = to;
  if (dt <= 0 || cols.phase[slot] === THERE) {
    if (cols.phase[slot] === THERE) cols.speed[slot] = 0;
    return;
  }

  drive(self, slot, dt);
}

//how fast it goes onto tile now, tiles a second
function paceOnto(self, slot, tile) {
  var cols = self.store.cols,
    kind = KINDS[cols.kind[slot]],
    pace = SPEED * kind.speed * (cols.phase[slot] === OUT ? CALL_SPEED : 1);

  if (!kind.roads) return pace;

  var road = self.roads.getRoad(tile);

  if (road !== null) pace *= RoadRules.paceOf(road.data);

  return pace * self.world.congestion.pace(tile, now(self));
}

function drive(self, slot, dt) {
  var cols = self.store.cols,
    route = self.routes[slot],
    pos = cols.pos[slot];

  while (dt > 0 && pos < route.length - 1) {
    var i = Math.floor(pos),
      a = route[i],
      b = route[i + 1],
      step = distance(a, b) || 1,
      pace = paceOnto(self, slot, b),
      left = (i + 1 - pos) * step,
      can = (pace * dt) / 1000;

    cols.speed[slot] = pace;

    if (can < left) {
      pos += can / step;
      dt = 0;
      break;
    }

    pos = i + 1;
    dt -= (left / pace) * 1000;
    cols.pos[slot] = pos;
    place(self, slot);

    //on a new tile: what it sees of its way ahead
    if (!wayOn(self, slot)) {
      route = self.routes[slot];
      pos = cols.pos[slot];
      if (route === null) return;
    }
  }

  cols.pos[slot] = pos;
  place(self, slot);

  if (pos >= route.length - 1) arrive(self, slot);
}

//where it is from how far along its way, tiles
function place(self, slot) {
  var cols = self.store.cols,
    route = self.routes[slot],
    pos = cols.pos[slot],
    i = Math.min(Math.floor(pos), route.length - 1),
    f = pos - i,
    a = route[i],
    b = i + 1 < route.length ? route[i + 1] : a;

  cols.x[slot] = X(a) + (X(b) - X(a)) * f;
  cols.y[slot] = Y(a) + (Y(b) - Y(a)) * f;
}

//the tile it is on, or got to last
function hereOf(self, slot) {
  var route = self.routes[slot];

  return route[
    Math.min(Math.floor(self.store.cols.pos[slot]), route.length - 1)
  ];
}

//the way it is going on its tile, an index into RoadRules.DIRECTIONS, or -1
function headingOf(self, slot) {
  var route = self.routes[slot],
    i = Math.floor(self.store.cols.pos[slot]);

  if (i < 1 || i >= route.length) return -1;

  return wayIndex(route[i - 1], route[i]);
}

function wayIndex(from, to) {
  var dx = X(to) - X(from),
    dy = Y(to) - Y(from),
    dirs = RoadRules.DIRECTIONS;

  for (var k = 0; k < dirs.length; k++)
    if (dirs[k][0] === dx && dirs[k][1] === dy) return k;

  return -1;
}

/**
 * What it sees of its way from the tile it has come to: the next few tiles
 * still there to be driven (a road gone further on it does not know of
 * yet). Not: a way from here found again - or, none known, the next tile
 * tried toward where it is going, as anybody lost does; nothing at all to
 * try, it gives up its call. Whether its way stands.
 */
function wayOn(self, slot) {
  var cols = self.store.cols,
    route = self.routes[slot],
    i = Math.floor(cols.pos[slot]),
    kind = KINDS[cols.kind[slot]];

  if (!kind.roads || i === 0) return true;

  for (var k = i; k < Math.min(route.length - 1, i + WAY_LOOK); k++) {
    var a = route[k],
      b = route[k + 1],
      w = wayIndex(a, b);

    //the apron of a fire station, at either end, is no road
    if (self.roads.getRoad(b) === null && k + 1 === route.length - 1) continue;
    if (w !== -1 && RoadRules.canDrive(self.roads, a, RoadRules.DIRECTIONS[w]))
      continue;

    return findAgain(self, slot);
  }

  return true;
}

//a way found again from where it is to where it is going (goal) - or, none
//known, the next tile tried toward it, not one tried already, as anybody
//lost does; nothing at all to try, it gives up
function findAgain(self, slot) {
  var cols = self.store.cols,
    here = hereOf(self, slot),
    goal = cols.goal[slot],
    tail = cols.tail[slot],
    tried = self.tried[slot] || (self.tried[slot] = new Set()),
    way = findWay(self, here, headingOf(self, slot), goal, null);

  tried.add(here);

  if (way.length === 0) {
    var w = headingOf(self, slot),
      next = self.router.toward(
        here * 5 + (w === -1 ? 4 : w),
        END,
        graphFor(self, goal, null),
        {
          has: function (node) {
            return node !== END && tried.has(Math.floor(node / 5));
          },
        },
      );

    if (next === -1 || next === END) {
      giveUp(self, slot);
      return false;
    }
    self.routes[slot] = [here, Math.floor(next / 5)];
    cols.pos[slot] = 0;
    place(self, slot);
    return false;
  }

  self.tried[slot] = null;
  if (tail !== -1) way.push(tail);
  setRoute(self, slot, way);

  return false;
}

//a car with nowhere to go: gone, and its call sent another
function giveUp(self, slot) {
  var cols = self.store.cols,
    call = self.calls.get(cols.call[slot]);

  if (call !== undefined)
    for (var k = 0; k < KINDS.length; k++)
      if (call.cars[k] === cols.name[slot]) call.cars[k] = -1;

  remove(self, slot);
}

//a way to go: where it goes the last road of it, and what is after that
//if it is no road (a fire station's space)
function setRoute(self, slot, route) {
  var cols = self.store.cols,
    last = route[route.length - 1],
    road = route.length < 2 || self.roads.getRoad(last) !== null;

  self.routes[slot] = route;
  self.tried[slot] = null;
  cols.goal[slot] = road ? last : route[route.length - 2];
  cols.tail[slot] = road ? -1 : last;
  cols.pos[slot] = 0;
  place(self, slot);
}

//at the end of its way: on a call, there; back at its station, in; driven
//off, gone
function arrive(self, slot) {
  var cols = self.store.cols,
    phase = cols.phase[slot];

  //got to the end of a way tried toward where it goes, not there yet
  if (self.tried[slot]) {
    findAgain(self, slot);
    return;
  }

  if (phase === BACK || phase === AWAY) {
    remove(self, slot);
    return;
  }
  if (phase !== OUT) return;

  var call = self.calls.get(cols.call[slot]),
    kind = KINDS[cols.kind[slot]],
    t = now(self);

  //its call over meanwhile: straight back
  if (call === undefined) {
    goBack(self, slot);
    return;
  }

  cols.phase[slot] = THERE;
  cols.since[slot] = t;
  cols.speed[slot] = 0;

  call.arrived = t;

  if (kind.shuts) shut(self, slot);
  if (kind.fights && call.kind === FIRE && !call.fought) fight(self, call, t);
}

//a police car across the road it stands on, shutting it both ways along
//the road
function shut(self, slot) {
  var cols = self.store.cols,
    tile = hereOf(self, slot),
    w = headingOf(self, slot),
    axis = w === -1 ? 1 : RoadRules.DIRECTIONS[w][0] !== 0 ? 1 : 2;

  self.world.closures.shut(tile, Closures.across(axis), cols.name[slot]);
  cols.shuts[slot] = tile;
}

function openUp(self, slot) {
  var cols = self.store.cols;

  if (cols.shuts[slot] === -1) return;

  self.world.closures.open(cols.shuts[slot], cols.name[slot]);
  cols.shuts[slot] = -1;
}

//the fire of a call fought, by whoever fights fires (core/fire)
function fight(self, call, t) {
  var b = self.world.buildingService.get(call.tile),
    fire = b !== null ? Fire.of(b, t) : null;

  call.fought = true;
  if (fire !== null && fire.fight(t) === ErrorCode.NONE) call.out = t;
}

//------------------------------------------------------------------ ways

//the road graph for a search to goal (any way into it), round the tiles
//of avoid (a Set, or null), from a tile it came into going way `from`
function graphFor(self, goal, avoid) {
  var roads = self.roads,
    dirs = RoadRules.DIRECTIONS,
    gx = X(goal),
    gy = Y(goal);

  return {
    limit: ROUTE_LIMIT,
    next: function (node, out) {
      var tile = Math.floor(node / 5),
        came = node - tile * 5;

      if (tile === goal) {
        out.push(END);
        return out;
      }

      var turns = came === 4 || RoadRules.joins(roads, tile) !== 2;

      for (var k = 0; k < dirs.length; k++) {
        //never back the way it came where the road just goes on
        if (!turns && k === (came ^ 1)) continue;
        if (!RoadRules.canDrive(roads, tile, dirs[k])) continue;

        var to = RoadRules.nextTo(roads, tile, dirs[k]);

        if (avoid !== null && avoid.has(to)) continue;
        if (!owned(self, to)) continue;
        out.push(to * 5 + k);
      }

      return out;
    },
    cost: function (a, b) {
      return b === END ? 0 : 1;
    },
    h: function (node) {
      if (node === END) return 0;

      var tile = Math.floor(node / 5);

      return Math.abs(X(tile) - gx) + Math.abs(Y(tile) - gy);
    },
  };
}

/**
 * The way from a road tile to another, both in it, by the roads as they are
 * now - empty for none. It turns back only where a car can.
 *
 * @param from {number} the way it is going on start (RoadRules.DIRECTIONS),
 *        or -1 for not yet
 */
function findWay(self, start, from, goal, avoid) {
  if (start === goal) return [start];

  var nodes = self.router.find(
      start * 5 + (from === -1 ? 4 : from),
      END,
      graphFor(self, goal, avoid),
      [],
    ),
    out = [];

  for (var i = 0; i < nodes.length; i++)
    if (nodes[i] !== END) out.push(Math.floor(nodes[i] / 5));

  return out;
}

Responders.prototype.findWay = function (start, goal) {
  return findWay(this, start, -1, goal, null);
};

//whether a tile is next to one of these, or on it
function byTiles(t, tiles) {
  for (var i = 0; i < tiles.length; i++)
    if (Math.abs(X(tiles[i]) - X(t)) <= 1 && Math.abs(Y(tiles[i]) - Y(t)) <= 1)
      return true;

  return false;
}

//whether the road on a tile goes straight through it - along x or along y,
//both ways, and nowhere else
function straight(roads, t) {
  var dirs = RoadRules.DIRECTIONS,
    mask = 0;

  for (var k = 0; k < dirs.length; k++) {
    var d = dirs[k];

    if (
      RoadRules.canDrive(roads, t, d) ||
      RoadRules.canDrive(
        roads,
        RoadRules.nextTo(roads, t, d),
        RoadRules.back(d),
      )
    )
      mask |= 1 << k;
  }

  return mask === 3 || mask === 12;
}

//a road of a network's, finished, by tiles, as near
//as there is (SCENE_NEAR), where the road goes straight through if one
//does; -1 for none
var NEAR = [];

function sceneRoad(self, tiles, network) {
  var best = -1;

  for (var r = 1; r <= SCENE_NEAR; r++) {
    for (var i = 0; i < tiles.length; i++) {
      for (var dx = -r; dx <= r; dx++)
        for (var dy = -r; dy <= r; dy++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;

          NEAR.length = 0;
          self.world.terrain.near(tiles[i], dx, dy, NEAR);
          for (var n = 0; n < NEAR.length; n++) {
            var t = NEAR[n];

            if (
              !network.has(t) ||
              self.roads.getRoad(t) === null ||
              !owned(self, t)
            )
              continue;
            if (straight(self.roads, t)) return t;
            if (best === -1) best = t;
          }
        }
    }

    if (best !== -1) return best;
  }

  return -1;
}

//the road a fire station's engines come out onto: one of the network's by it
function stationRoad(self, station, network) {
  return sceneRoad(self, station.tiles(), network);
}

//------------------------------------------------------------------ rows

function add(self, d) {
  var store = self.store,
    slot = store.slot(store.add()),
    cols = store.cols;

  cols.name[slot] =
    d.name > 0 ? self.world.keepName(d.name) : self.world.name();
  cols.kind[slot] = d.kind;
  cols.phase[slot] = d.phase === undefined ? OUT : d.phase;
  cols.since[slot] = d.since === undefined ? now(self) : d.since;
  cols.station[slot] = d.station;
  cols.spot[slot] = d.spot;
  cols.call[slot] = d.call;
  cols.post[slot] = d.post;
  cols.shuts[slot] = d.shuts === undefined ? -1 : d.shuts;
  cols.speed[slot] = 0;
  cols.at[slot] = self.clock;
  setRoute(self, slot, d.route);
  cols.pos[slot] = d.pos || 0;
  place(self, slot);

  return slot;
}

function remove(self, slot) {
  openUp(self, slot);
  self.store.remove(self.store.handle(slot));
  self.routes[slot] = null;
  self.tried[slot] = null;
}

/**
 * What is out and what was called in, as it goes into the world's save
 * (core/persistence/citypersistence): game times as they are, and each
 * car's way as it knows it.
 */
Responders.prototype.save = function () {
  var store = this.store,
    cols = store.cols,
    cars = [],
    calls = [];

  for (var i = 0; i < store.count; i++) {
    var slot = store.live[i];

    cars.push([
      cols.name[slot],
      KINDS[cols.kind[slot]].name,
      cols.phase[slot],
      cols.since[slot],
      cols.station[slot],
      cols.spot[slot],
      cols.call[slot],
      cols.post[slot],
      cols.pos[slot],
      cols.shuts[slot],
      this.routes[slot].slice(),
    ]);
  }

  this.calls.forEach(function (c) {
    calls.push([
      c.kind,
      c.tile,
      c.tiles.slice(),
      c.network,
      c.at,
      c.fire,
      c.fought,
      c.out,
      c.posts.slice(),
      c.cars.slice(),
      c.arrived,
    ]);
  });

  return { cars: cars, calls: calls, shut: this.world.closures.save() };
};

/**
 * Puts them back the way #save left them, brought on by the time since, ms.
 *
 * @param data {Object|null} what #save gave, or null for none
 */
Responders.prototype.load = function (data, away) {
  var self = this;

  data = data || {};
  this.world.closures.load(data.shut || []);

  (data.calls || []).forEach(function (c) {
    var call = new Call(c[0], c[1], c[2].slice(), c[3], c[4], self.clock);

    call.fire = c[5];
    call.fought = c[6];
    call.out = c[7];
    call.posts = c[8].slice();
    call.cars = c[9].slice();
    call.arrived = c[10];
    self.calls.set(call.tile, call);
  });

  (data.cars || []).forEach(function (r) {
    var kind = kindOf(r[1]);

    if (kind === -1 || !Array.isArray(r[10]) || r[10].length === 0) return;

    add(self, {
      name: r[0],
      kind: kind,
      phase: r[2],
      since: r[3],
      station: r[4],
      spot: r[5],
      call: r[6],
      post: r[7],
      pos: r[8],
      shuts: r[9],
      route: r[10].slice(),
    });
  });

  this.catchUp(away);
};

export default Responders;
