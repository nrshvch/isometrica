import { test } from "vitest";
import Flow from "./index.js";

// a lake of 6241 columns, 80 tiles across
test("flow", async function ({ bench }) {
  const f = new Flow({
    sea: -99,
    most: 8192,
    ground: (x, y) =>
      Math.abs(x) < 40 && Math.abs(y) < 40 ? (x & 3) * 0.1 : 9,
  });

  f.spring(0, 0, 200, 9);
  for (let i = 0; i < 1000; i++) f.step(0.1);

  await bench("a step of a lake of 6241 columns", () => {
    f.quiet = 0;
    f.step(0.1);
  }).run();
});
