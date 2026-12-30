/**
 * node packages/isometrica/src/ground/fixtures/make.mjs <lab/ground-3d of the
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

// Why `place` is not the prototype's, spot by spot (x, z, tiles): every triangle
// that differs lies by one of these (scenes.test.js), and make.mjs stops at one
// that does not
const TOP =
    "one vertex for the ground's top and what is dug by it: the top has its own height, not the flat floor's or ceiling's",
  WHY = {
    place: [
      [35122, 32886, TOP + " (the end of the tunnel under a gentle slope)"],
      [35134, 32890, TOP + " (the ground before the tunnel's floor)"],
      [35136, 32890, TOP + " (over the tunnel, a step of roof)"],
      [35138, 32888, TOP + " (over the tunnel: the notch in the grass)"],
      [
        35138,
        32887.5,
        "the tunnel's wall behind a cliff's wall a tile off goes in not at all: the cliff's is carved as if nothing were behind it",
      ],
      [35135, 32902, TOP + " (the ground before the cave)"],
      [
        35136,
        32904,
        "the ground's foot before the cave is not moved to the ball's round: nobody dug it open",
      ],
      [35147.5, 32888, TOP + " (the ground beside the hill dug off)"],
      [
        35136.5,
        32902,
        "two balls overlap: a corner is the further of their two, not that of the one written first",
      ],
      [
        35138,
        32897,
        "a foot goes in under rock only where that rock is a storey high",
      ],
      [35148.5, 32892, "a rectangle cut along its other way across"],
    ],
  };

/** Whether a triangle by name lies by a spot. */
const by = (t, spot) =>
  t.split("|").every((p) => {
    const v = p.split(",").map((n) => n / 1000);

    return Math.abs(v[0] - spot[0]) <= 2 && Math.abs(v[2] - spot[1]) <= 2;
  });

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

  if (WHY[name]) scene.why = WHY[name];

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
    r.chunks[n].ours.concat(r.chunks[n].theirs).forEach((t) => {
      if (!WHY[name].some((spot) => by(t, spot))) throw new Error("why " + t);
    });
  });
}
fs.writeFileSync(
  path.join(import.meta.dirname, "prototype.json"),
  JSON.stringify(out, null, 1),
);
