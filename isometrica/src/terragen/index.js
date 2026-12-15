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

//how far round a new city the ground is looked at for relief, in tiles (a
//screen or so), and how many stretches of it, LOOK tiles long, must rise
//two steps a tile or more (startSpot)
var VIEW = 48,
  LOOK = 2,
  RELIEF = 8;

//how many LOOK-tile stretches in the VIEW-tile square round x, y rise two
//steps a tile or more - the Earth's own heights, on a LOOK-tile lattice
function steepIn(earth, x, y) {
  var n = VIEW / LOOK + 1,
    h = new Float32Array(n * n),
    out = 0,
    i,
    j;

  for (j = 0; j < n; j++)
    for (i = 0; i < n; i++)
      h[j * n + i] = earth.height(
        x - VIEW / 2 + i * LOOK,
        y - VIEW / 2 + j * LOOK,
      );

  for (j = 0; j < n; j++)
    for (i = 0; i < n; i++) {
      if (h[j * n + i] <= 0) continue;
      if (i + 1 < n && Math.abs(h[j * n + i + 1] - h[j * n + i]) >= 2 * LOOK)
        out++;
      if (j + 1 < n && Math.abs(h[(j + 1) * n + i] - h[j * n + i]) >= 2 * LOOK)
        out++;
    }

  return out;
}

/**
 * A spot for a new city: low land in the green zone, off the massifs, with
 * a hill or a scarp in sight - tries random spots out from the middle of
 * the world (random() 0..1), the first that will do; else one in the low
 * country without.
 *
 * @returns {number[]} x, y tiles
 */
export function startSpot(random) {
  var earth = useTerragen().earth,
    best = null,
    flat = null;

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
    if (ok < 5) continue;

    //and some relief in sight - a hillside, a scarp: the country of a
    //town is all a player sees of the world's slopes at first
    var up = ok >= 7 ? steepIn(earth, x, y) : 0;

    if (up >= RELIEF) return [x, y];
    if (ok >= 7 && flat === null) flat = [x, y];
    if (best === null) best = [x, y];
  }

  return flat || best || [32768, 27000];
}
