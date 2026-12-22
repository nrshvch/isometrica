/**
 * A left-handed scene in three's right-handed space: a scene whose own
 * axes are x, up, z with z a quarter turn anticlockwise of x seen from
 * above (three's is clockwise) is three's mirrored in z. The mirror is one
 * matrix at the scene's root (Left): geometry, instances, lights and their
 * targets under it stay in the scene's own numbers, and three turns the
 * triangles' winding and the normals round itself (a negative determinant).
 * What meets three outside the scene graph - a camera, a ray, a frustum, a
 * shader's modelMatrix - goes through mirror(), MIRROR or the GLSL here.
 */
import { Group, Matrix4 } from "three";

/** The scene's axes to three's, and back: its own inverse. */
export var MIRROR = new Matrix4().makeScale(1, 1, -1);

/** A point or a way (Vector3 or [x, y, z] at o) to the other space, in place. */
export function mirror(v, o) {
  if (Array.isArray(v) || ArrayBuffer.isView(v)) v[(o || 0) + 2] *= -1;
  else v.z = -v.z;

  return v;
}

/**
 * The root everything of a left-handed scene hangs under: a Group whose
 * matrix is MIRROR, its world matrix there from the start (a child's
 * updateMatrixWorld before the first frame finds it).
 */
export function Left() {
  var root = new Group();

  root.name = "left";
  root.scale.z = -1;
  root.updateMatrix();
  root.matrixWorld.copy(root.matrix);

  return root;
}

// GLSL for a shader under Left() whose meshes are only moved (a chunk's
// origin): where the mesh stands in the scene's axes, and a point or a way
// of three's world (modelMatrix * p) in them - multiply by FLIP
export var ORIGIN_GLSL =
    "vec3( modelMatrix[ 3 ].x, modelMatrix[ 3 ].y, - modelMatrix[ 3 ].z )",
  FLIP_GLSL = "vec3( 1.0, 1.0, - 1.0 )";
