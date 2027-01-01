/**
 * Ground cleared and buildings brought down a tile at a time, as the world does
 * it: for nothing, whoever asks. What it costs and who may is asked before
 * (the game's). See packages/isometrica/.claude/skills/buildings/coming-down.md.
 */
import Events from "shared/events";
import BuildingClassCode from "../data/classcode";
import ErrorCode from "./errorcode";

/**
 * Whether what stands on a tile is a building: anything but a tree - rubble is
 * one - or a road, which are cleared away at once. A building is demolished,
 * a tile at a time, and blown up, and burns.
 *
 * @param building {Building|null}
 * @returns {boolean}
 */
export function isBuilding(building) {
  return (
    building !== null &&
    building.data.classCode !== BuildingClassCode.tree &&
    building.data.classCode !== BuildingClassCode.road
  );
}

/**
 * What of a building demolishing it would clear: its tiles still standing that
 * are not being cleared already. Nothing of one up yet, its ground still being
 * cleared for it to go up (Construction awaitClearing): nothing to bring down,
 * so called off there and then (carryOut) - its tiles still being cleared,
 * cleared all the same.
 *
 * @param world {Logic}
 * @param building {Building}
 * @returns {{building: Building, tiles: number[], takes: number,
 *          first: boolean, calledOff: boolean}} takes, for how many tiles'
 *          clearing: every one of it, but none for one called off, or being
 *          demolished already; first, whether it is asked for the first time
 */
export function demolitionOf(world, building) {
  var terrain = world.terrain,
    waiting =
      building.clearing !== undefined && building.clearing()
        ? building.tiles().filter(function (t) {
            return terrain.beingCleared(t);
          })
        : [],
    first = !building.demolishing;

  if (waiting.length > 0)
    return {
      building: building,
      tiles: waiting,
      takes: 0,
      first: false,
      calledOff: true,
    };

  return {
    building: building,
    tiles: building.tilesLeft().filter(function (t) {
      return !terrain.beingCleared(t);
    }),
    takes: first ? building.tiles().length : 0,
    first: first,
    calledOff: false,
  };
}

/**
 * The tiles clearing the tile clears: every tile of whatever stands on it -
 * a building comes down whole - or the tile, for a tree or stones the world
 * put there; none, for bare ground, which has nothing to clear away.
 */
function clearedBy(world, tile) {
  var building = world.buildingService.get(tile);

  if (building === null) return world.envService.hasScenery(tile) ? [tile] : [];

  return building.tiles();
}

/**
 * What clearing a tile is: the demolition of the building on it (demolitionOf),
 * or the ground cleared there and then - for #carryOut.
 *
 * @param world {Logic}
 * @param tile {number}
 * @returns {{building: Building|null, tiles: number[], takes: number,
 *          first: boolean, calledOff: boolean}} building null for ground, a
 *          tree and a road; tiles none where there is nothing to clear
 */
export function planOf(world, tile) {
  var building = world.buildingService.get(tile),
    tiles;

  if (isBuilding(building)) return demolitionOf(world, building);

  tiles = clearedBy(world, tile);

  return {
    building: null,
    tiles: tiles,
    takes: tiles.length,
    first: false,
    calledOff: false,
  };
}

/**
 * What clearing tiles would be, all of them together: every tile of a building
 * on any of them, each once.
 *
 * @param world {Logic}
 * @param tiles {number[]}
 * @returns {{error: number, takes: number}} takes, for how many tiles' clearing;
 *          error NOTHING_TO_CLEAR, or BEING_CLEARED for tiles still being
 *          cleared from before (Terrain#beingCleared)
 */
export function survey(world, tiles) {
  var cleared = Object.create(null),
    buildings = [],
    takes = 0,
    any = false,
    busy = false;

  tiles.forEach(function (picked) {
    var building = world.buildingService.get(picked);

    //a building, demolished: what of it is left to clear, once
    if (isBuilding(building)) {
      if (buildings.indexOf(building) !== -1) return;
      buildings.push(building);

      var d = demolitionOf(world, building);

      if (d.tiles.length === 0) busy = true;
      else {
        takes += d.takes;
        any = true;
      }
      return;
    }

    clearedBy(world, picked).forEach(function (tile) {
      if (cleared[tile] === true) return;

      cleared[tile] = true;
      takes++;
      any = true;
    });

    if (world.terrain.beingCleared(picked)) busy = true;
  });

  return {
    error: any
      ? ErrorCode.NONE
      : busy
        ? ErrorCode.BEING_CLEARED
        : ErrorCode.NOTHING_TO_CLEAR,
    takes: takes,
  };
}

/**
 * Clears what a plan says (planOf): a tree, a road, stones the world put there,
 * gone there and then. A building is demolished instead: its tiles still
 * standing being cleared, whoever shows it told to send the bulldozers to them
 * (buildingDemolish), and kept, being demolished (Building demolishing), till
 * its last tile is down (#tileDown). The tiles cleared are being cleared from
 * then on (Terrain#beingCleared) - nothing built on them, nor the ground moved
 * under them - until a bulldozer gets there (core/works, which whoever asks
 * sends). A plan with no tiles is nothing to do, and nobody is told.
 */
export function carryOut(world, plan) {
  var terrain = world.terrain,
    service = world.buildingService,
    building = plan.building,
    tiles = plan.tiles,
    i;

  if (tiles.length === 0) return;

  //nothing of it up yet: gone at once, the bulldozers clearing its ground
  //going on with it (demolitionOf)
  if (plan.calledOff) {
    building.tiles().forEach(function (t) {
      terrain.clear(t);
    });
    return;
  }

  if (plan.first) {
    building.demolishing = true;
    building.down = building.down || [];
  }

  //being cleared before any of it goes, till a bulldozer gets there
  for (i = 0; i < tiles.length; i++) terrain.startClearing(tiles[i]);

  if (building === null) {
    for (i = 0; i < tiles.length; i++) terrain.clear(tiles[i]);
    return;
  }

  Events.fire(service, service.events.buildingDemolish, {
    building: building,
    tiles: tiles,
  });
  //out of service from now on
  if (plan.first)
    Events.fire(building, building.events.stateChange, building.getState());
}

/**
 * A tile of a building being demolished is down, its rubble pushed away
 * (core/works): the ground there bare - and the building gone once
 * its last tile is.
 *
 * @param world {Logic}
 * @param tile {number}
 */
export function tileDown(world, tile) {
  var building = world.buildingService.get(tile),
    terrain = world.terrain;

  if (building === null || !building.demolishing || building.isDown(tile))
    return;

  building.down.push(tile);
  //a tile of it down: its region is saved again (Logic#touch)
  if (world.touch) world.touch(building.tile);
  terrain.bare(tile);

  if (building.tilesLeft().length === 0)
    building.tiles().forEach(function (t) {
      terrain.clear(t);
    });
  else Events.fire(building, building.events.stateChange, building.getState());
}
