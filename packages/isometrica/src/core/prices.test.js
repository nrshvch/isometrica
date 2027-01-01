/**
 * The world has no economy: none of what things cost or bring in is written here.
 * It is the game's (packages/city-sim-rules).
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";

var ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "../..");

var files = ["src", "fixtures", "tools"]
  .flatMap((dir) =>
    fs
      .readdirSync(path.join(ROOT, dir), { recursive: true })
      .map((file) => path.join(dir, file).split(path.sep).join("/")),
  )
  .filter(
    (file) =>
      /\.m?js$/.test(file) &&
      file !== "src/data/initialcity.js" &&
      file !== "src/core/prices.test.js",
  )
  .map((file) => ({
    name: file.replace(/\.m?js$/, ""),
    // (without the comments: they may speak of any of it)
    text: fs
      .readFileSync(path.join(ROOT, file), "utf8")
      .replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, ""),
  }));

// (lint keeps the game's economy from being imported here; this, from being
// written here again)
it("the world has no price, tax or keep of its own", function () {
  var off = new Set();

  files.forEach(function (file) {
    for (var [word] of file.text.matchAll(
      /\b\w*(price|cost|tax|upkeep|money)\w*: *[1-9]|\bconstructionCost\b|(?<!\.)\b(producing|demanding)\b/gi,
    ))
      if (!/\.test$/.test(file.name)) off.add(file.name + " " + word);
  });

  // (what a generated city starts with goes by its size: citygen's SIZES)
  expect(
    Array.from(off).filter((o) => !/^src\/citygen\/index money/.test(o)),
  ).toEqual([]);
  expect(off.size).toBeGreaterThan(0);
});
