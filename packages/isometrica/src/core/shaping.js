/**
 * The ground raised, lowered and pulled, and the rock under it dug out and put
 * back, as the world does it: for nothing, whoever asks. Worked out first, with
 * what is in the way and how much there is to pay for, if anybody does
 * (the game's), then done. See packages/isometrica/.claude/skills/buildings/going-up.md.
 */
import BuildingClassCode from "../data/classcode";
import BuildingData from "../data/buildings";
import ErrorCode from "./errorcode";
import Surface from "./surface";
import TerrainType from "./terraintype";
import { weather } from "./scree";

//whether nothing is to move under a tile: still being cleared - or something
//is to go up there once the rest of its ground is (core/sites replaceLater)
function held(world, tile) {
  return (
    world.terrain.beingCleared(tile) || world.buildingService.reserved(tile)
  );
}

//how far the corner of tile that goes furthest does, steps: what it is
//paid for by, where more than one is asked for at once
function stepsOf(before, after, tile) {
  var a = before.tileCorners(tile, [0, 0, 0, 0]),
    b = after.tileCorners(tile, [0, 0, 0, 0]);

  return a.reduce(function (most, h, k) {
    return Math.max(most, Math.abs(b[k] - h));
  }, 1);
}

//whether tile ends up higher
function rises(before, after, tile) {
  function sum(c) {
    return c[0] + c[1] + c[2] + c[3];
  }

  return (
    sum(after.tileCorners(tile, [0, 0, 0, 0])) >
    sum(before.tileCorners(tile, [0, 0, 0, 0]))
  );
}

// What was pulled as a plan (Terrain#planMoves) torn off what is in its way:
// the tiles of a building that would not stand on the ground as it would be,
// those being cleared or kept for one, stay as they are and the rest goes on
// past them. {plan, held: Set of them, blocked: the buildings' among them}
function planRound(world, tiles, moves) {
  var terrain = world.terrain,
    plan = terrain.planMoves(tiles, moves),
    stay = new Set(),
    blocked = [];

  if (plan !== null) {
    var after = terrain.after(plan);

    plan.tiles.forEach(function (tile) {
      if (stay.has(tile)) return;

      var b = world.buildingService.get(tile);

      if (held(world, tile)) stay.add(tile);
      else if (
        b !== null &&
        BuildingData[b.buildingCode].classCode !== BuildingClassCode.tree &&
        !Surface.standsOn(after, b)
      )
        for (var iter = b.occupiedTiles(); !iter.done;) {
          var t = iter.next();

          stay.add(t);
          blocked.push(t);
        }
    });
    if (stay.size > 0) plan = terrain.planMoves(tiles, moves, stay);
  }

  return { plan: plan, held: stay, blocked: blocked };
}

/**
 * What raising or lowering tiles would do to the ground, as one piece of land -
 * see Terrain#planLevel - or why it cannot be: nothing is moved.
 *
 * @param world {Logic}
 * @param tiles {number[]}
 * @param direction {number} 1 to raise, -1 to lower
 * @param [moves] {Object[]} instead of a step that way, what was pulled
 *        (Terrain#planMoves)
 * @returns {{error: number, tile: number, takes: Object, plan: Object,
 *          planted: number[], kept: Building[], blocked: number[],
 *          held: Set}} takes how much of it there is: {land, water} tiles'
 *          steps, water what is raised out of it, and clear, the trees and
 *          stones on it; plan, planted and kept - what stays standing - for
 *          #moveGround: the ground to move and the trees put down in its way.
 *          blocked is, with TILE_TAKEN, every tile the buildings in the way
 *          stand on - the whole of each of them; held, with moves, the tiles
 *          the ground is torn round instead (planRound)
 */
export function planGround(world, tiles, direction, moves) {
  var terrain = world.terrain,
    round = moves ? planRound(world, tiles, moves) : null,
    plan = round !== null ? round.plan : terrain.planLevel(tiles, direction),
    tile0 = tiles[0],
    takes = { land: 0, water: 0, clear: 0 },
    planted = [],
    blocked = [],
    blockers = Object.create(null),
    kept = [],
    keeps = Object.create(null),
    //(the scree of a wall is not paid for)
    before = terrain.plain(),
    after,
    tile,
    building,
    steps,
    occupied,
    i;

  if (plan === null)
    return { error: ErrorCode.TERRAFORM_TOO_LARGE, tile: tile0 };

  //nothing picked but what is in the way
  if (
    round !== null &&
    round.held.size > 0 &&
    tiles.every(function (tile) {
      return round.held.has(tile | 0);
    })
  )
    return round.blocked.length > 0
      ? {
          error: ErrorCode.TILE_TAKEN,
          tile: round.blocked[0],
          blocked: round.blocked,
        }
      : { error: ErrorCode.BEING_CLEARED, tile: tile0 };

  after = terrain.after(plan);

  //rock enough left over the caves under it, none of them broken into
  var rock = terrain.hollows.check(after, plan.tiles);

  if (rock.error !== ErrorCode.NONE)
    return {
      error: rock.error,
      tile: rock.tile,
      held: round === null ? undefined : round.held,
      plan: plan,
    };

  for (i = 0; i < plan.tiles.length; i++) {
    tile = plan.tiles[i];

    if (held(world, tile))
      return { error: ErrorCode.BEING_CLEARED, tile: tile };

    building = world.buildingService.get(tile);

    //a tree or cliff the player put down goes the way a wild one does
    if (building !== null) {
      //one whose surface fits the ground as it will be stays, on concrete
      //that takes up the difference (core/surface) - the ground under it
      //is paid for all the same
      if (keeps[building.tile] === undefined)
        keeps[building.tile] =
          BuildingData[building.buildingCode].classCode !==
            BuildingClassCode.tree && Surface.standsOn(after, building);

      if (keeps[building.tile] === true) {
        if (kept.indexOf(building) === -1) kept.push(building);
      }
      //every one of them, so that the player sees all there is to
      //move out of the way rather than one at a time
      else if (
        BuildingData[building.buildingCode].classCode !== BuildingClassCode.tree
      ) {
        if (blockers[building.tile] !== true) {
          blockers[building.tile] = true;

          occupied = building.occupiedTiles();
          while (!occupied.done) blocked.push(occupied.next());
        }

        continue;
      } else {
        planted.push(building.tile);
        takes.clear++;
      }
    }

    //what the tile is and what grows there are looked up before the
    //ground moves
    steps = moves ? stepsOf(before, after, tile) : 1;
    if (
      (moves ? rises(before, after, tile) : direction > 0) &&
      terrain.getTerrainType(tile) === TerrainType.water
    )
      takes.water += steps;
    else takes.land += steps;

    if (world.envService.hasScenery(tile)) takes.clear++;
  }

  if (blocked.length > 0)
    return {
      error: ErrorCode.TILE_TAKEN,
      tile: blocked[0],
      blocked: blocked,
    };

  return {
    error: ErrorCode.NONE,
    tile: tile0,
    takes: takes,
    plan: plan,
    planted: planted,
    kept: kept,
    held: round === null ? undefined : round.held,
  };
}

//a plan of moves with what its walls get once made (core/scree) - which moves
//the ground under more tiles, those with nothing on them: cleared as well
function screed(world, plan, moves) {
  if (!moves) return plan;

  var made = weather(world.terrain, plan, function (tile) {
    return world.buildingService.get(tile) !== null || held(world, tile);
  });

  if (made.leaned)
    made.tiles = Array.from(new Set(plan.tiles.concat(made.leaned)));

  return made;
}

/**
 * Moves the ground as planned (planGround): the trees put down in its way gone,
 * what stays standing on its surface where it stood.
 *
 * @param world {Logic}
 * @param planned {{error: number, plan: Object, planted: number[],
 *        kept: Building[]}} one with no error: refused, nothing moves
 * @param [moves] {Object[]} as it was planned with
 */
export function moveGround(world, planned, moves) {
  var terrain = world.terrain,
    keep = Object.create(null),
    i;

  if (planned.error !== ErrorCode.NONE) return;

  //cleared by hand, since the ground only clears the tiles it never did
  //before
  for (i = 0; i < planned.planted.length; i++)
    terrain.clearTile(planned.planted[i]);

  planned.kept.forEach(function (building) {
    var iter = building.occupiedTiles();

    while (!iter.done) keep[iter.next()] = true;
  });

  terrain.modify(screed(world, planned.plan, moves), keep);
}

//a plan of the hollows (core/hollows) with how many of them it is, and what is
//in its way: {error, tile, takes, plan, blocked}
function planHollows(world, plan, tile0) {
  var terrain = world.terrain,
    after = terrain.hollowedBy(plan),
    count = plan.put.length + plan.gone.length,
    cells = plan.gone.concat(
      plan.put.map(function (h) {
        return h.cell;
      }),
    ),
    blocked = [],
    check;

  if (count === 0) return { error: ErrorCode.NOTHING_TO_DIG, tile: tile0 };

  cells.forEach(function (cell) {
    var b = world.buildingService.get(cell);

    if (
      b !== null &&
      blocked.indexOf(cell) === -1 &&
      !(after.hasCell(cell) && Surface.standsOn(after, b))
    )
      blocked.push.apply(blocked, b.tiles());
  });
  if (blocked.length > 0)
    return {
      error: ErrorCode.TILE_TAKEN,
      tile: blocked[0],
      blocked: blocked,
    };

  //as the ground's (planGround)
  for (var i = 0; i < cells.length; i++)
    if (held(world, cells[i]))
      return { error: ErrorCode.BEING_CLEARED, tile: cells[i] };

  check = after.hollows.check(after, after.hollows.tilesOf(plan));
  //without the scree on the ground as well, which goes when it is built on
  if (check.error === ErrorCode.NONE)
    check = after.hollows.check(after.plain(), after.hollows.tilesOf(plan));
  if (check.error !== ErrorCode.NONE)
    return { error: check.error, tile: check.tile };

  return { error: ErrorCode.NONE, tile: tile0, takes: count, plan: plan };
}

/**
 * What digging blocks of rock out would be, or raising the ceilings of taller a
 * storey (core/hollows dig): nothing is dug.
 *
 * @param world {Logic}
 * @param blocks {number[][]} [tile, the floor's height, steps] each
 * @param [taller] {number[]} cells
 * @returns {{error: number, tile: number, takes: number, plan: Object,
 *          blocked: number[]}} takes, how many blocks it is; plan for
 *          #moveHollows; blocked as planGround's
 */
export function planDig(world, blocks, taller) {
  return planHollows(
    world,
    world.terrain.hollows.dig(blocks, taller),
    blocks.length > 0 ? blocks[0][0] : taller ? taller[0] : -1,
  );
}

/** What putting the rock back into cells would be, as #planDig. */
export function planFill(world, cells) {
  return planHollows(world, world.terrain.hollows.fill(cells), cells[0]);
}

/** What moving the floors of cells a step would be, as #planDig. */
export function planShift(world, cells, direction) {
  return planHollows(
    world,
    world.terrain.hollows.shift(cells, direction),
    cells[0],
  );
}

/**
 * Digs, fills or shifts as planned (planDig, planFill, planShift).
 *
 * @param world {Logic}
 * @param planned {{error: number, plan: Object}} one with no error: refused,
 *        nothing moves
 */
export function moveHollows(world, planned) {
  if (planned.error === ErrorCode.NONE) world.terrain.reshape(planned.plan);
}
