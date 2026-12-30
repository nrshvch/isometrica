/**
 * The traffic testbed: the game's own traffic.js on roads and cars of our
 * choosing, no city, no pictures, counting what goes wrong.
 * See packages/isometrica/.claude/skills/traffic/SKILL.md (Testing).
 */
import Traffic from "../../src/view/traffic/traffic.js";
import Terrain from "../../src/core/terrain.js";
import * as RoadRules from "../../src/core/roadrules.js";
import Closures from "../../src/core/closures.js";

//the kinds of vehicle, as the game has them (shared/gen/vehicles): how long
//and wide, tiles, and how fast, of SPEED tiles a second
export var TYPES = {
  car: { length: 13 / 32, width: 6 / 32, speed: 1 },
  small: { length: 11 / 32, width: 6 / 32, speed: 1 },
  van: { length: 13 / 32, width: 6.5 / 32, speed: 0.9 },
  lorry: { length: 17 / 32, width: 7 / 32, speed: 0.75 },
  truck: { length: 21 / 32, width: 7 / 32, speed: 0.75 },
  bus: { length: 25 / 32, width: 7.5 / 32, speed: 0.7 },
};

var SPEED = 1.4,
  //how often a car sees whether it would be better off in the other lane
  //of a one-way road, ms (client/carman)
  LANE_EVERY = Traffic.Driver.LANE_EVERY,
  //how long a car standing in the traffic is locked, if it is in a ring of
  //them each waiting on the next, ms
  LOCKED_AFTER = 8000,
  //a road shut: how often a car looks at the next few tiles of its way,
  //ms, how far ahead it sees one and how long it remembers it (client/
  //carman findWay); and how long one already on a tile as it is shut has to
  //get off it, ms
  LOOK_EVERY = 1000,
  SHUT_SEEN = Traffic.Driver.SHUT_SEEN,
  SHUT_KEPT = Traffic.Driver.SHUT_KEPT,
  SHUT_GRACE = 1000,
  //how many tiles about the roads one goes that has given up for a road
  //shut (client/carman WANDER_TILES)
  WANDER_TILES = 6;

//the tiles of a way ahead, as a car looks at them (Bed#sees)
var ahead = [];

//a number 0..1 for each call, the same ones for the same seed
function seeded(seed) {
  var s = seed >>> 0 || 1;

  return function () {
    s = (s + 0x6d2b79f5) | 0;

    var t = Math.imul(s ^ (s >>> 15), 1 | s);

    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;

    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ------------------------------------------------------------------------
 * The roads
 * --------------------------------------------------------------------- */

//one-way roads in a map drawn as text: the way each goes, -x, -y, +x, +y
var ARROWS = { "<": 0, "^": 1, ">": 2, v: 3 };

/**
 * Roads to drive: [x, y, way, height, ramp, stop, material] each - way -1
 * for both ways, else 0..3 for -x, -y, +x, +y; height a number for a flat
 * road, or the four heights of its corners; ramp 1..4 for a ramp, 0 for
 * none (client/road profile); stop 1 for a bus stop on it; material
 * "cobble" or "gravel", asphalt unless said (core/roadrules paceOf).
 */
export function World(roads) {
  var map = new Map();

  roads.forEach(function (r) {
    var tile = Terrain.convertToIndex(r[0], r[1]),
      h = r[3] || 0,
      surface = Array.isArray(h) ? h : [h, h, h, h];

    map.set(tile, {
      tile: tile,
      x: r[0],
      y: r[1],
      way: r[2],
      stop: !!r[5],
      typeCode: r[4] ? r[4] : 91111,
      material: r[6] || "asphalt",
      data: {
        tile: tile,
        look: Object.assign(
          r[2] >= 0 ? { way: r[2] } : {},
          r[6] ? { material: r[6] } : {},
        ),
      },
      surface: function () {
        return surface;
      },
    });
  });

  this.map = map;
  this.roads = roads;
  this.tiles = Array.from(map.keys());
  this.roadman = {
    getRoad: function (tile) {
      return map.get(tile) || null;
    },
  };

  var xs = roads.map(function (r) {
      return r[0];
    }),
    ys = roads.map(function (r) {
      return r[1];
    });

  this.box = [
    Math.min.apply(null, xs),
    Math.min.apply(null, ys),
    Math.max.apply(null, xs),
    Math.max.apply(null, ys),
  ];
}

/**
 * A world from a map drawn as text, a row a line: # a road both ways, S
 * one with a bus stop, c one of cobbles, g one of gravel, < ^ > v a one-way
 * road going -x, -y, +x, +y - the
 * first line the lowest y, the first column the lowest x - anything else
 * nothing. Its tiles start at (x0, y0).
 */
World.fromText = function (rows, x0, y0) {
  var roads = [];

  x0 = x0 === undefined ? 1000 : x0;
  y0 = y0 === undefined ? 1000 : y0;

  rows.forEach(function (row, j) {
    for (var i = 0; i < row.length; i++) {
      var c = row[i];

      if (c === "#") roads.push([x0 + i, y0 + j, -1, 0, 0, 0]);
      else if (c === "S") roads.push([x0 + i, y0 + j, -1, 0, 0, 1]);
      else if (c === "c") roads.push([x0 + i, y0 + j, -1, 0, 0, 0, "cobble"]);
      else if (c === "g") roads.push([x0 + i, y0 + j, -1, 0, 0, 0, "gravel"]);
      else if (ARROWS[c] !== undefined)
        roads.push([x0 + i, y0 + j, ARROWS[c], 0, 0, 0]);
    }
  });

  return new World(roads);
};

World.prototype.tileAt = function (x, y) {
  return Terrain.convertToIndex(x, y);
};

World.prototype.xy = function (tile) {
  return [Terrain.extractX(tile), Terrain.extractY(tile)];
};

/**
 * How many roads a tile is joined up with, whichever way they are driven -
 * 1 a dead end, 2 a road going on, 3 or 4 a junction.
 */
World.prototype.joins = function (tile) {
  return Traffic.joins(this.roadman, tile);
};

//whether the road goes straight through a tile: two roads joined to it,
//across from each other
World.prototype.straight = function (tile) {
  var roadman = this.roadman,
    ways = Traffic.DIRECTIONS.filter(function (d) {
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
};

World.prototype.stops = function () {
  var out = [];

  this.map.forEach(function (r) {
    if (r.stop) out.push(r.tile);
  });

  return out;
};

/* ------------------------------------------------------------------------
 * The bed
 * --------------------------------------------------------------------- */

/**
 * The traffic on a world, driven a step at a time (Bed#step), and what has
 * gone wrong with it (Bed#report).
 *
 * @param world {World}
 * @param [seed] {number} for whatever is picked at random - the same seed,
 *        the same run
 */
export function Bed(world, seed) {
  this.world = world;
  this.traffic = new Traffic(world.roadman);
  this.random = seeded(seed || 1);
  this.now = 0;
  this.cars = [];
  this.nextId = 1;
  this.log = [];
  this.counts = {
    arrived: 0,
    uturns: { junction: 0, deadEnd: 0, road: 0, shut: 0 },
    badTurns: [],
    noRoute: [],
    overlaps: [],
    locks: [],
    unplaced: 0,
    //a road shut: how many times one was seen ahead, cars driven onto
    //one, and given up on getting where they were going for one
    sawShut: 0,
    intoShut: [],
    gaveUp: 0,
  };
  //roads shut (core/closures), and since when, by tile
  this.closures = new Closures();
  this.shutAt = new Map();
  this.overlapping = new Map();
  //the kerb spots parked in, or to be, by tile
  this.spots = new Map();
  this.checkedAt = 0;
}

Bed.prototype.note = function (text) {
  this.log.push(Math.round(this.now / 100) / 10 + "s " + text);
  if (this.log.length > 400) this.log.shift();
};

//the way from start to end, coming into start going `from` - not into the
//roads in `shut`, the ones a car knows are shut (Traffic.route)
Bed.prototype.route = function (start, from, end, shut) {
  var roadman = this.world.roadman;

  return Traffic.route(
    start,
    from || null,
    end,
    function (tile, out) {
      return Traffic.neighbours(roadman, tile, out);
    },
    shut,
  );
};

/**
 * Shuts a road, [x, y] or a tile - every side of it, or those in sides
 * (core/closures) - or opens it again (open).
 */
Bed.prototype.shut = function (at, sides) {
  var tile = tileOf(this.world, at);

  this.closures.shut(tile, sides === undefined ? 15 : sides, "bed");
  this.shutAt.set(tile, this.now);
};

Bed.prototype.open = function (at) {
  var tile = tileOf(this.world, at);

  this.closures.open(tile, "bed");
  this.shutAt.delete(tile);
};

//a road tile at random, other than `not`
Bed.prototype.anyTile = function (not) {
  var tiles = this.world.tiles,
    t;

  do t = tiles[(this.random() * tiles.length) | 0];
  while (t === not && tiles.length > 1);

  return t;
};

function tileOf(world, at) {
  return Array.isArray(at) ? world.tileAt(at[0], at[1]) : at;
}

/**
 * Puts a vehicle on the roads.
 *
 * @param spec {Object}
 *        type {string} one of TYPES - "car" unless said
 *        at {number[]|number} where it starts, [x, y] or a tile
 *        to {Array} where it goes, one place after another - [x, y] or
 *          tiles; none for anywhere at random, on and on
 *        then {string} at the last of them: "stop" standing in its lane
 *          (unless said), "park" pulled in at the kerb, "gone" off the
 *          roads, "again" on to anywhere at random, parking a while
 *          between
 *        bus {boolean} a bus going round `to` - the stops - for ever,
 *          standing at each a while, in its lane, to be gone round
 *        dwell {number} how long it stands at a stop, or parks, ms
 *        lanes {boolean} false to keep to the right lane of one-way roads
 * @returns {Object|null} the car, or null where there was no room for it or
 *          no way from there
 */
Bed.prototype.add = function (spec) {
  var world = this.world,
    traffic = this.traffic,
    type = TYPES[spec.type || "car"],
    self = this,
    car = {
      id: this.nextId++,
      spec: spec,
      type: spec.type || "car",
      goals: (spec.to || []).map(function (g) {
        return tileOf(world, g);
      }),
      goal: 0,
      legs: 0,
      stood: 0,
      mostStood: 0,
      dwell: 0,
      sinceLane: 0,
      done: false,
      passed: 0,
      //the roads it has seen shut, and when (sees); the shut one it was on
      //as it was shut (step)
      seen: null,
      sinceLook: 0,
      caught: -1,
    };

  car.bus = !!spec.bus;
  car.lanes = spec.lanes !== false && !car.bus;
  car.driver = new Traffic.Driver(traffic, type.length, type.width, {
    nearEnd: function () {
      self.nearEnd(car);
    },
    end: function () {
      self.end(car);
    },
  });
  car.driver.v0 = SPEED * type.speed;

  var start = tileOf(world, spec.at);

  if (world.roadman.getRoad(start) === null) return null;
  if (car.goals.length === 0) car.goals.push(this.anyTile(start));

  var route = this.route(start, null, car.goals[0]);

  //anywhere at random it can get to
  for (var k = 0; route.length < 2 && !spec.to && k < 8; k++)
    route = this.route(start, null, (car.goals[0] = this.anyTile(start)));

  if (route.length < 2) {
    this.counts.noRoute.push({ car: car.id, from: start, to: car.goals[0] });
    return null;
  }

  var wps = Traffic.routeWaypoints(
    route,
    null,
    this.parksAt(car, 0),
    car.lanes,
  );

  if (!traffic.roomAt(wps[0].tile, wps[0].x, wps[0].y, car.driver.length)) {
    this.counts.unplaced++;
    return null;
  }

  traffic.add(car.driver);
  car.driver.setPath(wps);
  this.ends(car, 0);
  car.driver.v = car.driver.v0 * 0.5;
  traffic.enter(car.driver);
  this.cars.push(car);
  this.note("#" + car.id + " " + car.type + " on");

  return car;
};

//whether it pulls in at the kerb at the end of leg i - only where the road
//goes straight on, not in a junction or round a bend, where what turns
//would cut through it
//- nor where another is parked, or going to park
Bed.prototype.parksAt = function (car, i) {
  var last = i >= car.goals.length - 1 && !this.endless(car),
    tile = car.goals[i],
    taken = this.spots.get(tile);

  if (
    car.bus ||
    !((last && car.spec.then === "park") || car.spec.then === "again") ||
    !this.world.straight(tile) ||
    (taken !== undefined && taken !== car)
  )
    return false;

  this.spots.set(tile, car);

  return true;
};

//whether it goes on and on, given a new place to go each time
Bed.prototype.endless = function (car) {
  return !car.bus && !car.spec.to;
};

//how it stops at the end of leg i, if it does
Bed.prototype.ends = function (car, i) {
  var d = car.driver,
    last = i >= car.goals.length - 1,
    parks = this.parksAt(car, i);

  d.stopAtEnd = car.bus || parks || (last && !this.endless(car));
  d.pullIn = parks;
};

/**
 * Near the end of its way: on to the next place, if it goes straight on
 * there - joined on now, so it is in the lane for a turn at the start of it.
 */
Bed.prototype.nearEnd = function (car) {
  var d = car.driver;

  if (car.bus || d.stopAtEnd) return;

  var last = d.wps[d.wps.length - 1],
    route = [];

  //anywhere at random it can get to from here, going the way it goes
  if (this.endless(car))
    for (var k = 0; route.length < 2 && k < 8; k++) {
      car.goals[car.goal + 1] = this.anyTile(last.tile);
      route = this.route(
        last.tile,
        last.din,
        car.goals[car.goal + 1],
        car.seen,
      );
    }
  else if (car.goal + 1 < car.goals.length)
    route = this.route(last.tile, last.din, car.goals[car.goal + 1], car.seen);
  else return;

  //nowhere: it stops at the end of this, and is taken off the roads there
  if (route.length < 2) {
    this.counts.noRoute.push({
      car: car.id,
      from: last.tile,
      to: car.goals[car.goal + 1],
    });
    car.goals.splice(car.goal + 1);
    car.lost = true;
    d.stopAtEnd = true;
    return;
  }

  car.goal++;
  d.extend(
    Traffic.routeWaypoints(
      route,
      last.din,
      this.parksAt(car, car.goal),
      car.lanes,
      last.lo,
    ),
  );
  this.ends(car, car.goal);
  car.legs++;
  this.counts.arrived++;
};

/**
 * At the end of its way: a bus at its stop, standing a while; parked, a
 * while too; or there.
 */
Bed.prototype.end = function (car) {
  car.arrivedAt = this.now;
  car.legs++;
  this.counts.arrived++;

  if (car.bus) {
    car.driver.passable = true;
    car.dwell = car.spec.dwell === undefined ? 6000 : car.spec.dwell;
    return;
  }

  //parked a while - or, with nowhere to park there, on again
  if (car.spec.then === "again") {
    if (car.driver.parked)
      car.dwell = car.spec.dwell === undefined ? 3000 : car.spec.dwell;
    else if (!this.onward(car)) this.remove(car);
    return;
  }

  //going on and on, and at the end of its way before it was given more of
  //it: on from where it stands, as the game's cars do (client/carman arrive)
  if (this.endless(car) && !car.lost && this.onward(car)) return;

  car.done = true;

  if (car.spec.then === "gone" || car.lost) this.remove(car);
};

//on from where it stands at the end of its way, somewhere new; whether it
//could
Bed.prototype.onward = function (car) {
  var d = car.driver,
    last = d.wps[d.wps.length - 1],
    route = [];

  for (var k = 0; route.length < 2 && k < 8; k++) {
    car.goals = [this.anyTile(last.tile)];
    car.goal = 0;
    route = this.route(last.tile, last.din, car.goals[0], car.seen);
  }

  if (route.length < 2) {
    this.counts.noRoute.push({
      car: car.id,
      from: last.tile,
      to: car.goals[0],
    });
    return false;
  }

  d.setPath(
    [{ tile: last.tile, x: d.x, y: d.y, din: last.din, dout: null }].concat(
      Traffic.routeWaypoints(
        route,
        last.din,
        this.parksAt(car, 0),
        car.lanes,
        last.lo,
      ),
    ),
  );
  this.ends(car, 0);

  return true;
};

Bed.prototype.remove = function (car) {
  this.traffic.remove(car.driver);
  this.cars.splice(this.cars.indexOf(car), 1);
  this.note("#" + car.id + " off");
};

//off again from where it stood: a bus to its next stop, a parked car to
//somewhere new
Bed.prototype.goOn = function (car) {
  var d = car.driver,
    here = d.tile(),
    heading = [Math.round(d.hx), Math.round(d.hy)];

  if (car.bus) {
    car.goal = (car.goal + 1) % car.goals.length;

    var route = this.route(here, heading, car.goals[car.goal]);

    if (route.length < 2) {
      this.counts.noRoute.push({
        car: car.id,
        from: here,
        to: car.goals[car.goal],
      });
      car.dwell = 2000;
      return;
    }

    d.driveOn(route, true);
    d.v0 = SPEED * TYPES[car.type].speed;
    return;
  }

  if (!d.canPullOut()) {
    car.dwell = 300;
    return;
  }

  var next = [];

  for (var k = 0; next.length < 2 && k < 8; k++) {
    car.goals = [this.anyTile(here)];
    car.goal = 0;
    next = this.route(here, heading, car.goals[0], car.seen);
  }

  if (next.length < 2) {
    this.counts.noRoute.push({ car: car.id, from: here, to: car.goals[0] });
    car.dwell = 2000;
    return;
  }

  this.spots.forEach(function (c, t, all) {
    if (c === car) all.delete(t);
  });

  //parked there a while too, if it can be: on a straight, nobody else's
  var parks = this.parksAt(car, 0);

  d.pullOut(next, parks);
  d.stopAtEnd = true;
  d.pullIn = parks;
};

/**
 * Whether a car sees a road shut in the next few tiles of its way, coming
 * into it across a side shut - only as it comes up to it, as the game's do
 * (client/carman shutAhead); it remembers it a while.
 */
Bed.prototype.sees = function (car) {
  var seen = car.seen,
    now = this.now;

  if (seen !== null)
    seen.forEach(function (at, tile) {
      if (now - at > SHUT_KEPT) seen.delete(tile);
    });

  if (this.closures.size() === 0) return false;

  var tiles = car.driver.tilesAhead(SHUT_SEEN, ahead),
    k = this.closures.ahead(tiles, 0, SHUT_SEEN);

  if (k === -1) return false;

  if (seen === null) car.seen = new Map();
  car.seen.set(tiles[k], now);
  this.counts.sawShut++;

  return true;
};

/**
 * Another way from where it is, round the roads it has seen shut - turning
 * round in front of one if that is the way (Traffic.route) - to where it
 * was going; or, there being none, it gives up and is gone at the end of a
 * few tiles about the roads, turning back in front of it if there is
 * nowhere else (Traffic.wander) - as the game's do (client/carman reroute,
 * wander).
 */
Bed.prototype.detour = function (car) {
  var d = car.driver,
    here = d.here(),
    heading = [Math.round(d.hx), Math.round(d.hy)],
    roadman = this.world.roadman,
    route = this.route(here, heading, car.goals[car.goal], car.seen);

  //going anywhere: somewhere else
  for (var k = 0; route.length < 2 && this.endless(car) && k < 8; k++) {
    car.goals[car.goal] = this.anyTile(here);
    route = this.route(here, heading, car.goals[car.goal], car.seen);
  }

  if (route.length < 2 || route[0] !== here) {
    if (!car.lost) {
      car.lost = true;
      this.counts.gaveUp++;
      this.note("#" + car.id + " gave up, a road shut");
    }
    route = Traffic.wander(
      here,
      heading,
      WANDER_TILES,
      function (tile, out) {
        return Traffic.neighbours(roadman, tile, out);
      },
      car.seen,
      this.random,
    );
    car.goals.splice(car.goal + 1);
    car.goals[car.goal] = route[route.length - 1];
  }

  //nowhere at all: it stands where it is, and is gone
  if (route.length < 2) {
    d.redirect([]);
    d.target = d.wps.length;
    this.remove(car);
    return;
  }

  d.redirect(
    Traffic.routeWaypoints(
      route,
      heading,
      !car.lost && this.parksAt(car, car.goal),
      car.lanes,
      d.lane(),
    ),
  );
  this.ends(car, car.goal);
  if (car.lost) d.stopAtEnd = true;
};

//whether tile is next to a road shut - or one the car remembers it saw
//shut, and went another way for
Bed.prototype.inFront = function (car, tile) {
  var closures = this.closures,
    out = Traffic.neighbours(this.world.roadman, tile, []);

  return out.some(function (t) {
    return closures.sides(t) !== 0 || (car.seen !== null && car.seen.has(t));
  });
};

//a car on a road shut - not one on it as it was shut, getting off it: one
//driven onto it
Bed.prototype.intoShut = function (car) {
  var here = car.driver.here();

  if (this.closures.sides(here) === 0 || car.caught === here) return;

  car.caught = here;
  if (this.now - this.shutAt.get(here) < SHUT_GRACE) return;

  var xy = this.world.xy(here);

  this.counts.intoShut.push({ car: car.id, x: xy[0], y: xy[1], at: this.now });
  this.note("#" + car.id + " drove onto the road shut at " + xy);
};

/**
 * Drives everything on by dt, ms - as the game does a frame: where
 * everything is first, then each one on - and keeps count.
 */
Bed.prototype.step = function (dt) {
  var cars = this.cars,
    i;

  this.now += dt;
  this.traffic.frame(this.now);

  for (i = 0; i < cars.length; i++) {
    var car = cars[i],
      d = car.driver;

    if (car.done || d.wps.length === 0) continue;

    if (car.dwell > 0 && (d.parked || d.standing())) {
      car.dwell -= dt;
      if (car.dwell <= 0) this.goOn(car);
      continue;
    }

    //a road shut just ahead, seen as it comes up to it: another way
    car.sinceLook += dt;
    if (car.sinceLook >= LOOK_EVERY && !car.bus) {
      car.sinceLook = 0;
      if (!d.parked && this.sees(car)) this.detour(car);
    }

    car.sinceLane += dt;
    if (car.lanes && car.sinceLane > LANE_EVERY) {
      car.sinceLane = 0;
      d.switchLane();
    }

    var was = d.target,
      wps = d.wps;

    d.update(dt);

    if (d.wps === wps) this.turns(car, was, d.target);
    if (this.closures.size() > 0) this.intoShut(car);

    var held =
      d.v < 0.05 &&
      (d.held === "queue" || d.held === "junction" || d.held === "merge") &&
      !(d.leader && d.leader.passable);

    car.stood = held ? car.stood + dt : 0;
    car.mostStood = Math.max(car.mostStood, car.stood);
  }

  if (this.now - this.checkedAt >= 250) {
    this.checkedAt = this.now;
    this.overlaps();
    this.locks();
  }
};

//whether a point of a way is one turning it round: back the way it came
function round(p) {
  return (
    !!p &&
    p.din !== null &&
    p.dout !== null &&
    p.din[0] === -p.dout[0] &&
    p.din[1] === -p.dout[1]
  );
}

/**
 * The points of its way it has just gone through: any of them turning it
 * round, counted by where - a junction, three or four roads joined; a dead
 * end, one; else where the road just goes on, noted.
 */
Bed.prototype.turns = function (car, from, to) {
  var wps = car.driver.wps;

  for (var k = from; k < to && k < wps.length; k++) {
    var p = wps[k];

    //once a turn, not once a point of it
    if (!round(p) || (k > 0 && wps[k - 1].tile === p.tile && round(wps[k - 1])))
      continue;

    var joins = this.world.joins(p.tile),
      where =
        joins >= 3
          ? "junction"
          : joins <= 1
            ? "deadEnd"
            : this.inFront(car, p.tile)
              ? "shut"
              : "road";

    this.counts.uturns[where]++;

    if (where === "road") {
      var xy = this.world.xy(p.tile);

      this.counts.badTurns.push({
        car: car.id,
        type: car.type,
        x: xy[0],
        y: xy[1],
        at: this.now,
      });
      this.note("#" + car.id + " turned round at " + xy + ", mid-road");
    }
  }
};

//the corners of a car, a little smaller than it is
function corners(d, shrink) {
  var l = (d.length / 2) * shrink,
    w = (d.width / 2) * shrink,
    hx = d.hx,
    hy = d.hy;

  return [
    [d.x + hx * l - hy * w, d.y + hy * l + hx * w],
    [d.x + hx * l + hy * w, d.y + hy * l - hx * w],
    [d.x - hx * l + hy * w, d.y - hy * l - hx * w],
    [d.x - hx * l - hy * w, d.y - hy * l + hx * w],
  ];
}

function apart(a, b) {
  var axes = [a, b].flatMap(function (c) {
    return [
      [c[1][0] - c[0][0], c[1][1] - c[0][1]],
      [c[3][0] - c[0][0], c[3][1] - c[0][1]],
    ];
  });

  return axes.some(function (ax) {
    var pa = a.map(function (p) {
        return p[0] * ax[0] + p[1] * ax[1];
      }),
      pb = b.map(function (p) {
        return p[0] * ax[0] + p[1] * ax[1];
      });

    return (
      Math.max.apply(null, pa) < Math.min.apply(null, pb) ||
      Math.max.apply(null, pb) < Math.min.apply(null, pa)
    );
  });
}

/**
 * Any two cars on top of each other - the middle 80% of each - counted once
 * each time they come to be.
 */
Bed.prototype.overlaps = function () {
  var cars = this.cars.filter(function (c) {
      return !c.done && c.driver.wps.length > 0;
    }),
    now = new Map(),
    i,
    j;

  for (i = 0; i < cars.length; i++)
    for (j = i + 1; j < cars.length; j++) {
      var a = cars[i].driver,
        b = cars[j].driver;

      if (Math.abs(a.x - b.x) > 1 || Math.abs(a.y - b.y) > 1) continue;
      if (a.parked && b.parked) continue;
      if (apart(corners(a, 0.8), corners(b, 0.8))) continue;

      var key = cars[i].id + "-" + cars[j].id;

      now.set(key, true);

      if (!this.overlapping.has(key)) {
        this.counts.overlaps.push({
          cars: [cars[i].id, cars[j].id],
          x: +a.x.toFixed(2),
          y: +a.y.toFixed(2),
          at: this.now,
        });
        this.note(
          "#" + cars[i].id + " and #" + cars[j].id + " on top of each other",
        );
      }
    }

  this.overlapping = now;
};

/**
 * Rings of cars each standing, waiting on the next: locked. Noted once
 * each.
 */
Bed.prototype.locks = function () {
  var standing = new Map(),
    self = this;

  this.cars.forEach(function (c) {
    if (c.stood > LOCKED_AFTER) standing.set(c.driver, c);
  });

  standing.forEach(function (c, d) {
    var ring = [d],
      x = d.leader;

    while (x && standing.has(x) && ring.indexOf(x) === -1) {
      ring.push(x);
      x = x.leader;
    }

    if (x !== d || ring.length < 2) return;

    var key = ring
      .map(function (r) {
        return standing.get(r).id;
      })
      .sort(function (a, b) {
        return a - b;
      })
      .join(",");

    if (
      self.counts.locks.some(function (l) {
        return l.cars === key;
      })
    )
      return;

    self.counts.locks.push({
      cars: key,
      x: +d.x.toFixed(2),
      y: +d.y.toFixed(2),
      at: self.now,
    });
    self.note("locked: #" + key.split(",").join(" #"));
  });
};

/**
 * Runs it on for ms, in steps as long as a frame.
 */
Bed.prototype.run = function (ms, frame) {
  frame = frame || 33;

  for (var t = 0; t < ms; t += frame) this.step(frame);

  return this;
};

/**
 * What happened: how many places got to, turning round where, the longest
 * any one stood in the traffic, rings locked, cars on top of each other,
 * places with no way to them.
 */
Bed.prototype.report = function () {
  var c = this.counts,
    most = 0,
    who = null;

  this.cars.forEach(function (car) {
    if (car.mostStood > most) {
      most = car.mostStood;
      who = car;
    }
  });

  return {
    seconds: Math.round(this.now / 1000),
    cars: this.cars.length,
    arrived: c.arrived,
    uturns: c.uturns,
    badTurns: c.badTurns,
    mostStood: Math.round(most / 100) / 10,
    mostStoodBy: who && {
      id: who.id,
      type: who.type,
      at: [+who.driver.x.toFixed(2), +who.driver.y.toFixed(2)],
      held: who.driver.held,
    },
    locks: c.locks,
    overlaps: c.overlaps,
    noRoute: c.noRoute,
    unplaced: c.unplaced,
    sawShut: c.sawShut,
    intoShut: c.intoShut,
    gaveUp: c.gaveUp,
  };
};

Bed.TYPES = TYPES;
Bed.World = World;
Bed.RoadRules = RoadRules;
