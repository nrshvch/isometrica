/**
 * The contract page's world: the core and where it runs (view/host, in the
 * page), out at sea, a city of nobody at ten in the morning, and a patch of
 * ground made to order - no view of its own; the page puts one over it.
 * See apps/lab/.claude/skills/lab/SKILL.md (The contract page).
 */
import Core from "isometrica/core/main";
import rules from "city-sim-rules/economy";
import Climate from "isometrica/core/climate";
import Host from "isometrica-view/view/host";
import BuildingData from "isometrica/data/buildings";
import BuildingClassCode from "isometrica/data/classcode";

var Terrain = Core.Terrain;

// how high the patch's ground is, steps - land, clear of the sea
export var GROUND = 2;

// the middle, out in the open sea: nothing of the world's own near it
var MIDDLE = Terrain.convertToIndex(29960, 29960),
  // how warm it is, °C: the middle of the green (core/climate ZONES)
  GREEN = 15,
  TEN = 10 * 3600000,
  PURSE = 1e9;

/**
 * Every building the catalogue offers, by its size and then its name:
 * {value, label} each.
 */
export function kinds() {
  return Object.keys(BuildingData)
    .filter(function (code) {
      var b = BuildingData[code];

      return (
        !b.hidden &&
        b.classCode !== BuildingClassCode.road &&
        b.classCode !== BuildingClassCode.tree
      );
    })
    .sort(function (a, b) {
      var x = BuildingData[a],
        y = BuildingData[b];

      return (
        x.sizeX * x.sizeY - y.sizeX * y.sizeY || x.name.localeCompare(y.name)
      );
    })
    .map(function (code) {
      var b = BuildingData[code];

      return {
        value: code,
        label: b.name + " (" + b.sizeX + "×" + b.sizeY + ")",
      };
    });
}

/** The world, up, its clock going on by the page's frames. */
export function open() {
  Climate.setHeat(function () {
    return GREEN;
  });

  var core = new Core.Logic({
    tick: 300000,
    saves: "lab.contract",
    //the city builder's economy: what its tools' price tags tell
    rules: rules,
  });

  core.start();
  core.time.setTime(TEN);

  var host = new Host.InThread(core),
    city = core.cities.restoreCity({
      tile: MIDDLE,
      name: "",
      resources: { money: PURSE },
    }),
    last = -1;

  host.open();

  function frame(now) {
    requestAnimationFrame(frame);
    host.frame(last < 0 ? 0 : now - last);
    last = now;
  }

  requestAnimationFrame(frame);

  return Promise.resolve(new World(core, host, city));
}

function World(core, host, city) {
  this.core = core;
  this.host = host;
  this.city = city;
}

/** The tile dx, dy from the middle. */
World.prototype.tile = function (dx, dy) {
  return MIDDLE + dx + dy * Terrain.dy;
};

/**
 * The patch of ground, w by h tiles from dx, dy off the middle: grass, its
 * grid points as high as o.heights(i, j) says (steps, outright, i, j from
 * its corner), loaded the way a save puts ground back (core/terrain load),
 * nothing of the world's own on it.
 */
World.prototype.ground = function (dx, dy, w, h, o) {
  var x0 = Terrain.extractX(MIDDLE) + dx,
    y0 = Terrain.extractY(MIDDLE) + dy,
    points = [],
    cleared = [],
    i,
    j;

  for (i = 0; i <= w; i++)
    for (j = 0; j <= h; j++)
      points.push([Terrain.convertToIndex(x0 + i, y0 + j), o.heights(i, j)]);

  for (i = 0; i < w; i++)
    for (j = 0; j < h; j++) {
      var tile = Terrain.convertToIndex(x0 + i, y0 + j);

      if (this.core.terrain.clearedTiles[tile] !== true) cleared.push(tile);
    }

  this.core.terrain.load({ points: points, cleared: cleared });
};
