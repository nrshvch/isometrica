/**
 * A town grown a step at a time, the way a player builds one: a main
 * street the way the ground changes least, then buildings on the best
 * lots along the roads, a road on when the lots run short - scored by the
 * lie of the land (lie.js) with seeded chance. Roads and buildings sit on
 * the ground as it is, cut and filled a step or two where they must.
 * See isometrica/.claude/skills/citygen/growth.md.
 */
import { Frontier } from "shared/frontier";
import { Router } from "shared/route";
import { FREE, LOT, SIDES } from "./plan";
import { codesOf, info, catalogue } from "./catalogue";
import { FACING, fronted, lotCorner } from "./lots";
import { PALETTES } from "./village";
import lieOf from "./lie";
import * as RoadRules from "../core/roadrules";

//how each character lays its roads: the cost of a turn, of a step of
//height along the way, the length of a block (0: any), how far a new
//road may bend off straight (of its length)
var CHARACTERS = {
  plain: { turn: 6, grade: 1.5, block: 6, lateral: 0 },
  hillside: { turn: 1.2, grade: 5, block: 0, lateral: 0.7 },
  hilltop: { turn: 1.2, grade: 5, block: 0, lateral: 0.7 },
  valley: { turn: 2.5, grade: 3, block: 0, lateral: 0.4 },
};

//the corners of a tile's side: -x, -y, +x, +y (A x,y; B x+1,y; C x,y+1;
//D x+1,y+1), as core/roadrules reads an edge
var EDGE = [
  [0, 2],
  [0, 1],
  [1, 3],
  [2, 3],
];

//the most a grid point is cut or filled, steps
var MOST_MOVE = 2;

//the steepest tile a road or a building goes on (highest corner less
//lowest); steeper is cliff
var STEEPEST = 4;

//the middle, the ring round it, then the village (tiles)
var CENTRE = 6;
var EDGE_RING = 11;

var CIVIC = {
  church: [[1, 2]],
  townhall: [
    [2, 1],
    [1, 2],
  ],
  market: [
    [1, 2],
    [2, 1],
  ],
  shop: [[1, 1]],
};

var FARM = [
  [2, 2],
  [3, 2],
  [2, 3],
];

var HOMES = { village: true, house: true, villa: true };

//a size's growth: people wanted, lots kept open before a road is laid,
//the main street's length (of the reach), farms at most
var HOW = {
  tiny: { people: [30, 70], open: 4, main: 0.9, farms: 1 },
  town: { people: [450, 850], open: 8, main: 0.75, farms: 3 },
};

export default function growTown(plan, random, sizeName) {
  var how = HOW[sizeName] || HOW.town,
    lie = lieOf(plan),
    char = CHARACTERS[lie.character],
    w = plan.w,
    h = plan.h,
    W = w + 1,
    pts = lie.points,
    locked = new Uint8Array(W * (h + 1)),
    nearRoad = new Uint8Array(w * h),
    R = lie.R,
    roads = random.fork(1),
    lots = random.fork(2),
    kinds = random.fork(3),
    slots = Frontier(w * h * 4, lots.next, 0.6),
    router = Router(8192),
    path = [],
    steps = [],
    earth = 0,
    mainAsphalt = sizeName === "town" ? roads.chance(0.6) : roads.chance(0.3),
    tally = { jobs: 0, needBeds: 0, villageBeds: 0 },
    farms = 0,
    built = { townHall: null, church: null },
    cx = plan.cx,
    cy = plan.cy,
    cornersOut = [0, 0, 0, 0];

  plan.lie = lie;
  plan.steps = steps;
  plan.lobes = null;

  function P(x, y) {
    return y * W + x;
  }

  function corners(x, y, out) {
    out[0] = pts[P(x, y)];
    out[1] = pts[P(x + 1, y)];
    out[2] = pts[P(x, y + 1)];
    out[3] = pts[P(x + 1, y + 1)];

    return out;
  }

  function spreadOf(x, y) {
    var g = corners(x, y, cornersOut);

    return Math.max(g[0], g[1], g[2], g[3]) - Math.min(g[0], g[1], g[2], g[3]);
  }

  function midOf(x, y) {
    var g = corners(x, y, cornersOut);

    return (g[0] + g[1] + g[2] + g[3]) / 4;
  }

  function lowOf(x, y) {
    var g = corners(x, y, cornersOut);

    return Math.min(g[0], g[1], g[2], g[3]);
  }

  function far(x, y) {
    var dx = x + 0.5 - cx,
      dy = y + 0.5 - cy;

    return Math.sqrt(dx * dx + dy * dy);
  }

  function isLocked(wx, wy) {
    var x = wx - plan.ox,
      y = wy - plan.oy;

    return x >= 0 && y >= 0 && x <= w && y <= h && locked[P(x, y)] === 1;
  }

  //earthworks: [[point, height]] - false if they cannot be done
  function dig(moves) {
    if (moves.length === 0) return true;

    var done = plan.ground.shape(
      moves.map(function (m) {
        var x = m[0] % W;

        return [plan.wx(x), plan.wy((m[0] - x) / W), m[1]];
      }),
      isLocked,
    );

    if (done === null) return false;

    done.forEach(function (p) {
      var x = p[0] - plan.ox,
        y = p[1] - plan.oy;

      if (x >= 0 && y >= 0 && x <= w && y <= h) {
        earth += Math.abs(pts[P(x, y)] - p[2]);
        pts[P(x, y)] = p[2];
      }
    });

    return true;
  }

  function lockTile(x, y, ex, ey) {
    for (var j = 0; j <= ey; j++)
      for (var i = 0; i <= ex; i++) locked[P(x + i, y + j)] = 1;
  }

  //tiles to the nearest road, 4 at most (0 on one)
  function measureRoads() {
    nearRoad.fill(4);

    var queue = [];

    for (var k in plan.roads) {
      nearRoad[+k] = 0;
      queue.push(+k);
    }

    for (var head = 0; head < queue.length; head++) {
      var t = queue[head],
        x = t % w,
        y = (t - x) / w,
        d = nearRoad[t] + 1;

      if (d >= 4) continue;

      for (var s = 0; s < 4; s++) {
        var nx = x + SIDES[s][0],
          ny = y + SIDES[s][1];

        if (!plan.inside(nx, ny)) continue;

        var n = ny * w + nx;

        if (nearRoad[n] > d) {
          nearRoad[n] = d;
          queue.push(n);
        }
      }
    }
  }

  function roadable(x, y) {
    return (
      x >= 1 &&
      y >= 1 &&
      x < w - 1 &&
      y < h - 1 &&
      plan.at(x, y) === FREE &&
      lowOf(x, y) >= 1 &&
      spreadOf(x, y) <= STEEPEST
    );
  }

  // ---- lots

  //how good a lot by the road at tile x, y is: near the middle, by other
  //buildings, on ground that needs little moving, and what the
  //character likes - the top, the valley floor, a bench, the water
  function lotScore(x, y) {
    var t = y * w + x,
      d = far(x, y) / R,
      s = -3 * d * (lie.cold ? 1.6 : 1),
      near = 0;

    for (var j = -2; j <= 2; j++)
      for (var i = -2; i <= 2; i++)
        if (plan.at(x + i, y + j) === LOT && plan.inside(x + i, y + j)) near++;

    s += 0.4 * Math.min(5, near);
    s -= 0.7 * Math.max(0, spreadOf(x, y) - 1);

    var range = Math.max(2, lie.range);

    if (lie.character === "hilltop") s += (2.5 * lie.position[t]) / range;
    else if (lie.character === "valley") s -= (1.5 * lie.position[t]) / range;
    else if (lie.character === "hillside") s += 0.6 * lie.benches[t];

    if (lie.waterside && lie.toWater[t] <= 3) s += 0.8;
    if (d > 1.2) s -= 4 * (d - 1.2);

    return s;
  }

  function offerLots(x, y) {
    for (var k = 0; k < 4; k++) {
      var lx = x + SIDES[k][0],
        ly = y + SIDES[k][1];

      if (!plan.inside(lx, ly) || plan.at(lx, ly) !== FREE) continue;
      if (lowOf(lx, ly) < 1 || spreadOf(lx, ly) > STEEPEST) continue;

      //the road is on the lot's other side
      slots.offer((ly * w + lx) * 4 + ((k + 2) % 4), lotScore(lx, ly));
    }
  }

  function dropLots(x, y) {
    for (var s = 0; s < 4; s++) slots.drop((y * w + x) * 4 + s);
  }

  //the lots near x, y scored again: the buildings round them changed
  function rescore(x0, y0, x1, y1) {
    for (var y = Math.max(0, y0 - 2); y <= Math.min(h - 1, y1 + 2); y++)
      for (var x = Math.max(0, x0 - 2); x <= Math.min(w - 1, x1 + 2); x++)
        for (var s = 0; s < 4; s++) {
          var id = (y * w + x) * 4 + s;

          if (slots.has(id)) slots.offer(id, lotScore(x, y));
        }
  }

  //the ground a building of ex by ey at x, y stands on, flat at its top,
  //each corner under it within a step: the earthworks it needs, or null
  function platform(x, y, ex, ey) {
    var lo = Infinity,
      hi = -Infinity,
      i,
      j,
      g;

    for (j = 0; j <= ey; j++)
      for (i = 0; i <= ex; i++) {
        g = pts[P(x + i, y + j)];
        lo = Math.min(lo, g);
        hi = Math.max(hi, g);
      }

    if (lo < 1 || hi - lo > 2 * MOST_MOVE) return null;

    var best = null,
      bestCost = Infinity;

    for (var top = hi; top >= lo; top--) {
      var cost = 0,
        moves = [];

      for (j = 0; j <= ey && cost < Infinity; j++)
        for (i = 0; i <= ex; i++) {
          var p = P(x + i, y + j),
            to = Math.min(top, Math.max(top - 1, pts[p]));

          if (to === pts[p]) continue;
          if (locked[p] === 1 || Math.abs(to - pts[p]) > MOST_MOVE) {
            cost = Infinity;
            break;
          }

          cost += Math.abs(to - pts[p]);
          moves.push([p, to]);
        }

      if (cost < bestCost) {
        best = moves;
        bestCost = cost;
      }
    }

    return best;
  }

  function shapesOf(kind) {
    var byFootprint = catalogue()[kind] || {};

    return kinds.shuffle(
      Object.keys(byFootprint).map(function (k) {
        return k.split("x").map(Number);
      }),
    );
  }

  //a building of kind (or code) on the lot: the first of shapes that fits
  function placeAt(id, kind, shapes, zone) {
    var cell = id >> 2,
      s = id & 3,
      x = cell % w,
      y = (cell - x) / w,
      alongX = s === 1 || s === 3;

    for (var k = 0; k < shapes.length; k++) {
      var fw = shapes[k][0],
        d = shapes[k][1],
        codes = typeof kind === "number" ? [kind] : codesOf(kind, fw, d);

      if (codes.length === 0) continue;

      for (var off = 0; off < fw; off++) {
        var along = (alongX ? x : y) - off,
          corner = lotCorner(s, alongX ? y : x, along, d),
          ex = s === 0 || s === 2 ? d : fw,
          ey = s === 0 || s === 2 ? fw : d,
          code = codes[kinds.int(0, codes.length - 1)],
          need = info(code).road;

        if (!free(corner[0], corner[1], ex, ey)) continue;
        if (
          need !== null &&
          !fronted(plan, corner[0], corner[1], ex, ey, s, need)
        )
          continue;

        var moves = platform(corner[0], corner[1], ex, ey);

        if (moves === null || !dig(moves)) continue;

        lockTile(corner[0], corner[1], ex, ey);

        for (var j = 0; j < ey; j++)
          for (var i = 0; i < ex; i++) dropLots(corner[0] + i, corner[1] + j);

        var b = plan.build(code, corner[0], corner[1], ex, ey, FACING[s], {
          zone: zone,
        });

        count(b);
        rescore(b.x, b.y, b.x + ex - 1, b.y + ey - 1);
        steps.push({ building: b.id });

        return b;
      }
    }

    return null;
  }

  function free(x, y, ex, ey) {
    for (var j = 0; j < ey; j++)
      for (var i = 0; i < ex; i++)
        if (!plan.inside(x + i, y + j) || plan.at(x + i, y + j) !== FREE)
          return false;

    return true;
  }

  function count(b) {
    var i = info(b.code);

    tally.jobs += i.jobs;
    if (i.needsJobs) tally.needBeds += i.beds;
    else tally.villageBeds += i.beds;
  }

  function people() {
    return tally.villageBeds + Math.min(tally.needBeds, tally.jobs);
  }

  //more jobs than the people to take them (balance.js keeps the same rule)
  function short() {
    return tally.jobs > tally.needBeds + 0.8 * tally.villageBeds;
  }

  // ---- roads

  var SINK = w * h * 4,
    search = { target: -1 };

  var graph = {
    limit: 3000,
    next: function (node, out) {
      if (node === SINK) return out;

      var t = node >> 2,
        d = node & 3,
        x = t % w,
        y = (t - x) / w;

      if (t === search.target) {
        out.push(SINK);
        return out;
      }

      var m = midOf(x, y);

      for (var nd = 0; nd < 4; nd++) {
        if (nd === (d + 2) % 4) continue;

        var nx = x + SIDES[nd][0],
          ny = y + SIDES[nd][1];

        if (!roadable(nx, ny) || nearRoad[ny * w + nx] <= 1) continue;

        //a ramp only where the road runs straight
        if (Math.abs(midOf(nx, ny) - m) > (nd === d ? 1.25 : 0.75)) continue;

        out.push((ny * w + nx) * 4 + nd);
      }

      return out;
    },
    cost: function (a, b) {
      if (b === SINK) return 0.001;

      var ta = a >> 2,
        tb = b >> 2,
        xa = ta % w,
        xb = tb % w,
        yb = (tb - xb) / w,
        near = nearRoad[tb],
        c =
          1 +
          ((a & 3) !== (b & 3) ? char.turn : 0) +
          char.grade * Math.abs(midOf(xb, yb) - midOf(xa, (ta - xa) / w)) +
          1.5 * Math.max(0, spreadOf(xb, yb) - 1) +
          (near === 2 ? 2.5 : near === 3 ? 0.6 : 0),
        d = far(xb, yb) / R;

      return c + (d > 1.1 ? 4 * (d - 1.1) : 0);
    },
    h: function (node) {
      if (node === SINK) return 0;

      var t = node >> 2,
        x = t % w,
        y = (t - x) / w,
        tx = search.target % w,
        ty = (search.target - tx) / w;

      return Math.abs(x - tx) + Math.abs(y - ty);
    },
  };

  //the level a road's side is at, or NaN if it slopes
  function edgeLevel(surface, side) {
    var a = surface[EDGE[side][0]],
      b = surface[EDGE[side][1]];

    return a === b ? a : NaN;
  }

  /**
   * A road from road tile from (null for the first), its tiles going
   * dirs: each flat, or a ramp a step up or down where it runs straight,
   * the ground cut and filled under it - or null where it cannot be.
   */
  function roadAlong(from, tiles, dirs) {
    var level = from
        ? edgeLevel(from.surface, dirs[0])
        : Math.ceil(
            midOf(tiles[0] % w, (tiles[0] - (tiles[0] % w)) / w) - 0.01,
          ),
      surfaces = [],
      bounds = Object.create(null),
      n = tiles.length,
      i,
      k;

    if (level !== level) return null;

    for (i = 0; i < n; i++) {
      var t = tiles[i],
        x = t % w,
        y = (t - x) / w,
        din = dirs[i],
        dout = i + 1 < n ? dirs[i + 1] : din,
        to = level;

      if (din === dout && (from || i > 0)) {
        var fa = pts[P(x + (EDGE[din][0] & 1), y + (EDGE[din][0] >> 1))],
          fb = pts[P(x + (EDGE[din][1] & 1), y + (EDGE[din][1] >> 1))],
          want = Math.ceil((fa + fb) / 2 - 0.01);

        to = level + Math.max(-1, Math.min(1, want - level));
      }

      var surface = [to, to, to, to],
        back = EDGE[(din + 2) % 4];

      surface[back[0]] = level;
      surface[back[1]] = level;
      surfaces.push(surface);
      level = to;

      for (k = 0; k < 4; k++) {
        var p = P(x + (k & 1), y + (k >> 1)),
          b = bounds[p] || (bounds[p] = [-Infinity, Infinity]);

        b[0] = Math.max(b[0], surface[k] - 1);
        b[1] = Math.min(b[1], surface[k]);
      }
    }

    //a road meets the one it comes off and the next of its own
    if (from && !RoadRules.meets(from.surface, dirs[0], surfaces[0]))
      return null;
    for (i = 1; i < n; i++)
      if (!RoadRules.meets(surfaces[i - 1], dirs[i], surfaces[i])) return null;

    var moves = [],
      cost = 0;

    for (var key in bounds) {
      var pk = +key,
        g = pts[pk],
        lo = bounds[key][0],
        hi = bounds[key][1],
        goes = Math.min(hi, Math.max(lo, g));

      if (lo > hi || goes < 1) return null;
      if (goes === g) continue;
      if (locked[pk] === 1 || Math.abs(goes - g) > MOST_MOVE) return null;

      cost += Math.abs(goes - g);
      moves.push([pk, goes]);
    }

    return {
      tiles: tiles,
      dirs: dirs,
      surfaces: surfaces,
      moves: moves,
      earth: cost,
    };
  }

  function materialOf(x, y, main) {
    if (far(x, y) <= (sizeName === "tiny" ? 2.5 : CENTRE))
      return mainAsphalt ? "asphalt" : "cobble";
    if (main && mainAsphalt) return "asphalt";

    return "gravel";
  }

  function lay(road, main) {
    if (!dig(road.moves)) return false;

    road.tiles.forEach(function (t, i) {
      var x = t % w,
        y = (t - x) / w;

      plan.setRoad(
        x,
        y,
        materialOf(x, y, main),
        main ? 0 : far(x, y) <= CENTRE ? 1 : 2,
      );
      plan.roads[t].surface = road.surfaces[i];
      lockTile(x, y, 1, 1);
      dropLots(x, y);
    });

    measureRoads();

    road.tiles.forEach(function (t) {
      var x = t % w;

      offerLots(x, (t - x) / w);
    });

    steps.push({ road: road.tiles.slice() });

    return true;
  }

  //a way from road tile from, setting off along dir, to tile target
  function route(from, dir, target) {
    var fx = from % w,
      fy = (from - fx) / w,
      x1 = fx + SIDES[dir][0],
      y1 = fy + SIDES[dir][1];

    if (!roadable(x1, y1) || target === from) return null;

    //the first tile touches no road but the one it comes off
    for (var s = 0; s < 4; s++) {
      var nx = x1 + SIDES[s][0],
        ny = y1 + SIDES[s][1];

      if ((nx !== fx || ny !== fy) && plan.isRoad(nx, ny)) return null;
    }

    search.target = target;
    router.find((y1 * w + x1) * 4 + dir, SINK, graph, path);

    if (path.length < 2) return null;

    var tiles = [],
      dirs = [],
      seen = Object.create(null);

    for (var i = 0; i < path.length - 1; i++) {
      tiles.push(path[i] >> 2);
      dirs.push(path[i] & 3);
      seen[path[i] >> 2] = i;
    }

    //never alongside itself
    for (i = 0; i < tiles.length; i++) {
      var tx = tiles[i] % w,
        ty = (tiles[i] - tx) / w;

      for (s = 0; s < 4; s++) {
        var j = seen[(ty + SIDES[s][1]) * w + tx + SIDES[s][0]];

        if (j !== undefined && Math.abs(j - i) > 1) return null;
      }
    }

    return roadAlong(plan.roads[from], tiles, dirs);
  }

  //what a road would bring: the lots along it, as good as they are
  function worth(road) {
    var sum = 0;

    road.tiles.forEach(function (t) {
      var x = t % w,
        y = (t - x) / w;

      for (var s = 0; s < 4; s++) {
        var lx = x + SIDES[s][0],
          ly = y + SIDES[s][1];

        if (!plan.inside(lx, ly) || plan.at(lx, ly) !== FREE) continue;
        if (lowOf(lx, ly) < 1 || spreadOf(lx, ly) > STEEPEST) continue;
        if (road.tiles.indexOf(ly * w + lx) >= 0) continue;

        sum += Math.max(0.2, 1 + lotScore(lx, ly) / 3);
      }
    });

    return sum - 0.35 * road.earth - 0.08 * road.tiles.length;
  }

  //the roads a road can set off from, and which way
  function starts() {
    var out = [];

    Object.keys(plan.roads).forEach(function (k) {
      var r = plan.roads[k],
        sides = plan.roadSides(r.x, r.y);

      if (sides.length >= 3) return;

      for (var s = 0; s < 4; s++) {
        if (sides.indexOf(s) >= 0) continue;
        if (edgeLevel(r.surface, s) !== edgeLevel(r.surface, s)) continue;

        var on = sides.length === 1 && sides[0] === (s + 2) % 4;

        //a block's length between side streets on the plain
        if (!on && char.block > 0 && !spaced(r.x, r.y, s)) continue;

        out.push({ from: +k, dir: s, on: on });
      }
    });

    return out;
  }

  //no other street sets off the same side within a block's length
  function spaced(x, y, s) {
    var along = s === 0 || s === 2 ? [0, 1] : [1, 0],
      gap = char.block - 1;

    for (var k = -gap; k <= gap; k++) {
      var ax = x + along[0] * k,
        ay = y + along[1] * k;

      if (k !== 0 && plan.isRoad(ax + SIDES[s][0], ay + SIDES[s][1]))
        return false;
    }

    return true;
  }

  function growRoad() {
    var all = roads.shuffle(starts()),
      tries = Math.min(all.length, 14),
      best = [];

    for (var i = 0; i < tries; i++) {
      var st = all[i],
        fx = st.from % w,
        fy = (st.from - fx) / w,
        length =
          char.block > 0 ? char.block * roads.int(1, 2) : roads.int(5, 11),
        bend = Math.round(roads.range(-1, 1) * length * char.lateral),
        dx = SIDES[st.dir][0],
        dy = SIDES[st.dir][1],
        tx = Math.max(2, Math.min(w - 3, fx + dx * length - dy * bend)),
        ty = Math.max(2, Math.min(h - 3, fy + dy * length + dx * bend)),
        road = route(st.from, st.dir, ty * w + tx);

      if (road === null) continue;

      road.score = worth(road) + (st.on ? 0.8 : 0) + roads.range(0, 1.5);
      best.push(road);
    }

    best.sort(function (a, b) {
      return b.score - a.score;
    });

    for (i = 0; i < best.length; i++)
      if (best[i].score > 0 && lay(best[i], false)) return true;

    return false;
  }

  // ---- the town, a step at a time

  //the main street: from the dry tile nearest the middle, both ways along
  //the axis the ground changes least on
  function mainStreet() {
    var first = null;

    for (var r = 0; r <= 10 && first === null; r++)
      for (var y = cy - r; y <= cy + r && first === null; y++)
        for (var x = cx - r; x <= cx + r; x++)
          if (
            Math.max(Math.abs(x - cx), Math.abs(y - cy)) === r &&
            roadable(x, y)
          ) {
            var start = roadAlong(
              null,
              [y * w + x],
              [lie.axis === "x" ? 2 : 3],
            );

            if (start !== null && lay(start, true)) {
              first = y * w + x;
              break;
            }
          }

    if (first === null) return false;

    cx = (first % w) + 0.5;
    cy = (first - (first % w)) / w + 0.5;

    var fx = first % w,
      fy = (first - fx) / w,
      length = Math.round(R * how.main),
      dirs = lie.axis === "x" ? [2, 0] : [3, 1];

    dirs.forEach(function (dir) {
      var tx = Math.max(2, Math.min(w - 3, fx + SIDES[dir][0] * length)),
        ty = Math.max(2, Math.min(h - 3, fy + SIDES[dir][1] * length)),
        road = route(first, dir, ty * w + tx);

      if (road !== null) lay(road, true);
    });

    return true;
  }

  function zoneOf(x, y) {
    var d = far(x, y);

    return d <= CENTRE ? "centre" : d <= EDGE_RING ? "edge" : "village";
  }

  //what goes up next on lot id: the civic buildings first, then the
  //zone's kinds - homes when there are more jobs than people
  var civic = ["church"];

  if (kinds.chance(sizeName === "tiny" ? 0.25 : 0.6)) civic.push("townhall");
  if (sizeName === "tiny" && kinds.chance(0.4)) civic[0] = "townhall";
  civic.push(kinds.chance(0.5) ? "market" : "shop");
  if (sizeName === "town" || kinds.chance(0.3)) civic.push("shop");

  function buildOn(id) {
    var cell = id >> 2,
      x = cell % w,
      y = (cell - x) / w,
      zone = zoneOf(x, y),
      b;

    if (civic.length > 0 && zone !== "village") {
      var kind = civic[0];

      b = placeAt(
        id,
        kind,
        CIVIC[kind],
        kind === "church" || kind === "townhall" ? "civic" : "centre",
      );

      if (b !== null) {
        civic.shift();
        if (kind === "church") built.church = b;
        if (kind === "townhall") built.townHall = b;

        return b;
      }
    }

    if (
      !lie.cold &&
      farms < how.farms &&
      far(x, y) > R * 0.8 &&
      kinds.chance(0.35)
    ) {
      b = placeAt(id, "village", kinds.shuffle(FARM.slice()), "farm");

      if (b !== null) {
        farms++;
        return b;
      }
    }

    var palette =
        sizeName === "tiny"
          ? { village: 4, house: 1, shop: 0.4 }
          : PALETTES[zone],
      wants = {};

    for (var k in palette) if (!short() || HOMES[k]) wants[k] = palette[k];

    if (Object.keys(wants).length === 0) wants.village = 1;

    var pick = kinds.weighted(wants);

    return placeAt(
      id,
      pick,
      shapesOf(pick),
      zone === "centre" ? "centre" : "village",
    );
  }

  var target = kinds.int(how.people[0], how.people[1]),
    sinceRoad = 0,
    failed = 0;

  if (mainStreet())
    for (var guard = 0; guard < 600; guard++) {
      if (people() >= target && !short()) break;

      if (slots.size < how.open || (sinceRoad > 6 && roads.chance(0.25))) {
        sinceRoad = 0;

        if (growRoad()) {
          failed = 0;
          continue;
        }

        if (slots.size === 0 && ++failed > 3) break;
      }

      var id = slots.take();

      if (id < 0) continue;

      var cell = id >> 2;

      if (plan.what[cell] !== FREE) continue;
      if (buildOn(id) !== null) sinceRoad++;
    }

  plan.village = {
    layout:
      lie.character +
      (lie.cold ? ", north" : "") +
      (lie.waterside ? ", by the water" : ""),
    green: null,
  };
  plan.graded = { unmet: unmet(plan), levelled: Math.round(earth) };

  return {
    townHall: built.townHall,
    church: built.church,
    at: [Math.floor(cx), Math.floor(cy)],
  };
}

//road tiles side by side that do not meet (grade.js's check)
function unmet(plan) {
  var out = [];

  Object.keys(plan.roads).forEach(function (k) {
    var r = plan.roads[k];

    for (var s = 2; s < 4; s++) {
      var o = plan.road(r.x + SIDES[s][0], r.y + SIDES[s][1]);

      if (o !== null && !RoadRules.meets(r.surface, s, o.surface))
        out.push([r.x, r.y, o.x, o.y]);
    }
  });

  return out;
}
