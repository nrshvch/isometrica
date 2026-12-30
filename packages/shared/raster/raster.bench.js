import { test } from "vitest";
import { filter, pack, unfilter, unpack } from "shared/raster";

test("raster", async ({ bench }) => {
  var W = 1024,
    data = new Uint8Array(W * W * 3);

  for (var k = 0; k < data.length; k++)
    data[k] = 90 + 60 * Math.sin(k / 9000) + 8 * Math.sin(k / 77);

  var bytes = filter(data, W, 3, 1),
    file = await pack(data, W, 3, 1);

  await bench.compare(
    bench("filter, 1024 x 1024 x 3", () => {
      filter(data, W, 3, 1);
    }),
    bench("unfilter", () => {
      unfilter(bytes, W, 3, 1);
    }),
    bench("unpack", async () => {
      await unpack(file, W, 3, 1);
    }),
  );
});
