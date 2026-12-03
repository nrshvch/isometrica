/**
 * Round 11 - the cars' own horns, by kind and by how the driver presses:
 * two ways of making one (OPTIONS.md). Research: knowledge/vehicles.md.
 *
 * Usage: node sound-design/rounds/11-horns/horns.mjs [option...]
 *   out/<option>-horns.wav: each kind's horn and each way of pressing,
 *   zoomed all the way in, then the same at the game's usual zoom (d 0.5)
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import * as D from "../../../src/shared/gen/dsp.js";
import { gainAt, cutoffAt } from "../../../src/client/audio/distance.js";
import { measure, wav } from "../../tools/audition.mjs";
import { carsAt } from "../10-engines/render.mjs";

var HERE = path.dirname(fileURLToPath(import.meta.url)),
  RATE = 44100,
  TAU = Math.PI * 2;

/**
 * How a driver presses - [start, how long] s: a tap; beep-beep; leaning on
 * it in a jam, long; tap-tap-and-lean, impatient.
 */
export var PRESS = {
  tap: () => [[0, 0.16]],
  "beep-beep": () => [
    [0, 0.13],
    [0.24, 0.15],
  ],
  lean: (rnd) => [[0, D.between(rnd, 1.6, 2.4)]],
  "tap-tap-lean": () => [
    [0, 0.12],
    [0.22, 0.12],
    [0.44, 1.2],
  ],
};

/**
 * The horns: a light car's pair of trumpets a minor third apart (HELLA
 * TE20: 400/500 Hz), a van's one disc horn (HELLA Compact: 420 Hz), a
 * bus's low pair, a lorry's air horns - a chord.
 */
export var HORNS = {
  car: { notes: [405, 500], kind: "trumpet" },
  van: { notes: [420], kind: "disc" },
  bus: { notes: [300, 360], kind: "trumpet" },
  lorry: { notes: [196, 247, 294], kind: "air" },
};

//how long a press takes to die once let go, and the length of one
function length(press) {
  var last = press[press.length - 1];

  return last[0] + last[1] + 0.12;
}

//1 while pressed, a moment to come up, a moment to die
function pressed(press, t, up, down) {
  var e = 0;

  for (var [a, long] of press) {
    var s = t - a;

    if (s < 0) continue;
    if (s < long) e = Math.max(e, Math.min(1, s / up));
    else e = Math.max(e, Math.min(1, long / up) * Math.exp(-(s - long) / down));
  }

  return e;
}

/* ------------------------------------------------------------------------
 * A - the hum's horn
 * --------------------------------------------------------------------- */

/**
 * The horn the town's hum had (shared/gen/skyline until this round): the
 * diaphragm slapping at each note - sharp clicks, rich in harmonics -
 * through the trumpet's resonance; each note bending up into tune as it
 * gets going, never quite steady. A disc horn brighter, an air horn the
 * same clicks lower.
 */
function slapped(rnd, horn, press) {
  var n = Math.round(length(press) * RATE),
    out = new Float32Array(n),
    disc = horn.kind === "disc",
    trumpet = new D.Biquad(
      RATE,
      "bandpass",
      disc ? 2900 : horn.kind === "air" ? 1300 : 2300,
      disc ? 2.5 : 1.8,
    ),
    low = new D.Biquad(RATE, "lowpass", 3000, 0.7),
    waver = new D.OnePole(RATE, 20),
    grit = D.white(rnd),
    phases = horn.notes.map(() => rnd());

  for (var i = 0; i < n; i++) {
    var t = i / RATE,
      env = pressed(press, t, 0.01, 0.015),
      into = 0;

    for (var [a] of press) if (t >= a) into = t - a;

    var bend =
        (1 - 0.07 * Math.exp(-into / 0.02)) * (1 + 0.6 * waver.run(grit())),
      x = 0;

    for (var k = 0; k < horn.notes.length; k++) {
      phases[k] += (horn.notes[k] * bend) / RATE;
      if (phases[k] >= 1) phases[k] -= 1;
      x += Math.exp(-phases[k] * 18) - 1 / 18;
    }

    out[i] = D.soft((trumpet.run(x) * 3 + low.run(x) * 0.6) * env, 1.4);
  }

  return out;
}

/* ------------------------------------------------------------------------
 * B - the horn as a machine
 * --------------------------------------------------------------------- */

/**
 * An electric horn as it works: a steel diaphragm on a spring, pulled in by
 * an electromagnet through contacts it opens itself as it moves - so it
 * buzzes at about its own note, slamming into its stop each time (the
 * edge in the sound) - its push into a trumpet, a tube tuned to the note
 * (a delay with a lossy reflection at the bell), or onto a tone disc that
 * rings bright. An air horn: reeds on compressed air, the pressure building
 * as it is pressed (the note rising into tune) - each a train of slaps
 * through its own long tube, a chord.
 */
function machine(rnd, horn, press) {
  var n = Math.round(length(press) * RATE),
    out = new Float32Array(n),
    dt = 1 / RATE,
    air = horn.kind === "air",
    voices = horn.notes.map(function (f) {
      var L = RATE / f,
        //(pulled and stopped, it buzzes about 2.1 times its spring's own)
        d = (f * D.between(rnd, 0.985, 1.015)) / 2.1;

      return {
        f: f,
        w: TAU * d,
        x: 0,
        v: 0,
        on: true,
        phase: rnd(),
        tube: new Float32Array(Math.ceil(L) + 4),
        L: L,
        w8: 0,
        lp: new D.OnePole(RATE, air ? 2500 : 3500),
        last: 0,
      };
    }),
    disc = new D.Biquad(RATE, "bandpass", 2700, 3),
    body = new D.Biquad(RATE, "bandpass", air ? 600 : 1100, 0.9),
    hp = new D.Biquad(RATE, "highpass", 120, 0.7),
    top = new D.Biquad(RATE, "lowpass", 1800, 0.7),
    grit = D.white(rnd),
    shake = new D.OnePole(RATE, 30);

  for (var i = 0; i < n; i++) {
    var t = i / RATE,
      on = pressed(press, t, air ? 0.06 : 0.004, air ? 0.06 : 0.01),
      y = 0;

    for (var v of voices) {
      var push;

      if (air) {
        //the reed: a slap a cycle, the note rising as the pressure builds
        v.phase +=
          (v.f * (0.92 + 0.08 * on) * (1 + 0.3 * shake.run(grit()))) / RATE;
        if (v.phase >= 1) v.phase -= 1;
        push = on * (Math.exp(-v.phase * 24) - 1 / 24);
      } else {
        //the diaphragm: spring, damping, the magnet while the contacts are
        //closed; open them past 0.6, close below 0.2; the stop at 1
        var force = v.on && on > 0.05 ? 1.6 * on : 0;

        v.v += (-v.w * v.w * v.x - (v.w / 8) * v.v + force * v.w * v.w) * dt;
        v.x += v.v * dt;
        if (v.x > 1) {
          v.x = 1;
          v.v = -0.3 * v.v;
        }
        if (v.on && v.x > 0.6) v.on = false;
        else if (!v.on && v.x < 0.2) v.on = true;

        //the air it pushes: its speed
        push = v.v / v.w;
      }

      //the tube: what comes back from the bell, lossy, inverted
      var back = v.tube[v.w8],
        s = push - 0.55 * v.lp.run(back);

      v.tube[v.w8] = s;
      v.w8 = (v.w8 + 1) % Math.round(v.L / 2);

      var radiated = s - v.last;

      v.last = s;
      y += radiated;
    }

    if (horn.kind === "disc") y = disc.run(y) * 2.2 + body.run(y) * 0.6;
    else if (air) y = top.run(body.run(y) * 0.6 + y);
    else y = body.run(y) * 0.4 + y;

    out[i] = D.soft(hp.run(y) * 3, 1.3);
  }

  return out;
}

export var OPTIONS = {
  A: {
    about: "the hum's horn on each car: clicks through the trumpet's resonance",
    whose: "shared/gen/skyline's horn (V-none: heard only in the hum)",
    make: slapped,
  },
  B: {
    about:
      "the horn as a machine: a self-interrupting diaphragm into a tuned tube",
    whose: "how an electric horn works (Wikipedia, HELLA); air horns a guess",
    make: machine,
  },
};

/* ------------------------------------------------------------------------
 * Rendering
 * --------------------------------------------------------------------- */

//what is played, in turn: a kind, a press, where across the screen
var PLAN = [
  ["car", "tap", -0.4],
  ["car", "beep-beep", 0.3],
  ["van", "beep-beep", -0.2],
  ["bus", "tap", 0.5],
  ["bus", "beep-beep", 0.5],
  ["lorry", "tap", -0.5],
  ["lorry", "lean", -0.5],
  ["car", "lean", 0.1],
  ["car", "tap-tap-lean", 0.6],
  ["van", "lean", -0.3],
];

//how loud each kind is while it sounds, rms, dry, zoomed all the way in
var LOUD = { car: 0.12, van: 0.11, bus: 0.15, lorry: 0.17 };

function render(option) {
  var rnd = D.seeded(D.seedOf("round 09 " + option)),
    parts = [],
    table = [];

  for (var [kind, how, pan] of PLAN) {
    var press = PRESS[how](rnd),
      s = OPTIONS[option].make(rnd, HORNS[kind], press),
      on = s.length,
      sum = 0;

    for (var i = 0; i < on; i++) sum += s[i] * s[i];

    var k = LOUD[kind] / Math.sqrt(sum / on),
      ch = [new Float32Array(on), new Float32Array(on)];

    D.lay(ch, s, 0, pan, k, false);
    parts.push(ch);

    var m = measure(ch, false);

    table.push({
      option,
      kind,
      how,
      crest: m.crest,
      "low/mid/high": m.low + "/" + m.mid + "/" + m.high,
    });
  }

  var near = join(parts, 0.9),
    far = heardAt(near, 0.5);

  return { ch: join([near, far], 2), table };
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

//as far off as d, as the cars are
function heardAt(ch, d) {
  var out = ch.map((c) => new Float32Array(c.length)),
    g = gainAt(d) * carsAt(d);

  for (var c = 0; c < 2; c++) {
    var lp = new D.Biquad(RATE, "lowpass", cutoffAt(d), Math.SQRT1_2);

    for (var i = 0; i < ch[c].length; i++) out[c][i] = lp.run(ch[c][i]) * g;
  }

  return out;
}

function main() {
  var which = process.argv.slice(2).length
      ? process.argv.slice(2)
      : Object.keys(OPTIONS),
    out = path.join(HERE, "out"),
    made = {},
    rows = [];

  fs.mkdirSync(out, { recursive: true });

  for (var o of which) {
    var r = render(o);

    made[o] = r.ch;
    rows.push(...r.table);
  }

  var top = Math.max(
      ...Object.values(made).flatMap((ch) =>
        ch.map((c) => c.reduce((a, x) => Math.max(a, Math.abs(x)), 0)),
      ),
    ),
    k = top > 0.9 ? 0.9 / top : 1;

  for (o in made) {
    D.scale(made[o], k);
    wav(made[o], path.join(out, o + "-horns.wav"));
  }

  console.table(rows);
  console.log("scaled by", k.toFixed(3), "- wrote", out);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
