/**
 * Whatever a player does, good and bad, comes to what it did (fixtures/player),
 * held by value: what was asked, told and paid, and every second all of the
 * city's books. A hash for so many lines of it: the first that is another says
 * when it parted, and the lines say what was told then. Changed and meant to
 * be: the failed test says what to write here.
 */
import { expect, it } from "vitest";
import generate from "isometrica/citygen/index";
import { hash } from "../fixtures/play";
import { playAtRandom } from "../fixtures/player";

var SECONDS = 2400,
  LINES = 250,
  // how often each was done, and how often it took money
  DID =
    "build 70/52, clear 66/47, dig 72/0, harm 71/0, replace 87/25, road 71/62, shape 77/47, upgrade 89/4",
  CAME_TO = [
    "8a2ed3e8e9dc1905",
    "4a5feb02e0430bf5",
    "193105b877520cf4",
    "6a893162aeb2adc5",
    "33425dcb46a39c6f",
    "5382add368aa7ccd",
    "67f51b69b74ee9cb",
    "799d2d9bffb174c5",
    "a58415dcd189e726",
    "c16fc67e5e4c5f54",
    "592b485544aa19ad",
    "11e1e3e8c55ee525",
    "b665c94c5250a4a7",
    "save 8becddf53ce90441",
  ];

it("a player who does whatever comes to hand", function () {
  var made = generate({ size: "tiny", seed: 3, near: [31979, 27187] }).save,
    lines = [],
    world = playAtRandom(made, SECONDS, (line) => lines.push(line)),
    did = {},
    came = [];

  lines.forEach(function (line) {
    var turn = /^\d+ ([a-z]+) /.exec(line);

    if (turn === null) return;

    var d = (did[turn[1]] = did[turn[1]] || { n: 0, paid: 0 });

    d.n++;
    if (/ paid [1-9]/.test(line)) d.paid++;
  });
  for (var i = 0; i < lines.length; i += LINES)
    came.push(hash(lines.slice(i, i + LINES).join("\n")));
  came.push("save " + hash(world.persistence.snapshot()));

  expect(
    Object.keys(did)
      .sort()
      .map((turn) => turn + " " + did[turn].n + "/" + did[turn].paid)
      .join(", "),
  ).toBe(DID);
  expect(came).toEqual(CAME_TO);
});
