/**
 * Round 08's pieces: how hard the wind blows over time - a bed's, steady
 * and wandering; a gust's, up and down - and three ways of making the wind
 * from that (OPTIONS.md): Farnell's (Designing Sound, Practical 18), the
 * game's own woosh (country.js offshore) with a hiss of what it blows, and
 * octaves of noise fitted to a real wind's spectrum (McDermott &
 * Simoncelli's "Wind whistling", measured). Each makes one ear, dry.
 */
import * as D from "../../../src/shared/gen/dsp.js";

export var lin = (a, b, u) => a + (b - a) * u;

var clamp = (x) => (x < 0 ? 0 : x > 1 ? 1 : x),
  smooth = (x) => ((x = clamp(x)), x * x * (3 - 2 * x));

/**
 * A bed's wind: about `mean`, wandering `depth` either way about every
 * `every` s and a little faster on top - coming round after `secs`, for a
 * loop.
 */
export function steady(rnd, secs, mean, depth, every) {
  var slow = D.wander(rnd, secs, every),
    quick = D.wander(rnd, secs, every / 5);

  return (t) =>
    clamp(mean + depth * (2 * slow(t) - 1) + 0.3 * depth * (2 * quick(t) - 1));
}

/**
 * A gust over `secs`: up to `top` over a quarter to a half of it, back down
 * slower, swelling on the way and fluttering - Farnell's squall, noise
 * under 3 Hz. 0 before and after.
 */
export function gust(rnd, secs, top) {
  var up = lin(0.25, 0.45, rnd()) * secs,
    flutter = D.wander(rnd, secs, lin(0.25, 0.45, rnd())),
    swell = D.wander(rnd, secs, lin(1.2, 2.5, rnd()));

  return (t) => {
    if (t <= 0 || t >= secs) return 0;

    var s =
      t < up
        ? (1 - Math.cos((Math.PI * t) / up)) / 2
        : (1 + Math.cos((Math.PI * (t - up)) / (secs - up))) / 2;

    return clamp(top * s * (0.8 + 0.2 * swell(t)) * (0.88 + 0.24 * flutter(t)));
  };
}

/**
 * Both ears, each its own noise, the wind reaching the second a moment
 * after the first; a loop made seamless.
 */
export function stereo(seed, rate, secs, W, make, o, loop) {
  var n = Math.round(secs * rate),
    over = loop ? Math.round(1.5 * rate) : 0,
    ch = [];

  for (var side = 0; side < 2; side++) {
    var rnd = D.seeded(D.seedOf(seed + " " + side)),
      lag = side * 0.35,
      buf = make(rnd, rate, n + over, (t) => W(t - lag), o, secs);

    ch.push(loop ? D.seamless(buf, n, over) : buf);
  }

  return ch;
}

/**
 * Grains of what the wind blows - sand, snow - hitting: Farnell's tree
 * leaves (white noise over a threshold that falls as the wind rises: sparse
 * ticks, denser the harder it blows), only once the wind is past
 * `o.threshold` (sand lifts only above a speed) and a moment after it,
 * between `o.band` Hz.
 */
function grains(rnd, rate, o) {
  var w = D.white(rnd),
    hp = new D.Biquad(rate, "highpass", o.band[0], 0.7),
    lp = new D.Biquad(rate, "lowpass", o.band[1], 0.7),
    lift = new D.OnePole(rate, 0.4);

  return (W, t) => {
    var L = lift.run(clamp((W(t - o.lag) - o.threshold) / (1 - o.threshold))),
      T = 1 - 0.45 * L,
      g = (Math.max(w(), T) - T) * T;

    return lp.run(hp.run(g)) * L * o.grainy;
  };
}

/**
 * A: Farnell's wind. White noise through a broad band-pass at 800 Hz, as
 * loud as the wind (and `floor` over it); in the north his two howls - noise
 * through band-passes of Q 60 gliding up with the wind (1000-2000 Hz, as
 * loud as its square, 0.9 s behind; 600-1000 Hz, 0.5 s behind: the wires);
 * in the desert his leaves made sand.
 */
export function farnell(rnd, rate, n, W, o) {
  var w = D.white(rnd),
    w2 = D.white(rnd),
    w3 = D.white(rnd),
    base = new D.Biquad(rate, "bandpass", 800, 1),
    howl = new D.Biquad(rate, "bandpass", 1000, 60),
    wires = new D.Biquad(rate, "bandpass", 600, 60),
    sand = o.grains ? grains(rnd, rate, o.grains) : null,
    out = new Float32Array(n),
    a = 0,
    h = 0,
    r = 0;

  for (var i = 0; i < n; i++) {
    var t = i / rate;

    if (i % 32 === 0) {
      a = W(t) + o.floor;
      if (o.howl) {
        var wh = W(t - 0.9),
          ww = W(t - 0.5);

        howl.set("bandpass", 1000 + 1000 * wh, 60);
        wires.set("bandpass", 600 + 400 * ww, 60);
        h = 2 * wh * wh * o.howl;
        r = 1.2 * (ww + 0.12) * (ww + 0.12) * o.howl;
      }
    }

    var x = base.run(w()) * a * 0.3;

    if (o.howl) x += howl.run(w2()) * h + wires.run(w3()) * r;
    if (sand) x += sand(W, t);

    out[i] = x;
  }

  return out;
}

/**
 * B: the game's woosh (country.js offshore): pink noise under two
 * low-passes that open from `low` to `high` Hz as the wind rises, as loud
 * as it (and `floor` over it) - no tone, no grain - its rumble under
 * `o.cut` Hz taken off, as a real wind has it; and over it a hiss of
 * what the wind lifts, past `o.hiss.threshold`, a moment after it: snow
 * drifting (a band round 3-5 kHz), sand.
 */
export function woosh(rnd, rate, n, W, o) {
  var air = D.pink(rnd),
    lift = D.pink(rnd),
    a = new D.Biquad(rate, "lowpass", o.low, 0.5),
    b = new D.Biquad(rate, "lowpass", o.low * 1.5, 0.5),
    band = new D.Biquad(rate, "bandpass", o.hiss.at[0], 0.7),
    edges = [
      new D.Biquad(rate, "highpass", o.cut, 0.707),
      new D.Biquad(rate, "highpass", o.cut, 0.707),
    ],
    out = new Float32Array(n),
    g = 0,
    k = 0;

  for (var i = 0; i < n; i++) {
    var t = i / rate;

    if (i % 32 === 0) {
      var s = W(t),
        f = o.low + (o.high - o.low) * s,
        u = smooth(
          (W(t - o.hiss.lag) - o.hiss.threshold) / (1 - o.hiss.threshold),
        );

      a.set("lowpass", f, 0.5);
      b.set("lowpass", f * 1.5, 0.5);
      band.set("bandpass", lin(o.hiss.at[0], o.hiss.at[1], u), 0.7);
      g = o.floor + (1 - o.floor) * s;
      k = u * u * o.hiss.loud;
    }

    out[i] =
      edges[1].run(edges[0].run(b.run(a.run(air())))) * g +
      band.run(lift()) * k;
  }

  return out;
}

/**
 * C: octaves of pink noise as loud as a real wind's (OCTAVES), each
 * wandering a little on its own - the real one's bands move together only a
 * little (0.24) and swell 2-3 dB - between two edges, as the real one has
 * them: hardly anything under `cut[0]` Hz (24 dB an octave), and its top
 * falling over `cut[1]` (12), opening as the wind rises: brighter as it
 * blows harder.
 * The higher octaves follow the gusts the more. Nothing else. Fitted to
 * McDermott & Simoncelli's "Wind whistling" (OPTIONS.md).
 */
export var OCTAVES = [
  [125, -5],
  [250, 0],
  [500, -2],
  [1000, -5],
  [2000, -6],
  [4000, -10],
];

export function octaves(rnd, rate, n, W, o, secs) {
  var source = D.pink(rnd),
    shift = o.shift || 1,
    bands = OCTAVES.map(([hz, db], k) => ({
      filter: new D.Biquad(rate, "bandpass", hz * shift, 1.4),
      loud: Math.pow(10, db / 20),
      moves: D.wander(rnd, secs, lin(1.5, 4, rnd())),
      tilt: 0.6 + 0.15 * k,
      now: 0,
    })),
    edges = [
      new D.Biquad(rate, "highpass", o.cut[0] * shift, 0.707),
      new D.Biquad(rate, "highpass", o.cut[0] * shift, 0.707),
    ],
    top = new D.Biquad(rate, "lowpass", o.cut[1] * shift, 0.707),
    out = new Float32Array(n),
    b;

  for (var i = 0; i < n; i++) {
    if (i % 32 === 0) {
      var t = i / rate,
        s = W(t) + o.floor,
        hz = o.cut[1] * shift * (0.6 + 0.8 * clamp(s));

      for (b of bands)
        b.now = b.loud * (0.75 + 0.5 * b.moves(t)) * Math.pow(s, b.tilt);
      top.set("lowpass", hz, 0.707);
    }

    var x = source(),
      y = 0;

    for (b of bands) y += b.filter.run(x) * b.now;

    out[i] = top.run(edges[1].run(edges[0].run(y)));
  }

  return out;
}
