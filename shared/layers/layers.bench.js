import { test } from "vitest";
import { grid, clear, lay, rects, walls } from "./index.js";

// a paved road tile: asphalt, dashes, pavements and kerbs on a 32 grid
function tile(g) {
  clear(g);
  lay(g, 0, 6, 32, 26, 0, 1);
  for (var a = 2; a < 32; a += 8) lay(g, a, 15, a + 4, 16, 0, 2);
  lay(g, 0, 0, 32, 6, 1, 3);
  lay(g, 0, 26, 32, 32, 1, 3);
  lay(g, 0, 5, 32, 6, 1, 4);
  lay(g, 0, 26, 32, 27, 1, 4);
}

test("layers", async ({ bench }) => {
  var g = grid(32),
    out = new Int16Array(5 * 256),
    out2 = new Float32Array(8 * 256);

  await bench.compare(
    bench("a road tile laid", () => tile(g)),
    bench("its rects", () => rects(g, out)),
    bench("its walls", () => walls(g, 0, out2)),
  );
});
