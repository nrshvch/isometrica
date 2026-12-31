/**
 * The cars' horns, real: each kind its own, pressed four ways - a tap,
 * beep-beep, leaning on it in a jam, tap-tap-and-lean. One-shots, made
 * once and played where the car is. Sound-design round 11's A (V12) - the
 * horn the town's hum had. See packages/isometrica-view/.claude/skills/sound/making.md
 * (The real ones).
 */

import { between, white, OnePole, Biquad, soft } from "./dsp.js";

/**
 * The horns: a light car's pair of trumpets a minor third apart (HELLA
 * TE20: 400/500 Hz), a van's one disc horn (HELLA Compact: 420 Hz), a
 * bus's low pair, a lorry's air horns - a chord; and how loud each is
 * while it sounds (rms), as heard in round 11.
 */
export var CARHORNS = {
  car: { notes: [405, 500], kind: "trumpet", loud: 0.12 },
  van: { notes: [420], kind: "disc", loud: 0.11 },
  bus: { notes: [300, 360], kind: "trumpet", loud: 0.15 },
  lorry: { notes: [196, 247, 294], kind: "air", loud: 0.17 },
};

/**
 * How a driver presses - [start, how long] s: a tap; beep-beep; leaning on
 * it in a jam, long; tap-tap-and-lean, impatient.
 */
export var PRESSES = {
  tap: function () {
    return [[0, 0.16]];
  },
  "beep-beep": function () {
    return [
      [0, 0.13],
      [0.24, 0.15],
    ];
  },
  lean: function (rnd) {
    return [[0, between(rnd, 1.6, 2.4)]];
  },
  "tap-tap-lean": function () {
    return [
      [0, 0.12],
      [0.22, 0.12],
      [0.44, 1.2],
    ];
  },
};

var KINDS = Object.keys(CARHORNS),
  HOW = Object.keys(PRESSES);

//1 while pressed, a moment to come up, a moment to die
function pressed(press, t) {
  var e = 0;

  for (var i = 0; i < press.length; i++) {
    var s = t - press[i][0],
      long = press[i][1];

    if (s < 0) continue;
    if (s < long) e = Math.max(e, Math.min(1, s / 0.01));
    else
      e = Math.max(e, Math.min(1, long / 0.01) * Math.exp(-(s - long) / 0.015));
  }

  return e;
}

/**
 * A horn pressed so, mono: its diaphragm slapping at each note - sharp
 * clicks, rich in harmonics - through the trumpet's resonance (a disc
 * horn's brighter, the air horns' lower), each note bending up into tune as
 * it gets going, never quite steady.
 */
function horn(rnd, h, press, rate) {
  var last = press[press.length - 1],
    n = Math.round((last[0] + last[1] + 0.12) * rate),
    out = new Float32Array(n),
    disc = h.kind === "disc",
    trumpet = new Biquad(
      rate,
      "bandpass",
      disc ? 2900 : h.kind === "air" ? 1300 : 2300,
      disc ? 2.5 : 1.8,
    ),
    low = new Biquad(rate, "lowpass", 3000, 0.7),
    waver = new OnePole(rate, 20),
    grit = white(rnd),
    phases = h.notes.map(function () {
      return rnd();
    });

  for (var i = 0; i < n; i++) {
    var t = i / rate,
      env = pressed(press, t),
      into = 0;

    for (var j = 0; j < press.length; j++)
      if (t >= press[j][0]) into = t - press[j][0];

    var bend =
        (1 - 0.07 * Math.exp(-into / 0.02)) * (1 + 0.6 * waver.run(grit())),
      x = 0;

    for (var k = 0; k < h.notes.length; k++) {
      phases[k] += (h.notes[k] * bend) / rate;
      if (phases[k] >= 1) phases[k] -= 1;
      x += Math.exp(-phases[k] * 18) - 1 / 18;
    }

    out[i] = soft((trumpet.run(x) * 3 + low.run(x) * 0.6) * env, 1.4);
  }

  return out;
}

//a way of it: a kind and a press - way = kind * 4 + press
function carhorn(rnd, way, rate) {
  var h = CARHORNS[KINDS[Math.floor(way / HOW.length)]],
    press = PRESSES[HOW[way % HOW.length]](rnd),
    s = horn(rnd, h, press, rate),
    on = 0,
    sum = 0;

  //as loud as it is while it sounds, not over its tail
  for (var i = 0; i < s.length; i++)
    if (Math.abs(s[i]) > 1e-4) {
      sum += s[i] * s[i];
      on++;
    }

  var k = on > 0 ? h.loud / Math.sqrt(sum / on) : 1;

  for (i = 0; i < s.length; i++) s[i] *= k;

  return [s, Float32Array.from(s)];
}

/**
 * Which way of the sound is a kind's horn pressed so.
 *
 * @param kind {"car"|"van"|"bus"|"lorry"}
 * @param how {"tap"|"beep-beep"|"lean"|"tap-tap-lean"}
 */
export function carhornWay(kind, how) {
  return KINDS.indexOf(kind) * HOW.length + HOW.indexOf(how);
}

/**
 * The horns as sounds.js lists its sounds.
 */
export var CARHORN_SOUND = {
  loop: false,
  make: carhorn,
  ways: KINDS.flatMap(function (kind) {
    return HOW.map(function (how) {
      return kind + ", " + how;
    });
  }),
};
