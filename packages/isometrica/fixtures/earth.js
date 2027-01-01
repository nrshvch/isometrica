/**
 * Places on Terragen's Earth, seed 1 - the ground players stand on - and a
 * city on each: what the headless tests play with `--earth`
 * (`npm run test:earth`); without it they stand on the core's own noise.
 *
 * Each: size, seed, near and spread as citygen takes them (a first town's are
 * what the game draws: city-sim-rules firstTown); what it comes to, held by
 * value - `city` the save generated, and where a test plays it `played` and the
 * `frames` it goes out in (test:core), `shared` and the frames `sent`
 * (test:shares), `driven` (test:traffic). Changed and
 * meant to be: the failed test says what to write here. `known`: what is wrong
 * with it today, to the word - a fault of the world's, not of the test: green
 * while it is so and no worse; put right, `known` goes. (All three are one:
 * skill citygen, Not right yet.)
 */
import { createHash } from "node:crypto";
import { useTerragen } from "../src/land/index.js";
import generate from "../src/citygen/index.js";

export var PLACES = {
  "first town, hills": {
    city: "4aca710e93afc8d5",
    played: "602e77af7e1dcaa2",
    frames: "fa73859c323180ea",
    shared: "ac9fe5d20d337a4f",
    sent: "c7805c5b78053e28",
    driven: "139 there, 7/96/0 round",
    size: "town",
    seed: 2693262067,
    near: [30432, 21819],
    spread: 40,
  },
  "first town, level": {
    city: "12e24e41aff27f21",
    played: "40b44ed757b439c2",
    frames: "3381e1ece93afe52",
    size: "town",
    seed: 3093350482,
    near: [38747, 30438],
    spread: 40,
  },
  "first town, scarp": {
    city: "fab77703735be86e",
    shared: "eeccb13b8db4b702",
    sent: "88047852d3c92152",
    driven: "191 there, 10/127/0 round",
    size: "town",
    seed: 853534204,
    near: [38309, 27317],
    spread: 40,
  },
  "first town, roads apart": {
    known: [
      "2 pairs of roads side by side do not meet: 59,26-60,26 60,26-61,26",
      "the traffic cannot get everywhere: 3 parts",
    ],
    city: "663d15c1b95b2d92",
    size: "town",
    seed: 671282643,
    near: [30823, 24985],
    spread: 40,
  },
  "town, coast": {
    city: "3baf710c5458d061",
    played: "8600a91c06c5e297",
    frames: "880251eeda99cd43",
    driven: "143 there, 7/62/0 round",
    size: "town",
    seed: 1,
    near: [25896, 27608],
    spread: 40,
  },
  "town, savannah": {
    city: "6656a21691a5177e",
    size: "town",
    seed: 1,
    near: [34616, 29202],
  },
  "tiny, arctic coast": {
    city: "8e41eaddecd66a90",
    size: "tiny",
    seed: 1,
    near: [31801, 13048],
    spread: 40,
  },
  "tiny, massif": {
    known: [
      "1 pairs of roads side by side do not meet: 0,21-1,21",
      "the traffic cannot get everywhere: 2 parts",
    ],
    city: "07c44c2614c584fb",
    size: "tiny",
    seed: 1,
    near: [33204, 24541],
    spread: 40,
  },
  "city, start": {
    city: "0248ec0e8b7b1ee0",
    driven: "420 there, 31/66/0 round",
    size: "city",
    seed: 2693262067,
    near: [30432, 21819],
  },
  "city, polar coast": {
    city: "f07585f17386cafc",
    size: "city",
    seed: 1,
    near: [30471, 5765],
    spread: 40,
  },
  "city, roads apart": {
    known: [
      "4 pairs of roads side by side do not meet: 20,53-20,54 20,54-20,55 22,57-23,57 23,57-24,57",
      "the traffic cannot get everywhere: 5 parts",
    ],
    city: "ceeaeb07fb83b665",
    size: "city",
    seed: 2217538695,
    near: [42034, 30518],
  },
  "metropolis, plain": {
    city: "4eddbf0ffc63080b",
    size: "metropolis",
    seed: 1,
    near: [40798, 18173],
  },
};

/** The city of a place, the Earth put under the world first. */
export function cityOn(place) {
  useTerragen();

  return generate(place);
}

export function hash(text) {
  return createHash("sha256").update(text).digest("hex").slice(0, 16);
}

/**
 * What came of a place against what it was: "" if the same, or why not, and
 * what to write.
 */
export function pinned(place, name, is) {
  return place[name] === is
    ? ""
    : name + " is " + is + ", was " + place[name] + " (fixtures/earth.js)";
}
