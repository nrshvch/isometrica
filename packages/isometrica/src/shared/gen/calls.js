/**
 * The farms' animals calling: a cow's moo and a sheep's bleat. A mammal's
 * voice - a sawtooth larynx and breath through the formants of a vocal tract
 * as long as the animal is big (Moore et al. 2017's MiRo) - made rough, as
 * real calls are: jitter, shimmer, a subharmonic at the moo's height, the
 * bleat's quaver. sound-design round 09's C (V10), as heard. Eight of each,
 * a quarter of them low (the mouth shut, to one close by).
 * See packages/isometrica-view/.claude/skills/sound/making.md (calls).
 */
import { seeded, seedOf, white, wander, Biquad, saw } from "./dsp.js";

var TAU = 2 * Math.PI,
  //how often the voice's state is worked out, in samples
  CTRL = 32,
  //the speed of sound, cm/s, as MiRo's formula takes it
  C = 35000,
  //how many calls of each, and how loud at its loudest one is - a low one
  //so much quieter
  CALLS_EACH = 8,
  PEAK = 0.7,
  LOW = 0.55;

function lin(a, b, u) {
  return a + (b - a) * u;
}

/**
 * A curve through [t, value] points, eased (cosine) from one to the next;
 * the first value before them, the last after.
 */
function curve(points) {
  return function (t) {
    if (t <= points[0][0]) return points[0][1];

    for (var i = 1; i < points.length; i++)
      if (t < points[i][0]) {
        var t0 = points[i - 1][0],
          v0 = points[i - 1][1],
          k = (1 - Math.cos((Math.PI * (t - t0)) / (points[i][0] - t0))) / 2;

        return v0 + (points[i][1] - v0) * k;
      }

    return points[points.length - 1][1];
  };
}

/* ------------------------------------------------------------------------
 * What a call does
 * --------------------------------------------------------------------- */

/**
 * A cow's call k: a quarter of them low, mouth closed, about 81 Hz; the rest
 * the moo - closed, then opening as the pitch rises to about 153 Hz, closing
 * as it falls (Padilla de la Torre et al. 2015). Seeded by its own name.
 */
function mooShape(k) {
  var r = seeded(seedOf("moo " + k)),
    low = k % 4 === 3,
    secs = low ? lin(0.6, 1, r()) : lin(0.9, 1.6, r()),
    from = lin(76, 88, r()),
    top = lin(138, 168, r()),
    open = lin(0.12, 0.28, r()) * secs,
    height = lin(0.38, 0.55, r()) * secs;

  if (low)
    return {
      secs: secs,
      from: from,
      top: from * 1.08,
      low: low,
      f0: curve([
        [0, from * 0.95],
        [0.35 * secs, from * 1.08],
        [secs, from * 0.9],
      ]),
      mouth: function () {
        return 0.92;
      },
      amp: curve([
        [0, 0],
        [0.08, 0.7],
        [0.5 * secs, 1],
        [0.8 * secs, 0.8],
        [secs, 0],
      ]),
      r: r,
    };

  return {
    secs: secs,
    from: from,
    top: top,
    low: low,
    f0: curve([
      [0, from],
      [open, from * 1.15],
      [open + 0.14, top * 0.92],
      [height, top],
      [0.8 * secs, top * 0.88],
      [secs, top * 0.62],
    ]),
    mouth: curve([
      [0, 1],
      [open, 1],
      [open + 0.14, 0.05],
      [0.78 * secs, 0.05],
      [secs, 0.8],
    ]),
    amp: curve([
      [0, 0],
      [0.06, 0.35],
      [open, 0.45],
      [open + 0.16, 1],
      [0.75 * secs, 0.85],
      [secs, 0],
    ]),
    r: r,
  };
}

/**
 * A sheep's call k: a quarter low, mouth closed; the rest the bleat - a "b"
 * (the mouth opening fast), the pitch up and slowly down, quavering
 * (Charlton et al. 2017; its rate and depth a guess).
 */
function baaShape(k) {
  var r = seeded(seedOf("baa " + k)),
    low = k % 4 === 3,
    secs = low ? lin(0.35, 0.6, r()) : lin(0.55, 1.1, r()),
    top = low ? lin(140, 165, r()) : lin(215, 290, r()),
    open = lin(0.04, 0.08, r());

  return {
    secs: secs,
    from: top * 0.82,
    top: top,
    low: low,
    f0: curve([
      [0, top * 0.82],
      [open, top * 0.95],
      [0.25 * secs, top],
      [0.8 * secs, top * 0.9],
      [secs, top * 0.75],
    ]),
    mouth: low
      ? function () {
          return 0.85;
        }
      : curve([
          [0, 1],
          [open, 0.1],
          [0.75 * secs, 0],
          [secs, 0.6],
        ]),
    amp: curve([
      [0, 0],
      [0.03, 0.5],
      [open + 0.04, 1],
      [0.7 * secs, 0.85],
      [secs, 0],
    ]),
    rate: lin(8, 11, r()),
    depth: low ? 0.015 : lin(0.03, 0.06, r()),
    r: r,
  };
}

/* ------------------------------------------------------------------------
 * The voice
 * --------------------------------------------------------------------- */

/**
 * The tract: n formants, Rn = (2n - (m + 1)) c/4L, m the mouth (0 open, 1
 * shut), the first kept off the floor when it shuts; each about 60 + 50 n Hz
 * wide, the upper ones damped shut; every other one turned over, or two side
 * by side cancel between them (as Klatt's parallel formants are).
 */
function tract(c4L, m, n, into) {
  for (var k = 1; k <= n; k++) {
    var f = Math.max((2 * k - (m + 1)) * c4L, 0.3 * c4L),
      wide = 60 + 50 * k;

    into[k - 1] = [
      f,
      Math.max(0.7, f / wide),
      (k % 2 ? 1 : -1) * (k === 1 ? 1 : 1 - 0.7 * m) * Math.pow(0.8, k - 1),
    ];
  }

  into.length = n;

  return into;
}

/**
 * A call as its shape has it, from an animal of `kg`: its tract
 * L = 3.15 + 11.53 log10 M cm long, formants up to about 3.3 kHz (six at
 * most); its pitch drifting a little, quavering as a sheep's does; quieter
 * shut, breathier at its ends; every cycle a little longer or shorter,
 * louder or softer, and at a moo's height every other one quieter.
 */
function voice(shape, rate, kg) {
  var L = 3.15 + 11.53 * Math.log10(kg),
    c4L = C / (4 * L),
    n = Math.min(6, Math.floor(3300 / (2 * c4L) + 0.5)),
    formants = [],
    vib = shape.rate || 0,
    depth = (shape.depth || 0) * 1.5,
    drift = wander(shape.r, shape.secs, 0.25),
    rnd = shape.r,
    jitter = vib ? 0.015 : 0.02,
    shimmer = 0.12,
    len = Math.round(shape.secs * rate),
    out = new Float32Array(len),
    noise = white(rnd),
    hp = new Biquad(rate, "highpass", 45, 0.707),
    lp = new Biquad(rate, "lowpass", 4500, 0.707),
    bands = [],
    gains = [],
    f0 = 100,
    amp = 0,
    breath = 0,
    sub = 0,
    p = 0,
    cycle = 0,
    jit = 0,
    shim = 1;

  for (var i = 0; i < len; i++) {
    if (i % CTRL === 0) {
      var t = i / rate,
        m = shape.mouth(t),
        q = vib ? Math.sin(TAU * vib * t) : 0,
        a = shape.amp(t),
        height = Math.max(
          0,
          (shape.f0(t) - shape.from) / (shape.top - shape.from),
        );

      f0 = shape.f0(t) * (1 + depth * q) * (1 + 0.02 * (2 * drift(t) - 1));
      amp = a * (1 - 0.5 * m) * (vib ? 1 - 0.35 * (0.5 - 0.5 * q) : 1);
      breath = 0.12 + 0.3 * (1 - a);
      sub = shape.low ? 0 : vib ? 0.1 : 0.4 * height * height;
      tract(c4L, m, n, formants);

      for (var k = 0; k < n; k++) {
        if (bands[k]) bands[k].set("bandpass", formants[k][0], formants[k][1]);
        else
          bands[k] = new Biquad(
            rate,
            "bandpass",
            formants[k][0],
            formants[k][1],
          );
        gains[k] = formants[k][2];
      }
    }

    var dt = (f0 * (1 + jit)) / rate;

    p += dt;

    if (p >= 1) {
      p -= 1;
      cycle++;
      jit = (2 * rnd() - 1) * jitter;
      shim = 1 + (2 * rnd() - 1) * shimmer;
    }

    var x =
        (-saw(p, dt) * shim * (cycle % 2 ? 1 - sub : 1) + noise() * breath) *
        amp,
      y = 0;

    for (k = 0; k < n; k++) y += gains[k] * bands[k].run(x);

    out[i] = lp.run(hp.run(y));
  }

  return out;
}

/* ------------------------------------------------------------------------
 * The sounds
 * --------------------------------------------------------------------- */

//a dairy cow and a ewe, kg
var KG = { moo: 600, baa: 70 };

function make(what) {
  return function (rnd, way, rate) {
    var shape = what === "moo" ? mooShape(way) : baaShape(way),
      c = voice(shape, rate, KG[what]),
      most = 0,
      i;

    for (i = 0; i < c.length; i++) most = Math.max(most, Math.abs(c[i]));

    var k = (shape.low ? LOW * PEAK : PEAK) / (most || 1);

    for (i = 0; i < c.length; i++) c[i] *= k;

    return [c, new Float32Array(c)];
  };
}

function ways(what) {
  var out = [];

  for (var k = 0; k < CALLS_EACH; k++)
    out.push((k % 4 === 3 ? "low " : "") + what + " " + (k + 1));

  return out;
}

function names(what) {
  var out = [];

  for (var k = 0; k < CALLS_EACH; k++) out.push(what + "/" + k);

  return out;
}

export var MOO_SOUND = { loop: false, make: make("moo"), ways: ways("moo") };
export var BAA_SOUND = { loop: false, make: make("baa"), ways: ways("baa") };

/**
 * How round 09 scattered them, which the game keeps: each kind's calls by
 * name, never one of the last three again, a semitone either way, louder or
 * softer.
 */
export var CALLS = {
  moo: { names: names("moo"), gain: [0.55, 1] },
  baa: { names: names("baa"), gain: [0.45, 0.9] },
  pitch: 1,
  avoid: 3,
};
