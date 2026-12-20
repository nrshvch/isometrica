import { test } from "vitest";
import { palette, tile, speckle, courses, atlas, planarUV } from "./index.js";

// a building family's set: 32 tiles of 16 texels, 24 colours; and the UVs
// of a 48-tile chunk's level 0 (about 60,000 vertices)
var PAL = palette(
    Array.from({ length: 24 }, (_, i) => [i * 10, 255 - i * 10, i * 5]),
    [23],
  ),
  TILES = Array.from({ length: 32 }, () => tile(16)),
  N = 60000,
  positions = new Float32Array(N * 3),
  normals = new Int8Array(N * 3),
  uvs = new Float32Array(N * 2);

for (var i = 0; i < N; i++) {
  positions.set([i % 48, (i % 7) * 0.375, (i / 48) % 48], i * 3);
  normals.set(
    i % 3 === 0 ? [0, 127, 0] : i % 3 === 1 ? [127, 0, 0] : [0, 90, 90],
    i * 3,
  );
}

test("texel", async ({ bench }) => {
  await bench.compare(
    bench("paint 32 tiles (courses + speckle)", function () {
      for (var k = 0; k < TILES.length; k++) {
        courses(TILES[k], 16, {
          h: 4,
          w: 8,
          offset: 4,
          joint: 0,
          ramp: [1, 2, 3],
          seed: k,
        });
        speckle(TILES[k], 16, [4, 5, 6], k, 0.6, 0);
      }
    }),
    bench("atlas of 32 tiles", function () {
      atlas(TILES, 16, PAL);
    }),
    bench("planarUV, 60k vertices", function () {
      planarUV(positions, normals, 0, N, 1, uvs, 0, 0, 0);
    }),
  );
});
