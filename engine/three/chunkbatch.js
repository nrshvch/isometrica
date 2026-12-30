/**
 * Chunks of merged geometry as three.js meshes: one Mesh per chunk, made
 * from shared/mesh's typed arrays (positions, normals, colors, indices),
 * under one Group. A chunk is replaced whole (set) or a vertex range of it
 * re-uploaded after its arrays were rewritten in place (touch).
 * See .claude/skills/go3d/SKILL.md, section 7; go3d/knowledge/threejs.md.
 */
import { BufferAttribute, BufferGeometry, Group, Mesh } from "three";

/**
 * @param {import("three").Material} material shared by every chunk; it
 *        should take vertex colours (vertexColors: true)
 * @param {{castShadow?: boolean, receiveShadow?: boolean}} [options]
 */
export default function ChunkBatch(material, options) {
  this.material = material;
  this.options = options || {};
  this.group = new Group();
  this.meshes = new Map();
}

// a three.js BufferGeometry over shared/mesh's arrays (not copied): colors
// and uvs where the geometry has them
export function geometryOf(g) {
  var geometry = new BufferGeometry();

  geometry.setAttribute("position", new BufferAttribute(g.positions, 3));
  // whole-number normals (shared/mesh's writer: Int8; its smooth ground:
  // Int16) are read normalized
  geometry.setAttribute(
    "normal",
    new BufferAttribute(g.normals, 3, !(g.normals instanceof Float32Array)),
  );
  // vertex colours, where it has them (a model all texture has none)
  if (g.colors)
    geometry.setAttribute("color", new BufferAttribute(g.colors, 3, true));
  // texture coordinates, where it has them (shared/loft's models)
  if (g.uvs) geometry.setAttribute("uv", new BufferAttribute(g.uvs, 2));
  // a texture's detail a vertex (shared/boxmodel), where there is one
  if (g.details)
    geometry.setAttribute("detail", new BufferAttribute(g.details, 4));
  // what a vertex has to say beside its colour, where any has: a geometry
  // without is read as 0, 0, 0, 1 there, GL's own for an attribute not given
  if (g.marks)
    geometry.setAttribute("mark", new BufferAttribute(g.marks, 4, true));
  geometry.setIndex(new BufferAttribute(g.indices, 1));
  geometry.computeBoundingSphere();
  geometry.computeBoundingBox();

  return geometry;
}

/**
 * Puts chunk `key` up as geometry g (shared/mesh's), its corner at (x, y,
 * z): a mesh made the first time, its geometry replaced after.
 */
ChunkBatch.prototype.set = function (key, g, x, y, z) {
  var mesh = this.meshes.get(key),
    geometry = geometryOf(g);

  if (mesh) {
    mesh.geometry.dispose();
    mesh.geometry = geometry;
  } else {
    mesh = new Mesh(geometry, this.material);
    mesh.castShadow = !!this.options.castShadow;
    mesh.receiveShadow = !!this.options.receiveShadow;
    // a chunk does not move: its matrix once, not every frame
    mesh.matrixAutoUpdate = false;
    this.meshes.set(key, mesh);
    this.group.add(mesh);
  }
  mesh.position.set(x, y, z);
  mesh.updateMatrix();

  return mesh;
};

/**
 * Vertices first..first+count-1 of chunk `key` were rewritten in place
 * (shared/mesh setBox): only they go up again. Bounds are worked out again
 * when `grown` says the chunk may now reach further.
 */
ChunkBatch.prototype.touch = function (key, first, count, grown) {
  var geometry = this.meshes.get(key).geometry,
    names = ["position", "normal", "color"];

  for (var i = 0; i < names.length; i++) {
    var a = geometry.attributes[names[i]];

    a.addUpdateRange(first * 3, count * 3);
    a.needsUpdate = true;
  }
  if (grown) {
    geometry.computeBoundingSphere();
    geometry.computeBoundingBox();
  }
};

ChunkBatch.prototype.remove = function (key) {
  var mesh = this.meshes.get(key);

  if (!mesh) return;
  mesh.geometry.dispose();
  this.group.remove(mesh);
  this.meshes.delete(key);
};

ChunkBatch.prototype.dispose = function () {
  var self = this;

  Array.from(this.meshes.keys()).forEach(function (key) {
    self.remove(key);
  });
};
