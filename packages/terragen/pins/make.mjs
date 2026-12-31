/**
 * pins.json written from what terragen gives now: node make.mjs, about half a
 * minute. Only when the world is meant to change - it is another map for
 * every player then. The places stay; CLAUDE.md here says what else goes.
 */
import fs from "node:fs";
import { makeEarth } from "../src/earth.js";
import {
  SEEDS,
  answers,
  block,
  brinks,
  carving,
  coarse,
  leans,
} from "./pins.js";

var file = new URL("pins.json", import.meta.url),
  pins = JSON.parse(fs.readFileSync(file, "utf8"));

pins.leans = leans();
pins.carving = carving();
SEEDS.forEach(function (seed) {
  var earth = makeEarth({ seed: seed }),
    pin = pins.seeds[seed],
    places = Object.values(pin.places);

  Object.assign(pin, coarse(earth), {
    answers: answers(earth, places),
    brinks: brinks(earth),
  });
  places.forEach((at) => (at[2] = block(earth, at)));
});
fs.writeFileSync(file, JSON.stringify(pins, null, 2) + "\n");
