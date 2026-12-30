/**
 * Tiny town: a hamlet the size of Peepsville - a road or two meeting, paved
 * where they meet, and round that a church or a town hall, a shop, a few
 * farmsteads; now and then a modern house, a farm a field or two out.
 * See packages/isometrica/.claude/skills/citygen/layouts.md (tiny town).
 */
import { LOT } from "./plan";
import { keepJoined } from "./streets";
import { tryPlace, lotCorner } from "./lots";
import BuildingData from "../data/buildings";
import { codesOf, info, WATER_TOWER } from "./catalogue";
import { frameOf, lay } from "./village";

export var LAYOUTS = { crossroads: 3, tee: 3, bend: 2, street: 2 };

//how far the paving goes each way from where the roads meet
var MIDDLE = 2;

//the furthest a lot of the hamlet's middle starts along its road
var NEAR = 5;

var CIVIC = { church: 5, townhall: 3, both: 1 };
var SHOPS = { shop: 4, market: 3, both: 1 };

var SHAPES = {
  church: [[1, 2]],
  townhall: [
    [2, 1],
    [1, 2],
  ],
  shop: [[1, 1]],
  market: [
    [1, 2],
    [2, 1],
  ],
  house: [
    [2, 1],
    [1, 2],
  ],
  farm: [
    [2, 2],
    [3, 2],
    [2, 3],
  ],
};

//farmstead, cottages, croft
var COTTAGES = { "1x2": 5, "2x1": 2, "1x3": 1 };

//the smallest farm's beds, counted before it is placed
var FARM_BEDS = 11;

export function layHamlet(plan, random, wanted) {
  var f = frameOf(plan),
    u0 = f.u0,
    v0 = f.v0,
    //picked even when forced, so the rest of the hamlet stays the same
    picked = random.weighted(LAYOUTS),
    layout = LAYOUTS[wanted] ? wanted : picked,
    main = random.chance(0.35) ? "asphalt" : "gravel",
    cross = main === "asphalt" && random.chance(0.5) ? "asphalt" : "gravel",
    paved = main === "asphalt" || random.chance(0.5) ? "asphalt" : "cobble",
    su = random.chance(0.5) ? 1 : -1,
    sv = random.chance(0.5) ? 1 : -1,
    on = [random.chance(0.6), random.chance(0.6)],
    stubs = [random.chance(0.5), random.chance(0.5)],
    stubLength = [random.int(2, 4), random.int(2, 4)],
    arms = [];

  plan.lobes = null;

  function arm(du, dv, how, i) {
    arms.push({
      du: du,
      dv: dv,
      out: how === "out",
      base: how === "stub" ? "gravel" : dv === 0 ? main : cross,
      level: how === "stub" ? 2 : dv === 0 ? 0 : 1,
      n: how === "out" ? 9999 : MIDDLE + stubLength[i],
    });
  }

  if (layout === "bend") {
    arm(su, 0, "out", 0);
    arm(0, sv, "out", 0);
    if (stubs[0]) arm(-su, 0, "stub", 0);
    if (stubs[1]) arm(0, -sv, "stub", 1);
  } else {
    arm(1, 0, "out", 0);
    arm(-1, 0, "out", 0);

    if (layout === "tee") arm(0, sv, on[0] ? "out" : "stub", 0);
    else if (layout === "crossroads") {
      arm(0, 1, on[0] ? "out" : "stub", 0);
      arm(0, -1, on[1] ? "out" : "stub", 1);
    }
  }

  lay(plan, f, u0, v0, 1, 0, 1, always(paved), 0);

  arms.forEach(function (a) {
    a.n = lay(
      plan,
      f,
      u0 + a.du,
      v0 + a.dv,
      a.du,
      a.dv,
      a.n,
      function (u, v) {
        return Math.abs(u - u0) + Math.abs(v - v0) <= MIDDLE ? paved : a.base;
      },
      a.level,
    );
  });

  keepJoined(plan);

  return { layout: layout, frame: f, arms: arms, green: null };
}

function always(material) {
  return function () {
    return material;
  };
}

/**
 * The lots along the arms, nearest the middle first: each starts `from` to
 * `to` tiles along its road, all of its front on the road.
 */
function lotsAlong(how, shapes, from, to, random) {
  var f = how.frame,
    out = [];

  how.arms.forEach(function (a) {
    [-1, 1].forEach(function (t) {
      shapes.forEach(function (shape) {
        var w = shape[0],
          d = shape[1];

        for (var k = from; k <= to && k + w - 1 <= a.n; k++) {
          var alongU = a.dv === 0,
            dir = alongU ? a.du : a.dv,
            start = (alongU ? f.u0 : f.v0) + (dir > 0 ? k : -k - w + 1),
            s = alongU ? f.side(0, -t) : f.side(-t, 0),
            edge = (alongU ? f.v0 : f.u0) + t,
            along = k + (w - 1) / 2,
            across = 1 + (d - 1) / 2;

          out.push({
            arm: a,
            t: t,
            k: k,
            w: w,
            d: d,
            s: s,
            corner: lotCorner(s, edge, start, d),
            far: Math.sqrt(along * along + across * across),
          });
        }
      });
    });
  });

  out.forEach(function (lot) {
    lot.far += random.range(0, 1.2);
  });

  return out.sort(function (a, b) {
    return a.far - b.far;
  });
}

//the first of the lots something of kind goes on (a code, for one only)
function placeAny(plan, random, kind, lots, zone) {
  for (var i = 0; i < lots.length; i++) {
    var lot = lots[i],
      codes = typeof kind === "number" ? [kind] : codesOf(kind, lot.w, lot.d);

    if (codes.length === 0) continue;

    var placed = tryPlace(
      plan,
      random.pick(codes),
      lot.corner[0],
      lot.corner[1],
      lot.w,
      lot.d,
      lot.s,
      { zone: zone },
    );

    if (placed !== null) return placed;
  }

  return null;
}

//how far out along its road and to its side of it the hamlet goes
function reachOf(plan, how, a, t) {
  var f = how.frame,
    last = 0;

  for (var k = 1; k <= NEAR + 4 && k <= a.n; k++)
    for (var depth = 1; depth <= 3; depth++) {
      var u = a.dv === 0 ? f.u0 + a.du * k : f.u0 + t * depth,
        v = a.dv === 0 ? f.v0 + t * depth : f.v0 + a.dv * k,
        xy = f.xy(u, v);

      if (plan.at(xy[0], xy[1]) === LOT) last = k;
    }

  return last;
}

export function buildHamlet(plan, random, how) {
  var f = how.frame,
    centre = f.xy(f.u0, f.v0),
    built = { townHall: null, church: null, at: centre, square: centre },
    civic = random.weighted(CIVIC),
    shops = random.weighted(SHOPS),
    modern = random.chance(0.35),
    farm = random.chance(0.55),
    least = random.int(3, 5),
    tally = { jobs: 0, needBeds: 0, villageBeds: 0 };

  function count(b) {
    if (b === null) return b;

    var i = info(b.code);

    tally.jobs += i.jobs;
    if (i.needsJobs) tally.needBeds += i.beds;
    else tally.villageBeds += i.beds;

    return b;
  }

  function near(kind, shapes, zone) {
    return count(
      placeAny(
        plan,
        random,
        kind,
        lotsAlong(how, shapes, 1, NEAR, random),
        zone,
      ),
    );
  }

  //as many people as the jobs want (balance.js keeps the same rule)
  function short(extra) {
    return (
      tally.jobs > tally.needBeds + 0.8 * (tally.villageBeds + (extra || 0))
    );
  }

  function cottage() {
    var first = random.weighted(COTTAGES).split("x").map(Number),
      shapes = [first].concat(
        Object.keys(COTTAGES).map(function (k) {
          return k.split("x").map(Number);
        }),
      );

    return near("village", shapes, "centre");
  }

  if (civic !== "townhall")
    built.church = near("church", SHAPES.church, "civic");
  if (civic !== "church")
    built.townHall = near("townhall", SHAPES.townhall, "civic");
  if (shops !== "market") near("shop", SHAPES.shop, "centre");
  if (shops !== "shop") near("market", SHAPES.market, "centre");
  if (modern) near("house", SHAPES.house, "centre");

  tower(plan, random, how);

  var n = 0;

  while (n < 12 && (n < least || short(farm ? FARM_BEDS : 0)) && cottage()) n++;

  if (farm && !farmOut(plan, random, how, count))
    while (n < 18 && short() && cottage()) n++;

  return built;
}

//the water tower by a road, as near the middle as reaches all that wants
//water - by the shop, as Peepsville's; water.js waters what it does not
function tower(plan, random, how) {
  var wants = plan.standing().filter(function (b) {
      return info(b.code).water;
    }),
    r = BuildingData[WATER_TOWER].waterRadius;

  if (wants.length === 0) return;

  var lots = lotsAlong(how, [[1, 1]], 1, NEAR + 2, random);

  lots.forEach(function (lot) {
    lot.gets = wants.filter(function (b) {
      var dx = b.x - lot.corner[0],
        dy = b.y - lot.corner[1];

      return dx * dx + dy * dy <= r * r;
    }).length;
  });

  lots.sort(function (a, b) {
    return b.gets - a.gets || a.far - b.far;
  });

  placeAny(plan, random, WATER_TOWER, lots, "water");
}

//a farm along a road out, a field or two past the last house that way
function farmOut(plan, random, how, count) {
  var sides = [];

  how.arms.forEach(function (a) {
    if (a.out) sides.push([a, -1], [a, 1]);
  });

  random.shuffle(sides);

  for (var i = 0; i < sides.length; i++) {
    var a = sides[i][0],
      t = sides[i][1],
      from = reachOf(plan, how, a, t) + 1 + random.int(1, 2),
      lots = lotsAlong(
        how,
        random.shuffle(SHAPES.farm.slice()),
        from,
        from + 2,
        random,
      ).filter(function (lot) {
        return lot.arm === a && lot.t === t;
      }),
      placed = placeAny(plan, random, "village", lots, "farm");

    if (placed !== null) {
      count(placed);
      return true;
    }
  }

  return false;
}
