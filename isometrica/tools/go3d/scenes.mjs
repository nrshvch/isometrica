/**
 * The 3D tests' scenes, one line each: the lab page's scene name, the clock
 * second it is frozen at, and what renderer.info must say (min/max of
 * calls and triangles). A step that adds a scene adds a line here and, with
 * --update, its golden.
 */
export var SCENES = [
  {
    name: "box",
    scene: "box",
    t: 1,
    calls: [2, 6],
    triangles: [14, 40],
  },
  {
    // the spike's Peepsopolis (step 02): seed 1, 3 pm, the whole city; the
    // calls an upper bound - they must not grow with the buildings
    name: "city",
    scene: "city&size=metropolis&seed=1&hour=15",
    t: 2,
    calls: [20, 120],
    triangles: [30000, 90000],
  },
];
