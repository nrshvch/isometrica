/**
 * The map's thread. Asked {key, url} or {key, kept}: a tile read from its
 * file, or from what this browser worked out before; {key, make}: a tile
 * worked out from the Earth - which takes seconds to make the first time,
 * so whoever reads is another worker than whoever makes (tiles.js).
 */
import { pack, unpack } from "shared/raster";
import { makeEarth } from "../terragen/earth.js";
import { makeGround } from "../terragen/ground.js";
import Terrain from "../core/terrain";
import { APRON, CHANNELS, SMOOTH, Sampling } from "./sample";

// what this browser worked out: a cache a world, the others' let go
var CACHE = "worldmap ",
  // tiles kept of a world at the most, about 20 KB each
  MOST = 1500,
  earth = null,
  cache = null;

function open(print) {
  if (cache !== null) return cache;
  if (typeof caches === "undefined") return (cache = Promise.resolve(null));

  cache = caches
    .keys()
    .then(function (names) {
      return Promise.all(
        names.map(function (name) {
          return name.startsWith(CACHE) && name !== CACHE + print
            ? caches.delete(name)
            : null;
        }),
      );
    })
    .then(function () {
      return caches.open(CACHE + print);
    })
    .then(function (c) {
      return c.keys().then(function (keys) {
        return Promise.all(
          keys.slice(0, Math.max(0, keys.length - MOST)).map(function (k) {
            return c.delete(k);
          }),
        ).then(function () {
          return c;
        });
      });
    })
    // no storage to be had: nothing is kept
    .catch(function () {
      return null;
    });

  return cache;
}

function address(name) {
  return self.location.origin + "/worldmap/" + name;
}

async function read(m) {
  var c = m.url ? null : await open(m.print),
    found = m.url ? await fetch(m.url) : c && (await c.match(address(m.name)));

  if (!found || !found.ok) return null;

  return unpack(
    new Uint8Array(await found.arrayBuffer()),
    m.size + 2 * APRON,
    CHANNELS,
    SMOOTH,
  );
}

function warm(seed) {
  if (earth !== null) return;
  earth = makeEarth({ seed: seed });
  Terrain.useGround(makeGround(earth));
}

function make(m) {
  warm(m.seed);

  var s = new Sampling(earth.height, m.x, m.y, m.step, m.size);

  s.run(Infinity);

  return s.data;
}

async function keep(m, data) {
  var c = await open(m.print);

  if (c !== null)
    await c.put(
      address(m.name),
      new Response(await pack(data, m.size + 2 * APRON, CHANNELS, SMOOTH)),
    );
}

self.onmessage = async function (e) {
  var m = e.data,
    data = null;

  // told to make its Earth, before a tile is asked of it
  if (m.warm) {
    warm(m.seed);
    self.postMessage({ warm: true });
    return;
  }
  // a tile the page worked out itself, to keep
  if (m.keep) {
    keep(m, m.keep).catch(function () {});
    return;
  }

  try {
    data = m.make ? make(m) : await read(m);
    // before it is handed over: packing reads it
    if (m.make) await keep(m, data).catch(function () {});
  } catch (error) {
    console.warn("world map: tile " + m.name, error);
  }
  self.postMessage(
    { key: m.key, make: m.make, data: data },
    data === null ? [] : [data.buffer],
  );
};
