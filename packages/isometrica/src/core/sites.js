/**
 * What goes up in the world and what is left lying in it: a building put up on a
 * site of its own, out of a save, in the place of another once the ground is
 * clear, and the rubble of one come down - for nothing, whoever asks. What it
 * costs and who may is asked before (the game's). What goes up later, or by
 * itself, is told of (settled), with the owner it was asked for: a number the
 * world never looks into, null for nobody. Somebody's goes up as they ask for it
 * (settle), nobody's every tick. See packages/isometrica/.claude/skills/buildings/going-up.md.
 */
import Events from "shared/events";
import BuildingCode from "../data/buildingcode";
import BuildingData from "../data/buildings";
import BuildingClassCode from "../data/classcode";
import Building from "./building";
import BuildingState from "./buildingstate";
import { demolitionOf, isBuilding } from "./clearing";
import ErrorCode from "./errorcode";
import Levels from "./levels";
import * as RoadRules from "./roadrules";
import Rotation from "./rotation";
import Terrain from "./terrain";
import TileIterator from "./tileiterator";

//what a variant's chance is told apart by (Logic#chance salt)
var VARIANT = 3;

var events = {
  //something put up later than it was asked for, or left lying, stands:
  //{building, owner} - after everybody heard of it built
  settled: 0,
};

/**
 * @param world {Logic}
 * @constructor
 */
function Sites(world) {
  this.world = world;
  //what is to go up where something else is coming down for it, once the
  //ground is clear (replaceLater): {code, tile, rotation, look, tiles, owner}
  //each
  this._replacing = [];
  //what went up waiting for its ground to be cleared first, the bulldozers
  //out to it (putUp): {building, tiles} each
  this._clearing = [];
}

Sites.events = Sites.prototype.events = events;

/**
 * What a building of a type goes up as: any of its variants, picked by
 * chance (see variants in data/buildings) - and a building that is no type
 * is itself.
 *
 * @param code {number}
 * @param [chance] {number} 0..1: Math.random's for a client picking it
 * @returns {number} the code of the building that goes up
 */
export function variantOf(code, chance) {
  var variants = BuildingData[code] && BuildingData[code].variants;

  if (variants === undefined) return code;

  //picked by whoever is to send it, where nothing is said (client/buildman)
  if (chance === undefined) chance = Math.random();

  return variants[Math.floor(chance * variants.length)];
}

/**
 * The variant that goes up on tile in a world, by the world's chance there
 * and then (Logic#chance): the same played again.
 *
 * @param world {Logic}
 * @param code {number}
 * @param tile {number}
 * @returns {number}
 */
export function variantIn(world, code, tile) {
  return variantOf(code, world.chance(tile, 0, world.clock, VARIANT));
}

/**
 * The road on tile that a road laid in look's material would be an upgrade
 * of - gravel to cobbles or asphalt, cobbles to asphalt (core/roadrules
 * MATERIALS) - or null: what is there is dug up and laid again where it is
 * (pave).
 *
 * @param world {Logic}
 * @param code {number} what is being put down
 * @param tile {number}
 * @param [look] {Object} what it would look like
 * @returns {Building|null}
 */
export function lesserRoad(world, code, tile, look) {
  var material = look ? look.material : undefined,
    there;

  if (
    BuildingData[code].classCode !== BuildingClassCode.road ||
    RoadRules.MATERIALS.indexOf(material) === -1
  )
    return null;

  there = world.buildings.get(tile);

  if (
    there === null ||
    BuildingData[there.buildingCode].classCode !== BuildingClassCode.road
  )
    return null;

  return RoadRules.MATERIALS.indexOf(material) >
    RoadRules.MATERIALS.indexOf(RoadRules.materialOf(there))
    ? there
    : null;
}

/**
 * Lays road again in what look says, the way it lies: its material, the way it
 * goes if it is laid one way, and its bus stop, if it has one, kept. It is
 * dug up and laid the way a new road is, through its works from the start -
 * closed meanwhile, off the network and nothing driving on it, the way a new
 * one is till it is finished - and whoever draws it told (Building stateChange).
 *
 * @param expense {number} what it cost, shown over it as a new road's price is
 */
export function pave(road, look, expense) {
  var next = { material: look.material };

  if (look.way !== undefined) next.way = look.way;
  if (road.look && road.look.stop) next.stop = true;

  road.look = next;
  road.expense = expense;
  road.rebuild();
}

//the tiles code stands on from tile, turned rotation times
function footprint(code, tile, rotation) {
  var data = BuildingData[code],
    iter = new TileIterator(
      tile,
      tile +
        (Rotation.sizeX(data, rotation) - 1) +
        (Rotation.sizeY(data, rotation) - 1) * Terrain.dy,
    ),
    r = [];

  while (!iter.done) r.push(TileIterator.next(iter));

  return r;
}

/**
 * How many tiles of the site of a building have a tree or a rock on them.
 */
export function sceneryOn(world, code, tile, rotation) {
  return footprint(code, tile, rotation).filter(function (t) {
    return world.envService.hasScenery(t);
  }).length;
}

/**
 * Whether code would fit where building stands, in a hollow, as high as it is
 * put up or at a level (core/levels): NO_HEADROOM for higher than its ceiling.
 *
 * @param world {Logic}
 * @param building {Building}
 * @param code {number}
 * @param rotation {number}
 * @param [level] {number}
 * @returns {number} ErrorCode
 */
export function headroom(world, building, code, rotation, level) {
  if (!Terrain.isUnder(building.tile)) return ErrorCode.NONE;

  var data = BuildingData[code],
    top =
      Math.max.apply(null, building.surface) +
      Levels.heightOf(
        data,
        level === undefined ? Levels.baseOf(data) : level,
        rotation,
      );

  return building.tiles().some(function (t) {
    var c = world.terrain.ceilingOf(t);

    return c !== null && Math.min.apply(null, c) < top;
  })
    ? ErrorCode.NO_HEADROOM
    : ErrorCode.NONE;
}

/**
 * What putting code up in the place of what stands on tile would be
 * (#replaceLater), code having to cover just the ground that stands on, turned
 * rotation times - but for its height, asked apart (headroom).
 *
 * @param world {Logic}
 * @param tile {number} any tile of what stands there
 * @param code {number} a building, or a type - any of its variants
 * @param rotation {number} quarter turns, 0..3
 * @returns {{error: number, tile: number, building: Building, takes: number}}
 *          tile the corner of what stands there; takes, for how many tiles'
 *          clearing (core/clearing demolitionOf)
 */
export function planReplace(world, tile, code, rotation) {
  var building = world.buildingService.get(tile),
    data = BuildingData[code];

  if (!isBuilding(building))
    return { error: ErrorCode.NOTHING_TO_CLEAR, tile: tile };

  tile = building.tile;

  if (data === undefined || data.classCode === BuildingClassCode.road)
    return { error: ErrorCode.BUILDING_NOT_AVAIL, tile: tile };

  if (
    Rotation.sizeX(data, rotation) !==
      Rotation.sizeX(building.data, building.rotation) ||
    Rotation.sizeY(data, rotation) !==
      Rotation.sizeY(building.data, building.rotation)
  )
    return { error: ErrorCode.WRONG_FOOTPRINT, tile: tile };

  //being brought down, nothing more to send
  var d = demolitionOf(world, building);

  if (d.tiles.length === 0)
    return { error: ErrorCode.BEING_CLEARED, tile: tile };

  return {
    error: ErrorCode.NONE,
    tile: tile,
    building: building,
    takes: d.takes,
  };
}

/**
 * What a storey more on the building on tile would be (core/levels; Building
 * upgrade): the level it goes up to - or why it cannot be: it has no levels,
 * is not standing finished (going up, on fire, burnt down, being demolished)
 * or is being upgraded already (CANT_UPGRADE), is at the top level
 * (TOP_LEVEL), or there is no room for it (NO_HEADROOM).
 *
 * @param world {Logic}
 * @param tile {number}
 * @returns {{error: number, level: number, building: Building|null}}
 */
export function planUpgrade(world, tile) {
  var building = world.buildingService.get(tile),
    r = { error: ErrorCode.NONE, level: 0, building: building };

  if (building === null || !Levels.levelled(building.data))
    r.error = ErrorCode.CANT_UPGRADE;
  else if (building.level >= Levels.MAX) r.error = ErrorCode.TOP_LEVEL;
  else if (
    building.getState() !== BuildingState.ready ||
    building.demolishing ||
    building.upgrading()
  )
    r.error = ErrorCode.CANT_UPGRADE;
  else {
    r.level = building.level + 1;
    r.error = headroom(
      world,
      building,
      building.buildingCode,
      building.rotation,
      r.level,
    );
  }

  return r;
}

/**
 * Puts a building up, a building site, as soon as its ground is cleared - bare,
 * or whatever was on it, trees, stones, rubble - by the bulldozers, sent there
 * (awaitClearing): being cleared from before what was on it goes, for whoever
 * shows it going to show it there till then. Not a road, which is dug out by
 * its own works, nor what goes up at once. Whether it can stand there is asked
 * before (Buildings#test).
 *
 * @param site {{code: number, tile: number, rotation: number, look: Object,
 *        surface: number[], expense: number}} code a building, not a type
 *        (variantIn); rotation quarter turns, 0..3 (core/rotation); look for a
 *        building put together out of parts - one is picked for it otherwise;
 *        surface for a road, the one it is laid with (core/surface) - its own
 *        otherwise; expense what it cost, for whoever shows that over it
 * @param [owner] {number} whose the site is
 * @returns {Building}
 */
Sites.prototype.putUp = function (site, owner) {
  var world = this.world,
    building = new Building(),
    waiting = null;

  building.owner = ownerOf(owner);
  if (site.look) building.look = site.look;
  building.init(world, site.code, site.tile, site.rotation);
  //a road laid as it was planned (client/road plan)
  if (Array.isArray(site.surface)) building.surface = site.surface.slice();

  if (
    building.data.classCode !== BuildingClassCode.road &&
    building.getState() === BuildingState.underConstruction
  ) {
    waiting = {
      building: building,
      tiles: footprint(site.code, site.tile, site.rotation),
    };

    waiting.tiles.forEach(function (t) {
      world.terrain.startClearing(t);
    });
    building.awaitClearing();
    this._clearing.push(waiting);
  }

  building.expense = site.expense;

  world.buildings.build(building);

  //the bulldozers out to the ground it waits for (core/works)
  if (waiting !== null) world.works.sweep(waiting.tiles);

  return building;
};

/**
 * Puts a building back where a save says it stood: no build test, standing
 * finished from the start - or, if it was still going up, going on from as far
 * along as it was. What the build test looks at was the player's
 * business back when they built it.
 *
 * @param row {Object} as #row made it - its code and tile, and of the rest
 *        whatever there is: a save of before has less of it
 * @param [owner] {number} whose it is
 * @returns {Building}
 */
Sites.prototype.restore = function (row, owner) {
  //saves written before the codes were made numbers carry them as strings
  var code = parseInt(row.code, 10),
    demolition = row.demolition,
    building = new Building();

  //its name, kept (saves from before buildings kept theirs: a new one)
  if (row.id > 0) building.id = row.id;
  building.owner = ownerOf(owner);

  //one still going up when it was saved goes on from there - anything else
  //was up long ago
  building.init(
    this.world,
    code,
    row.tile,
    row.rotation,
    typeof row.progress === "number" ? row.progress : true,
  );

  if (row.look !== undefined) building.look = row.look;
  if (Array.isArray(row.surface)) building.surface = row.surface.slice();
  //on fire, or burnt down, since then (core/building ignite)
  if (typeof row.fire === "number") building.restoreFire(row.fire);
  //upgraded (core/levels): as far as it had come, and one going on picks up
  //where it was left
  if (typeof row.level === "number")
    building.level = Math.max(
      building.level,
      Math.min(Levels.MAX, Math.floor(row.level)),
    );
  //knocked about
  if (typeof row.health === "number") building.health = row.health;
  //parts of it down, and which tiles are only its yard
  if (Array.isArray(row.down)) building.down = row.down.slice();
  if (Array.isArray(row.yards)) building.yards = row.yards.slice();
  //being demolished, and the tiles of it down by then - with any a blast
  //took
  if (demolition && typeof demolition === "object") {
    building.demolishing = true;
    building.down = (building.down || []).concat(
      (Array.isArray(demolition.down) ? demolition.down : []).filter(
        function (t) {
          return !building.isDown(t);
        },
      ),
    );
  }

  this.world.buildings.build(building);

  if (
    typeof row.upgrade === "number" &&
    building.getState() === BuildingState.ready &&
    !building.demolishing &&
    building.level < Levels.MAX
  )
    building.upgrade(row.upgrade);

  //waiting for its ground still (putUp): it goes on waiting, and
  //goes up once its tiles are cleared - the bulldozers back at them with
  //the works' save (Works#load); with none, at the next tick (settle)
  if (row.clearing === true) {
    building.awaitClearing();
    if (building.clearing())
      this._clearing.push({
        building: building,
        tiles: footprint(code, row.tile, building.rotation),
      });
  }

  return building;
};

/**
 * A building as it goes into a save (a region's: core/persistence
 * regions).
 *
 * @param building {Building}
 * @returns {Object}
 */
Sites.prototype.row = function (building) {
  return {
    id: building.id,
    code: building.buildingCode,
    tile: building.tile,
    rotation: building.rotation || 0,
    //how far along it is, for one still going up
    progress:
      building.getState() === BuildingState.underConstruction
        ? building.getProgress()
        : undefined,
    //what it looks like, for one put together out of parts picked for it
    //- and for a road, what it is laid in and, one-way, the way it goes
    look: building.look,
    //what it stands on (core/surface)
    surface: building.surface || undefined,
    //when it was set on fire, if it was
    fire: building.fire !== null ? building.fire : undefined,
    //how sound it is, knocked about by a blast
    health: building.health < 100 ? building.health : undefined,
    //parts of it down, and which tiles are only its yard
    down: building.down !== null ? building.down : undefined,
    yards: building.yards !== null ? building.yards : undefined,
    //being demolished, and how far down it has come
    demolition: building.demolishing
      ? { down: (building.down || []).slice() }
      : undefined,
    //waiting for its ground to be cleared before it goes up (putUp)
    clearing: building.clearing() ? true : undefined,
    //upgraded past the level it was put up at (core/levels), and how far
    //along an upgrade going on is
    level:
      building.level > Levels.baseOf(building.data)
        ? building.level
        : undefined,
    upgrade: building.upgrading() ? building.upgradeProgress() : undefined,
  };
};

//nobody, however it was said
function ownerOf(owner) {
  return owner === undefined ? null : owner;
}

function tell(self, building) {
  Events.fire(self, events.settled, {
    building: building,
    owner: building.owner,
  });
}

//what something left lying was, for it to be drawn as that come down: as many
//storeys high as it was upgraded to (core/levels)
function asItStood(building) {
  return {
    code: building.buildingCode,
    tile: building.tile,
    rotation: building.rotation || 0,
    look: building.look || undefined,
    level:
      building.level > Levels.baseOf(building.data)
        ? building.level
        : undefined,
  };
}

//something left lying on tile, looking as look says: any kind of rubble
function leave(self, tile, look, owner) {
  var building = self.restore(
    {
      code: variantIn(self.world, BuildingCode.rubble, tile),
      tile: tile,
      look: look,
    },
    owner,
  );

  tell(self, building);

  return building;
}

/**
 * Leaves a heap of rubble lying on tile (data/buildings rubble): of any kind
 * of it, of pile - the one the heaps a building left are all of, which run
 * on into each other and into no other pile's (client/rubble) - unpaid,
 * there till it is cleared away or built over, and saved as anything
 * standing is, its pile with it (look) - and what it is the rubble of, to
 * be drawn as that come down (client/buildingview rubble of), and whether it
 * was burnt out first.
 *
 * @param tile {number}
 * @param heap {{pile: number, of: Building, burnt: boolean}} the pile it is a
 *        heap of; what it is the rubble of, if it is known, and whether that
 *        was burnt out when it came down
 * @param [owner] {number} whose it is, as of #leaveFallen and #leaveWreck
 * @returns {Building}
 */
Sites.prototype.leaveRubble = function (tile, heap, owner) {
  var look = { pile: heap.pile };

  if (heap.of) {
    look.of = asItStood(heap.of);
    if (heap.burnt) look.of.burnt = true;
  }

  return leave(this, tile, look, owner);
};

/**
 * Leaves a tree knocked down lying on tile, the way it fell, till it is
 * cleared away (client/buildingview fallen): a tree the world grew there,
 * or one planted - which it was, how it was turned, and which way it fell.
 *
 * @param tile {number}
 * @param tree {{code: number, rotation: number, world: boolean, way:
 *        string}} way "x+", "x-", "y+" or "y-" (client/view headings)
 */
Sites.prototype.leaveFallen = function (tile, tree, owner) {
  return leave(this, tile, { fallen: tree }, owner);
};

/**
 * Leaves what was a yard of building on tile - its car park, its playground,
 * its garden, a park - wrecked, and nothing on it put up again (client/
 * buildingview wreck): what it was kept for it to be drawn, wrecked, the
 * way the rubble is (data/buildings rubble), but none of the heaps of it.
 *
 * @param tile {number}
 * @param building {Building} what it was a yard of, as it stood
 */
Sites.prototype.leaveWreck = function (tile, building, owner) {
  return leave(this, tile, { wreck: asItStood(building) }, owner);
};

/**
 * Has code go up on tile, turned rotation times, looking as look says, once
 * the ground under it is clear - what stood there being cleared away for it
 * (core/clearing): its tiles kept for it meanwhile (core/buildings reserve).
 * It goes up as a building site, there and then, as soon as the last of its
 * tiles is clear (#settle).
 *
 * @param code {number} a building - not a type
 * @param tile {number} its corner with the least x and y
 * @param rotation {number} quarter turns, 0..3
 * @param [look] {Object|null} for one put together out of parts
 * @param owner {number} whose it is to be
 */
Sites.prototype.replaceLater = function (code, tile, rotation, look, owner) {
  var r = {
    code: code,
    tile: tile,
    rotation: rotation | 0,
    look: look || undefined,
    tiles: footprint(code, tile, rotation),
    owner: ownerOf(owner),
  };

  this._replacing.push(r);
  this.world.buildingService.reserve(r.tiles);
  this.settle(r.owner);
};

/**
 * What of an owner's is to go up where something is coming down for it, still
 * waiting for its ground (replaceLater), in the order it was asked for.
 *
 * @param owner {number}
 * @returns {{code: number, tile: number, rotation: number, look: Object,
 *          tiles: number[]}[]}
 */
Sites.prototype.replacing = function (owner) {
  return this._replacing.filter(function (r) {
    return r.owner === owner;
  });
};

/**
 * What a save says was waiting to go up where something was coming down
 * for it: up now, a building site from the start, on ground that is clear
 * by now - or nothing, for ground something else stands on.
 *
 * @param [list] {Object[]} {code, tile, rotation, look} each
 * @param owner {number}
 */
Sites.prototype.loadReplacing = function (list, owner) {
  var self = this,
    test = this.world.buildingService;

  (list || []).forEach(function (r) {
    var code = parseInt(r.code, 10),
      w = {
        code: code,
        tile: r.tile,
        rotation: r.rotation | 0,
        look: r.look,
        owner: ownerOf(owner),
      };

    if (BuildingData[code] === undefined) return;

    if (test.test(code, r.tile, r.rotation) === ErrorCode.NONE) goUp(self, w);
    //what it was waiting for is coming down still, as far as it had come -
    //and it waits on for it
    else if (
      (w.tiles = footprint(code, r.tile, w.rotation)).every(function (t) {
        var b = test.get(t);

        return b === null || b.demolishing;
      })
    ) {
      self._replacing.push(w);
      test.reserve(w.tiles);
    }
  });
};

/**
 * Whatever was waiting for its ground (replaceLater) goes up, a building
 * site, on ground that is clear now: none of its tiles being cleared still,
 * nothing standing on any - the building it is to replace down to its last
 * tile. And a building waiting for its ground to be cleared before it goes
 * up (putUp) goes up once it all is - one cleared away meanwhile let go of.
 * Asked for an owner's own every tick, and when a tile is done with
 * (Terrain clearingEnded): the order is the owner's to say.
 *
 * @param owner {number|null}
 */
Sites.prototype.settle = function (owner) {
  var self = this,
    terrain = this.world.terrain,
    held = this.world.buildingService;

  if (self._clearing.length > 0)
    self._clearing = self._clearing.filter(function (site) {
      var b = site.building;

      if (b.owner !== owner) return true;

      //gone meanwhile, or being demolished: not to go up
      if (held.get(b.tile) !== b || !b.clearing() || b.demolishing)
        return false;

      if (
        site.tiles.some(function (t) {
          return terrain.beingCleared(t);
        })
      )
        return true;

      b.cleared();
      return false;
    });

  if (self._replacing.length === 0) return;

  self._replacing.slice().forEach(function (r) {
    if (r.owner !== owner) return;
    if (
      r.tiles.some(function (tile) {
        return terrain.beingCleared(tile) || held.get(tile) !== null;
      })
    )
      return;

    self._replacing.splice(self._replacing.indexOf(r), 1);
    held.release(r.tiles);
    goUp(self, r);
  });
};

/**
 * Puts up what was waiting for its ground (replaceLater), a building site
 * from the start: paid for, if at all, when it was asked for, so with nothing
 * to show over it for what it cost.
 */
function goUp(self, r) {
  var building = new Building();

  building.owner = r.owner;
  building.init(self.world, r.code, r.tile, r.rotation, 0);
  if (r.look !== undefined && r.look !== null) building.look = r.look;
  building.expense = 0;

  self.world.buildings.build(building);
  tell(self, building);
}

export default Sites;
