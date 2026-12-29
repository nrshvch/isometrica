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

/**
 * The ground page's (lab/ground/scenes.js: what each is), Terragen's real
 * ground: a scene is one page and its pictures (shots), each with a golden;
 * the triangles of its ground near the place are kept beside them, a hash
 * of the cast ones too, in go3d/goldens/ground.json (lab/ground/numbers.js).
 */
export var GROUNDS = [
  {
    scene: "cliff",
    shots: [
      { name: "cliff", calls: [6, 14], triangles: [40000, 60000] },
      // its cast shadow and the relief's, the sun low
      { name: "cliff-low-sun", calls: [6, 14], triangles: [40000, 65000] },
    ],
  },
  {
    // a corner, a cell up and one down, a hill, a wall with scree
    scene: "shaped",
    shots: [{ name: "shaped", calls: [4, 12], triangles: [30000, 60000] }],
  },
  {
    scene: "sea",
    shots: [{ name: "sea", calls: [10, 24], triangles: [50000, 80000] }],
  },
  {
    // its pictures and numbers are to change when tunnels become part of
    // the ground (go3d step 17): rewritten then, looked at, not before
    scene: "tunnel",
    shots: [
      { name: "tunnel", calls: [8, 20], triangles: [38000, 60000] },
      { name: "tunnel-inside", calls: [8, 20], triangles: [38000, 60000] },
    ],
  },
];
