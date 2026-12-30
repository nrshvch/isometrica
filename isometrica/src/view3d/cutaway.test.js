import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import { GROUND, SKIN, cutFragment } from "./cutaway";

function hashOf(text) {
  return createHash("sha256").update(text).digest("hex").slice(0, 16);
}

it("the ground is cut open as its skin was, but for what is dug in it", function () {
  var is = cutFragment(GROUND),
    was = cutFragment(SKIN),
    // (after the back of the rock, before the skirts' rule: neither of the
    // two changes for ground with nothing dug)
    dug = "\telse if ( vMark.x > 0.5 ) cutIn = true;\n";

  expect(is.main.split(dug).length).toBe(2);
  expect(is.main.replace(dug, "")).toBe(was.main);
  expect(is.main.split(dug)[1].startsWith("\telse if")).toBe(true);
  expect([is.pars, is.light, is.fog]).toEqual([was.pars, was.light, was.fog]);
  // (the skin's own text, by hash)
  expect(
    [is.main.replace(dug, ""), is.pars, is.light, is.fog].map(hashOf),
  ).toEqual([
    "903c266e9def486c",
    "01a3d5ecb60de14f",
    "5f427db6ce3a4f4e",
    "1ee633fe473f1699",
  ]);
});
