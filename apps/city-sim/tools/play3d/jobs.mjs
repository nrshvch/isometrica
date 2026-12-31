/**
 * npm run test:jobs -w city-sim - whether CI's play3d jobs
 * (.github/workflows/checks.yml, `matrix: play:`) play together what
 * `npm run test:play3d` does, each part once: one no job has, or two have, is
 * red. Exits 1 then.
 */
import fs from "node:fs";
import { SEEDS, plan } from "./parts.mjs";

var RUN = "        run: npm run test:play3d -- --prod ${{ matrix.play }}",
  lines = fs
    .readFileSync(
      new URL("../../../../.github/workflows/checks.yml", import.meta.url),
      "utf8",
    )
    .split(/\r?\n/),
  at = lines.indexOf("        play:"),
  jobs = [],
  bad = [];

function told(j) {
  return "seed " + j.seed + " " + j.part + (j.full ? "" : " in brief");
}

if (at < 0 || !lines.includes(RUN)) bad.push("no jobs of `" + RUN.trim() + "`");
for (var i = at + 1; at >= 0 && lines[i].startsWith("          - "); i++) {
  var m = /^ +- --seeds=([\d,]+)( --brief)?(?: --part=([a-z,]+))?$/.exec(
    lines[i],
  );

  if (m === null) bad.push("not understood: " + lines[i].trim());
  else
    jobs.push(
      ...plan({
        seeds: m[1].split(",").map(Number),
        brief: m[2] !== undefined,
        parts: m[3] ? m[3].split(",") : [],
      }).map(told),
    );
}

var all = plan({ seeds: SEEDS, brief: false, parts: [] }).map(told);

all.forEach(function (j) {
  var n = jobs.filter((k) => k === j).length;

  if (n !== 1) bad.push(j + (n ? ": in " + n + " jobs" : ": in no job"));
});
jobs.forEach(function (j) {
  if (!all.includes(j)) bad.push(j + ": test:play3d plays no such part");
});
console.log(
  bad.length
    ? "FAIL CI's play3d jobs\n     " + bad.join("\n     ")
    : "ok   CI's play3d jobs play each of the " + all.length + " parts once",
);
process.exit(bad.length ? 1 : 0);
