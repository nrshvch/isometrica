/* What the core makes of the world, through the repo's own loader (Vite): node world-print.mjs <repo>
 * corners: Terrain#tileCorners of 256x256 tiles at two places (Terragen's ground, seed 1; then without useGround: the noise)
 * starts: terragen startSpot for the game's start seeds. */
import path from "node:path";
import fs from "node:fs";
import { createHash } from "node:crypto";
import { pathToFileURL } from "node:url";
const repo = path.resolve(process.argv[2]),
  // the packages were at the top before phase 1, land in terragen before 2
  at = ["packages/isometrica", "isometrica"].find((d) =>
    fs.existsSync(path.join(repo, d)),
  ),
  P = {
    loader: at + "/tools/coreloader.mjs",
    terragen: ["/src/land/index.js", "/src/terragen/index.js"].find((f) =>
      fs.existsSync(path.join(repo, at + f)),
    ),
    terrain: "/src/core/terrain.js",
    climate: "/src/core/climate.js",
    random: "shared/random",
  };
globalThis.window = globalThis;
const s = await (
  await import(pathToFileURL(path.join(repo, P.loader)).href)
).loader();
const T = await s.ssrLoadModule(P.terragen),
  Terrain = (await s.ssrLoadModule(P.terrain)).default,
  Random = (await s.ssrLoadModule(P.random)).default,
  Climate = (await s.ssrLoadModule(P.climate)).default;
const sha = (a) =>
  createHash("sha256")
    .update(new Uint8Array(a.buffer))
    .digest("hex")
    .slice(0, 16);
function corners(name) {
  const t = new Terrain({}),
    out = new Int16Array(2 * 65536 * 4),
    c = [0, 0, 0, 0];
  let k = 0;
  for (const [x, y] of [
    [31979, 27187],
    [35088, 32832],
  ])
    for (let j = 0; j < 256; j++)
      for (let i = 0; i < 256; i++) {
        t.tileCorners(Terrain.convertToIndex(x + i, y + j), c);
        for (let q = 0; q < 4; q++) out[k++] = c[q];
      }
  console.log(
    "corners, " +
      name +
      ": " +
      sha(out) +
      "  first tile " +
      out.slice(0, 4).join(),
  );
  return out;
}
const noise = corners(
  "the noise (no useGround: the core on a worker, a server)",
);
T.useTerragen();
const real = corners("Terragen seed 1 (the page)");
let d = 0;
for (let k = 0; k < real.length; k++) if (real[k] !== noise[k]) d++;
console.log("corners that differ: " + d + " of " + real.length);
for (const n of [1, 2, 3, 7, 9, 14]) {
  const r = Random(n);
  const at = T.startSpot(() => r.next());
  console.log(
    "startSpot(Random(" + n + ")) " + at + " zone " + Climate.zoneAt(...at).id,
  );
}
await s.close();
