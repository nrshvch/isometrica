// node q.mjs <fromRegex> <toRegex> [prod|test|tool|all] : edges listed
import fs from "node:fs";
const { edges } = JSON.parse(
  fs.readFileSync(new URL("graph.json", import.meta.url)),
);
const [, , a, b, w = "all"] = process.argv;
const A = new RegExp(a),
  B = new RegExp(b);
edges
  .filter(
    (e) =>
      A.test(e.from) &&
      B.test(e.to) &&
      e.kind !== "pathstr" &&
      (w === "all" || ((w === "test") === e.test && (w === "tool") === e.tool)),
  )
  .forEach((e) => console.log(`${e.from}:${e.line} ${e.kind} ${e.to}`));
