import { expect, it } from "vitest";
import { exactOf } from "../fixtures/exact.js";

/* The mesh to the byte, nothing rounded: places, normals, colours, marks. Six
 * scenes of 1500 looked through, those that between them show the rules no
 * other test does: which rock is marked as dug and which as dry, normals over
 * a tunnel, how far a round wall goes by a tile pulled by hand and whether it
 * stands straight there, a head carved over thin rock, a corner's thickness,
 * ground that only leans. Changed on purpose, the new numbers go here. */
it("is the same to the byte", function () {
  var SCENES = {
    31: "3523 034c03fdce94d1da",
    43: "4025 1489d7cfbb0ec85b",
    186: "10470 293ff913114ab34f",
    282: "12080 a6c479e38022a8bc",
    365: "8540 b7d41d10419d1649",
    613: "5684 318be9c9c53f0f07",
  };

  expect(
    Object.fromEntries(Object.keys(SCENES).map((s) => [s, exactOf(Number(s))])),
  ).toEqual(SCENES);
});
