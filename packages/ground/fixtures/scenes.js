/**
 * The prototype's scenes (prototype.json: its scenes.json's edits and its
 * reference/*.json) for the ground's tests and make.mjs: the nine chunks round
 * tile 35142, 32887 with a scene dug in them.
 */
import { DIG, Ground, HEAP, ball, box } from "../src/index.js";
import { meshOf } from "../src/mesh.js";

export var CHUNK = 48,
  // the first chunk's corner
  X = 35088,
  Y = 32832,
  colours = new Uint8Array(50 * 50 * 3).map((_, i) => (i * 37) & 255);

/** A scene's edits, [dig 1 | heap 0, "box" | "ball", numbers], as shapes. */
export function editsOf(edits) {
  return edits.map(function (e) {
    var g = e[2];

    return [
      e[0] ? DIG : HEAP,
      // (its balls' heights are in tiles)
      e[1] === "box" ? box(...g) : ball(g[0], g[1], g[2] * 4, g[3]),
    ];
  });
}

export function groundOf(heightAt, edits) {
  var g = new Ground(heightAt);

  if (edits.length > 0) g.apply(g.plan(editsOf(edits)));

  return g;
}

/** Chunk of w by h tiles from x, y without its skirt, as check.js has it. */
export function pieceOf(ground, x, y, w, h, by) {
  var g = meshOf(ground, x, y, w, h, {
    seed: 1,
    colours: colours,
    always: true,
    ...by,
  });

  return { x: x, z: y, p: g.positions, i: g.indices.subarray(0, g.cast), g: g };
}

/** All nine chunks. */
export function chunksOf(ground) {
  return Array.from({ length: 9 }, (_, n) =>
    pieceOf(
      ground,
      X + (n % 3) * CHUNK,
      Y + Math.floor(n / 3) * CHUNK,
      CHUNK,
      CHUNK,
    ),
  );
}
