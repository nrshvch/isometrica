import { expect, it, vi } from "vitest";

vi.mock("ground/mesh", function () {
  throw new Error("the ground's mesher is loaded");
});

it("the core loads no mesher of the ground's: a server needs none", async function () {
  var all = Object.entries(
    import.meta.glob(["./**/*.js", "!./**/*.test.js", "!./fixtures/**"]),
  );

  expect(all.length).toBeGreaterThan(60);
  await expect(import("ground/mesh")).rejects.toThrow();
  for (var [file, load] of all)
    await expect(load(), file).resolves.toBeTypeOf("object");
});
