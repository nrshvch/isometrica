import { test } from "vitest";
import GridCache from "./index.js";

var sink = 0;

//a costly point function (~ a few noise octaves), read as a block and its
//neighbours' slopes are: each point and the 4 at +-8 tiles
function f(x, y) {
  var s = 0;

  for (var i = 1; i <= 8; i++)
    s += Math.sin(x / (40 * i) + i) * Math.cos(y / (37 * i));

  return s;
}

function slopes(get) {
  var s = 0;

  for (var y = 0; y < 97; y++)
    for (var x = 0; x < 97; x++)
      s +=
        get(x, y) +
        get(x + 8, y) -
        get(x - 8, y) +
        get(x, y + 8) -
        get(x, y - 8);

  return s;
}

test("GridCache", async function ({ bench }) {
  await bench.compare(
    bench("97 x 97 points and 4 neighbours each, uncached", function () {
      slopes(f);
    }),
    bench("the same through a GridCache", function () {
      var c = GridCache(f, { page: 64, pages: 16 });

      slopes(c.get);
    }),
    bench("1M reads of points kept", function () {
      var c = GridCache(f, { page: 64, pages: 16 }),
        s = 0;

      for (var r = 0; r < 100; r++)
        for (var i = 0; i < 10000; i++) s += c.get(i & 127, i >> 7);
      sink = s;
    }),
  );
});

export { sink };
