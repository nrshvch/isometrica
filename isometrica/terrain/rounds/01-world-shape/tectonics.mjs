/**
 * The macro map of options B and C: plates on the warped Voronoi of a few
 * points, continental or oceanic, each moving its own way; where they meet,
 * what Earth makes there (knowledge/worldgen.md, "tectonics-lite"):
 * continent into continent - a wide belt (the Himalaya); ocean under
 * continent - a coastal range (the Andes) and a trench; ocean into ocean -
 * an island arc (Japan, the Aleutians); apart - a rift or a mid-ocean ridge.
 */
import { SEED, Macro, rng, fbm, quantile, blur, smoothstep } from "./lib.mjs";
import { plates } from "./lib.mjs";

export function tectonics(seed = SEED, { count = 18, land = 0.3 } = {}) {
  var macro = new Macro(512),
    N = macro.n * macro.n,
    P = plates(macro, seed, count, 5000),
    rand = rng(seed + 99),
    cont = new Uint8Array(count),
    vx = [],
    vy = [],
    area = new Float64Array(count),
    base = macro.channel(),
    belt = macro.channel(),
    hills = macro.channel(),
    //the belt's axis (along the plate edge) as a doubled angle, so that
    //opposite directions agree when sampled between cells
    axc = macro.channel(),
    axs = macro.channel(),
    //island arcs, added after the shelves are eased so they stay sharp
    arc = macro.channel();

  for (var i = 0; i < N; i++) area[P.first[i]]++;

  //continental plates in a random order until a little more than the land
  //share (the shelves and the sea level take some back)
  var ids = [...Array(count).keys()].sort(() => rand() - 0.5),
    got = 0;

  for (var k of ids) {
    if (got / N >= land * 1.25) break;
    cont[k] = 1;
    got += area[k];
  }

  for (k = 0; k < count; k++) {
    var a = rand() * Math.PI * 2;

    vx.push(Math.cos(a));
    vy.push(Math.sin(a));
  }

  for (i = 0; i < N; i++) {
    var p = P.first[i],
      q = P.second[i],
      d = P.edge[i],
      nx = P.px[q] - P.px[p],
      ny = P.py[q] - P.py[p],
      nl = Math.hypot(nx, ny) || 1,
      //> 0: the plates close on each other here
      conv = ((vx[p] - vx[q]) * nx + (vy[p] - vy[q]) * ny) / nl,
      [x, y] = macro.at(i),
      u = 0;

    base[i] = cont[p] ? 8 : -24;

    if (conv > 0.15) {
      var s = Math.min(1, conv);

      if (cont[p] && cont[q])
        //a wide belt on both sides, ~4,000 tiles across in all
        u = s * smoothstep(2200, 0, d);
      else if (cont[p] && !cont[q])
        //a coastal range set back from the coast
        u = 0.8 * s * smoothstep(1200, 0, Math.abs(d - 500));
      else if (!cont[p] && cont[q]) base[i] -= 14 * s * smoothstep(500, 0, d);
      else if (P.first[i] < q)
        //an island arc on one side of the trench, broken into islands
        arc[i] =
          60 *
          s *
          smoothstep(500, 0, Math.abs(d - 700)) *
          smoothstep(-0.25, 0.2, fbm(seed + 31, x / 1200, y / 1200, 3));
    } else if (conv < -0.3) {
      if (cont[p] && cont[q]) base[i] -= 10 * smoothstep(400, 0, d);
      else if (!cont[p] && !cont[q]) base[i] += 8 * smoothstep(900, 0, d);
    }

    belt[i] = u;
    //rough country: from a step's swell to hills, a third of the land flat
    hills[i] = smoothstep(-0.25, 0.3, fbm(seed + 21, x / 7000, y / 7000, 4));

    var th = 2 * (Math.atan2(ny, nx) + Math.PI / 2);

    axc[i] = Math.cos(th);
    axs[i] = Math.sin(th);
  }

  //shelves and slopes: the continents' edges eased into the sea
  blur(macro, base, 6);
  for (i = 0; i < N; i++) base[i] += arc[i];

  //coasts: bays, peninsulas, inland seas and islands off the shelf
  for (i = 0; i < N; i++) {
    [x, y] = macro.at(i);
    base[i] += 14 * fbm(seed + 41, x / 7000, y / 7000, 6, 0.55);
  }

  var sea = quantile(base, 1 - land);

  for (i = 0; i < N; i++) {
    base[i] -= sea;
    if (base[i] > 0) base[i] = 1 + base[i] * 0.6;
    else belt[i] *= 0.3;
  }

  //foothills: the belt eased out over ~2,000 tiles into hills
  var foot = Float32Array.from(belt);

  blur(macro, foot, 8);
  for (i = 0; i < N; i++) hills[i] = Math.min(1, hills[i] + 2.5 * foot[i]);
  blur(macro, axc, 2);
  blur(macro, axs, 2);

  return { macro, base, belt, hills, axc, axs };
}
