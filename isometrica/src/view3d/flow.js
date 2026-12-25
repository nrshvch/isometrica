/**
 * The running water drawn (view/water.js): one sheet over its columns, a
 * tile round them where the land stands higher - so it ends where it meets
 * the ground, not at a tile's edge - each corner as high as the columns at
 * it are together. A vertex has its depth and how it runs (ground.js
 * watered). Made again as the water moves, ten times a second at most.
 */
import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Mesh } from "three";

var SIDES = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ],
  // less deep than this is not drawn
  WET = 0.03,
  // a sheet falls no steeper than this from a column to the next as one
  // slope: tiles a tile
  RUN = [0, 0];

export default function FlowMesh(water, material) {
  this.water = water;
  this.geometry = new BufferGeometry();
  this.mesh = new Mesh(this.geometry, material);
  this.mesh.frustumCulled = false;
  this.mesh.visible = false;
  this.mesh.receiveShadow = true;
  this.room = 0;
  this.version = -1;
  this.at = 0;
  this.triangles = 0;
  // the ground round the water as last asked, by tile: [for water at, it]
  this.banks = new Map();
  this.seen = -1;
}

// how high the land at x, y is for water at h beside it
function bankAt(self, key, x, y, h) {
  var b = self.banks.get(key);

  if (b === undefined || Math.abs(b[0] - h) > 0.05)
    self.banks.set(key, (b = [h, self.water.ground(x, y, h)]));

  return b[1];
}

FlowMesh.prototype.update = function (now) {
  var w = this.water;

  w.update(now);
  if (w.version === this.version || now - this.at < 95) return false;
  this.version = w.version;
  this.at = now;
  this.make();

  return true;
};

function grow(self, n) {
  if (n <= self.room) return;
  self.room = Math.max(256, n * 2);

  var g = self.geometry,
    v = self.room * 4,
    index = new Uint32Array(self.room * 6),
    normal = new Float32Array(v * 3);

  for (var i = 0; i < self.room; i++)
    index.set(
      [i * 4, i * 4 + 2, i * 4 + 1, i * 4 + 1, i * 4 + 2, i * 4 + 3],
      i * 6,
    );
  for (i = 0; i < v; i++) normal[i * 3 + 1] = 1;
  g.dispose();
  g.setIndex(new BufferAttribute(index, 1));
  g.setAttribute("normal", new BufferAttribute(normal, 3));
  ["position", "flow"].forEach(function (name) {
    g.setAttribute(
      name,
      new BufferAttribute(new Float32Array(v * 3), 3).setUsage(
        DynamicDrawUsage,
      ),
    );
  });
}

FlowMesh.prototype.make = function () {
  var f = this.water.flow,
    corners = new Map(),
    tiles = [],
    round = new Map(),
    n = f.count,
    s,
    k,
    i;

  // what each corner is of the columns at it: how high, how deep, its run
  function corner(x, y, h, d, u, v) {
    var key = y * 65537 + x,
      c = corners.get(key);

    if (c === undefined) corners.set(key, (c = [0, 0, 0, 0, 0]));
    c[0] += h;
    c[1] += d;
    c[2] += u;
    c[3] += v;
    c[4]++;
  }

  for (s = 0; s < n; s++) {
    if (f.depth[s] < WET) continue;

    var x = f.x[s],
      y = f.y[s],
      h = f.bed[s] + f.depth[s],
      d = f.depth[s];

    f.run(s, RUN);
    for (k = 0; k < 4; k++)
      corner(x + (k & 1), y + (k >> 1), h, d, RUN[0], RUN[1]);
    tiles.push(x, y, h);
    for (k = 0; k < 8; k++) {
      var nx = x + SIDES[k][0],
        ny = y + SIDES[k][1],
        there = f.at(nx, ny);

      if (there >= 0 && f.depth[there] >= WET) continue;

      var key = ny * 65536 + nx,
        was = round.get(key);

      if (was === undefined || was < h) round.set(key, h);
    }
  }

  var self = this;

  if (this.seen !== this.water.seen || this.banks.size > 20000)
    this.banks.clear();
  this.seen = this.water.seen;

  // the land round it that stands higher: the sheet goes on into it
  round.forEach(function (h, key) {
    var x = key % 65536,
      y = Math.floor(key / 65536),
      bed = bankAt(self, key, x, y, h);

    // at the sea its own sheet goes on (ground.js): this one fades out
    // over it
    if (bed === null) {
      tiles.push(x, y, f.sea);
    } else if (bed > h - 0.1) tiles.push(x, y, h);
  });

  var count = tiles.length / 3;

  grow(this, count);
  this.mesh.visible = count > 0;
  this.triangles = count * 2;
  if (count === 0) return;

  var ox = tiles[0],
    oy = tiles[1],
    p = this.geometry.attributes.position,
    q = this.geometry.attributes.flow;

  this.mesh.position.set(ox, 0, oy);
  for (i = 0; i < count; i++)
    for (k = 0; k < 4; k++) {
      var cx = tiles[i * 3] + (k & 1),
        cy = tiles[i * 3 + 1] + (k >> 1),
        c = corners.get(cy * 65537 + cx),
        v = i * 4 + k;

      p.setXYZ(
        v,
        cx - ox,
        c === undefined ? tiles[i * 3 + 2] : c[0] / c[4],
        cy - oy,
      );
      if (c === undefined) q.setXYZ(v, 0, 0, 0);
      // (depth as the sea's shader has it: steps)
      else q.setXYZ(v, (c[1] / c[4]) * 4, c[2] / c[4], c[3] / c[4]);
    }
  p.needsUpdate = q.needsUpdate = true;
  this.geometry.setDrawRange(0, count * 6);
};

FlowMesh.prototype.dispose = function () {
  this.water.dispose();
  this.geometry.dispose();
};
