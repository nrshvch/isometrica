import { test } from "vitest";
import { makeEarth } from "./earth.js";
import { BLOCK, makeGround, workBlock } from "./ground.js";

// the game's world, and a block of it with mountains and cliffs
var earth = makeEarth(),
  X = 549,
  Y = 513;

// 4 s each: three times, not for a time
test("an Earth", async function ({ bench }) {
  await bench("made", () => makeEarth()).run({
    iterations: 3,
    time: 1,
    warmup: false,
  });
});

test("a block", async function ({ bench }) {
  var ground = makeGround(earth);

  ground.pointHeight(X * BLOCK, Y * BLOCK);
  await bench.compare(
    bench("with a cliff", () => workBlock(earth, X, Y)),
    bench("of the mountains", () => workBlock(earth, 431, 304)),
    bench("of the sea", () => workBlock(earth, 445, 958)),
    bench("kept, a point at a time", function () {
      for (var y = 0; y < BLOCK; y++)
        for (var x = 0; x < BLOCK; x++)
          ground.pointHeight(X * BLOCK + x, Y * BLOCK + y);
    }),
    { iterations: 20 },
  );
});
