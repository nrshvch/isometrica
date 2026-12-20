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
  {
    // step 02b: the same city with stand-in buildings of detail and 5,000
    // trees, levels by chunk (48 tiles), zoomed out: within the box city's
    // calls (25, and 2 chunks of trees alone) and twice its triangles
    name: "detail",
    scene: "detail&size=metropolis&seed=1&hour=15",
    t: 2,
    calls: [20, 30],
    triangles: [60000, 116000],
  },
  {
    // a few blocks near, levels worked out for a 1080-pixel screen: four
    // chunks at level 0 (the near view's budget: knowledge/threejs.md)
    name: "detail-near",
    scene: "detail&size=metropolis&seed=1&hour=15&cam=near&lodpx=1080",
    t: 2,
    calls: [20, 40],
    triangles: [300000, 800000],
  },
];
