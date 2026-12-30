/**
 * The ground near a place as numbers, out of the geometry the view draws -
 * whatever made it: a chunk at a time what tools/go3d keeps beside the
 * goldens. The cast triangles are the skin alone, no skirt (view3d/ground
 * unskirted: `userData.drawn` indices of it).
 */
import { CHUNK, ACROSS } from "../../src/view3d/chunkmesh";

// the chunks counted are those this near the place, tiles; a place on the
// ground is told apart to one part in FINE of a tile
var NEAR = 10,
  FINE = 1024;

function each(ground, at, fn) {
  for (
    var cy = Math.floor((at[1] - NEAR) / CHUNK);
    cy <= Math.floor((at[1] + NEAR) / CHUNK);
    cy++
  )
    for (
      var cx = Math.floor((at[0] - NEAR) / CHUNK);
      cx <= Math.floor((at[0] + NEAR) / CHUNK);
      cx++
    )
      fn(cx + "," + cy, cy * ACROSS + cx);
}

/**
 * A mesh's first `count` indices as triangles, each a line of its corners'
 * places in the chunk - sorted, and each from its least corner on, so
 * neither the order they were made in nor the vertices' says anything, but
 * which way a triangle faces does.
 */
function lines(mesh, count) {
  var g = mesh.geometry,
    p = g.attributes.position.array,
    index = g.index.array,
    out = [];

  function corner(i) {
    var v = index[i] * 3;

    return [p[v], p[v + 1], p[v + 2]]
      .map(function (c) {
        // (+ 0: no -0)
        return Math.round(c * FINE) + 0;
      })
      .join(",");
  }

  for (var i = 0; i < Math.min(count, index.length); i += 3) {
    var t = [corner(i), corner(i + 1), corner(i + 2)],
      least = t[0] <= t[1] && t[0] <= t[2] ? 0 : t[1] <= t[2] ? 1 : 2;

    out.push(t[least] + " " + t[(least + 1) % 3] + " " + t[(least + 2) % 3]);
  }

  return out.sort();
}

// FNV-1a over the lines, twice from different starts: 64 bits
function hash(list) {
  var a = 0x811c9dc5,
    b = 0x1b873593;

  list.forEach(function (line) {
    for (var i = 0; i <= line.length; i++) {
      // (a line's end counted: 10)
      var c = i < line.length ? line.charCodeAt(i) : 10;

      a = Math.imul(a ^ c, 0x01000193);
      b = Math.imul(b ^ c, 0x01000193) ^ (b >>> 15);
    }
  });

  return [a, b]
    .map(function (h) {
      return (h >>> 0).toString(16).padStart(8, "0");
    })
    .join("");
}

function countsOf(mesh) {
  var cast = lines(mesh, mesh.userData.drawn || Infinity);

  return {
    vertices: mesh.geometry.attributes.position.count,
    triangles: mesh.geometry.index.count / 3,
    cast: cast.length,
    hash: hash(cast),
  };
}

/**
 * {chunk: {ground, hollows? (?ground=old)}}, each {vertices, triangles, cast, hash}: all
 * vertices and triangles, the cast ones and the hash of those. null: a chunk
 * near the place that is not drawn.
 */
export function numbers(ground, at) {
  var out = {};

  each(ground, at, function (name, key) {
    var mesh = ground.batch.meshes.get(key),
      hollows = ground.hollows && ground.hollows.meshes.get(key);

    out[name] = mesh ? { ground: countsOf(mesh) } : null;
    if (mesh && hollows) out[name].hollows = countsOf(hollows);
  });

  return out;
}

/** The same chunks' cast triangles, a line each: to diff two builds by. */
export function triangles(ground, at) {
  var out = [];

  each(ground, at, function (name, key) {
    [ground.batch, ground.hollows].forEach(function (batch, k) {
      var mesh = batch && batch.meshes.get(key);

      if (mesh)
        lines(mesh, mesh.userData.drawn || Infinity).forEach(function (line) {
          out.push(name + (k ? " hollows " : " ground ") + line);
        });
    });
  });

  return out;
}
