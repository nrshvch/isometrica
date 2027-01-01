/**
 * A blast, a fall, a fire set, as the world does them: for nothing, whoever
 * asks. What is left lying is told of as it lies (core/sites settled), by the
 * owner given. See packages/isometrica/.claude/skills/buildings/coming-down.md.
 */
import Events from "shared/events";
import BuildingCode from "../data/buildingcode";
import BuildingClassCode from "../data/classcode";
import BuildingState from "./buildingstate";
import ErrorCode from "./errorcode";
import Terrain from "./terrain";

//what the chance of the pile a building's rubble is of is told apart by
//(Logic#chance salt)
var PILE = 4;

//how hard a blast hits a part of a building so many tiles off the nearest
//part of what went up, out of its health (core/building damage): next to
//it, and across a road from it, all of it - down that part comes - and
//less and less of it further off; and how far off a tree goes over
var BLAST = [100, 100, 100, 70, 35],
  TREES_FALL = 2;

//a part hit less hard than that may come down all the same, the harder the
//likelier: from how hard; and a building burnt out, a shell, comes down
//altogether, hit as hard as that
var GIVES_FROM = 40,
  RUIN_GIVES = 30;

//a number 0..1 for a tile and a salt, the same every time
function hashOf(tile, salt) {
  var h = Math.imul((tile | 0) ^ Math.imul(salt | 0, 0x27d4eb2d), 0x9e3779b1);

  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);

  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

//the nearest of tiles to a tile, and how far it is: the fewest across or
//along - [distance, the tile]
function nearest(tile, tiles) {
  var x = Terrain.extractX(tile),
    y = Terrain.extractY(tile),
    best = [Infinity, null];

  tiles.forEach(function (u) {
    var d = Math.max(
      Math.abs(x - Terrain.extractX(u)),
      Math.abs(y - Terrain.extractY(u)),
    );

    if (d < best[0]) best = [d, u];
  });

  return best;
}

//what stands on tile x, y on a level with a cell, more or less (Terrain#near)
function nearBuilding(world, from, x, y) {
  var cells = world.terrain.near(
    from,
    x - Terrain.extractX(from),
    y - Terrain.extractY(from),
    [],
  );

  for (var i = 0; i < cells.length; i++) {
    var b = world.buildingService.get(cells[i]);

    if (b !== null) return b;
  }

  return null;
}

/**
 * What a blast off tiles hits round it (explode) - its parts, the tiles of
 * the building that went up, not its yard: every building within reach of
 * them - nothing that is nobody's, a tree, a heap of rubble, nor a road -
 * every tile of it in reach, and how hard each is hit; a part of the
 * building itself, how hard by how far off it is (BLAST); its yard, if it
 * gets as hard, wrecked. What of each comes down, falls says.
 *
 * @param world {Logic}
 * @param tiles {number[]} where it went up
 * @param [except] {Building} what went up
 * @param [yard] {function(number): boolean} whether a tile is only a yard,
 *        as whoever draws it knows - as each building knows, without
 * @returns {{building: Building, distance: number, parts: Object[]}[]}
 *          parts {tile, distance, damage, yard} each; nearest first
 */
export function blast(world, tiles, except, yard) {
  var reach = BLAST.length - 1,
    x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity,
    seen = [],
    out = [];

  if (tiles.length === 0) return out;

  tiles.forEach(function (t) {
    x0 = Math.min(x0, Terrain.extractX(t));
    y0 = Math.min(y0, Terrain.extractY(t));
    x1 = Math.max(x1, Terrain.extractX(t));
    y1 = Math.max(y1, Terrain.extractY(t));
  });

  for (var x = x0 - reach; x <= x1 + reach; x++)
    for (var y = y0 - reach; y <= y1 + reach; y++) {
      var b = nearBuilding(world, tiles[0], x, y);

      //nor a building being demolished: the bulldozers bring that down, a
      //tile at a time (demolish)
      if (
        b === null ||
        b === except ||
        b.demolishing ||
        seen.indexOf(b) >= 0 ||
        b.data.classCode === BuildingClassCode.tree ||
        b.data.classCode === BuildingClassCode.road
      )
        continue;

      seen.push(b);

      var parts = [],
        d = Infinity;

      b.tiles().forEach(function (t) {
        var n = nearest(t, tiles)[0];

        if (n > reach || b.isDown(t)) return;

        parts.push({
          tile: t,
          distance: n,
          damage: BLAST[n],
          yard: yard ? yard(t) : b.isYard(t),
        });
        d = Math.min(d, n);
      });

      //only its yard in reach, and that not hard enough to be wrecked - a
      //burnt-out shell, anything of it
      if (
        parts.filter(function (p) {
          return (
            !p.yard || p.damage >= 100 || b.getState() === BuildingState.ruin
          );
        }).length > 0
      )
        out.push({ building: b, distance: d, parts: parts });
    }

  return out.sort(function (a, b) {
    return a.distance - b.distance;
  });
}

/**
 * The trees a blast off tiles knocks down (explode): every tree within
 * TREES_FALL of them - one the world grew, one planted - and the way each
 * goes over, away from the nearest of them: {tile, way, code, rotation,
 * world} each, way "x+", "x-", "y+", "y-".
 *
 * @param world {Logic}
 * @param tiles {number[]}
 * @returns {Object[]}
 */
export function treesIn(world, tiles) {
  var service = world.buildingService,
    env = world.envService,
    seen = {},
    out = [];

  tiles.forEach(function (t) {
    for (var dx = -TREES_FALL; dx <= TREES_FALL; dx++)
      for (var dy = -TREES_FALL; dy <= TREES_FALL; dy++) {
        //(no tree stands under a roof)
        if (Terrain.isUnder(t)) continue;

        var u = t + dx + dy * Terrain.dy;

        if (seen[u]) continue;
        seen[u] = true;

        var b = service.get(u),
          planted =
            b !== null &&
            b.data.classCode === BuildingClassCode.tree &&
            b.data.variantOf !== BuildingCode.rubble,
          code = planted ? b.buildingCode : b === null ? env.getTree(u) : null;

        if (code === null || code === undefined) continue;

        var from = nearest(u, tiles)[1],
          wx = Terrain.extractX(u) - Terrain.extractX(from),
          wy = Terrain.extractY(u) - Terrain.extractY(from),
          way =
            Math.abs(wx) >= Math.abs(wy)
              ? wx >= 0
                ? "x+"
                : "x-"
              : wy >= 0
                ? "y+"
                : "y-";

        out.push({
          tile: u,
          way: way,
          code: code,
          rotation: planted ? b.rotation || 0 : 0,
          world: !planted,
        });
      }
  });

  return out;
}

/**
 * Brings down what stands on tile: gone from the world, the ground under it
 * bare earth, never grown over by the world again (Terrain clear) - a heap
 * of rubble left on every tile of it that was the building itself
 * (core/sites leaveRubble), all of them one pile of its own, and every
 * tile of it that was only its yard - its car park, its playground, its
 * garden, a park - left as it was, wrecked (core/sites leaveWreck); both
 * there till cleared away or built over.
 *
 * @param yard {function(number): boolean} whether a tile of it was only its
 *        yard - as whoever draws it knows; as it knows, without
 * @param owner {number} whose what is left of it is
 * @returns {number[]} every tile of it
 */
function bringDown(world, building, yard, owner) {
  var terrain = world.terrain,
    tiles = building.tiles(),
    //a site going up has no yard yet to wreck: bare ground
    wrecks = building.getState() !== BuildingState.underConstruction,
    //which pile its heaps are, of all the piles there are
    pile =
      1 +
      Math.floor(
        world.chance(building.tile, building.id, world.clock, PILE) *
          2147483646,
      ),
    //burnt out, its rubble charred
    burnt = building.getState() === BuildingState.ruin;

  //which is which, while it still stands to be told
  var yards = tiles.map(function (t) {
    return yard ? !!yard(t) : building.isYard(t);
  });

  tiles.forEach(function (t) {
    terrain.clear(t);
  });

  tiles.forEach(function (t, i) {
    if (yards[i]) {
      if (wrecks) world.sites.leaveWreck(t, building, owner);
    } else world.sites.leaveRubble(t, pile, building, burnt, owner);
  });

  return tiles;
}

/**
 * Blows up what stands on tile - any building at all, a church,
 * a water tower or the town hall as much as a house: it comes down (see
 * bringDown), its rubble not burning, and the blast off it - off
 * the building itself, not its yard - knocks the health out of whatever
 * stands round it (blast), a part of it at a time: a part next to it or
 * across a road from it comes down, a yard as near is wrecked (Building
 * knock), and the rest stands; what has no part of it left standing comes
 * down altogether, rubble and wrecked yards of its own; further off, less of
 * it. And the trees round it go over (treesIn), to lie there till they are
 * cleared away (core/sites leaveFallen). Not a building being demolished:
 * the bulldozers are bringing that down already.
 *
 * @param tile {number} any tile of what stands there
 * @param [yard] {function(number): boolean} whether a tile is only a yard
 *        of what stands on it - as whoever draws it knows: no rubble there,
 *        and no blast off it; as each building knows, without
 * @param owner {number} whose what is left lying is, and who calls the police
 *        out to it
 * @returns {{error: number, tile: number, tiles: number[], hit: Object[],
 *          trees: Object[]}} error an ErrorCode - NOTHING_TO_CLEAR for
 *          nothing there to blow up, a tree or a road, BEING_CLEARED for one
 *          being demolished; tile the corner of
 *          what stood there, and tiles every tile of it - none, for an
 *          error; hit what the blast got to, {tile, tiles, distance,
 *          health, whole} each - tiles the parts of it that came down, and
 *          whole whether all of it did; trees the ones that went over
 */
export function explode(world, tile, yard, owner) {
  var building = world.buildingService.get(tile);

  if (
    building === null ||
    building.data.classCode === BuildingClassCode.tree ||
    building.data.classCode === BuildingClassCode.road
  )
    return {
      error: ErrorCode.NOTHING_TO_CLEAR,
      tile: tile,
      tiles: [],
      hit: [],
      trees: [],
    };

  if (building.demolishing)
    return {
      error: ErrorCode.BEING_CLEARED,
      tile: tile,
      tiles: [],
      hit: [],
      trees: [],
    };

  var all = building.tiles(),
    //off the building itself - a park, all of it
    built = all.filter(function (t) {
      return !(yard ? yard(t) : building.isYard(t));
    }),
    from = built.length > 0 ? built : all,
    round = blast(world, from, building, yard),
    trees = treesIn(world, from),
    corner = building.tile,
    hits = [];

  building.damage(100);
  bringDown(world, building, yard, owner);

  round.forEach(function (r) {
    hits.push(hit(world, r.building, r.parts, yard, corner, owner));
  });

  //the police and a fire engine called out to it (core/responders)
  if (world.responders) world.responders.blast(corner, from, owner);

  trees.forEach(function (t) {
    var b = world.buildingService.get(t.tile);

    if (t.world) world.terrain.fell(t.tile);
    else if (b !== null) world.terrain.clearTile(t.tile);

    world.sites.leaveFallen(
      t.tile,
      {
        code: t.code,
        rotation: t.rotation,
        world: t.world,
        way: t.way,
      },
      owner,
    );
  });

  return {
    error: ErrorCode.NONE,
    tile: corner,
    tiles: all,
    hit: hits,
    trees: trees,
  };
}

/**
 * What of a building a blast hits (blast) comes down: every part of it hit
 * as hard as can be, and of the rest hit less hard, some - the harder, the
 * likelier, the same every time for the same part and the same blast (from)
 * - and its yard, where it is hit as hard as can be, wrecked. And all of it
 * - whole - where none of it would be left standing, or less than half of
 * it; where it is not put together a tile at a time (data/buildings
 * compound) and any of it comes down; where it is burnt out, a shell,
 * anything of it hit at all hard (RUIN_GIVES). What draws it coming down
 * asks first, as the world does after.
 *
 * @param parts {{tile, damage, yard}[]} (blast)
 * @param [yard] {function(number): boolean} whether a tile is only a yard,
 *        as whoever draws it knows - as it knows itself, without
 * @param [from] {number} the tile of what went up
 * @returns {{tiles: number[], whole: boolean}} tiles: its parts and its
 *          yards coming down, that are not down already - every one of
 *          them, whole
 */
export function falls(building, parts, yard, from) {
  var isYard = function (t) {
      return yard ? yard(t) : building.isYard(t);
    },
    own = building.tiles(),
    builtOf = own.filter(function (t) {
      return !isYard(t);
    }),
    burnt = building.getState() === BuildingState.ruin,
    hit = {};

  parts.forEach(function (p) {
    var gives =
      p.damage >= 100 ||
      (!p.yard &&
        p.damage >= GIVES_FROM &&
        hashOf(p.tile, from || 0) <
          (p.damage - GIVES_FROM) / (100 - GIVES_FROM));

    if (gives) hit[p.tile] = true;
  });

  var down = builtOf.filter(function (t) {
      return hit[t] === true && !building.isDown(t);
    }),
    left = builtOf.filter(function (t) {
      return hit[t] !== true && !building.isDown(t);
    }),
    whole =
      (burnt &&
        parts.some(function (p) {
          return p.damage >= RUIN_GIVES;
        })) ||
      (down.length > 0 &&
        (left.length === 0 ||
          !building.data.compound ||
          left.length < builtOf.length / 2));

  return {
    tiles: own.filter(function (t) {
      return !building.isDown(t) && (whole || hit[t] === true);
    }),
    whole: whole,
  };
}

/**
 * A building hit by a blast (explode), parts of it as hard as parts say:
 * which of its tiles are only its yard told it, if it is; the parts of it
 * that come down (falls) down (Building knock), and its health down by as
 * much of it as the blast took out of all its parts together - or down
 * altogether (bringDown), as falls says.
 *
 * @param parts {{tile, damage, yard}[]} (blast)
 * @param [from] {number} the tile of what went up
 * @param owner {number} whose what is left of it is
 * @returns {{tile, tiles, distance, health, whole}}
 */
function hit(world, building, parts, yard, from, owner) {
  var tile = building.tile,
    now = world.time.now,
    distance = Infinity,
    lost = 0,
    down = falls(building, parts, yard, from);

  if (yard) building.yards = building.tiles().filter(yard);

  parts.forEach(function (p) {
    distance = Math.min(distance, p.distance);
    if (!p.yard) lost += p.damage;
  });

  var built = building.builtTiles().length || building.tiles().length,
    knocked = down.whole ? [] : building.knock(down.tiles);

  building.damage(lost / built);

  //all of it coming down (falls) - or a park, all of it yard, wrecked all
  //over
  var ofIt = building.builtTiles().length;

  if (
    down.whole ||
    (ofIt === 0 && (building.down || []).length === building.tiles().length)
  ) {
    building.damage(100);
    return {
      tile: tile,
      tiles: bringDown(world, building, yard, owner),
      distance: distance,
      health: 0,
      whole: true,
    };
  }

  return {
    tile: tile,
    tiles: knocked,
    distance: distance,
    health: building.getHealth(now),
    whole: false,
  };
}

/**
 * A building come down by itself, so little health left it (core/building
 * hazards) - all of it there is left, no fence, no bulldozer: rubble on
 * what was the building, its yard wrecked (bringDown). Whoever shows it is
 * told first (core/buildings buildingCollapse), what it looks like still
 * there to show coming down, and then once it is down (buildingCollapsed).
 *
 * @param world {Logic}
 * @param building {Building}
 * @param owner {number} whose what is left of it is
 */
export function collapse(world, building, owner) {
  var tiles = building.standingTiles(),
    service = world.buildingService;

  Events.fire(service, service.events.buildingCollapse, {
    building: building,
    tiles: tiles,
  });
  building.damage(100);
  bringDown(world, building, null, owner);
  Events.fire(service, service.events.buildingCollapsed, {
    tile: building.tile,
    tiles: tiles,
  });
}

/**
 * Sets what stands on tile on fire (core/building ignite): it
 * burns down over a day of the game's time - nobody in it, nothing made or
 * paid for meanwhile - into a ruin, there till it is cleared away. Only
 * something standing finished: not a tree nor a road, not one going up, on
 * fire already or burnt down, nor one being demolished.
 *
 * @param tile {number} any tile of what stands there
 * @returns {number} ErrorCode
 */
export function fireUp(world, tile) {
  var building = world.buildingService.get(tile);

  if (
    building === null ||
    building.data.classCode === BuildingClassCode.tree ||
    building.data.classCode === BuildingClassCode.road
  )
    return ErrorCode.NOTHING_TO_CLEAR;

  if (building.getState() !== BuildingState.ready || building.demolishing)
    return ErrorCode.CANT_BURN;

  building.ignite(world.time.now);

  return ErrorCode.NONE;
}
