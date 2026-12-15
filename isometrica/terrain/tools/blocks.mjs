/**
 * Terragen's ground blocks (terragen/ground workBlock) timed and pinned: a
 * fixed spread of blocks - land, coasts, mountains, sea, the cold north -
 * picked from the world each run the same way, then a 6 x 6 patch of
 * neighbours as a pan asks them. Prints ms a block and a digest of every
 * block's heights; exits 1 if the digest isn't blocks.json's (a change
 * meant to be only faster changed the ground), or if an Earth made from
 * this one's data (as the ground's workers make theirs) gives others. Skill `rendering`,
 * chunks.md.
 *
 *   node terrain/tools/blocks.mjs [--pin] [--repeat=2]
 */
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loader } from "../../tools/coreloader.mjs";

var here = path.dirname(fileURLToPath(import.meta.url)),
  pinned = path.join(here, "blocks.json"),
  pin = process.argv.includes("--pin"),
  repeat = +(
    process.argv.find((a) => a.startsWith("--repeat="))?.split("=")[1] || 1
  ),
  server = await loader(),
  { makeEarth } = await server.ssrLoadModule("/src/terragen/earth.js"),
  { workBlock } = await server.ssrLoadModule("/src/terragen/ground.js"),
  t0 = performance.now(),
  earth = makeEarth(),
  made = performance.now() - t0;

//the spread: random blocks sorted by what 9 points of each say they are
var s = 12345,
  rnd = () => (s = (Math.imul(s, 1103515245) + 12345) >>> 0) / 4294967296,
  want = { land: 60, coast: 40, high: 30, sea: 10, north: 20 },
  got = { land: [], coast: [], high: [], sea: [], north: [] };

while (Object.keys(want).some((k) => got[k].length < want[k])) {
  var bx = Math.floor(rnd() * 1024),
    by = Math.floor(rnd() * 1024),
    up = 0,
    top = -1e9;

  for (var k = 0; k < 9; k++) {
    var h = earth.height(bx * 64 + (k % 3) * 32, by * 64 + ((k / 3) | 0) * 32);

    if (h > 0) up++;
    top = Math.max(top, h);
  }

  var kind =
    up && Math.hypot(bx * 64 - 32768, by * 64 - 32768) > 24000
      ? "north"
      : top > 40
        ? "high"
        : up === 9
          ? "land"
          : up > 0
            ? "coast"
            : "sea";

  if (got[kind].length < want[kind]) got[kind].push([bx, by]);
}

var spread = Object.values(got).flat(),
  [px, py] = got.high[0],
  patch = [];

for (var y = 0; y < 6; y++)
  for (var x = 0; x < 6; x++) patch.push([px + x, py + y]);

function run(list, from = earth) {
  var hash = createHash("sha1"),
    t = performance.now();

  for (var [bx2, by2] of list) hash.update(workBlock(from, bx2, by2));

  return {
    ms: (performance.now() - t) / list.length,
    digest: hash.digest("hex"),
  };
}

var a, b;

for (var r = 0; r < repeat; r++) {
  a = run(spread);
  b = run(patch);
  console.log(
    `Earth made ${made.toFixed(0)} ms; ${spread.length} blocks apart ${a.ms.toFixed(1)} ms a block; a 6 x 6 patch ${b.ms.toFixed(1)} ms a block`,
  );
}

t0 = performance.now();

var copy = makeEarth(structuredClone(earth.data())),
  copyMs = performance.now() - t0,
  copied = run(spread, copy).digest === a.digest;

console.log(
  `An Earth from its data (copied) made in ${copyMs.toFixed(0)} ms: its blocks ${copied ? "the same" : "DIFFERENT"}`,
);

var digest = createHash("sha1")
  .update(a.digest + b.digest)
  .digest("hex");

await server.close();
if (pin) {
  fs.writeFileSync(pinned, JSON.stringify({ digest }, null, 2) + "\n");
  console.log("pinned", digest);
} else {
  var want2 = JSON.parse(fs.readFileSync(pinned, "utf8")).digest;

  console.log(
    digest === want2 ? "SAME as pinned" : "DIFFERENT from pinned " + want2,
  );
  process.exit(digest === want2 && copied ? 0 : 1);
}
