/**
 * Many of one shape as one InstancedMesh: poses written straight into its
 * matrix array from typed arrays (x, y, z, yaw and a size each), no Object3D
 * or Matrix4 per instance; only the instances in use go up (commit).
 * See .claude/skills/go3d/SKILL.md, section 7; go3d/knowledge/threejs.md.
 */
import {
  DynamicDrawUsage,
  InstancedBufferAttribute,
  InstancedMesh,
  MeshDepthMaterial,
  StaticDrawUsage,
} from "three";

// The shadow pass's material for a pool, as three's own is made: three has
// one for every mesh, and looks its program up anew each time the pass goes
// from a plain mesh to an instanced one or to one with colours, every frame.
// A pool has one of these two instead, by whether it has a colour each, and
// the programs stay put (a pool's customDepthMaterial set after is its own).
// For a material cut out by alphaTest three makes its own a variant a
// material, which a custom one is not given: such a pool sets its own.
var DEPTH = [null, null];

function depthOf(colours) {
  var k = colours ? 1 : 0;

  if (DEPTH[k] === null) DEPTH[k] = new MeshDepthMaterial();
  return DEPTH[k];
}

// the one range of an attribute to go up, in the object kept for it: three's
// addUpdateRange makes one a call
// @hot every frame, a pool
function range(attribute, kept, start, count) {
  var ranges = attribute.updateRanges;

  kept.start = start;
  kept.count = count;
  ranges.length = 0;
  ranges.push(kept);
  attribute.needsUpdate = true;
}

/**
 * @param {import("three").BufferGeometry} geometry
 * @param {import("three").Material} material
 * @param {number} capacity the most instances
 * @param {{colours?: boolean, still?: boolean, castShadow?: boolean,
 *   receiveShadow?: boolean}} [options] colours: a colour each; still: they
 *   rarely move - culled by their bounds, uploaded as static
 */
export default function InstancePool(geometry, material, capacity, options) {
  var o = options || {},
    mesh = new InstancedMesh(geometry, material, capacity);

  mesh.instanceMatrix.setUsage(o.still ? StaticDrawUsage : DynamicDrawUsage);
  mesh.count = 0;
  mesh.castShadow = !!o.castShadow;
  mesh.receiveShadow = !!o.receiveShadow;
  mesh.matrixAutoUpdate = false;
  // moving ones are everywhere: culling the whole pool by its bounds would
  // cost a pass over them every frame and cull nothing
  mesh.frustumCulled = !!o.still;
  if (o.colours) {
    mesh.instanceColor = new InstancedBufferAttribute(
      new Float32Array(capacity * 3),
      3,
    );
  }

  mesh.customDepthMaterial = depthOf(!!o.colours);

  this.mesh = mesh;
  // what of its matrices and colours goes up next (commit)
  this.matrixRange = { start: 0, count: 0 };
  this.colourRange = { start: 0, count: 0 };
  this.capacity = capacity;
  this.still = !!o.still;
  this.matrices = mesh.instanceMatrix.array;
  this.colours = mesh.instanceColor ? mesh.instanceColor.array : null;
  this.count = 0;
}

/**
 * Instance i at (x, y, z), turned yaw radians about y, sized sx, sy, sz.
 * @hot an instance
 */
InstancePool.prototype.pose = function (i, x, y, z, yaw, sx, sy, sz) {
  var m = this.matrices,
    o = i * 16,
    c = Math.cos(yaw),
    s = Math.sin(yaw);

  // column-major: the turned and sized x, y and z axes, then the place
  m[o] = c * sx;
  m[o + 1] = 0;
  m[o + 2] = -s * sx;
  m[o + 3] = 0;
  m[o + 4] = 0;
  m[o + 5] = sy;
  m[o + 6] = 0;
  m[o + 7] = 0;
  m[o + 8] = s * sz;
  m[o + 9] = 0;
  m[o + 10] = c * sz;
  m[o + 11] = 0;
  m[o + 12] = x;
  m[o + 13] = y;
  m[o + 14] = z;
  m[o + 15] = 1;
};

/**
 * Instances 0..n-1 from poses (x, y, z, yaw: 4 a one) and sizes (sx, sy,
 * sz: 3 a one), then committed.
 */
InstancePool.prototype.write = function (n, poses, sizes) {
  for (var i = 0; i < n; i++) {
    var p = i * 4,
      q = i * 3;

    this.pose(
      i,
      poses[p],
      poses[p + 1],
      poses[p + 2],
      poses[p + 3],
      sizes[q],
      sizes[q + 1],
      sizes[q + 2],
    );
  }
  this.commit(n);
};

// @hot an instance
InstancePool.prototype.colour = function (i, r, g, b) {
  this.colours[i * 3] = r;
  this.colours[i * 3 + 1] = g;
  this.colours[i * 3 + 2] = b;
};

/**
 * n instances drawn; matrices first..first+count-1 go up (all n unless
 * said: one changed instance is commit(n, i, 1)).
 * @hot every frame, a pool
 */
InstancePool.prototype.commit = function (n, first, count) {
  var mesh = this.mesh,
    from = first === undefined ? 0 : first,
    many = count === undefined ? n : count;

  this.count = mesh.count = n;
  range(mesh.instanceMatrix, this.matrixRange, from * 16, many * 16);
  if (mesh.instanceColor)
    range(mesh.instanceColor, this.colourRange, from * 3, many * 3);
  if (this.still) mesh.computeBoundingSphere();
};

/**
 * This pool with room for capacity instances: a new pool of the same
 * geometry, material and options, the instances written so far copied
 * over, its mesh in this one's place in the scene; this one's mesh taken
 * out and disposed. Per-instance attributes on the geometry are the
 * caller's to remake.
 */
InstancePool.prototype.grown = function (capacity) {
  var old = this.mesh,
    pool = new InstancePool(old.geometry, old.material, capacity, {
      colours: this.colours !== null,
      still: this.still,
      castShadow: old.castShadow,
      receiveShadow: old.receiveShadow,
    }),
    mesh = pool.mesh;

  pool.matrices.set(
    this.matrices.subarray(0, Math.min(this.capacity, capacity) * 16),
  );
  if (this.colours)
    pool.colours.set(
      this.colours.subarray(0, Math.min(this.capacity, capacity) * 3),
    );
  pool.count = mesh.count = Math.min(this.count, capacity);
  mesh.visible = old.visible;
  mesh.customDepthMaterial = old.customDepthMaterial;
  mesh.customDistanceMaterial = old.customDistanceMaterial;
  mesh.renderOrder = old.renderOrder;
  if (old.parent) old.parent.add(mesh);
  old.removeFromParent();
  old.dispose();
  return pool;
};

InstancePool.prototype.dispose = function () {
  this.mesh.dispose();
};
