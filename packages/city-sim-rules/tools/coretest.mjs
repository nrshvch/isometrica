/**
 * npm run test:core - the core run headless, in node, with no browser: a generated town opened,
 * its clock moved on a frame at a time for some game hours, with commands
 * sent on the way (ground cleared, a building demolished, one put up, one
 * replaced, a block upgraded) - twice, and the two saves the same to the byte; fires
 * answered by the fire engines and police as the world's agents, in time and
 * too late; saved by
 * region on the way, what storage holds put together and compared with the
 * world, opened again from its regions, and a save of one row moved over
 * (core/persistence/regions), a site waiting for its ground opened again
 * still waiting, a block upgraded and opened again halfway still going,
 * sites paced as a bench paces them with the heap of due
 * times kept small; then over the local server's protocol
 * (core/server, mirror, serve), in this thread and with the server on a
 * worker thread, the copy's save the server's. Exits 1 if anything of the
 * world takes in a view, three or the ground's mesher (modulegraph.mjs) or
 * does not load in node, if the core reaches for a browser, does not go on, or comes out different.
 *
 *   node tools/coretest.mjs [--size=town] [--seed=3] [--hours=36]
 *   node tools/coretest.mjs --earth [--hours=36]
 *
 * --earth: the towns of isometrica's fixtures/earth.js that say what is `played` on them,
 * on the ground players stand on, each held to it (of 36 hours). Under 32
 * hours the plan is not over (planOf): refused.
 *
 * See packages/isometrica/.claude/skills/buildings/core.md, saves.md.
 */
import { createHash } from "node:crypto";
import { Worker } from "node:worker_threads";
import { readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { refuse, takes, whole } from "isometrica/tools/args";
import { loader } from "isometrica/tools/coreloader";
import { HEADLESS, graph, strangers } from "isometrica/tools/modulegraph";
import { rulesIn } from "./rules.mjs";

var flag = function (name, dflt) {
    var a = process.argv.find(function (x) {
      return x.indexOf("--" + name + "=") === 0;
    });

    return a ? a.split("=")[1] : dflt;
  },
  size = flag("size", "town"),
  seed = +flag("seed", 3),
  hours = +flag("hours", 36),
  earth = process.argv.includes("--earth");

takes(["--size=", "--seed=", "--hours=", "--earth"]);
if (earth && (flag("size") || flag("seed")))
  refuse("--earth has its own sizes and seeds");
whole("seed", seed, 0);
//the plan's last command goes at 320 s, a tick of 5 minutes a second, and
//takes its time
whole("hours", hours, 32);

//a frame, ms of the world's clock; and the game time a tick is worth
var FRAME = 100,
  TICK = 300000;

var failures = 0;

//a block of flats on one tile (data/flats), put up where the town has no
//block to upgrade (planOf), and core/levels - once the modules are loaded
var BLOCK = null,
  LEVELS = null;

function check(ok, what) {
  console.log((ok ? "ok   " : "FAIL ") + what);
  if (!ok) failures++;
}

//nothing of a browser: the core must not need one
["window", "document", "localStorage", "sessionStorage"].forEach(
  function (name) {
    if (name in globalThis) throw new Error(name + " is defined in node");
  },
);

var server = await loader(),
  //the game's economy, which every world here is on
  RULES = await rulesIn(server);

//a Storage kept in memory, for the saves (core/persistence/citystore):
//what is written to it counted
function memory() {
  var items = new Map();

  return {
    rows: 0,
    bytes: 0,
    items: items,
    getItem: function (k) {
      return items.has(k) ? items.get(k) : null;
    },
    setItem: function (k, v) {
      this.rows++;
      this.bytes += String(v).length;
      items.set(k, String(v));
    },
    removeItem: function (k) {
      items.delete(k);
    },
    key: function (i) {
      return Array.from(items.keys())[i] ?? null;
    },
    get length() {
      return items.size;
    },
  };
}

/**
 * What is sent to a town, and when: picked from it as it stands - and the
 * money for it (a world's own, so done in each world that plays it).
 */
function planOf(world, Replacement, funded) {
  var city = world.cities.getCities()[0];

  if (!funded) city.resourcesModule.addResource("money", 10000000);

  //what is sent, and when: picked from the town as it stands
  var buildings = city.buildingService.getBuildings(),
    house = buildings.find(function (b) {
      return (
        b.data.sizeX * b.data.sizeY >= 2 &&
        Replacement.replaceable(b) &&
        b.getProgress() === 1
      );
    }),
    other = buildings.find(function (b) {
      return (
        b !== house &&
        Replacement.replaceable(b) &&
        b.getProgress() === 1 &&
        city.quoteReplace(
          b.tile,
          Replacement.kindOf(b.buildingCode),
          b.rotation,
        ).error === 0
      );
    }),
    //a block of flats or offices standing finished, to be upgraded
    block = buildings.find(function (b) {
      return (
        b !== house &&
        b !== other &&
        b.upgrading !== undefined &&
        city.quoteUpgrade(b.tile).error === 0
      );
    }),
    middle = city.tile(),
    T = world.terrain.constructor,
    hx = T.extractX(middle),
    hy = T.extractY(middle),
    //a patch of open ground a way off the middle of the town
    ground = [];

  for (var r = 6; r < 40 && ground.length < 10; r++)
    for (var dx = -r; dx <= r && ground.length < 10; dx++) {
      var t = T.convertToIndex(hx + dx, hy - r);

      if (world.buildingService.get(t) === null) ground.push(t);
    }

  var plan = [
    { at: 20, type: "clear", tiles: ground.slice(0, 3) },
    { at: 30, type: "clear", tiles: [house.tile] },
    { at: 50, type: "build", code: house.buildingCode, tile: ground[3] },
    {
      at: 80,
      type: "replace",
      tile: other.tile,
      code: Replacement.kindOf(other.buildingCode),
      rotation: other.rotation,
    },
  ];

  //a block upgraded a level, again while it is (turned down), and once
  //more after - one put up for it where the town has none, once it stands
  var blockTile =
    block !== undefined
      ? block.tile
      : ground.slice(4).find(function (t) {
          //clear of the house put up on ground[3]
          return (
            Math.abs(T.extractX(t) - T.extractX(ground[3])) >
              Math.max(house.data.sizeX, house.data.sizeY) ||
            Math.abs(T.extractY(t) - T.extractY(ground[3])) >
              Math.max(house.data.sizeX, house.data.sizeY)
          );
        });

  if (block === undefined)
    plan.push({ at: 60, type: "build", code: BLOCK, tile: blockTile });
  plan.push(
    { at: 250, type: "upgrade", tile: blockTile },
    { at: 251, type: "upgrade", tile: blockTile },
    { at: 320, type: "upgrade", tile: blockTile },
  );

  return {
    plan: plan,
    house: house,
    ground: ground,
    block: block,
    blockTile: blockTile,
  };
}

/**
 * The town opened in a world of its own, played for hours of game time a
 * frame at a time with the commands sent on the way: what it came to.
 */
function play(Logic, Replacement, save) {
  var real = Date.UTC(2026, 0, 1),
    world = new Logic({
      rules: RULES,
      tick: TICK,
      saves: "coretest",
      storage: memory(),
      catchUp: true,
      initialCity: null,
      //the real clock, only for how long it was away: as the world's goes
      now: function () {
        return real + world.clock;
      },
    });

  world.driveBy();
  world.start();
  world.persistence.open("coretest0001", save);

  var city = world.cities.getCities()[0],
    frames = Math.round((hours * 3600000) / TICK) * (1000 / FRAME),
    sent = [],
    log = { done: {} },
    made = planOf(world, Replacement),
    plan = made.plan,
    house = made.house,
    ground = made.ground,
    blockTile = made.blockTile;

  var started = world.time.now,
    demolished = house.tile,
    p = world.persistence,
    storage = p.store().storage,
    whole = 0,
    saves = 0,
    off = 0,
    checked = 0;

  //every save by region counted, against the whole save it would have been
  var saveOnce = p.save;

  p.save = function () {
    var r = saveOnce.apply(this, arguments);

    saves++;
    whole += JSON.stringify(p.snapshot()).length;

    return r;
  };

  for (var f = 0; f < frames; f++) {
    var second = (f * FRAME) / 1000;

    //what storage holds, put together, against the world: every so often
    if (f % 211 === 0 && f > 0) {
      saveOnce.call(p);
      checked++;
      if (
        JSON.stringify(p.store().read(p.cityId())) !==
        JSON.stringify(p.snapshot())
      )
        off++;
    }

    plan.forEach(function (c) {
      if (c.at === second) {
        var result = world.command(c);

        sent.push(
          c.type +
            (result && result.cleared && !result.error
              ? " (" + result.cleared.length + " tiles)"
              : result && result.error
                ? " (error " + result.error + ")"
                : ""),
        );
      }
    });
    world.advance(FRAME);
  }

  var b = world.buildingService.get(demolished);

  log.gameHours = (world.time.now - started) / 3600000;
  log.dozers = world.works.count();
  log.waiting = world.works.waitingCount();
  log.demolished = b === null || b.buildingCode !== house.buildingCode;
  log.going = world.buildings.underConstruction().length;
  log.built = world.buildingService.get(ground[3]) !== null;
  //the block upgraded: two levels up, nothing going on on it any more
  var block = world.buildingService.get(blockTile);

  log.upgraded =
    block !== null &&
    block.upgrading !== undefined &&
    block.level === LEVELS.baseOf(block.data) + 2 &&
    !block.upgrading();
  log.sent = sent;
  log.save = JSON.stringify(world.persistence.snapshot());
  log.named = world.named;
  log.buildings = city.buildingService.getBuildings().length;
  log.saves = saves;
  log.rows = storage.rows;
  log.written = storage.bytes;
  log.whole = whole;
  log.checked = checked;
  log.off = off;
  p.save();
  log.storage = storage;
  log.savedAt = world.persistence.header().savedAt;

  world.pause();
  world.persistence.halt();

  return log;
}

/**
 * A save opened again away ms after it was made, as the game does on
 * coming back: what it caught up, and the names of what stands, by tile.
 */
function reopen(Logic, save, away) {
  var data = JSON.parse(save),
    world = new Logic({
      rules: RULES,
      tick: TICK,
      saves: "coretest",
      storage: memory(),
      catchUp: true,
      initialCity: null,
      now: function () {
        return data.savedAt + away;
      },
    });

  world.driveBy();
  world.start();
  world.persistence._store.write("coretest0001", data, data.city.name);
  world.persistence.open("coretest0001");

  var caught = world.persistence.caughtUp,
    names = {};

  world.cities
    .getCities()[0]
    .buildingService.getBuildings()
    .forEach(function (b) {
      names[b.tile] = b.id;
    });
  world.pause();
  world.persistence.halt();

  return { ticks: caught ? caught.ticks : 0, names: names, named: world.named };
}

/**
 * Floors (core/hollows): a hill raised beside the town, a tunnel dug through
 * it with a road in it and a road over it, a house in a cave off the tunnel
 * and one on the hill over that - the core's side of building at several
 * heights over a tile. {what: whether} of all that is to be so.
 */
function floors(Logic, T, RoadRules, RoadGraph, ErrorCode, save) {
  var real = Date.UTC(2026, 0, 1),
    // data/buildingcode road
    ROAD = 4,
    HOUSE = 4012,
    out = {};

  function open(data) {
    var world = new Logic({
      rules: RULES,
      tick: TICK,
      saves: "coretest",
      storage: memory(),
      catchUp: true,
      initialCity: null,
      now: function () {
        return real + world.clock;
      },
    });

    world.driveBy();
    world.start();
    if (data.savedAt === undefined)
      world.persistence.open("coretest0001", data);
    else {
      world.persistence._store.write("coretest0001", data, data.city.name);
      world.persistence.open("coretest0001");
    }

    return world;
  }

  var world = open(save),
    terrain = world.terrain,
    city = world.cities.getCities()[0],
    X = T.extractX(city.tile()) + 60,
    Y = T.extractY(city.tile()) + 60,
    at = function (x, y) {
      return T.convertToIndex(X + x, Y + y);
    },
    // the tunnel's floor, a storey of it
    LOW = 4,
    plan = { points: {}, tiles: [] },
    x,
    y;

  city.resourcesModule.addResource("money", 100000000);
  // the plain at 4, the hill 24 on x 4..13, y 0..11
  for (x = -4; x <= 20; x++)
    for (y = -4; y <= 16; y++) {
      plan.points[at(x, y)] = x >= 4 && x <= 14 && y >= 0 && y <= 12 ? 24 : LOW;
      plan.tiles.push(at(x, y));
    }
  terrain.modify(plan);

  function send(c) {
    c.city = city.id();

    return world.command(c);
  }

  // on the floor at height h of tile x, y
  function cell(x, y, h) {
    var o = terrain.hollows.under(at(x, y)).find(function (o) {
      return o.floor[0] === h;
    });

    return o ? o.cell : -1;
  }

  function build(code, tile, rotation) {
    var was = world.buildingService.get(tile);

    send({ type: "build", code: code, tile: tile, rotation: rotation || 0 });

    return world.buildingService.get(tile) !== was;
  }

  var blocks = [];

  for (x = 4; x < 14; x++) blocks.push([at(x, 5), LOW]);
  // a cave off it, a lot's worth
  blocks.push([at(8, 6), LOW], [at(8, 7), LOW]);
  out.dug = send({ type: "dig", blocks: blocks }).error === ErrorCode.NONE;
  out.thin =
    send({ type: "dig", blocks: [[at(6, 5), LOW + 4]] }).error ===
    ErrorCode.TOO_THIN;

  out.road = true;
  for (x = 0; x < 18; x++)
    out.road =
      build(ROAD, x >= 4 && x < 14 ? cell(x, 5, LOW) : at(x, 5)) && out.road;
  for (y = 1; y < 11; y++) out.road = build(ROAD, at(6, y)) && out.road;

  out.under = build(HOUSE, cell(8, 6, LOW));
  out.over = build(HOUSE, at(8, 6));
  out.high =
    world.buildingService.test(BLOCK, cell(9, 5, LOW), 0) !== ErrorCode.NONE;
  // the hill is not taken down onto what is in it
  out.kept =
    city.quoteTerraform([at(10, 5)], -1).error === ErrorCode.NONE ||
    city.quoteTerraform([at(10, 5)], -1).error === ErrorCode.TOO_THIN;
  out.full =
    send({ type: "fill", cells: [cell(8, 6, LOW)] }).error ===
    ErrorCode.TILE_TAKEN;

  for (
    var f = 0;
    f < 36000 &&
    (world.buildingService.get(cell(8, 6, LOW)).getProgress() < 1 ||
      world.buildingService.get(at(8, 6)).getProgress() < 1);
    f++
  )
    world.advance(FRAME);
  out.up =
    world.buildingService.get(cell(8, 6, LOW)).getProgress() === 1 &&
    world.buildingService.get(at(8, 6)).getProgress() === 1;

  // nor put up in the place of a pump station there what is higher than the
  // cave (data/houses: 3 storeys, 8 steps)
  send({
    type: "dig",
    blocks: [
      [at(10, 6), LOW],
      [at(11, 6), LOW],
      [at(10, 7), LOW],
      [at(11, 7), LOW],
    ],
  });
  out.replaced =
    build(11, cell(10, 6, LOW)) &&
    city.quoteReplace(cell(10, 6, LOW), 430, 0).error === ErrorCode.NO_HEADROOM;

  // driven through, and over it, neither onto the other
  function drive(world, from, dir, n) {
    var roads = new RoadGraph(world),
      cells = [from];

    for (var i = 0; i < n; i++) {
      if (!RoadRules.canDrive(roads, from, dir)) break;
      from = RoadRules.nextTo(roads, from, dir);
      cells.push(from);
    }

    return cells;
  }

  function driven(world) {
    var through = drive(world, at(0, 5), RoadRules.DIRECTIONS[0], 40),
      over = drive(world, at(6, 1), RoadRules.DIRECTIONS[2], 40);

    return (
      through.length === 18 &&
      through[17] === at(17, 5) &&
      T.isUnder(through[6]) &&
      over.length === 10 &&
      over[4] === at(6, 5)
    );
  }

  out.driven = driven(world);
  // the cave's house on the tunnel's road, not on the one over it
  out.linked =
    city.roadService
      .linked(world.buildingService.get(cell(8, 6, LOW)))
      .toString() ===
    city.roadService
      .linked(world.buildingService.get(cell(8, 7, LOW)))
      .toString();

  // saved by region, and opened again the same
  world.persistence.save();
  var data = world.persistence.snapshot(),
    dug = function (data) {
      return JSON.stringify([data.terrain.spans, data.terrain.names]);
    };

  world.pause();
  world.persistence.halt();
  real += world.clock;

  var again = open(JSON.parse(JSON.stringify(data))),
    then = again.persistence.snapshot();

  out.saved =
    data.terrain.names.length === 16 &&
    data.terrain.spans.length === 16 &&
    dug(then) === dug(data) &&
    JSON.stringify(then.city.buildings) === JSON.stringify(data.city.buildings);
  out.again = driven(again);

  // brought down by a bulldozer in there, the one over it left standing
  world = again;
  city = world.cities.getCities()[0];
  terrain = world.terrain;

  var house = cell(8, 6, LOW);

  send({ type: "clear", tiles: [house, cell(12, 5, LOW)] });
  // no rock put back where a bulldozer is still at it
  out.busy =
    !terrain.beingCleared(cell(12, 5, LOW)) ||
    send({ type: "fill", cells: [cell(12, 5, LOW)] }).error ===
      ErrorCode.BEING_CLEARED;
  for (f = 0; f < 36000 && world.buildingService.get(house) !== null; f++)
    world.advance(FRAME);
  out.down =
    world.buildingService.get(house) === null &&
    world.buildingService.get(at(8, 6)) !== null;
  for (f = 0; f < 3000 && terrain.beingCleared(house); f++)
    world.advance(FRAME);
  out.filled =
    send({ type: "fill", cells: [house, cell(8, 7, LOW)] }).error ===
      ErrorCode.NONE && cell(8, 6, LOW) === -1;
  world.pause();
  world.persistence.halt();

  return out;
}

/**
 * A building site waiting for its ground to be cleared, saved and opened
 * again at once: still waiting, then up once the bulldozers are done
 * (citybuildings restore, clearing).
 */
function waitsOverReload(Logic, Replacement, save) {
  var real = Date.UTC(2026, 0, 1);

  function open(data) {
    var world = new Logic({
      rules: RULES,
      tick: TICK,
      saves: "coretest",
      storage: memory(),
      catchUp: true,
      initialCity: null,
      now: function () {
        return real + world.clock;
      },
    });

    world.driveBy();
    world.start();
    if (data.savedAt === undefined)
      world.persistence.open("coretest0001", data);
    else {
      world.persistence._store.write("coretest0001", data, data.city.name);
      world.persistence.open("coretest0001");
    }

    return world;
  }

  var world = open(save),
    made = planOf(world, Replacement),
    tile = made.ground[3];

  world.command({ type: "build", code: made.house.buildingCode, tile: tile });
  for (var f = 0; f < 10; f++) world.advance(FRAME);

  var before = world.buildingService.get(tile),
    waited = before !== null && before.clearing();

  world.persistence.save();
  var data = world.persistence.snapshot();

  world.pause();
  world.persistence.halt();
  real += world.clock;

  var again = open(JSON.parse(JSON.stringify(data))),
    b = again.buildingService.get(tile),
    still = b !== null && b.clearing(),
    frames = 0;

  while (
    frames < 36000 &&
    (again.buildingService.get(tile) === null ||
      again.buildingService.get(tile).getProgress() < 1)
  ) {
    again.advance(FRAME);
    frames++;
  }

  var up = again.buildingService.get(tile);

  again.pause();
  again.persistence.halt();

  return {
    waited: waited,
    still: still,
    built: up !== null && up.getProgress() === 1 && !up.clearing(),
    seconds: (frames * FRAME) / 1000,
  };
}

/**
 * A block upgraded (core/levels, City#upgrade): what it costs the first
 * time and the next, turned down while it is going on, its people and jobs
 * as they were meanwhile - saved halfway and opened again, it goes on from
 * there, and is a level up at the end, holding a storey's worth more.
 */
function upgradesOverReload(Logic, Replacement, Levels, ErrorCode, save) {
  var real = Date.UTC(2026, 0, 1);

  function open(data) {
    var world = new Logic({
      rules: RULES,
      tick: TICK,
      saves: "coretest",
      storage: memory(),
      catchUp: false,
      initialCity: null,
      now: function () {
        return real + world.clock;
      },
    });

    world.driveBy();
    world.start();
    if (data.savedAt === undefined)
      world.persistence.open("coretest0001", data);
    else {
      world.persistence._store.write("coretest0001", data, data.city.name);
      world.persistence.open("coretest0001");
    }

    return world;
  }

  var world = open(save),
    made = planOf(world, Replacement),
    block = made.block,
    frames = 0;

  //none in the town: one put up, and let stand
  if (block === undefined) {
    world.command({ type: "build", code: BLOCK, tile: made.blockTile });
    while (
      frames++ < 36000 &&
      (world.buildingService.get(made.blockTile) === null ||
        world.buildingService.get(made.blockTile).getProgress() < 1)
    )
      world.advance(FRAME);
    block = world.buildingService.get(made.blockTile);
    if (block !== null && block.getProgress() < 1) block = null;
  }

  var out = { found: block !== null && block !== undefined };

  if (!out.found) return out;

  var city = world.cities.getCities()[0],
    tile = block.tile,
    data = block.data,
    level = block.level,
    price = RULES.costOf(block.buildingCode).money,
    time = Levels.timeOf(data),
    beds = block.bedsAtLevel(),
    jobs = block.jobsAtLevel(),
    money = city.resources.getResources().money,
    first = world.command({ type: "upgrade", tile: tile });

  out.name = data.name;
  out.level = level;
  out.paid =
    first.error === 0 &&
    first.cost === price / 2 &&
    city.resources.getResources().money === money - first.cost;
  out.refused =
    world.command({ type: "upgrade", tile: tile }).error ===
    ErrorCode.CANT_UPGRADE;

  //halfway, as it was meanwhile
  for (var f = 0; f < time / 2 / FRAME; f++) world.advance(FRAME);
  out.meanwhile =
    block.upgrading() &&
    block.level === level &&
    block.bedsAtLevel() === beds &&
    block.jobsAtLevel() === jobs;

  world.persistence.save();
  var data2 = world.persistence.snapshot();

  world.pause();
  world.persistence.halt();
  real += world.clock;

  var again = open(JSON.parse(JSON.stringify(data2))),
    b = again.buildingService.get(tile);

  out.still =
    b !== null &&
    b.upgrading() &&
    Math.abs(b.upgradeProgress() - 0.5) < 0.01 &&
    b.level === level;

  frames = 0;

  while (frames < 36000 && b.upgrading()) {
    again.advance(FRAME);
    frames++;
  }

  out.seconds = (frames * FRAME) / 1000;
  out.up =
    !b.upgrading() &&
    b.level === level + 1 &&
    b.bedsAtLevel() === Levels.scaled(data, level + 1, data.citizenCapacity) &&
    b.jobsAtLevel() === Levels.scaled(data, level + 1, data.jobs);
  out.beds = beds + " -> " + b.bedsAtLevel();
  out.jobs = jobs + " -> " + b.jobsAtLevel();
  out.next = again.cities.getCities()[0].quoteUpgrade(tile).cost === price;

  again.pause();
  again.persistence.halt();

  return out;
}

/**
 * Fires answered by the world's own agents (core/responders), nobody
 * looking: a fire station put up in the town; a fire within its reach put
 * out in time by its engine (core/fire fight), the police standing across
 * the road meanwhile (core/closures), then both gone and the engine back
 * in; one already a wreck too late - it burns on, the engine standing by -
 * saved mid-call and opened again, the same cars out; one beyond its reach
 * sent no engine; and the same fire fought by a kind that keeps off the
 * roads (a fire helicopter, dispatch) - the fire's hook, whoever fights it.
 */
function responds(Logic, M, save) {
  var real = Date.UTC(2026, 0, 1);

  function open(data) {
    var world = new Logic({
      rules: RULES,
      tick: TICK,
      saves: "coretest",
      storage: memory(),
      catchUp: false,
      initialCity: null,
      now: function () {
        return real + world.clock;
      },
    });

    world.driveBy();
    world.start();
    if (data.savedAt === undefined)
      world.persistence.open("coretest0001", data);
    else {
      world.persistence._store.write("coretest0001", data, data.city.name);
      world.persistence.open("coretest0001");
    }

    return world;
  }

  //real seconds, a frame at a time - or till until() says
  function run(world, seconds, until) {
    for (var f = 0; f < (seconds * 1000) / FRAME; f++) {
      world.advance(FRAME);
      if (until && until()) return true;
    }

    return false;
  }

  function X(t) {
    return t & 0xffff;
  }

  function Y(t) {
    return t >>> 16;
  }

  function far(a, b) {
    return Math.hypot(X(a) - X(b), Y(a) - Y(b));
  }

  var world = open(save),
    city = world.cities.getCities()[0],
    R = world.responders,
    roads = city.roads.networkTiles(),
    out = {},
    station = null;

  //a fire station put up whole by the city's roads, in the middle of them
  var mx = 0,
    my = 0;

  roads.forEach(function (t) {
    mx += X(t) / roads.length;
    my += Y(t) / roads.length;
  });
  roads
    .slice()
    .sort(function (a, b) {
      return (
        Math.hypot(X(a) - mx, Y(a) - my) - Math.hypot(X(b) - mx, Y(b) - my) ||
        a - b
      );
    })
    .some(function (r) {
      for (var dx = -3; dx <= 1 && station === null; dx++)
        for (var dy = -3; dy <= 1 && station === null; dy++)
          for (var rot = 0; rot < 4 && station === null; rot++) {
            var t = ((Y(r) + dy) << 16) ^ (X(r) + dx);

            if (world.buildingService.test(9322, t, rot) === 0)
              station = city.buildings.restore({
                code: 9322,
                tile: t,
                rotation: rot,
              });
          }

      return station !== null;
    });

  out.station =
    station !== null && R.apronOf(station, world.networks[0]) !== null;
  if (!out.station) return out;

  var reach = station.data.station.reach,
    standing = city.buildingService.getBuildings().filter(function (b) {
      return (
        b.getState() === M.BuildingState.ready &&
        !b.demolishing &&
        b.health === 100 &&
        b.data.jobs > 0 &&
        b !== station
      );
    }),
    near = standing
      .filter(function (b) {
        var d = far(b.tile, station.tile);

        return d >= 6 && d <= reach - 6;
      })
      .sort(function (a, b) {
        return far(a.tile, station.tile) - far(b.tile, station.tile);
      }),
    //beyond its reach, made short for it (a town is small)
    short = 8,
    beyond = standing.filter(function (b) {
      return far(b.tile, station.tile) > short + 2 && near.indexOf(b) > 1;
    });

  out.found = near.length >= 2 && beyond.length >= 1;
  if (!out.found) return out;

  //in time
  var b = near[0],
    shut = 0;

  world.command({ type: "fire", tile: b.tile });
  run(world, 90, function () {
    shut = Math.max(shut, world.closures.size());
    return b.getState() === M.BuildingState.ready;
  });
  out.inTime =
    b.getState() === M.BuildingState.ready &&
    b.fire === null &&
    b.health >= M.Fire.SAVE_FROM &&
    b.health < 100;
  out.health = Math.round(b.health);

  //the police there meanwhile, across the road; a game hour on, both gone,
  //the engine back in (a long street with no turning takes it a while)
  run(world, 240, function () {
    shut = Math.max(shut, world.closures.size());
    return R.count() === 0;
  });
  out.shut = shut > 0;
  out.back =
    R.count() === 0 &&
    world.closures.size() === 0 &&
    R.outOf(station.tile) === 0;

  //too late: a wreck already
  var w = near[1];

  w.health = M.Fire.SAVE_FROM - 10;
  world.command({ type: "fire", tile: w.tile });
  run(world, 90, function () {
    var call = R.calls.get(w.tile);

    return call !== undefined && call.fought;
  });
  out.late =
    w.getState() === M.BuildingState.burning &&
    R.outOf(station.tile) === 1 &&
    R.calls.get(w.tile).out === -1;

  //saved mid-call, opened again: the same cars out
  world.persistence.save();

  var data = world.persistence.snapshot(),
    names = data.responders.cars
      .map(function (c) {
        return c[0];
      })
      .join(",");

  world.pause();
  world.persistence.halt();
  real += world.clock;

  var again = open(JSON.parse(JSON.stringify(data))),
    R2 = again.responders,
    names2 = R2.save()
      .cars.map(function (c) {
        return c[0];
      })
      .join(",");

  out.kept = names.length > 0 && names === names2 && R2.calls.has(w.tile);

  //burnt down, everybody gone in the end
  run(again, 400, function () {
    return R2.count() === 0 && R2.calls.size === 0;
  });
  out.over = R2.count() === 0 && again.closures.size() === 0;

  //beyond its reach: no engine, the police all the same
  var f = beyond[0],
    c2 = again.cities.getCities()[0],
    st2 = again.buildingService.get(station.tile);

  st2.data.station.reach = short;
  again.command({ type: "fire", tile: f.tile });
  run(again, 8);
  st2.data.station.reach = reach;
  out.beyond =
    R2.outOf(st2.tile) === 0 && R2.count() >= 1 && R2.calls.has(f.tile);

  //a kind that keeps off the roads, fighting the same fire the same way
  M.Kinds.push({
    name: "helicopter",
    speed: 4,
    roads: false,
    fights: true,
    shuts: false,
  });

  var heli = R2.dispatch("helicopter", st2.tile, f.tile),
    fb = again.buildingService.get(f.tile);

  run(again, 60, function () {
    return fb.getState() === M.BuildingState.ready;
  });
  out.heli =
    heli !== -1 && fb.getState() === M.BuildingState.ready && fb.fire === null;
  M.Kinds.pop();
  out.city = c2 !== null;

  again.pause();
  again.persistence.halt();

  return out;
}

/**
 * Sites paced as a lab bench paces them (as the 2D lab's benches did): their
 * progress set every frame, faster and slower than the clock - the
 * buildings' heap of due times stays as big as what goes up, not growing
 * by an entry a site a frame (Buildings#schedule).
 */
function pacedSites(Logic, save) {
  var world = new Logic({
    rules: RULES,
    tick: TICK,
    saves: "coretest",
    storage: memory(),
    catchUp: true,
    initialCity: null,
  });

  world.driveBy();
  world.start();
  world.persistence.open("coretest0001", save);

  var going = world.cities
      .getCities()[0]
      .buildingService.getBuildings()
      .filter(function (b) {
        return b.getProgress() === 1 && b.data.constructionTime > 0;
      })
      .slice(0, 20),
    heap = world.buildings.dueAt,
    most = 0,
    frames = 0;

  var done = going.map(function (b) {
    b.rebuild();
    return 0;
  });
  while (frames < 20000 && world.buildings.underConstruction().length > 0) {
    //each its own progress, as the bench keeps it, whatever the clock says
    going.forEach(function (b, i) {
      if (b.getProgress() === 1) return;
      done[i] = Math.min(
        1,
        done[i] + ((i % 2 ? 1.5 : 0.1) * FRAME) / b.data.constructionTime,
      );
      b.setProgress(done[i]);
    });
    world.advance(FRAME);
    most = Math.max(most, heap.size);
    frames++;
  }

  var left = world.buildings.underConstruction().length;

  world.pause();
  world.persistence.halt();

  return { sites: going.length, frames: frames, most: most, left: left };
}

/**
 * The save by region opened again from the storage it was written to, at
 * the moment it was saved: the same world, to the byte; and saved again
 * there and then, nothing of it written again but its header. And a save
 * of the shape before step 8 (one row) opened: moved over by region,
 * nothing lost, not counted as a change.
 */
function byRegion(Logic, storage, at, save) {
  function open(store, now) {
    var world = new Logic({
      rules: RULES,
      tick: TICK,
      saves: "coretest",
      storage: store,
      catchUp: true,
      initialCity: null,
      now: function () {
        return now;
      },
    });

    world.driveBy();
    world.start();
    world.persistence.open("coretest0001");

    return world;
  }

  var world = open(storage, at),
    out = { regions: 0 },
    data = world.persistence.snapshot(),
    rows = storage.rows,
    bytes = storage.bytes;

  out.same = JSON.stringify(data) === save;
  world.persistence.save();
  out.rows = storage.rows - rows;
  out.bytes = storage.bytes - bytes;
  out.regions = world.persistence.store().regions("coretest0001").length;
  world.pause();
  world.persistence.halt();

  //one row, as builds before kept it
  var old = memory(),
    index = {
      version: 1,
      activeCityId: "coretest0001",
      cities: {
        coretest0001: {
          key: "coretest.city.coretest0001",
          name: "",
          updatedAt: 0,
          rev: 4,
          writes: 3,
          syncedWrites: 3,
        },
      },
    };

  old.setItem("coretest.cities", JSON.stringify(index));
  old.setItem("coretest.city.coretest0001", save);

  var moved = open(old, at),
    store = moved.persistence.store(),
    state = store.syncState("coretest0001");

  out.moved = store.byRegion("coretest0001");
  out.movedSame =
    JSON.stringify(moved.persistence.snapshot()) === save &&
    JSON.stringify(store.read("coretest0001")) ===
      JSON.stringify(moved.persistence.snapshot());
  out.unchanged = state.writes === 3 && !state.dirty;
  moved.pause();
  moved.persistence.halt();

  return out;
}

//the save with the plan's money in it: for worlds that must come out the
//same from it, every one of them opened on it (served)
function funded(save) {
  var data = JSON.parse(JSON.stringify(save)),
    city = data.city !== undefined ? data.city : data;

  city.resources = Object.assign({}, city.resources);
  city.resources.money = (city.resources.money || 0) + 10000000;

  return data;
}

/**
 * The town played over the protocol (core/server, core/mirror): a server's
 * world moved on in its steps and sent the plan as JSON, and a copy opened
 * the same way playing its frames - with the server in this thread, or on a
 * thread of its own (worker_threads, core/serve, as the game has it on a
 * Web Worker). What came of it: the copy's save against the server's.
 */
async function served(mods, save, threaded) {
  var real = Date.UTC(2026, 0, 1),
    data = funded(save);

  function make() {
    var w = new mods.Logic({
      rules: RULES,
      tick: TICK,
      saves: "coretest",
      storage: memory(),
      catchUp: true,
      initialCity: null,
      now: function () {
        return real + w.clock;
      },
    });

    w.driveBy();
    w.start();

    return w;
  }

  function saveOf(w) {
    var d = w.persistence.snapshot();

    delete d.savedAt;

    return JSON.stringify(d);
  }

  var copy = make();

  copy.persistence.open("coretest0001", data);

  var mirror = new mods.Mirror(copy, false),
    plan = planOf(copy, mods.Replacement, true).plan,
    frames = Math.round((hours * 3600000) / TICK) * (1000 / FRAME),
    stats = { frames: 0, bytes: 0, answered: 0 },
    sent = createHash("sha256"),
    ids = 0,
    send,
    run,
    finish;

  function played(bytes) {
    stats.frames++;
    stats.bytes += bytes.byteLength;
    sent.update(new Uint8Array(bytes));
    mirror.apply(bytes);
  }

  if (!threaded) {
    var world = make();

    world.persistence.put(copy.persistence.opened);

    var server = new mods.Server(world),
      flush = function () {
        if (server.flush() !== null) played(server.writer.copy());
      };

    flush();
    send = function (c) {
      var id = ++ids;

      mirror.waiting.set(id, function () {
        stats.answered++;
      });
      server.receive(JSON.stringify(c), id);
      flush();
    };
    run = function (ms) {
      server.run(ms);
      flush();
    };
    finish = function () {
      return Promise.resolve(saveOf(world));
    };
  } else {
    var worker = new Worker(new URL("./coreworker.mjs", import.meta.url), {
        workerData: { earth: earth },
      }),
      checked = null;

    //whatever goes wrong there, whenever it does: said, and a failure - or
    //its answer is waited for and never comes
    worker.on("error", function (e) {
      console.error(e);
      console.log(
        "FAIL the server on a worker thread went wrong: " + e.message,
      );
      process.exit(1);
    });
    await new Promise(function (resolve) {
      worker.on("message", function (m) {
        if (m.type === "ready") resolve();
        else if (m.type === "frame") played(m.bytes);
        else if (m.type === "check") checked(m.save);
      });
    });
    worker.postMessage({
      type: "open",
      options: { tick: TICK, saves: "coretest", catchUp: true },
      opened: copy.persistence.opened,
    });
    send = function (c) {
      var id = ++ids;

      mirror.waiting.set(id, function () {
        stats.answered++;
      });
      worker.postMessage({ type: "command", id: id, text: JSON.stringify(c) });
    };
    run = function (ms) {
      worker.postMessage({ type: "run", ms: ms });
    };
    finish = function () {
      return new Promise(function (resolve) {
        checked = function (text) {
          worker.postMessage({ type: "quit" });
          resolve(JSON.parse(text) === null ? "" : text);
        };
        worker.postMessage({ type: "check", id: 0 });
      });
    };
  }

  var t0 = performance.now();

  for (var f = 0; f < frames; f++) {
    var second = (f * FRAME) / 1000;

    plan.forEach(function (c) {
      if (c.at === second) send(c);
    });
    run(FRAME);
  }

  var theirs = await finish(),
    ours = saveOf(copy);

  stats.ms = performance.now() - t0;
  stats.same = ours === theirs;
  stats.size = ours.length;
  stats.hash = createHash("sha256").update(ours).digest("hex").slice(0, 16);
  stats.diverged = mirror.diverged;
  stats.dropped = mirror.dropped;
  stats.sent = plan.length;
  stats.frameHash = sent.digest("hex").slice(0, 16);

  return stats;
}

//was: why the frames are not what they were, or "", or null for nothing known
function reportServed(how, r, was) {
  check(
    r.same && r.diverged === 0 && r.dropped === 0 && r.answered === r.sent,
    "over the protocol, " +
      how +
      ": the copy's save the server's (" +
      r.hash +
      ", " +
      r.size +
      " bytes), " +
      r.answered +
      " of " +
      r.sent +
      " commands answered, " +
      r.frames +
      " frames, " +
      Math.round(r.bytes / 1024) +
      " KB, digests off " +
      r.diverged +
      ", " +
      Math.round(r.ms) +
      " ms",
  );
  if (was === null) return;

  var other = was(r.frameHash);

  check(
    other === "",
    "the frames what they were before" + (other ? ": " + other : ""),
  );
}

try {
  var Gen = await server.ssrLoadModule("/src/citygen/index.js"),
    Logic = (await server.ssrLoadModule("/src/core/logic.js")).default,
    Replacement = (await server.ssrLoadModule("/src/core/replacement.js"))
      .default,
    Data = (await server.ssrLoadModule("/src/data/buildings.js")).default,
    Levels = (await server.ssrLoadModule("/src/core/levels.js")).default,
    ErrorCode = (await server.ssrLoadModule("/src/core/errorcode.js")).default,
    Building = (await server.ssrLoadModule("/src/core/building.js")).default,
    BuildingState = (await server.ssrLoadModule("/src/core/buildingstate.js"))
      .default,
    Fire = (await server.ssrLoadModule("/src/core/fire.js")).default,
    Kinds = (await server.ssrLoadModule("/src/data/responders.js")).default;

  LEVELS = Levels;
  BLOCK = +Object.keys(Data).find(function (code) {
    var d = Data[code];

    return Levels.levelled(d) && d.sizeX * d.sizeY === 1 && !d.deprecated;
  });

  //every file of the world and all they take in: no view, no engine, no three,
  //not the ground's mesher
  var sources = path.join(
      path.dirname(fileURLToPath(import.meta.resolve("isometrica/core/logic"))),
      "..",
    ),
    files = readdirSync(sources, { recursive: true }).filter(function (file) {
      return (
        /\.js$/.test(file) &&
        !/\.(test|bench)\.js$|(^|[\\/])fixtures[\\/]/.test(file)
      );
    }),
    world = await graph(
      server,
      files.map((file) => path.join(sources, file)),
    ),
    strange = strangers(world, HEADLESS);

  check(
    strange.length === 0 && world.size > 150,
    "the world loads no view, no three and no mesher: " +
      world.size +
      " modules" +
      (strange.length ? ", among them " + strange.join("; ") : ""),
  );

  //and each of them loads here, whether anything below asks for it or not:
  //none reaches for a browser as it does (a city's save is no code)
  var broken = [];

  for (var file of files)
    if (file !== path.join("data", "initialcity.js"))
      await server
        .ssrLoadModule("/src/" + file.split(path.sep).join("/"))
        .catch((e) => broken.push(file + ": " + e.message));
  check(
    broken.length === 0,
    "every file of the world loads with no browser: " +
      files.length +
      (broken.length ? ", but " + broken.join("; ") : ""),
  );

  if (!earth)
    await townOf(
      size + " seed " + seed,
      Gen.default({ size: size, seed: seed, near: [31979, 27187] }),
      null,
    );
  else {
    var Earth = await server.ssrLoadModule("/fixtures/earth.js");

    for (var [name, place] of Object.entries(Earth.PLACES))
      if (place.played !== undefined)
        await townOf(name, Earth.cityOn(place), function (what, hash) {
          return hours === 36 ? Earth.pinned(place, what, hash) : "";
        });
  }

  //a generated town put through all of it; was(what, hash): why what it came
  //to is not what it was, or ""
  async function townOf(name, out, was) {
    var t0 = performance.now(),
      a = play(Logic, Replacement, JSON.parse(JSON.stringify(out.save))),
      took = performance.now() - t0,
      b = play(Logic, Replacement, JSON.parse(JSON.stringify(out.save))),
      hash = function (s) {
        return createHash("sha256").update(s).digest("hex").slice(0, 16);
      };

    console.log(
      name +
        ": " +
        a.buildings +
        " buildings, " +
        a.gameHours +
        " game hours in " +
        Math.round(took) +
        " ms; sent " +
        a.sent.join(", "),
    );
    check(
      a.gameHours >= hours,
      "the game's time went on " + a.gameHours + " h",
    );
    check(
      a.demolished && a.dozers === 0 && a.waiting === 0,
      "the demolition and the clearing got done (bulldozers " +
        a.dozers +
        ", tiles waiting " +
        a.waiting +
        ")",
    );
    check(
      a.built && a.going === 0,
      "what was put up stands, and nothing is going up still (" +
        a.going +
        " going)",
    );
    check(
      ["window", "document", "localStorage"].every(function (n) {
        return !(n in globalThis);
      }),
      "no browser globals made on the way",
    );
    check(
      a.save === b.save,
      "the same twice: save " +
        hash(a.save) +
        " / " +
        hash(b.save) +
        " (" +
        a.save.length +
        " bytes)",
    );
    if (was !== null) {
      var other = was("played", hash(a.save));

      check(other === "", "what it was before" + (other ? ": " + other : ""));
    }

    check(
      a.off === 0,
      "saved by region every 5 ticks (" +
        a.saves +
        " saves): what storage holds, put together, the world to the byte " +
        (a.checked - a.off) +
        " of " +
        a.checked +
        " times; " +
        Math.round(a.written / 1024) +
        " KB and " +
        a.rows +
        " rows written in all (" +
        Math.round(a.written / a.saves) +
        " bytes a save), where whole saves would have been " +
        Math.round(a.whole / 1024) +
        " KB",
    );

    var regions = byRegion(Logic, a.storage, a.savedAt, a.save);

    check(
      regions.same && regions.rows === 2,
      "opened again from its " +
        regions.regions +
        " regions: the same world to the byte; saved again, " +
        regions.rows +
        " rows written (the header and the directory, " +
        regions.bytes +
        " bytes)",
    );
    check(
      regions.moved && regions.movedSame && regions.unchanged,
      "a save of one row, as before: opened, moved over by region, the same " +
        "to the byte, not a change for the server",
    );

    var again = reopen(Logic, a.save, 120000),
      saved = {},
      kept = 0,
      all = 0;

    JSON.parse(a.save).city.buildings.forEach(function (row) {
      saved[row.tile] = row.id;
    });
    for (var tile in saved) {
      all++;
      if (again.names[tile] === saved[tile]) kept++;
    }
    check(
      again.ticks === 120 && kept === all && again.named >= a.named,
      "opened again two minutes on: " +
        again.ticks +
        " ticks caught up, " +
        kept +
        " of " +
        all +
        " names kept, none given twice",
    );

    var site = waitsOverReload(
      Logic,
      Replacement,
      JSON.parse(JSON.stringify(out.save)),
    );

    check(
      site.waited && site.still && site.built,
      "a site waiting for its ground, saved and opened again: still waiting (" +
        site.waited +
        "/" +
        site.still +
        "), up " +
        site.seconds +
        " s on once its ground was cleared",
    );

    check(
      a.upgraded,
      "a block of flats or offices upgraded two levels on the way (" +
        a.sent
          .filter(function (s) {
            return s.indexOf("upgrade") === 0;
          })
          .join(", ") +
        ")",
    );

    var up = upgradesOverReload(
      Logic,
      Replacement,
      Levels,
      ErrorCode,
      JSON.parse(JSON.stringify(out.save)),
    );

    check(
      up.found &&
        up.paid &&
        up.refused &&
        up.meanwhile &&
        up.still &&
        up.up &&
        up.next,
      "a " +
        up.name +
        " (level " +
        up.level +
        ") upgraded: half its price paid, turned down while going on, " +
        "as it was meanwhile, saved halfway and opened again still going, " +
        "a level up " +
        up.seconds +
        " s on (beds " +
        up.beds +
        ", jobs " +
        up.jobs +
        "), the next twice the price (" +
        [up.found, up.paid, up.refused, up.meanwhile, up.still, up.up, up.next]
          .map(Number)
          .join("") +
        ")",
    );

    var fires = responds(
      Logic,
      {
        Building: Building,
        BuildingState: BuildingState,
        ErrorCode: ErrorCode,
        Fire: Fire,
        Kinds: Kinds,
      },
      JSON.parse(JSON.stringify(out.save)),
    );
    var firesOk = [
      fires.station,
      fires.found,
      fires.inTime,
      fires.shut,
      fires.back,
      fires.late,
      fires.kept,
      fires.over,
      fires.beyond,
      fires.heli,
    ];

    check(
      firesOk.every(Boolean),
      "fires answered by the world's own agents: put out in time by the " +
        "station's engine (health " +
        fires.health +
        "), the road shut meanwhile, all back in after; a wreck too late, " +
        "saved mid-call and opened again, all gone once it burnt out; none " +
        "beyond its reach; one put out by a helicopter (" +
        firesOk.map(Number).join("") +
        ")",
    );

    var levels = floors(
        Logic,
        (await server.ssrLoadModule("/src/core/terrain.js")).default,
        await server.ssrLoadModule("/src/core/roadrules.js"),
        (await server.ssrLoadModule("/src/core/roadgraph.js")).default,
        ErrorCode,
        JSON.parse(JSON.stringify(out.save)),
      ),
      wrong = Object.keys(levels).filter(function (k) {
        return levels[k] !== true;
      });

    check(
      wrong.length === 0,
      "a tunnel dug through a hill, a road in it and one over it, a house in " +
        "a cave and one over that, driven through and over, saved by region " +
        "and opened again, brought down and filled" +
        (wrong.length > 0 ? " - not: " + wrong.join(", ") : ""),
    );

    var paced = pacedSites(Logic, JSON.parse(JSON.stringify(out.save)));

    check(
      paced.left === 0 && paced.most <= 2 * paced.sites + 64,
      "sites paced as a bench paces them: " +
        paced.sites +
        " up in " +
        paced.frames +
        " frames, the heap of due times at most " +
        paced.most +
        " entries",
    );

    var mods = {
      Logic: Logic,
      Replacement: Replacement,
      Server: (await server.ssrLoadModule("/src/core/server.js")).default,
      Mirror: (await server.ssrLoadModule("/src/core/mirror.js")).default,
    };

    var frames = was && ((hash) => was("frames", hash));

    reportServed("in this thread", await served(mods, out.save, false), frames);
    reportServed(
      "the server on a worker thread",
      await served(mods, out.save, true),
      frames,
    );
  }
} catch (e) {
  console.error(e);
  failures++;
} finally {
  await server.close();
}

process.exit(failures > 0 ? 1 : 0);
