/* The world's fingerprint by Earth seed: sha256 (16 hex) of terragen's raw output over fixed windows.
 * node terragen-print.mjs <folder with earth.js and ground.js> [seed,seed,...]
 * coarse: earth.height as Float64 LE, 512x512 points, one every 128 tiles, all the world.
 * fine:   earth.height as Float64 LE, 4 windows of 192x192 tiles, every tile.
 * blocks: workBlock's Int16 (the game's grid point heights), 8x8 blocks round each window's corner.
 * water:  earth.water, earth.dry as bytes over the fine windows, every tile. */
import { createHash } from "node:crypto";
import path from "node:path";
import { pathToFileURL } from "node:url";
const dir = path.resolve(process.argv[2]),
  seeds = (process.argv[3] || "1,2,3,7,9,14").split(",").map(Number);
delete process.env.TERRAIN_SEED;
const load = (f) => import(pathToFileURL(path.join(dir, f)).href),
  { makeEarth } = await load("earth.js"),
  { workBlock, makeGround } = await load("ground.js");
const WINDOWS = [
  [31979, 27187],
  [35088, 32832],
  [14544, 45936],
  [45168, 40272],
];
const sha = (a) =>
  createHash("sha256")
    .update(new Uint8Array(a.buffer, a.byteOffset, a.byteLength))
    .digest("hex")
    .slice(0, 16);
for (const seed of seeds) {
  const t = Date.now(),
    e = makeEarth({ seed }),
    c = new Float64Array(512 * 512),
    f = new Float64Array(4 * 192 * 192),
    w = new Uint8Array(4 * 192 * 192),
    b = new Int16Array(4 * 64 * 4096);
  let land = 0,
    k = 0;
  for (let j = 0; j < 512; j++)
    for (let i = 0; i < 512; i++)
      if ((c[k++] = e.height(i * 128 + 64, j * 128 + 64)) > 0) land++;
  k = 0;
  let q = 0;
  for (const [x, y] of WINDOWS) {
    for (let j = 0; j < 192; j++)
      for (let i = 0; i < 192; i++, k++) {
        f[k] = e.height(x + i, y + j);
        w[k] = (e.water(x + i, y + j) ? 1 : 0) | (e.dry(x + i, y + j) ? 2 : 0);
      }
    for (let j = 0; j < 8; j++)
      for (let i = 0; i < 8; i++) {
        b.set(workBlock(e, (x >> 6) + i, (y >> 6) + j), q);
        q += 4096;
      }
  }
  // the same blocks as the store asks for them, a point at a time
  const g = makeGround(e),
    p = new Int16Array(64 * 64);
  for (let j = 0; j < 64; j++)
    for (let i = 0; i < 64; i++)
      p[j * 64 + i] = g.pointHeight(
        ((WINDOWS[0][0] >> 6) << 6) + i,
        ((WINDOWS[0][1] >> 6) << 6) + j,
      );
  if (sha(p) !== sha(b.slice(0, 4096)))
    throw new Error("pointHeight is not workBlock's");
  console.log(
    `seed ${seed}  coarse ${sha(c)}  fine ${sha(f)}  blocks ${sha(b)}  water ${sha(w)}  land ${(land / 2621.44).toFixed(2)}%`,
  );
  console.error(`  (${((Date.now() - t) / 1000).toFixed(1)} s)`);
}
{
  const e = makeEarth();
  console.log("default seed (the game's) " + e.seed);
}
