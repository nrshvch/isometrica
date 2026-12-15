/**
 * Created by User on 13.07.2014.
 */
import engine from "engine";
import Core from "../core/main";
import GroundChunk from "./groundchunk";
import Config from "./config";
import Events from "events";
import Generated from "./generated";
import View from "./view";
import AnimatedSprite from "./animatedsprite";
import TerrainGridRenderer from "./components/terraingridrenderer";
import { changed } from "./looks";
import Climate from "../core/climate";
import {
  slopeName,
  heightsOf,
  refOf,
  wallPieces,
  wallFrame,
  isGentle,
  rockOf,
} from "../shared/gen/slopes";
import { wallSpriteName } from "../shared/gen/names";

var TerrainType = Core.TerrainType;
var TileIterator = Core.TileIterator;
var CoreTerrain = Core.Terrain;

//how deep water has to be to be drawn as deep water, see waterDepth: the
//first level along the shore stays the shallows
var DEEP_WATER = 2;

//where deep water spills over the shallows from: every edge and corner of a
//tile as it is seen, and the tile there off it (shared/gen/terrain
//DIRECTIONS) - a corner only where neither edge next to it does already
var SPILLS = [
  ["ne", 1, 0],
  ["se", 0, -1],
  ["sw", -1, 0],
  ["nw", 0, 1],
  ["n", 1, 1, "ne", "nw"],
  ["e", 1, -1, "ne", "se"],
  ["s", -1, -1, "se", "sw"],
  ["w", -1, 1, "sw", "nw"],
];

/**
 * The edges and corners of a tile, as it is seen, that the tile there off it
 * is one beyond(x, y) holds for - a corner only where neither edge next to
 * it is.
 */
function edgesOf(x, y, beyond) {
  var out = [],
    around = aroundNow();

  for (var i = 0; i < SPILLS.length; i++) {
    var s = SPILLS[i];

    if (s[3] && (out.indexOf(s[3]) !== -1 || out.indexOf(s[4]) !== -1))
      continue;

    if (beyond(x + around[i][0], y + around[i][1])) out.push(s[0]);
  }

  return out;
}

//where each of SPILLS is off a tile in the world, the camera turned as it
//is - worked out once for every way it turns, as every tile drawn asks
var arounds = [];

function aroundNow() {
  var t = View.turns();

  return (
    arounds[t] ||
    (arounds[t] = SPILLS.map(function (s) {
      return View.unvector(s[1], s[2]);
    }))
  );
}

/**
 * The edges and corners of a tile of the shallows, as it is seen, that open
 * deep water lies beyond - not frozen over (iceEdges).
 */
function spillsOf(x, y) {
  var terrain = vkaria.core.world.terrain;

  return edgesOf(x, y, function (nx, ny) {
    return (
      terrain.getTerrainType(nx, ny) === TerrainType.water &&
      waterDepth(nx, ny) >= DEEP_WATER &&
      !Climate.frozenAt(nx, ny)
    );
  });
}

//what the ground of a tile of land is: grown over - the ground of its zone
//of the climate (core/climate), grass in the green one; the earth it was
//cleared down to (core/terrain bareFor); or that earth with the grass growing
//back over it
var GRASS = 0,
  BARE = 1,
  REGROWING = 2;

//the ground that grows back over the earth a tile was cleared down to, a
//patch at a time (REGROWING): the grass. Elsewhere - the desert's sand, the
//snow - the earth is the ground of its zone again once it is no longer bare
//as it is, with no growing back in between; the earth still spills over the
//edges of the ground round it while it is
var REGROWS_AS = "grass";

//how much of the while it takes the grass to grow back (core/terrain
//REGROWS) the earth lies bare before it starts to - give or take so much of
//it from tile to tile, so that a field cleared all at once greens over a tile
//at a time
var BARE_SHARE = 0.4,
  BARE_JITTER = 0.25;

//a number 0..1 for a tile, always the same for it
function tileHash(x, y) {
  var h = Math.imul(x, 0x27d4eb2d) ^ Math.imul(y, 0x165667b1) ^ 0x6a09e667;

  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);

  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/**
 * What the ground of the tile at x, y is - GRASS, BARE or REGROWING. Water
 * is none of them; and a tile being cleared is grass still until the
 * bulldozer gets to it (core/terrain beingCleared, client/clearworks).
 */
function groundOf(x, y) {
  var terrain = vkaria.core.world.terrain,
    tile = CoreTerrain.convertToIndex(x, y),
    t = terrain.bareFor(tile);

  if (t < 0 || terrain.getTerrainType(x, y) === TerrainType.water) return GRASS;
  if (terrain.beingCleared(tile)) return GRASS;

  if (
    t <
    CoreTerrain.REGROWS * (BARE_SHARE + BARE_JITTER * (tileHash(x, y) - 0.5))
  )
    return BARE;

  return Climate.groundAt(x, y) === REGROWS_AS ? REGROWING : GRASS;
}

//the grass on a tile, to spill over the earth growing back over next to it
function grassAt(x, y) {
  return (
    groundOf(x, y) === GRASS &&
    Climate.groundAt(x, y) === REGROWS_AS &&
    vkaria.core.world.terrain.getTerrainType(x, y) !== TerrainType.water
  );
}

//the earth of a tile cleared, to spill over the land next to it
function bareAt(x, y) {
  return groundOf(x, y) === BARE;
}

/**
 * How a tile of land is drawn (client/generated tileParts): the ground of its
 * zone of the climate - with the ground of any zone over it (shared/gen/
 * terrain PRECEDENCE) next to it spilling over its edges, so that where two
 * meet they run into each other, raggedly, rather than along the tiles' edges
 * - or, where it was cleared, the earth it was cleared down to, or the grass
 * growing back over that, the grass round it spilling over its edges; and the
 * earth of a tile cleared next to it churned up over its edges, over
 * everything else.
 *
 * @param terrain {Object} the data of gfx/generated/terrain.json
 * @param own {string} the ground of the tile's zone (core/climate groundAt)
 * @returns {{set: string, over: Object[]}}
 */
function groundParts(terrain, x, y, own) {
  var ground = groundOf(x, y);

  //the earth is over everything round it
  if (ground === BARE) return { set: terrain.earth, over: [] };

  var over = zoneEdges(terrain, x, y, own),
    grass = ground === REGROWING ? edgesOf(x, y, grassAt) : [],
    earth = edgesOf(x, y, bareAt);

  if (grass.length > 0) over.push({ set: terrain.land, dirs: grass });
  if (earth.length > 0) over.push({ set: terrain.earth, dirs: earth });

  return {
    set: ground === REGROWING ? terrain.regrowing : own,
    over: over,
  };
}

/**
 * The ground of the zones of the climate next to a tile of land that spills
 * over its edges and corners: that of every zone over its own, lowest first,
 * where it lies beyond them - land, not water.
 *
 * @param own {string} the tile's own ground
 * @returns {{set: string, dirs: string[]}[]}
 */
function zoneEdges(terrain, x, y, own) {
  var grounds = terrain.grounds,
    core = vkaria.core.world.terrain,
    out = [];

  for (var i = grounds.indexOf(own) + 1; i < grounds.length; i++) {
    var ground = grounds[i],
      dirs = edgesOf(x, y, function (nx, ny) {
        return (
          Climate.groundAt(nx, ny) === ground &&
          core.getTerrainType(nx, ny) !== TerrainType.water
        );
      });

    if (dirs.length > 0) out.push({ set: ground, dirs: dirs });
  }

  return out;
}

/**
 * The ice spilling over the edges and corners of a tile of open water from
 * the water frozen over next to it.
 *
 * @returns {{set: string, dirs: string[]}[]}
 */
function iceEdges(terrain, x, y) {
  var core = vkaria.core.world.terrain,
    out = [];

  terrain.frozen.forEach(function (ice) {
    var dirs = edgesOf(x, y, function (nx, ny) {
      return (
        Climate.zoneAt(nx, ny).water === ice &&
        core.getTerrainType(nx, ny) === TerrainType.water
      );
    });

    if (dirs.length > 0) out.push({ set: ice, dirs: dirs });
  });

  return out;
}

/**
 * How many levels down the water over a tile goes, counted from its highest
 * corner: 1 where a corner is at the water line, as it is all along the
 * shore, and one more for every step down from there.
 */
function waterDepth(x, y) {
  var terrain = vkaria.core.world.terrain;

  return (
    1 -
    Math.max(
      terrain.getGridPointHeight(x, y),
      terrain.getGridPointHeight(x + 1, y),
      terrain.getGridPointHeight(x, y + 1),
      terrain.getGridPointHeight(x + 1, y + 1),
    )
  );
}

/**
 * The sprite of a tile of that terrain type and slope - painted the first
 * time it is drawn, see client/generated and client/generator. What it is
 * drawn as goes by its zone of the climate (core/climate) too: the ground of
 * it, and the water frozen over where it is cold enough.
 */
function tileSprite(x, y, type, slope) {
  var terrain = vkaria.generated !== null ? vkaria.generated.terrain : null;

  //nothing was painted: draws nothing, and says so once
  if (terrain === null) return vkaria.sprites.getSprite("gen/terrain");

  var zone = Climate.zoneAt(x, y),
    set,
    over = [],
    shore = null,
    parts;

  if (type === TerrainType.water) {
    //frozen over: still, whatever is round it
    if (zone.water !== null)
      return composite(Generated.tileParts(terrain, zone.water, slope, x, y));

    set = waterDepth(x, y) >= DEEP_WATER ? terrain.deep : terrain.water;

    //deep water spilling over the shallows from beyond them, and the ice
    //over either from the water frozen over next to it
    if (set === terrain.water) {
      var spills = spillsOf(x, y);

      if (spills.length > 0) over.push({ set: terrain.deep, dirs: spills });
    }
    over = over.concat(iceEdges(terrain, x, y));

    parts = Generated.tileParts(terrain, set, slope, x, y, over);

    //the water moves: a tile of it, the ice over it as it is
    return terrain.waves ? waves(parts, terrain.waves, 0) : composite(parts);
  }

  var ground = groundParts(terrain, x, y, zone.ground);

  //the steepest of Terragen's slopes bare rock, as its walls are
  if (terrain.steep && ground.set === zone.ground && !isGentle(slope)) {
    var rock = steepRock(terrain, x, y, zone);

    if (rock !== null) ground = { set: rock, over: [] };
  }

  //the water up a shore is that of its zone - the shallows, or the ice
  if (type === TerrainType.shore)
    shore = zone.water !== null ? zone.water : terrain.water;

  parts = Generated.tileParts(
    terrain,
    ground.set,
    slope,
    x,
    y,
    ground.over,
    shore,
  );

  //Terragen's walls of rock down its front edges, under the ground
  if (terrain.walls && !View.top())
    parts.splice.apply(parts, [1, 0].concat(wallParts(x, y, slope, zone.id)));

  var last = parts.length - 1;

  //the water up a shore moves - laid over it last; the ice does not
  if (
    shore === terrain.water &&
    terrain.waves &&
    last > 0 &&
    /\/shore\//.test(parts[last])
  )
    return waves(parts, terrain.waves, last);

  return composite(parts);
}

/**
 * The rock a steep tile of land is bare of, or null: by how steep the ground
 * is round it - its rise a tile over five tiles each way - dithered where it
 * eases in (shared/gen/slopes rockOf); snow lies on all but the steepest.
 */
function steepRock(terrain, x, y, zone) {
  var t = vkaria.core.world.terrain,
    gx =
      (t.getGridPointHeight(x + 3, y) +
        t.getGridPointHeight(x + 3, y + 1) -
        t.getGridPointHeight(x - 2, y) -
        t.getGridPointHeight(x - 2, y + 1)) /
      10,
    gy =
      (t.getGridPointHeight(x, y + 3) +
        t.getGridPointHeight(x + 1, y + 3) -
        t.getGridPointHeight(x, y - 2) -
        t.getGridPointHeight(x + 1, y - 2)) /
      10,
    s = Math.sqrt(gx * gx + gy * gy) - (zone.ground === "snow" ? 0.5 : 0),
    k = rockOf(s, tileHash(x >> 2, y >> 2));

  if (k <= 0 || k < tileHash(x, y)) return null;

  return terrain.steep[
    zone.id === "desert" || zone.id === "savannah" ? "sandrock" : "rock"
  ];
}

//the edges seen in front - corners 0 to 3 on the left, 3 to 2 on the
//right (View.corner) - and the side of a wall's picture down each
var FRONT = [
  [0, 3, "l"],
  [3, 2, "r"],
];

/**
 * The pieces of rock wall down the front edges of tile x, y where the
 * tile in front is lower than it (shared/gen/slopes wallPieces), as parts
 * of its picture: placed off the tile's left corner, drawn refFor(slope)
 * steps over it.
 */
function wallParts(x, y, slope, zoneId) {
  var core = vkaria.core.world.terrain,
    set = zoneId === "desert" || zoneId === "savannah" ? "sandrock" : "rock",
    zRef = View.cornerHeight(core, x, y, 0) + refFor(slope),
    out = [];

  for (var e = 0; e < FRONT.length; e++) {
    var a = View.corner(FRONT[e][0]),
      b = View.corner(FRONT[e][1]),
      dx = a[0] + b[0] - 1,
      dy = a[1] + b[1] - 1,
      nx = x + dx,
      ny = y + dy,
      tl = core.cornerHeight(x, y, a[0] + 2 * a[1]),
      tr = core.cornerHeight(x, y, b[0] + 2 * b[1]),
      water = core.getTerrainType(nx, ny) === TerrainType.water,
      bl = core.cornerHeight(nx, ny, a[0] - dx + 2 * (a[1] - dy)),
      br = core.cornerHeight(nx, ny, b[0] - dx + 2 * (b[1] - dy));

    if (water) {
      bl = Math.max(0, bl);
      br = Math.max(0, br);
    }
    if (tl <= bl && tr <= br) continue;

    var side = FRONT[e][2],
      pieces = wallPieces(tl, tr, bl, br);

    for (var i = 0; i < pieces.length; i++) {
      var p = pieces[i];

      out.push({
        name: wallSpriteName(set, side, p.dt, p.db, p.hl, p.v),
        x: side === "l" ? 0 : 32,
        y: Math.max(
          0,
          23 + 8 * (zRef - p.bl) + wallFrame(side, p.dt, p.db, p.hl).fmin,
        ),
      });
    }
  }

  return out;
}

//a tile's parts put together, as it is seen - or from straight above
function composite(parts) {
  return View.top()
    ? vkaria.sprites.getTop(parts)
    : vkaria.sprites.getComposite(parts);
}

//where a tile's picture is drawn from: where the tile's middle is in it -
//from the side, the W corner's height the tile is put at; from above, the
//middle of its square
var PIVOT_X = 32,
  PIVOT_Y = 24,
  TOP_PIVOT = 32;

//the water's tiles as they move, by what they are put together out of -
//one for every tile that looks the same
var moving = {};

/**
 * The sea's ripples on a tile of water, or on the water up a shore: its
 * parts, the one at index - its water - frame by frame
 * (client/animatedsprite), the rest as they are.
 */
function waves(parts, w, index) {
  var top = View.top(),
    key =
      (top ? "top:" : "") +
      parts
        .map(function (p) {
          return typeof p === "string" ? p : p.name + "@" + p.x + "," + p.y;
        })
        .join("+");

  if (moving[key] === undefined) {
    var frames = [];

    for (var f = 0; f < w.frames; f++)
      frames.push(
        composite(
          parts.map(function (part, i) {
            return i === index ? vkaria.sprites.frameName(part, f) : part;
          }),
        ),
      );

    moving[key] = new AnimatedSprite(frames, w.ms);
  }

  return moving[key];
}

/**
 * What a tile of the ground is drawn as while the picture of it as it is now
 * - cleared to the earth, the grass growing back over it - is still being
 * painted: the picture it had till then, rather than nothing, gone black,
 * the way the sea's frames are (client/animatedsprite); the new one as soon
 * as it is there. Drawn as any picture is (engine SpriteRenderer).
 *
 * @param next {CachedSprite} as it is now
 * @param was {CachedSprite} as it was drawn till now - the same size
 */
function Meanwhile(next, was) {
  this.next = next;
  this.was = was;
  this.width = next.width;
  this.height = next.height;
  this.sourceImage = null;
  this.offsetX = 0;
  this.offsetY = 0;
}

Meanwhile.prototype.acquire = function () {
  var s = this.next.acquire()
    ? this.next
    : this.was.acquire()
      ? this.was
      : null;

  if (s === null) return false;

  this.sourceImage = s.sourceImage;
  this.offsetX = s.offsetX;
  this.offsetY = s.offsetY;

  return true;
};

Meanwhile.prototype.keep = function () {
  this.next.keep();
};

Meanwhile.prototype.nightLights = function () {
  return this.next.nightLights();
};

Meanwhile.prototype.hitAt = function (x, y, lit) {
  return this.next.hitAt(x, y, lit);
};

Meanwhile.prototype.glQuad = function (renderer, flat, lit, night, d, o) {
  return (
    this.next.glQuad(renderer, flat, lit, night, d, o) ||
    this.was.glQuad(renderer, flat, lit, night, d, o)
  );
};

//what a picture a tile was drawn as shows - of one drawn meanwhile, the new
//one once it is there, or what it had till then
function shownOf(sprite) {
  if (!(sprite instanceof Meanwhile)) return sprite;

  return sprite.next.ready() ? sprite.next : sprite.was;
}

var events = {};

//a tile picked, timed with the rest of picking (components/camerascript)
var PICK = engine.Stats.section("pick"),
  PICKS = engine.Stats.counter("picks");

//where the grid over the ground is kept on or off in the browser (setGrid)
var GRID_STORE = "isometrica.grid";

//whether the grid over the ground is wanted: as kept, or it is
function gridWanted() {
  try {
    return localStorage.getItem(GRID_STORE) !== "off";
  } catch {
    return true;
  }
}

function Terrain(root) {
  //every tile drawn, by its index: the stretch of the ground it is drawn
  //with (client/groundchunk), and its slot in that - and the stretches, in
  //the order they are in the world, which is the order they are drawn in,
  //the last first
  this.tiles = [];
  this.slots = [];
  this.chunks = [];
  this.root = root;
  //the tiles drawn with earth on them, by index, and how - BARE or
  //REGROWING - to be drawn again as the grass grows back (Regrowth)
  this.bare = {};
  //the grid over the ground: wanted at all (setGrid), and shown with the
  //words over the world (showGrid) - drawn only when both
  this.grid = new TerrainGridRenderer(this);
  this.gridOn = gridWanted();
  this.gridShown = true;
  this.gridListeners = [];
  this.grid.shown = this.gridOn;
}

Terrain.events = events;

Terrain.prototype.init = function () {
  //the camera turned (see client/view): every tile shows its ground as it
  //is seen from the new side
  Events.on(
    View,
    View.events.change,
    function (sender, args, self) {
      for (var index in self.tiles)
        if (self.tiles[index])
          shapeTile(self, self.tiles[index], self.slots[index], +index);
    },
    this,
  );

  //a tile cleared - by whatever cleared it - is drawn the earth it was
  //cleared down to, and the ones round it with their grass over its edges
  Events.on(
    this.root.core.terrain,
    CoreTerrain.events.tileCleared,
    function (sender, tile, self) {
      self.redraw([tile]);
    },
    this,
  );

  var grid = new engine.GameObject("terrain grid");

  grid.addComponent(this.grid);
  grid.addComponent(new Regrowth(this));
  this.root.game.logic.world.addGameObject(grid);
};

//how often the earth drawn is looked over for the grass growing back on it,
//ms
var REGROWTH_EVERY = 2000;

/**
 * Has the tiles drawn with earth on them drawn again as the grass grows back
 * over them - first coming up through it, then over the whole of it - and
 * the ones round them, whose grass spills over their edges.
 */
function Regrowth(terrain) {
  engine.Component.call(this);
  this.terrain = terrain;
  this.since = 0;
}

Regrowth.prototype = Object.create(engine.Component.prototype);
Regrowth.prototype.profileName = "regrowth";

Regrowth.prototype.tick = function (time) {
  this.since += time.gone;
  if (this.since < REGROWTH_EVERY) return;
  this.since = 0;

  var terrain = this.terrain,
    grown = [];

  for (var index in terrain.bare)
    if (
      groundOf(Core.Terrain.extractX(+index), Core.Terrain.extractY(+index)) !==
      terrain.bare[index]
    )
      grown.push(+index);

  if (grown.length > 0) terrain.redraw(grown);
};

/**
 * Draws the grid over the ground, or leaves it off, with the words over the
 * world (client/serviceman toggleLabels) - if it is wanted at all (setGrid).
 * Drawn as lines over the tiles (components/terraingridrenderer), so none
 * of them is drawn again.
 *
 * @param shown {boolean}
 */
Terrain.prototype.showGrid = function (shown) {
  this.gridShown = shown;
  this.grid.shown = shown && this.gridOn;
};

/**
 * Has the grid over the ground wanted, or not at all - off, nothing brings it
 * back but this (showGrid); kept in the browser for next time.
 *
 * @param [on] {boolean} - or the other way round from how it is
 */
Terrain.prototype.setGrid = function (on) {
  this.gridOn = on === undefined ? !this.gridOn : on === true;

  try {
    localStorage.setItem(GRID_STORE, this.gridOn ? "on" : "off");
  } catch {
    //not kept: as it is now, then
  }

  this.grid.shown = this.gridShown && this.gridOn;
  this.gridListeners.forEach(function (fn) {
    fn();
  });
};

//told whenever the grid is set wanted or not
Terrain.prototype.onGrid = function (fn) {
  this.gridListeners.push(fn);
};

/**
 * The pictures of the tiles there are for which near(x, y) holds - as they
 * are seen now, with View peek from another side - into out, without
 * drawing anything (client/preloader).
 *
 * @param near {function(number, number): boolean} by where a tile's middle
 *        is in the world
 * @param [keys] {string[]} only these of the tiles (tileKeys)
 */
Terrain.prototype.seenSprites = function (out, near, keys) {
  var terrain = vkaria.core.world.terrain;

  keys = keys || this.tileKeys();

  for (var k = 0; k < keys.length; k++) {
    if (!this.tiles[keys[k]]) continue;

    var index = +keys[k],
      x = Core.Terrain.extractX(index),
      y = Core.Terrain.extractY(index);

    if (!near(x * Config.tileSize, y * Config.tileSize)) continue;

    out.push(
      tileSprite(
        x,
        y,
        terrain.getTerrainType(x, y),
        calcSpriteCode(this, x, y),
      ),
    );
  }
};

//the tiles there are, by index, for going through a few at a time
Terrain.prototype.tileKeys = function () {
  return Object.keys(this.tiles);
};

/**
 * Takes the tiles in the rectangle out of the drawn ground - and a stretch
 * of it left with none out of the world.
 */
Terrain.prototype.clear = function (x0, y0, w, l) {
  var tile0 = CoreTerrain.convertToIndex(x0, y0);
  var tile1 = CoreTerrain.convertToIndex(x0 + w - 1, y0 + l - 1);
  var iter = new TileIterator(tile0, tile1);
  var chunk,
    index,
    tiles = this.tiles,
    slots = this.slots,
    touched = [],
    world = vkaria.game.logic.world,
    i;

  while (true) {
    index = iter.next();
    if (index === -1) break;

    chunk = tiles[index];
    if (chunk) {
      if (chunk.remove(slots[index])) touched.push(chunk);
      delete this.bare[index];
      this.grid.changed(
        CoreTerrain.extractX(index),
        CoreTerrain.extractY(index),
      );
      delete tiles[index];
      delete slots[index];
      changed();
    }
  }

  for (i = 0; i < touched.length; i++) {
    chunk = touched[i];
    chunk.close(slots);

    if (chunk.count === 0) {
      world.removeGameObject(chunk);
      this.chunks.splice(this.chunks.indexOf(chunk), 1);
    }
  }
};

/**
 * this will calculate slope id starting from most-left point and goings clock-wise
 * @param self
 * @param x
 * @param y
 * @returns {number}
 */
function calcSpriteCode(self, x, y) {
  var terrain = vkaria.core.world.terrain;
  var terrainType = terrain.getTerrainType(x, y);

  if (terrainType === TerrainType.water) return "2222";

  //the corners as the tile is seen, the camera turned (see client/view):
  //on the left, at the bottom, on the right, at the top
  var z0 = View.cornerHeight(terrain, x, y, 0),
    z1 = View.cornerHeight(terrain, x, y, 1),
    z2 = View.cornerHeight(terrain, x, y, 2),
    z3 = View.cornerHeight(terrain, x, y, 3);

  //the slope's name (shared/gen/slopes): "2343", or Terragen's steeper
  //"2a0a" - each corner as seen over the left one
  return slopeName(z1 - z0, z2 - z0, z3 - z0);
}

/**
 * A number for a slope's name, as a stretch keeps it (GroundChunk shape):
 * the name itself for a gentle one, its corners packed for a steep one.
 */
function slopeKey(name) {
  if (/^\d{4}$/.test(name)) return +name;

  var h = heightsOf(name);

  return 10000 + (h.n + 6) * 169 + (h.e + 6) * 13 + (h.s + 6);
}

/**
 * How many steps over its left corner a tile of the slope is drawn from - 0
 * for a gentle one; a steep one's picture is drawn from higher up, so it
 * never reaches over its top (shared/gen/slopes refOf).
 */
function refFor(name) {
  var h = heightsOf(name);

  return refOf(h.n, h.e, h.s);
}

/**
 * Puts the tile in slot s of chunk where the ground of tile index is, with
 * the sprite of its shape.
 */
function shapeTile(self, chunk, s, index) {
  changed();

  var terrain = vkaria.core.world.terrain,
    x = Core.Terrain.extractX(index),
    y = Core.Terrain.extractY(index),
    slope = calcSpriteCode(self, x, y),
    type = terrain.getTerrainType(x, y),
    sprite,
    z = 0;

  //the corner on the left as it is seen - sprites are drawn with the most
  //left grid point as their pivot. Water is drawn at its surface, whatever
  //lies underneath
  if (type !== TerrainType.water)
    z = View.cornerHeight(terrain, x, y, 0) + refFor(slope);

  //how high its corners are drawn, for the grid over it
  //(components/terraingridrenderer): at x, y, x + 1, y, x, y + 1 and
  //x + 1, y + 1 - all at the water's surface for a tile of water
  var h = chunk.heights,
    o = 4 * s;

  if (type === TerrainType.water) h[o] = h[o + 1] = h[o + 2] = h[o + 3] = 0;
  else {
    //the tile's own corners: beside a wall not the grid points'
    var own = terrain.tileCorners(index);

    h[o] = own[0];
    h[o + 1] = own[1];
    h[o + 2] = own[2];
    h[o + 3] = own[3];
  }
  self.grid.changed(x, y);

  sprite = tileSprite(x, y, type, slope);

  //only the ground of it changed - cleared, the grass growing back over it -
  //the same shape, as high, seen from the same side: drawn as it was till
  //the new picture of it is painted, rather than nothing (Meanwhile). Which
  //way it is seen, as a number other than 0 (GroundChunk shape)
  var seen = 1 + View.turns() + (View.top() ? 4 : 0),
    was = shownOf(chunk.sprites[s]);

  if (
    chunk.shaped(s, type, slopeKey(slope), z, seen) &&
    was &&
    was !== sprite &&
    sprite.ready &&
    was.ready &&
    !sprite.ready()
  )
    sprite = new Meanwhile(sprite, was);
  chunk.shape(s, type, slopeKey(slope), z, seen);

  //the earth on it, for the grass to grow back over (Regrowth)
  var ground = type === TerrainType.water ? GRASS : groundOf(x, y);

  if (ground !== GRASS) self.bare[index] = ground;
  else delete self.bare[index];

  chunk.setPivot(
    View.top() ? TOP_PIVOT : PIVOT_X,
    View.top() ? TOP_PIVOT : PIVOT_Y,
  );
  chunk.set(
    s,
    x * Config.tileSize,
    z * Config.tileZStep,
    y * Config.tileSize,
    sprite,
  );
}

/**
 * Draws the ground of the tiles in the rectangle not drawn yet - as one
 * stretch of it (client/groundchunk), put in the world after everything
 * there already: the ground is drawn in the world's order, the last first,
 * so it goes under what was drawn before it.
 */
Terrain.prototype.draw = function (x0, y0, w, l) {
  var tile0 = CoreTerrain.convertToIndex(x0, y0);
  var tile1 = CoreTerrain.convertToIndex(x0 + w - 1, y0 + l - 1);
  var iter = new TileIterator(tile0, tile1);
  var tiles = this.tiles,
    chunk = null,
    index,
    s;

  while ((index = iter.next()) !== -1) {
    if (tiles[index]) continue;

    if (chunk === null) chunk = new GroundChunk(w * l);

    s = chunk.add(index);
    tiles[index] = chunk;
    this.slots[index] = s;
    shapeTile(this, chunk, s, index);
  }

  if (chunk !== null) {
    this.chunks.push(chunk);
    vkaria.game.logic.world.addGameObject(chunk);
  }
};

/**
 * Reshapes tiles after the ground under them moved, or was cleared - and the
 * tiles round them, whose grass spills over the earth on them, or the other
 * way round. Only the ones on screen are - the rest are drawn as they are
 * when their chunk comes in. Each stays in its slot of the stretch it is
 * drawn with, and so where it is in the order the ground is drawn in.
 *
 * @param indexes {number[]}
 */
Terrain.prototype.redraw = function (indexes) {
  var done = {},
    index,
    t;

  for (var i = 0; i < indexes.length; i++)
    for (var dx = -1; dx <= 1; dx++)
      for (var dy = -1; dy <= 1; dy++) {
        index = indexes[i] + dx + dy * CoreTerrain.dy;
        if (done[index] === true) continue;
        done[index] = true;

        t = this.tiles[index];
        if (t) shapeTile(this, t, this.slots[index], index);
      }
};

/**
 * Whether the ground of tile is drawn - it is on the screen, or near it.
 */
Terrain.prototype.drawn = function (tile) {
  return this.tiles[tile] !== undefined;
};

/**
 * The tile whose ground, as it is drawn, is under x, y on the screen camera
 * (components/camerascript) looks at - the one drawn over the rest there -
 * or -1.
 */
Terrain.prototype.tileAt = function (camera, x, y) {
  var M = camera.gameObject.camera.getWorldToScreen(),
    chunks = this.chunks,
    tile = -1,
    i;

  engine.Stats.begin(PICK);
  engine.Stats.count(PICKS, 1);

  //the first in the world's order, as a pick goes through it
  for (i = 0; i < chunks.length && tile === -1; i++)
    tile = chunks[i].tileAt(M, x, y);

  engine.Stats.end(PICK);

  return tile;
};

Terrain.prototype.tileXPos = function (tile) {
  return CoreTerrain.extractX(tile) * Config.tileSize;
};

Terrain.prototype.tileZPos = function (tile) {
  return CoreTerrain.extractY(tile) * Config.tileSize;
};

Terrain.prototype.tileYPos = function (tile) {
  return this.root.core.terrain.getGridPointHeight(tile) * Config.tileZStep;
};

export default Terrain;
