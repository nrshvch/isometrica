import { expect, it, vi } from "vitest";

// what the store is made of: the rest makes meshes
var STORE = ["index", "store", "spans", "shapes", "shape"];

it("the store loads no mesher", async function () {
  var rest = Object.keys(
    import.meta.glob(["./*.js", "!./*.test.js", "!./*.bench.js"]),
  ).filter((file) => !STORE.includes(file.slice(2, -3)));

  expect(rest).toContain("./mesh.js");
  rest.forEach(function (file) {
    vi.doMock(file, function () {
      throw new Error(file + " is loaded");
    });
  });
  await expect(import("./mesh.js")).rejects.toThrow();
  expect((await import("./index.js")).Ground).toBeTypeOf("function");
});
