/**
 * Terragen in a game: the Earth made once (a few seconds), its ground the
 * world's (core/terrain useGround), and where a city may start. See the
 * root skill `terrain` and isometrica/terrain/ (round 06).
 */
import D from "shared/detmath";
import Terrain from "../core/terrain.js";
import Climate from "../core/climate.js";
import { makeEarth } from "./earth.js";
import { makeGround } from "./ground.js";

var made = null;

/**
 * The world's ground from Terragen's Earth from now on - made the first
 * time it is asked for, the same Earth after.
 *
 * @returns {{earth: Object, ground: Object}}
 */
export function useTerragen() {
  if (made === null) {
    //in a page, the ground's worker (ground.worker.js) makes its own Earth
    //meanwhile, to work blocks out ahead of the camera (client/groundahead)
    var worker =
        typeof Worker === "undefined"
          ? null
          : new Worker(new URL("./ground.worker.js", import.meta.url), {
              type: "module",
            }),
      earth = makeEarth();

    made = { earth: earth, ground: makeGround(earth) };
    made.ground.worker = worker;
  }
  Terrain.useGround(made.ground);

  return made;
}

/**
 * A spot for a new city: low land in the green zone, off the massifs -
 * tries random spots out from the middle of the world (random() 0..1),
 * the first that will do.
 *
 * @returns {number[]} x, y tiles
 */
export function startSpot(random) {
  var earth = useTerragen().earth,
    best = null;

  for (var i = 0; i < 4000; i++) {
    var a = random() * Math.PI * 2,
      r = 4500 + random() * 16000,
      x = Math.round(32768 + D.cos(a) * r),
      //the half under y 32768 only, for now: past it a tile's index,
      //(y << 16) ^ x, is under 0, and the game's tile sentinels are -1
      y = Math.round(32768 - Math.abs(D.sin(a)) * r),
      h = earth.height(x, y);

    if (y > 30768) continue;

    if (h < 2 || h > 30) continue;
    if (Climate.zoneAt(x, y).id !== "temperate") continue;

    //the land round it low and dry too: not a sliver between two seas
    var ok = 0;

    for (var k = 0; k < 8; k++) {
      var hk = earth.height(
        x + Math.round(D.cos((k * Math.PI) / 4) * 120),
        y + Math.round(D.sin((k * Math.PI) / 4) * 120),
      );

      if (hk > 0 && hk < 40) ok++;
    }
    if (ok >= 7) return [x, y];
    if (best === null && ok >= 5) best = [x, y];
  }

  return best || [32768, 27000];
}
