/**
 * The ground page's scenes: a place on Terragen's Earth, what a player's
 * tools did there, and how it is looked at. They guard the ground's look
 * and its triangles (tools/go3d/run.mjs, go3d/goldens/): a change that is
 * to change neither changes none of these.
 */

// a cliff in the green, 14 steps and more over its foot, which is level: the
// tile at the foot, the wall over +x and, further along +y, turning away
// (city-sim/tools/play3d/floors.mjs, shaping.mjs work at the same one)
var CLIFF = [37416, 30617],
  FOOT = 24,
  // data/buildingcode's road; a 2-storey tower, 1x1, five steps high
  ROAD = 4,
  HOUSE = 120,
  // how far into the rock the tunnel goes, tiles
  DEEP = 7;

/**
 * name: {at: the tile offsets go from, make(world): what is done to it
 * (world.js), shots: its pictures by name - {hour (none: ten in the
 * morning), grid, camera(world): the view's setCamera, x and y tiles from
 * `at`}}
 */
export var SCENES = {
  // nobody was here: the generator's cliff, its chunks the worker's
  cliff: {
    at: CLIFF,
    shots: {
      cliff: { camera: { x: 1, y: 3, yaw: 300, tilt: 35, scale: 26 } },
      // the sun low behind it: its cast shadow over the foot, its walls out
      // of the light and in the relief's
      "cliff-low-sun": {
        hour: 19,
        camera: { x: 1, y: 5, yaw: 320, tilt: 40, scale: 22 },
      },
    },
  },

  // the cliff's foot shaped by hand
  shaped: {
    at: CLIFF,
    make: function (world) {
      // one corner of one tile, a corner of its own: the tiles beside it stay
      world.pull([world.tile(-4, 9)], 4, 0, true);
      // a cell alone, up and down
      world.pull([world.tile(-5, 5)], 7, -1, true);
      world.pull([world.tile(-2, 6)], -5, -1, true);
      // a hill, the ground round it coming along, over two chunks' edge
      world.pull(world.tiles(-10, 6, 2, 2), 9, -1, false);
      // a wall high enough for the weather: scree, its brow come down
      world.pull(world.tiles(-10, -1, 6, 2), 11, -1, true);
    },
    shots: {
      shaped: {
        grid: true,
        camera: { x: -6, y: 5, yaw: 300, tilt: 40, scale: 30 },
      },
    },
  },

  // a cliff out of the sea, 60 steps, its ledges green and sand at its foot;
  // the shore's line and the shallows with it
  sea: {
    at: [32172, 22459],
    shots: {
      sea: { camera: { x: 0, y: 0, yaw: 300, tilt: 40, scale: 16 } },
    },
  },

  // a tunnel dug at the cliff and a cave off it, a road and a house in them
  // and over them on the same tiles. Its pictures and numbers are meant to
  // change: once tunnels are part of the ground (go3d step 17) their walls
  // and ceilings are the ground's own, no longer hollowmesh.js's boxes
  tunnel: {
    at: CLIFF,
    make: function (world) {
      var before = world.tiles(-4, 0, 5, 1),
        i,
        inside = before.slice();

      world.command({
        type: "dig",
        blocks: world.tiles(1, 0, DEEP, 1).map(function (t) {
          return [t, FOOT];
        }),
      });

      var floor = world.under(1, 0).floor[0];

      world.command({ type: "clear", tiles: world.tiles(-4, -2, 13, 6) });
      world.command({
        type: "dig",
        blocks: world.tiles(3, 1, 2, 2).map(function (t) {
          return [t, floor];
        }),
      });
      world.pass();
      world.level(before, floor);
      world.level([world.tile(3, 1)]);
      world.pass();
      for (i = 1; i <= DEEP; i++) inside.push(world.under(i, 0).cell);
      world.build(ROAD, inside, { material: "asphalt" });
      world.build(ROAD, world.tiles(5, -2, 1, 3), { material: "cobble" });
      world.build(HOUSE, [world.under(3, 1).cell, world.tile(3, 1)]);
      world.pass();
    },
    shots: {
      tunnel: { camera: { x: 1, y: 1, yaw: 285, tilt: 30, scale: 38 } },
      "tunnel-inside": {
        camera: function (world) {
          return {
            x: 3.5,
            y: 0.5,
            cell: world.under(3, 0).cell,
            yaw: 250,
            tilt: 35,
            scale: 45,
          };
        },
      },
    },
  },
};
