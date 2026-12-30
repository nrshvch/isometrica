/**
 * Round 09's pieces: a mammal's voice - a larynx through a vocal tract's
 * resonances (knowledge/animals.md) - and a cow's moo and a sheep's bleat
 * made with it three ways (OPTIONS.md): Farnell's creature factory
 * (Designing Sound, Practical 29), MiRo's voice by body size (Moore et
 * al. 2017), and that voice rough, as real calls are. Each call is mono,
 * dry; the same seed shapes call k the same way in B and C.
 */
import * as D from "../../../src/shared/gen/dsp.js";

export var lin = (a, b, u) => a + (b - a) * u;

var TAU = 2 * Math.PI,
  //how often the voice's state is worked out, in samples
  CTRL = 32,
  //the speed of sound, cm/s, as MiRo's formula takes it
  C = 35000;

/**
 * A curve through [t, value] points, eased (cosine) from one to the next;
 * the first value before them, the last after.
 */
export function curve(points) {
  return function (t) {
    if (t <= points[0][0]) return points[0][1];

    for (var i = 1; i < points.length; i++) {
      var [t1, v1] = points[i];

      if (t < t1) {
        var [t0, v0] = points[i - 1],
          k = (1 - Math.cos((Math.PI * (t - t0)) / (t1 - t0))) / 2;

        return v0 + (v1 - v0) * k;
      }
    }

    return points[points.length - 1][1];
  };
}

//Farnell's glottal pulse: a raised cosine `width` of the cycle long, its
//average taken off
function pulse(p, width) {
  return (p < width ? 0.5 - 0.5 * Math.cos((TAU * p) / width) : 0) - width / 2;
}

/**
 * A voice `secs` long: `state(t, s)` sets what it is doing t s in - s.f0,
 * s.amp, s.noise (breath, 0..1), s.width (the pulse's), s.sub (every other
 * cycle so much quieter: a subharmonic, roughness), s.formants ([freq, q,
 * gain] each). o.source "pulse" (Farnell) or "saw" (MiRo); o.jitter and
 * o.shimmer how much each cycle's length and loudness wander.
 */
export function render(rnd, rate, secs, state, o) {
  var n = Math.round(secs * rate),
    out = new Float32Array(n),
    s = { f0: 100, amp: 0, noise: 0, width: 0.5, sub: 0, formants: [] },
    bands = [],
    gains = [],
    white = D.white(rnd),
    hp = new D.Biquad(rate, "highpass", 45, 0.707),
    lp = new D.Biquad(rate, "lowpass", o.top || 4500, 0.707),
    p = 0,
    cycle = 0,
    jit = 0,
    shim = 1;

  for (var i = 0; i < n; i++) {
    if (i % CTRL === 0) {
      state(i / rate, s);

      for (var k = 0; k < s.formants.length; k++) {
        var [f, q, g] = s.formants[k];

        if (bands[k]) bands[k].set("bandpass", f, q);
        else bands[k] = new D.Biquad(rate, "bandpass", f, q);
        gains[k] = g;
      }
    }

    var dt = (s.f0 * (1 + jit)) / rate;

    p += dt;

    if (p >= 1) {
      p -= 1;
      cycle++;
      jit = (2 * rnd() - 1) * (o.jitter || 0);
      shim = 1 + (2 * rnd() - 1) * (o.shimmer || 0);
    }

    var src = o.source === "pulse" ? pulse(p, s.width) : -D.saw(p, dt),
      x =
        (src * shim * (cycle % 2 ? 1 - s.sub : 1) + white() * s.noise) * s.amp,
      y = 0;

    for (k = 0; k < bands.length; k++) y += gains[k] * bands[k].run(x);

    out[i] = lp.run(hp.run(y));
  }

  return out;
}

//as loud at its loudest as `to`
function peakTo(c, to) {
  var most = 0;

  for (var i = 0; i < c.length; i++) most = Math.max(most, Math.abs(c[i]));
  for (i = 0; i < c.length; i++) c[i] *= to / most;

  return c;
}

/* ------------------------------------------------------------------------
 * What a call does (the same for B and C; A takes its size from it)
 * --------------------------------------------------------------------- */

/**
 * A cow's call k: a quarter of them low, mouth closed, about 81 Hz (to one
 * close by); the rest the moo - closed, then opening as the pitch rises to
 * about 153 Hz, closing as it falls (Padilla de la Torre et al. 2015).
 */
function mooShape(k) {
  var r = D.seeded(D.seedOf("moo " + k)),
    low = k % 4 === 3,
    secs = low ? lin(0.6, 1, r()) : lin(0.9, 1.6, r()),
    from = lin(76, 88, r()),
    top = lin(138, 168, r()),
    open = lin(0.12, 0.28, r()) * secs,
    height = lin(0.38, 0.55, r()) * secs;

  if (low)
    return {
      secs,
      from,
      top: from * 1.08,
      low,
      f0: curve([
        [0, from * 0.95],
        [0.35 * secs, from * 1.08],
        [secs, from * 0.9],
      ]),
      mouth: () => 0.92,
      amp: curve([
        [0, 0],
        [0.08, 0.7],
        [0.5 * secs, 1],
        [0.8 * secs, 0.8],
        [secs, 0],
      ]),
      r,
    };

  return {
    secs,
    from,
    top,
    low,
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
    r,
  };
}

/**
 * A sheep's call k: a quarter low, mouth closed, quieter (to a lamb close
 * by); the rest the bleat - a "b" (the mouth opening fast), the pitch up
 * and slowly down, quavering (Charlton et al. 2017; its rate and depth a
 * guess).
 */
function baaShape(k) {
  var r = D.seeded(D.seedOf("baa " + k)),
    low = k % 4 === 3,
    secs = low ? lin(0.35, 0.6, r()) : lin(0.55, 1.1, r()),
    top = low ? lin(140, 165, r()) : lin(215, 290, r()),
    open = lin(0.04, 0.08, r());

  return {
    secs,
    from: top * 0.82,
    top,
    low,
    f0: curve([
      [0, top * 0.82],
      [open, top * 0.95],
      [0.25 * secs, top],
      [0.8 * secs, top * 0.9],
      [secs, top * 0.75],
    ]),
    mouth: low
      ? () => 0.85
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
    r,
  };
}

/* ------------------------------------------------------------------------
 * A: Farnell's creature factory
 * --------------------------------------------------------------------- */

/**
 * Farnell's articulation: up over `rise` of the call and down again, a
 * quarter cosine each way, 0.25..0.75 (articulate.pd).
 */
function articulate(secs, rise) {
  return function (t) {
    var u =
      t < rise * secs
        ? t / (rise * secs)
        : 1 - (t - rise * secs) / ((1 - rise) * secs);

    u = Math.max(0, Math.min(1, u));

    return (1 - Math.cos((u * Math.PI) / 2)) * 0.5 + 0.25;
  };
}

/**
 * Practical 29 as its patch is wired: F0 = base + range x e, eight
 * band-passes climbing by x1.414 from a tract base that rises with e, their
 * resonance too, the pulse narrowing (brighter) as it rises. Its F0's ends
 * and the tract's top from knowledge/animals.md.
 */
function farnell(shape, rate, tract) {
  var e = articulate(shape.secs, lin(0.3, 0.5, shape.r())),
    range = (shape.top - shape.from) / 0.5,
    base = shape.from - 0.25 * range,
    formants = [];

  for (var k = 0; k < 8; k++) formants.push([0, 0, 1]);

  return render(
    shape.r,
    rate,
    shape.secs,
    (t, s) => {
      var a = e(t),
        up = (a - 0.25) / 0.5,
        tb = tract.base + tract.rise * a;

      s.f0 = base + range * a;
      s.amp = Math.pow(up, 0.7);
      s.width = 0.6 - 0.3 * up;
      s.noise = 0.1;

      for (var k = 0; k < 8; k++) {
        formants[k][0] = tb * Math.pow(1.414, k);
        formants[k][1] = tract.res + tract.resmod * a;
      }

      s.formants = formants;
    },
    { source: "pulse" },
  );
}

/* ------------------------------------------------------------------------
 * B and C: MiRo's voice by body size, clean or rough
 * --------------------------------------------------------------------- */

/**
 * The tract: n formants, Rn = (2n - (m + 1)) c/4L (Moore et al. 2017), the
 * first kept off the floor when the mouth shuts; each about 60 + 50 n Hz
 * wide, the upper ones damped with the mouth closed (a guess); every other
 * one turned over, or two side by side cancel between them (as Klatt's
 * parallel formants are).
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
 * A call by MiRo's way: a sawtooth larynx and breath, through the tract of
 * an animal of `kg` (L = 3.15 + 11.53 log10 M), the mouth and the pitch as
 * the call's shape has them, quieter shut. `rough`: jitter, shimmer, a
 * subharmonic at the call's height, more breath at its ends, more formants.
 */
function miro(shape, rate, kg, rough) {
  var L = 3.15 + 11.53 * Math.log10(kg),
    c4L = C / (4 * L),
    n = rough ? Math.min(6, Math.floor(3300 / (2 * c4L) + 0.5)) : 3,
    formants = [],
    vib = shape.rate || 0,
    depth = (shape.depth || 0) * (rough ? 1.5 : 1),
    drift = D.wander(shape.r, shape.secs, 0.25);

  return render(
    shape.r,
    rate,
    shape.secs,
    (t, s) => {
      var m = shape.mouth(t),
        q = vib ? Math.sin(TAU * vib * t) : 0,
        a = shape.amp(t),
        height = Math.max(
          0,
          (shape.f0(t) - shape.from) / (shape.top - shape.from),
        );

      s.f0 = shape.f0(t) * (1 + depth * q) * (1 + 0.02 * (2 * drift(t) - 1));
      s.amp =
        a * (1 - 0.5 * m) * (rough && vib ? 1 - 0.35 * (0.5 - 0.5 * q) : 1);
      s.noise = rough ? 0.12 + 0.3 * (1 - a) : 0.12;
      s.sub = rough && !shape.low ? (vib ? 0.1 : 0.4 * height * height) : 0;
      s.formants = tract(c4L, m, n, formants);
    },
    rough
      ? { source: "saw", jitter: vib ? 0.015 : 0.02, shimmer: 0.12 }
      : { source: "saw" },
  );
}

/* ------------------------------------------------------------------------
 * The calls
 * --------------------------------------------------------------------- */

//the masses (a dairy cow, a ewe) and Farnell's tracts: their tops at c/4L
var COW = { kg: 600, tract: { base: 170, rise: 105, res: 6, resmod: 8 } },
  SHEEP = { kg: 70, tract: { base: 250, rise: 145, res: 6, resmod: 8 } };

/**
 * Call k of a cow ("moo") or a sheep ("baa"), made `way` ("A", "B" or
 * "C"): mono, its peak 1 for a call, less for a low one.
 */
export function call(what, k, rate, way) {
  var shape = what === "moo" ? mooShape(k) : baaShape(k),
    who = what === "moo" ? COW : SHEEP,
    made =
      way === "A"
        ? farnell(shape, rate, who.tract)
        : miro(shape, rate, who.kg, way === "C");

  return peakTo(made, shape.low ? 0.55 : 1);
}

/**
 * A field round them, a near silence: low noise, a little grass - each ear
 * its own, a seamless loop.
 */
export function field(seed, rate, secs) {
  var n = Math.round(secs * rate),
    over = Math.round(rate),
    ch = [];

  for (var side = 0; side < 2; side++) {
    var rnd = D.seeded(D.seedOf(seed + " field " + side)),
      low = D.pink(rnd),
      hiss = D.white(rnd),
      lp = new D.Biquad(rate, "lowpass", 700, 0.707),
      bp = new D.Biquad(rate, "bandpass", 3500, 0.6),
      swell = D.wander(rnd, (n + over) / rate, 3),
      buf = new Float32Array(n + over);

    for (var i = 0; i < n + over; i++)
      buf[i] = lp.run(low()) + 0.12 * (0.4 + swell(i / rate)) * bp.run(hiss());

    ch.push(D.seamless(buf, n, over));
  }

  return ch;
}
