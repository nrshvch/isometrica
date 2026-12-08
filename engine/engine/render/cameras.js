// The cameras the deferred renderer draws through: how the world is looked
// at, for the shaders - from the side (isometric) or from straight above -
// as numbers (DeferredRenderer projection). See the engine's skill rendering.

//where things are on the screen for the shaders, from the way the world is
//looked at (a world's view): from the side, a unit along x is a pixel
//across and half of one up, along y a pixel back and half of one up, and a
//unit up a pixel up - from straight above, x two pixels across, y two up and
//up nothing. In GLSL's order, column by column: the ground onto the screen
//(ground, the shaders' onScreen) and back (unground); how far up the screen a unit up goes (rise);
//depthOf's weights; the screen from above onto the screen from the side
//(toSide), for what is laid out over the ground as it is seen from the side
//- the clouds, the fog, the puddles - to look the same; and how far across
//and up the screen a circle on the ground a unit round reaches (reach);
//and how many units high in the G-buffer a unit up the world is (up): from
//the side as the world's matrix has it (null), from above a fixed number
export var PROJECTIONS = {
  side: {
    ground: [1, -0.5, -1, -0.5],
    unground: [0.5, -0.5, -1, -1],
    rise: [0, -1],
    depthWeights: [2, 3],
    toSide: [1, 0, 0, 1],
    reach: [1.4143, 0.70715],
    up: null,
  },
  top: {
    ground: [2, 0, 0, -2],
    unground: [0.5, 0, 0, -0.5],
    rise: [0, 0],
    depthWeights: [0, 3],
    toSide: [0.5, -0.25, 0.5, 0.25],
    reach: [2, 2],
    up: Math.cos(Math.PI / 6),
  },
};

//the projection's uniforms into program p - those of them it has
export function project(core, p, proj) {
  var gl = core.gl,
    u;

  if ((u = core.uniform(p, "onScreen")) !== null)
    gl.uniformMatrix2fv(u, false, proj.ground);
  if ((u = core.uniform(p, "unground")) !== null)
    gl.uniformMatrix2fv(u, false, proj.unground);
  if ((u = core.uniform(p, "toSide")) !== null)
    gl.uniformMatrix2fv(u, false, proj.toSide);
  if ((u = core.uniform(p, "rise")) !== null) gl.uniform2fv(u, proj.rise);
  if ((u = core.uniform(p, "depthWeights")) !== null)
    gl.uniform2fv(u, proj.depthWeights);
  if ((u = core.uniform(p, "reach")) !== null) gl.uniform2fv(u, proj.reach);
}

/**
 * The way to the sun along dir (x, y along the ground in the world, z up),
 * a step at a time, for the lit pass's shadow march (litFS shadowed): step
 * pixels along the ground on the screen - onto it as the camera has it
 * (ground) - and as much higher as that takes it. Straight overhead,
 * nothing casts a shadow but under itself.
 *
 * @param camera {string} "side" or "top" (PROJECTIONS)
 */
export function sunStep(dir, camera, step) {
  var g = PROJECTIONS[camera].ground,
    across = g[0] * dir[0] + g[2] * dir[1],
    down = g[1] * dir[0] + g[3] * dir[1],
    along = Math.sqrt(across * across + down * down);

  if (along < 0.001) return [0, 0, 1000];

  var k = step / along;

  return [across * k, down * k, dir[2] * k];
}

/**
 * How many units high - pixels up the screen, from the side - a unit up the
 * world is, M the world onto the screen: from straight above, as many as
 * from the side, though none of them up the screen.
 */
export function upOf(camera, M) {
  var up = PROJECTIONS[camera].up;

  return up === null ? -M[5] : up;
}
