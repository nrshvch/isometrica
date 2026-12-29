/**
 * node isometrica/src/ground/fixtures/make.mjs <lab/ground-3d of the
 * prototype> <its meshes' folder>
 *
 * Writes prototype.json: the prototype's scenes and references put together
 * (branch claude/ground-3d-prototype), and where a chunk of ours is not one of
 * its by hash, the triangles by name that are not both's: the test puts those
 * back and has its hash again. The meshes: DUMP=<folder> node run.mjs <scene>
 * there. Look at what `ours` and `theirs` say before it is committed.
 */
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { makeEarth } from "../../terragen/earth.js";
import { makeGround } from "../../terragen/ground.js";
import { hashOf, names } from "./check.js";
import { chunksOf, groundOf } from "./scenes.js";

const [lab, dumps] = process.argv.slice(2),
  read = (...p) => JSON.parse(fs.readFileSync(path.join(...p))),
  scenes = read(lab, "scenes.json"),
  base = makeGround(makeEarth()),
  out = {};

for (const name in scenes) {
  const r = read(lab, "reference", name + ".json"),
    scene = (out[name] = {
      noise: scenes[name].noise,
      edits: scenes[name].edits,
      ...r,
    });

  // (off the grid: not ours to dig; without the noise: the test compares)
  if (name === "off-grid" || !scene.noise) continue;
  chunksOf(groundOf(base.pointHeight, scene.edits)).forEach((c, n) => {
    const ours = names(c);

    if (hashOf(ours) === r.chunks[n].hash) return;

    const theirs = names(
        read(dumps, name + ".json").find((m) => m.x === c.x && m.z === c.z),
      ),
      left = (a, b) => {
        const rest = b.slice();

        return a.filter((t) => {
          const at = rest.indexOf(t);

          if (at >= 0) rest.splice(at, 1);

          return at < 0;
        });
      };

    r.chunks[n].ours = left(ours, theirs);
    r.chunks[n].theirs = left(theirs, ours);
  });
}
fs.writeFileSync(
  path.join(import.meta.dirname, "prototype.json"),
  JSON.stringify(out, null, 1),
);
