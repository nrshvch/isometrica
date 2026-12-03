/**
 * Round 10 - the cars' own engines, rendered for the owner (OPTIONS.md):
 *
 *   out/<option>-drive.wav - the three engines one after another, zoomed
 *     all the way in: each idling, pulling away up through its gears,
 *     cruising, braking, idling again, going across the screen as it does.
 *   out/<option>-street.wav - a street as the game would play it: traffic
 *     both ways, a queue at a red light, a bus at its stop - the camera
 *     held in the sky 10 s, zoomed in over 25 s, held close 15 s. The cars
 *     through the distance model and faded out zooming out; the town's hum
 *     under them as the game now turns it (quieter zoomed in, no horns).
 *
 * Usage: node sound-design/rounds/10-engines/render.mjs [option...]
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import * as D from "../../../src/shared/gen/dsp.js";
import { SKYLINE } from "../../../src/shared/gen/skyline.js";
import { gainAt, cutoffAt } from "../../../src/client/audio/distance.js";
import { measure, wav } from "../../tools/audition.mjs";
import { ENGINES, OPTIONS, Gearbox } from "./engines.mjs";

var HERE = path.dirname(fileURLToPath(import.meta.url)),
  OUT = path.join(HERE, "out"),
  RATE = 44100,
  STEP = 64,
  DT = STEP / RATE;

//how loud each engine is cruising across the middle of the screen, zoomed
//all the way in (rms, dry); and how hard it pulls makes it louder
var LEVEL = { petrol: 0.07, van: 0.09, big: 0.14 },
  pulls = (load) => 0.45 + 0.55 * load;

//the game's: the buses' gains (soundman LOUD), the hum zoomed all the way
//in next to from the sky (HUM_IN), how fast the cars go across the screen
//zoomed in (screen halves a second, at cruise: 1.4 tiles/s, ~7 tiles to
//the edge), each kind's speed (shared/gen/vehicles)
var LOUD = { places: 0.6, events: 0.75 },
  HUM_IN = 0.35,
  ACROSS = 0.2,
  SPEED = { petrol: 1, van: 0.9, big: 0.72 },
  //how high over the middle the camera hears from, screen halves, and how
  //many metres a screen half is - for the pitch going by
  HIGH = 0.4,
  METRES = 77;

//the cars zooming out: gone by d 0.85 (the owner: heard zoomed in, almost
//none zoomed out)
export function carsAt(d) {
  var k = Math.min(1, d / 0.85);

  return 1 - k * k * (3 - 2 * k);
}

var humAt = (d) => HUM_IN + (1 - HUM_IN) * Math.pow(d, 0.8);

//where on screen: how loud, as the horns are (soundman honk), and to which side
function placed(x, y) {
  var off = Math.min(1, Math.hypot(x, y)),
    edge = Math.min(1, Math.max(0, (Math.abs(x) - 1) / 0.25));

  return {
    gain: (1 - 0.45 * off) * (1 - edge * edge * (3 - 2 * edge)),
    ears: D.ears(Math.max(-1, Math.min(1, x * 0.8))),
  };
}

//each engine's gain, for it to be LEVEL cruising, by option
function levels(option) {
  var out = {};

  for (var k in ENGINES) {
    var e = ENGINES[k],
      run = OPTIONS[option].make(D.seeded(D.seedOf("level " + k)), RATE, e),
      sum = 0,
      n = RATE * 2;

    for (var i = 0; i < n; i++) {
      var s = run(e.cruise, 0.35) * pulls(0.35);

      sum += s * s;
    }

    out[k] = LEVEL[k] / Math.sqrt(sum / n);
  }

  return out;
}

/**
 * A vehicle: its engine, gearbox and where it is; stepped a block at a
 * time, playing its engine into `ch` from sample `at`.
 */
function Vehicle(option, kind, seed, x, y, dir, gain) {
  this.kind = kind;
  this.e = ENGINES[kind];
  this.run = OPTIONS[option].make(D.seeded(D.seedOf(seed)), RATE, this.e);
  this.box = new Gearbox(this.e);
  this.x = x;
  this.y = y;
  this.dir = dir;
  this.u = 0;
  this.gain = gain;
  this.heard = 0;
  this.r = null;
}

Vehicle.prototype.play = function (ch, at, u, audible) {
  this.u = u;
  this.box.step(u, DT);
  this.x += this.dir * u * ACROSS * SPEED[this.kind] * DT;

  var p = placed(this.x, this.y),
    r = Math.hypot(this.x, this.y, HIGH) * METRES,
    away = this.r === null ? 0 : (r - this.r) / DT,
    pitch = 343 / (343 + away),
    want = audible ? p.gain : 0,
    rpm = this.box.rpm * pitch,
    load = this.box.load;

  this.r = r;

  if (Math.abs(this.x) > 1.35 && this.heard < 1e-4) return;

  for (var i = 0; i < STEP && at + i < ch[0].length; i++) {
    this.heard += (want - this.heard) * 0.0002;

    var s = this.run(rpm, load) * pulls(load) * this.gain * this.heard;

    ch[0][at + i] += s * p.ears[0];
    ch[1][at + i] += s * p.ears[1];
  }
};

/* ------------------------------------------------------------------------
 * The drive
 * --------------------------------------------------------------------- */

function drive(option, gains) {
  var parts = [];

  for (var kind of ["petrol", "van", "big"]) {
    var e = ENGINES[kind],
      v = new Vehicle(
        option,
        kind,
        option + " drive " + kind,
        -0.55,
        0.2,
        1,
        gains[kind],
      ),
      secs = 2.5 + 1 / e.accel + 2.5 + 1 / 0.6 + 2,
      n = Math.round(secs * RATE),
      ch = [new Float32Array(n), new Float32Array(n)],
      u = 0;

    for (var at = 0; at < n; at += STEP) {
      var t = at / RATE;

      if (t > 2.5 && t < 2.5 + 1 / e.accel + 2.5)
        u = Math.min(1, u + e.accel * DT);
      else if (t >= 2.5 + 1 / e.accel + 2.5) u = Math.max(0, u - 0.6 * DT);

      v.play(ch, at, u, true);
    }

    parts.push(ch);
  }

  return join(parts, 0.7);
}

function join(parts, gap) {
  var g = Math.round(gap * RATE),
    n = parts.reduce((a, p) => a + p[0].length + g, 0),
    ch = [new Float32Array(n), new Float32Array(n)],
    at = 0;

  for (var p of parts) {
    ch[0].set(p[0], at);
    ch[1].set(p[1], at);
    at += p[0].length + g;
  }

  return ch;
}

/* ------------------------------------------------------------------------
 * The street
 * --------------------------------------------------------------------- */

var STREET = 50,
  //held in the sky, zoomed in over, held close
  FAR_FOR = 10,
  SWEEP = 25,
  MOST_HEARD = 8,
  //the light on the near lane, and when it is red; the bus stop on the far
  LINE = 0.2,
  RED = [
    [8, 17],
    [30, 38],
  ],
  STOP = -0.15;

function zoomAt(t) {
  var s = Math.min(1, Math.max(0, (t - FAR_FOR) / SWEEP));

  return 1 - s * s * (3 - 2 * s);
}

function street(option, gains) {
  var rnd = D.seeded(D.seedOf("round 08 street")),
    n = STREET * RATE,
    ch = [new Float32Array(n), new Float32Array(n)],
    lanes = [
      { y: 0.12, dir: 1, from: -1.3 },
      { y: 0.3, dir: -1, from: 1.3 },
    ],
    plan = [],
    cars = [],
    id = 0;

  //what comes along, each lane: a light car mostly, a van, now and then a
  //lorry; and a bus on the far lane, to its stop
  lanes.forEach(function (lane, l) {
    for (var t = l * 1.7 + 0.3; t < STREET - 6; t += D.between(rnd, 2.6, 5.5)) {
      var r = rnd();

      plan.push({
        t,
        lane,
        kind: r < 0.6 ? "petrol" : r < 0.85 ? "van" : "big",
      });
    }
  });
  plan.push({ t: 17.5, lane: lanes[1], kind: "big", bus: true });
  plan.sort((a, b) => a.t - b.t);

  for (var at = 0; at < n; at += STEP) {
    var t = at / RATE;

    while (plan.length && plan[0].t <= t) {
      var p = plan.shift(),
        v = new Vehicle(
          option,
          p.kind,
          option + " street " + id++,
          p.lane.from,
          p.lane.y,
          p.lane.dir,
          gains[p.kind],
        );

      v.u = 0.9 + 0.1 * rnd();
      v.box.u = v.u;
      v.box.gear = v.e.gears;
      v.box.rpm = v.e.cruise * v.u;
      v.box.load = 0.35;
      v.lane = p.lane;
      v.bus = !!p.bus;
      v.waited = 0;
      v.heard = placed(v.x, v.y).gain;
      cars.push(v);
    }

    var red = RED.some(([a, b]) => t >= a && t < b),
      loudest = cars
        .map((c) => ({ c, g: placed(c.x, c.y).gain * c.gain }))
        .sort((a, b) => b.g - a.g)
        .slice(0, MOST_HEARD)
        .map((a) => a.c);

    for (var c of cars) {
      var ahead = c.x * c.dir,
        want = 1,
        lead = null;

      for (var o of cars)
        if (o !== c && o.lane === c.lane && o.x * o.dir > ahead)
          if (lead === null || o.x * o.dir < lead.x * lead.dir) lead = o;

      if (lead !== null)
        want = Math.min(want, (lead.x * lead.dir - ahead - 0.08) / 0.22);
      if (red && c.dir === 1 && ahead < LINE - 0.01)
        want = Math.min(want, (LINE - 0.02 - ahead) / 0.22);
      if (c.bus && c.waited < 6) {
        var to = STOP * c.dir - ahead;

        if (to < 0.005) {
          want = 0;
          c.waited += DT;
        } else want = Math.min(want, to / 0.22);
      }

      want = Math.max(0, Math.min(1, want));

      var u =
        c.u < want
          ? Math.min(want, c.u + c.e.accel * DT)
          : Math.max(want, c.u - 1.5 * DT);

      if (u < 0.01 && want < 0.01) u = 0;
      c.play(ch, at, u, loudest.includes(c));
    }

    cars = cars.filter((c) => Math.abs(c.x) < 1.4);

    if (process.env.TRACE && at % RATE < STEP)
      console.log(
        t.toFixed(0),
        red ? "red" : "   ",
        cars
          .map(
            (c) =>
              c.kind[0] +
              (c.bus ? "B" : "") +
              c.x.toFixed(2) +
              "@" +
              c.u.toFixed(1) +
              "/" +
              Math.round(c.box.rpm),
          )
          .join(" "),
      );
  }

  return ch;
}

//the street from the camera: the cars through the distance model, faded out
//zooming out; the hum under them, quieter zoomed in
function heard(cars, hum) {
  var n = cars[0].length,
    out = [new Float32Array(n), new Float32Array(n)],
    lp = [0, 1].map(
      () => new D.Biquad(RATE, "lowpass", cutoffAt(0), Math.SQRT1_2),
    ),
    g = 0,
    h = 0;

  for (var i = 0; i < n; i++) {
    if (i % STEP === 0) {
      var d = zoomAt(i / RATE);

      lp[0].set("lowpass", cutoffAt(d), Math.SQRT1_2);
      lp[1].set("lowpass", cutoffAt(d), Math.SQRT1_2);
      g = gainAt(d) * carsAt(d) * LOUD.events;
      h = humAt(d) * LOUD.places;
    }

    var k = i % hum[0].length;

    out[0][i] = lp[0].run(cars[0][i]) * g + hum[0][k] * h;
    out[1][i] = lp[1].run(cars[1][i]) * g + hum[1][k] * h;
  }

  return out;
}

/* ------------------------------------------------------------------------ */

function peakOf(ch) {
  return Math.max(
    ...ch.map((c) => c.reduce((a, x) => Math.max(a, Math.abs(x)), 0)),
  );
}

function main() {
  var which = process.argv.slice(2).length
      ? process.argv.slice(2)
      : Object.keys(OPTIONS),
    hum = SKYLINE.make(D.seeded(D.seedOf("skyline/0")), 0, RATE),
    made = {},
    rows = [];

  fs.mkdirSync(OUT, { recursive: true });

  for (var o of which) {
    var gains = levels(o),
      cars = street(o, gains);

    made[o] = { drive: drive(o, gains), street: heard(cars, hum) };

    var near = cars.map((c) => c.slice((FAR_FOR + SWEEP) * RATE)),
      m = measure(near, false);

    rows.push({
      option: o,
      "street near, rms": m.rms,
      crest: m.crest,
      "low/mid/high": m.low + "/" + m.mid + "/" + m.high,
      width: m.width,
      about: OPTIONS[o].about,
    });
  }

  //one scale for all, so the options and the hum under them compare
  var top = Math.max(
      ...Object.values(made).flatMap((m) => [
        peakOf(m.drive),
        peakOf(m.street),
      ]),
    ),
    k = top > 0.9 ? 0.9 / top : 1;

  for (o in made) {
    D.scale(made[o].drive, k);
    D.scale(made[o].street, k);
    wav(made[o].drive, path.join(OUT, o + "-drive.wav"));
    wav(made[o].street, path.join(OUT, o + "-street.wav"));
  }

  console.table(rows);
  console.log("scaled by", k.toFixed(3), "- wrote", OUT);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
