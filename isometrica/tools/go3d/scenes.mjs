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
];
