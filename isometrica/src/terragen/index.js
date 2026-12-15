/**
 * Terragen in a game: the Earth made once (a few seconds), its ground the
 * world's (core/terrain useGround), and where a city may start. See the
 * root skill `terrain` and isometrica/terrain/ (round 06).
 */
import D from "shared/detmath";
import Terrain from "../core/terrain.js";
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
    var earth = makeEarth();

    made = { earth: earth, ground: makeGround(earth) };
    //in a page, the ground's workers (ground.worker.js), each handed the
    //Earth's broad shape as made here, to work blocks out ahead of the
    //camera (client/groundahead): two where there are cores to spare
    made.ground.workers = [];
    if (typeof Worker !== "undefined") {
      var data = earth.data(),
        count = (navigator.hardwareConcurrency || 2) >= 4 ? 2 : 1;

      for (var i = 0; i < count; i++) {
        var worker = new Worker(
          new URL("./ground.worker.js", import.meta.url),
          {
            type: "module",
          },
        );

        worker.postMessage({ earth: data });
        made.ground.workers.push(worker);
      }
    }
  }
  Terrain.useGround(made.ground);

  return made;
}

/**
 * A spot for a new city: anywhere on dry land - the plains, the hills, a
 * mountain top or its side, the green south or the snowy north; the city
 * grows to fit what is there (citygen growth.md). Only not on a sliver
 * between two seas. Tries random spots out from the middle of the world
 * (random() 0..1), the first that will do.
 *
 * @returns {number[]} x, y tiles
 */
export function startSpot(random) {
  var earth = useTerragen().earth,
    best = null;

  for (var i = 0; i < 4000; i++) {
    var a = random() * Math.PI * 2,
      r = 1500 + random() * 24000,
      x = Math.round(32768 + D.cos(a) * r),
      //the half under y 32768 only, for now: past it a tile's index,
      //(y << 16) ^ x, is under 0, and the game's tile sentinels are -1
      y = Math.round(32768 - Math.abs(D.sin(a)) * r);

    if (y > 30768 || earth.height(x, y) < 2) continue;

    //the land round it dry too
    var ok = 0;

    for (var k = 0; k < 8; k++)
      if (
        earth.height(
          x + Math.round(D.cos((k * Math.PI) / 4) * 60),
          y + Math.round(D.sin((k * Math.PI) / 4) * 60),
        ) > 0
      )
        ok++;

    if (ok >= 6) return [x, y];
    if (best === null) best = [x, y];
  }

  return best || [32768, 27000];
}
