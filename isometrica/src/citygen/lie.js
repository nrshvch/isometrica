/**
 * The lie of the land round a growing town (grow.js): the planning grid's
 * heights and relief (shared/relief), water near, the cold - and the
 * town's character picked from them. See isometrica/.claude/skills/citygen/growth.md.
 */
import { Relief } from "shared/relief";
import Climate from "../core/climate";
import { WATER, SIDES } from "./plan";

//how far round the middle the character is read, of the town's reach
var READ = 1;

//water this near a tile, tiles, counts as by the water
var WATER_FAR = 30;

var COLD = { arctic: true, polar: true };

export default function lieOf(plan) {
  var w = plan.w,
    h = plan.h,
    W = w + 1,
    points = new Float32Array(W * (h + 1)),
    relief = Relief(w, h),
    R = Math.max(plan.rx, plan.ry),
    x,
    y,
    t;

  for (y = 0; y <= h; y++)
    for (x = 0; x <= w; x++)
      points[y * W + x] = plan.ground.height(plan.wx(x), plan.wy(y));

  relief.measure(points);

  var position = relief.position(
      Math.max(4, Math.round(R * 0.8)),
      new Float32Array(w * h),
    ),
    benches = relief.benches(1, 2, 2, 0.25, new Uint8Array(w * h)),
    toWater = waterDistance(plan);

  //the middle, read
  var mids = [],
    spread = 0,
    gx = 0,
    gy = 0,
    wet = 0,
    n = 0,
    top = 0,
    tops = 0;

  for (y = 0; y < h; y++)
    for (x = 0; x < w; x++) {
      var dx = x + 0.5 - plan.cx,
        dy = y + 0.5 - plan.cy,
        d = Math.sqrt(dx * dx + dy * dy) / (R * READ);

      if (d > 1) continue;

      t = y * w + x;
      n++;

      if (plan.at(x, y) === WATER) {
        wet++;
        continue;
      }

      mids.push(relief.mid[t]);
      spread += relief.spread[t];
      gx += Math.abs(relief.gx[t]);
      gy += Math.abs(relief.gy[t]);

      if (d < 0.25) {
        top += position[t];
        tops++;
      }
    }

  mids.sort(function (a, b) {
    return a - b;
  });

  var dry = Math.max(1, mids.length),
    range =
      mids.length > 0
        ? mids[Math.floor(mids.length * 0.9)] -
          mids[Math.floor(mids.length * 0.1)]
        : 0,
    lie = {
      points: points,
      relief: relief,
      position: position,
      benches: benches,
      toWater: toWater,
      R: R,
      range: range,
      steep: spread / dry,
      top: tops > 0 ? top / tops : 0,
      water: n > 0 ? wet / n : 0,
      //the way the ground changes least: x or y
      axis: gx <= gy ? "x" : "y",
      cold: !!COLD[Climate.zoneAt(plan.wx(plan.cx), plan.wy(plan.cy)).id],
      character: "plain",
    };

  if (range <= 4 && lie.steep < 0.8) lie.character = "plain";
  else if (lie.top > 0.2 * range) lie.character = "hilltop";
  else if (lie.top < -0.2 * range) lie.character = "valley";
  else lie.character = "hillside";

  lie.waterside = lie.water > 0.04 && lie.water < 0.6;

  return lie;
}

//tiles from each tile to the nearest water, WATER_FAR at most
function waterDistance(plan) {
  var w = plan.w,
    h = plan.h,
    out = new Int16Array(w * h).fill(WATER_FAR),
    queue = new Int32Array(w * h),
    head = 0,
    tail = 0;

  for (var t = 0; t < w * h; t++)
    if (plan.what[t] === WATER) {
      out[t] = 0;
      queue[tail++] = t;
    }

  while (head < tail) {
    var at = queue[head++],
      x = at % w,
      y = (at - x) / w,
      d = out[at] + 1;

    if (d >= WATER_FAR) continue;

    for (var s = 0; s < 4; s++) {
      var nx = x + SIDES[s][0],
        ny = y + SIDES[s][1],
        n = ny * w + nx;

      if (nx < 0 || ny < 0 || nx >= w || ny >= h || out[n] <= d) continue;

      out[n] = d;
      queue[tail++] = n;
    }
  }

  return out;
}
