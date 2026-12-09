/**
 * Round 14's pieces: the whistles of a polar storm, over round 08's plain
 * wind (C, picked: V9). A whistle is an aeolian tone - the wind shedding
 * vortices off something thin - at f = St U / d (St ~0.2), its pitch the
 * wind's speed, as loud as U^3 (knowledge/wind.md, Whistles). Three ways of
 * having them (OPTIONS.md); each makes both ears, dry.
 */
import * as D from "../../../src/shared/gen/dsp.js";
import { octaves, lin } from "../08-wind/wind.mjs";

var clamp = (x) => (x < 0 ? 0 : x > 1 ? 1 : x),
  smooth = (x) => ((x = clamp(x)), x * x * (3 - 2 * x));

//the wind's speed from its strength W 0..1, m/s: a storm's 6 to a
//katabatic's 34 (120 km/h, the recordings' "whistling" one)
export var speed = (W) => 6 + 28 * W;

var ST = 0.2,
  U_TOP = speed(1),
  //the wind's edges as round 08 C fitted them
  CUT = { floor: 0.05, cut: [200, 600] };

/**
 * One whistle: noise through two band-passes at its pitch (an aeolian
 * tone is a narrow band, never a sine: the turbulence widens it), and the
 * drag's tone at twice it, much weaker. `q` how narrow; `drag` the second's
 * share. Levelled once so that whatever q, `run` gives rms ~1 at full.
 */
function Tone(rnd, rate, q, drag) {
  this.w = D.white(rnd);
  this.q = q;
  this.drag = drag;
  this.a = new D.Biquad(rate, "bandpass", 1000, q);
  this.b = new D.Biquad(rate, "bandpass", 1000, q);
  this.c = new D.Biquad(rate, "bandpass", 2000, q);
  this.d = new D.Biquad(rate, "bandpass", 2000, q);
  this.k = 1;

  //how much comes through at q, measured: a second of it
  var s = 0,
    n = rate;

  for (var i = 0; i < n; i++) {
    var y = this.b.run(this.a.run(this.w()));

    s += y * y;
  }
  this.k = 1 / Math.sqrt(s / n);
}

Tone.prototype.set = function (f) {
  this.a.set("bandpass", f, this.q);
  this.b.set("bandpass", f, this.q);
  this.c.set("bandpass", 2 * f, this.q);
  this.d.set("bandpass", 2 * f, this.q);
};

Tone.prototype.run = function () {
  var x = this.w(),
    y = this.b.run(this.a.run(x)),
    z = this.drag ? this.d.run(this.c.run(x)) * this.drag : 0;

  return (y + z) * this.k;
};

/**
 * Edges the wind whistles past: each of a thickness d (m), heard `lag` s
 * after the wind (it crosses the field), with its own turbulence (its pitch
 * wavering a few % - never a regular vibrato), from `pan` (-1..1), `far`
 * (0 near .. 1 far: quieter, duller) - and from what speed it starts to
 * sound at all. Each sounds as loud as (U / U_TOP)^3 once over it.
 */
function edges(rnd, rate, secs, list, o) {
  return list.map((e) => ({
    ...e,
    tone: new Tone(rnd, rate, e.q || o.q, o.drag),
    wobble: D.wander(rnd, secs, lin(0.5, 0.9, rnd())),
    drift: D.wander(rnd, secs, lin(1.5, 4, rnd())),
    dull: new D.Biquad(rate, "lowpass", 6000 - 4500 * (e.far || 0), 0.707),
    now: 0,
    to: 0,
  }));
}

//the wind as an edge feels it: late by its lag, its quickest flutter
//smoothed (an edge sheds as the wind round it goes, over ~0.3 s)
function heard(e, W, t) {
  var w = W(t - e.lag);

  e.felt = e.felt === undefined ? w : e.felt + 0.0025 * (w - e.felt);

  return e.felt;
}

/**
 * A (and C): free edges, each its tone gliding with the wind as it reaches
 * it - Selfridge, Moffat & Reiss's compact source of the aeolian tone.
 */
function free(e, W, t) {
  var U =
      speed(heard(e, W, t)) *
      (1 +
        0.3 * e.turb * (2 * e.wobble(t) - 1) +
        e.turb * (2 * e.drift(t) - 1)),
    f = (ST * U) / e.d,
    on = smooth((U - e.from) / 6);

  e.tone.set(f);
  e.to = on * Math.pow(U / U_TOP, 3) * e.loud;
}

/**
 * B: lines held taut (an aeolian harp): the wind sheds at St U / d, but a
 * line sings only at its own modes (n f0), the one nearest the shedding -
 * a pitch held, then handed to the next as the wind rises or falls, with
 * the slide of the lock-in between (Selfridge et al. 2017, the harp).
 */
function line(e, W, t) {
  var U =
      speed(heard(e, W, t)) *
      (1 +
        0.3 * e.turb * (2 * e.wobble(t) - 1) +
        e.turb * (2 * e.drift(t) - 1)),
    fv = (ST * U) / e.d,
    n = Math.max(1, Math.round(fv / e.f0)),
    m = fv / e.f0 - n,
    //how near the shedding is to the mode: sings most when on it
    lock = Math.exp(-(m * m) / (2 * 0.32 * 0.32)),
    //the mode pulled a little towards the shedding (the lock-in)
    f = e.f0 * (n + 0.1 * m),
    on = smooth((U - e.from) / 6);

  e.tone.set(f);
  e.to = on * lock * Math.pow(U / U_TOP, 3) * e.loud;
}

/**
 * The whistles of a place blowing as hard as W(t), both ears: each edge a
 * point, panned (equal power), its loudness eased (no step a block).
 */
function whistles(rnd, rate, n, W, secs, list, o) {
  var es = edges(rnd, rate, secs, list, o),
    L = new Float32Array(n),
    R = new Float32Array(n);

  es.forEach((e) => {
    var p = ((e.pan || 0) + 1) * (Math.PI / 4);

    e.l = Math.cos(p);
    e.r = Math.sin(p);
  });

  for (var i = 0; i < n; i++) {
    var t = i / rate;

    if (i % 32 === 0) for (var e of es) o.model(e, W, t);

    for (var k = 0; k < es.length; k++) {
      var x = es[k];

      x.now += 0.004 * (x.to - x.now);

      var y = x.dull.run(x.tone.run()) * x.now;

      L[i] += y * x.l;
      R[i] += y * x.r;
    }
  }

  return [L, R];
}

//the plain wind (round 08 C), both ears, each its own noise
function wind(tag, rate, n, W, secs) {
  var ch = [];

  for (var side = 0; side < 2; side++)
    ch.push(
      octaves(
        D.seeded(D.seedOf(tag + " wind " + side)),
        rate,
        n,
        (t) => W(t - side * 0.35),
        CUT,
        secs,
      ),
    );

  return ch;
}

//how loud each layer is with the wind at full, measured once: 2 s of it
var calibrated = new Map();

function calibrate(key, rate, list, o) {
  if (calibrated.has(key)) return calibrated.get(key);

  var n = 2 * rate,
    full = () => 1,
    w = wind("calibrate", rate, n, full, 2),
    h = whistles(D.seeded(D.seedOf("calibrate")), rate, n, full, 2, list, o),
    k = { wind: 1 / D.rms(w), whistle: 1 / Math.max(1e-9, D.rms(h)) };

  calibrated.set(key, k);

  return k;
}

/**
 * A storm's sound blowing as hard as W(t) over `secs`: the plain wind and
 * the whistles over it, the whistles `o.over` as loud as the wind when it
 * blows its hardest; a loop made seamless.
 */
export function storm(tag, rate, secs, W, list, o, loop) {
  var n = Math.round(secs * rate),
    over = loop ? Math.round(1.5 * rate) : 0,
    k = calibrate(o.name, rate, list, o),
    w = wind(tag, rate, n + over, W, secs),
    h = whistles(
      D.seeded(D.seedOf(tag + " whistles")),
      rate,
      n + over,
      W,
      secs,
      list,
      o,
    ),
    out = [0, 1].map((c) => {
      var x = new Float32Array(n + over);

      for (var i = 0; i < x.length; i++)
        x[i] = w[c][i] * k.wind + h[c][i] * k.whistle * o.over;

      return loop ? D.seamless(x, n, over) : x;
    });

  return out;
}

export var models = { free, line };
