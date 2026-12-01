/**
 * Round 06 - the crackle alone (V4: "the crackle is good in every sample";
 * any noise bed under it heard as wind or noise): round 04's fire with its
 * flames off, or as light puffs with no bass, or its heat flaring and
 * calming over tens of seconds (OPTIONS.md).
 *
 * - burn: physically informed - the flames' combustion noise (a hump low
 *   down, falling steeply above), lapping: many small tongues of flame each
 *   puffing (1.5 / sqrt(D) Hz: a few cm across, 7-10 Hz), together an
 *   irregular flutter of the flames' level; the wood's crackle as broadband
 *   bursts (steam and gas breaking out of the cells: clicks in every band at
 *   once; a big one reaching lower), each a little run of them over some
 *   ms, the more as the flames flare (the gas they let out feeds them),
 *   clustered as they come in a real fire (a Hawkes process), most small
 *   and a few big (Pareto), some with a breath of steam after; under them a
 *   sizzle of the smallest, too many to hear apart; and a floor of hiss.
 *   Its numbers are round 02's, fitted to a real fire's statistics.
 */
import * as D from "../../../src/shared/gen/dsp.js";

/* ------------------------------------------------------------------------
 * burn
 * --------------------------------------------------------------------- */

export var FIREPLACE = {
  roarHz: 300, //the flames' hump falls away above this, Hz
  roarLow: 40, //and below this
  roar: 1, //how loud the flames are
  flutterHz: 12, //lapping: how fast the flames' level moves, at most
  flutter: 0.6, //how much (a log-normal flutter: 0 none)
  couple: 1, //the wood cracks the more as the flames flare (gas out of it feeds them)
  hissLap: 0.5, //and the hiss is the flames' too, as much as this
  rate: 15, //crackles a second when nothing else has just cracked
  cluster: 0.5, //how many more each one brings on average (under 1)
  clusterMs: 80, //for how long after
  tail: 1.6, //Pareto: smaller, more big ones
  clicks: 4, //clicks in a crackle, on average
  spanMs: 20, //over how long
  decayMs: [0.2, 2], //how short each click is
  crackleHz: 700, //what of a small crackle is below this is lost
  bigHz: 200, //a big one reaches down to this (more of the wood rings)
  bigAt: 8, //how big is big (Pareto sizes start at 1)
  crackle: 0.5,
  fizz: 0.2, //how many have a breath of steam after
  fizzMs: [20, 150],
  fizzGain: 0.15,
  sizzle: 300, //and under them a sizzle: tiny clicks a second, too many to hear apart
  sizzleHz: 2500,
  sizzleGain: 0.1,
  hiss: 0.02, //the floor of hiss
  hissHz: 1500,
  width: 0.7, //how far apart the crackles can be, left to right
  flame: "noise", //the flames: "noise" (round 02), "lap" (Farnell's putter), "puffs" (only as gas catches)
  flameLevel: 1, //how loud, against round 02's flames
  puffs: 0.6, //puffs a second of their own, besides those a big crackle sets off
  puffAt: 4, //a crackle this big (Pareto, from 1) sets one off
  puffHz: [120, 250], //what a puff is low-passed at; puffLow high-passes it
  puffLow: 35,
  heat: 0, //how much the fire flares and calms (0 steady; 1 about twice and half as many crackles)
  heatSecs: 12, //over about how long
  top: 9000, //nothing above this, Hz: a crackle's clicks are only so sharp, and the air takes the rest
};

export function burn(rnd, rate, secs, p) {
  var n = Math.round(secs * rate),
    over = Math.round(0.5 * rate),
    m = n + over,
    w = D.white(rnd),
    L = new Float32Array(m),
    R = new Float32Array(m);

  //the flames: two noises (one each side, a little in common), shaped
  var shape = [0, 1].map(() => [
      new D.Biquad(rate, "highpass", p.roarLow, 0.7),
      new D.Biquad(rate, "lowpass", p.roarHz, 0.6),
      new D.Biquad(rate, "lowpass", p.roarHz, 0.6),
    ]),
    hissF = [0, 1].map(() => new D.Biquad(rate, "highpass", p.hissHz, 0.7)),
    lap = new Float32Array(m),
    lapF = [
      new D.Biquad(rate, "lowpass", p.flutterHz, 0.7),
      new D.Biquad(rate, "highpass", 0.7, 0.7),
    ],
    k2 = 0;

  //lapping: a noise as fast as flutterHz at the most, made log-normal
  for (var i = 0; i < m; i++) {
    lap[i] = lapF[1].run(lapF[0].run(w()));
    k2 += lap[i] * lap[i];
  }
  k2 = Math.sqrt(m / (k2 || 1));
  for (i = 0; i < m; i++)
    lap[i] = Math.exp(p.flutter * lap[i] * k2 - (p.flutter * p.flutter) / 2);

  //heat: the fire flaring and calming as logs catch and settle - a slow
  //wander, log-normal, round the loop so it comes back to where it began
  var heat = D.wander(rnd, secs, p.heatSecs / 2);

  //round 02's flames, as a measure for the others' level even when not used
  var flame = [new Float32Array(m), new Float32Array(m)],
    noiseRms = 0;

  for (i = 0; i < m; i++) {
    var common = w(),
      g = p.roar * lap[i],
      xs = [0.7 * common + 0.7 * w(), 0.7 * common + 0.7 * w()];

    for (var c = 0; c < 2; c++) {
      var y = xs[c];

      for (var f of shape[c]) y = f.run(y);
      flame[c][i] = y * g * 10;
      noiseRms += flame[c][i] * flame[c][i];
      (c ? R : L)[i] = hissF[c].run(w()) * p.hiss * Math.pow(lap[i], p.hissLap);
    }
  }
  noiseRms = Math.sqrt(noiseRms / (2 * m));

  if (p.flame === "lap") flame = lapping(w, rate, m, lap);
  if (p.flame === "puffs") flame = [new Float32Array(m), new Float32Array(m)];

  //the crackle: a Hawkes process; each a run of clicks of noise, the first
  //the strongest, decaying in a fraction of a ms to a few; now and then a
  //breath of steam after
  var crack = [new Float32Array(m), new Float32Array(m)],
    big = [new Float32Array(m), new Float32Array(m)],
    excite = 0,
    keep = Math.exp(-1 / ((p.clusterMs / 1000) * rate)),
    jump = p.cluster / (p.clusterMs / 1000);

  function click(at, a, e) {
    var tau = log(p.decayMs[0], p.decayMs[1], rnd()) / 1000,
      len = Math.min(m - at, Math.round(tau * rate * 7)),
      b = Math.min(1, (a - 1) / p.bigAt);

    for (var k = 0; k < len; k++) {
      var v = w() * a * Math.exp(-k / (tau * rate));

      crack[0][at + k] += v * e[0] * (1 - b);
      crack[1][at + k] += v * e[1] * (1 - b);
      big[0][at + k] += v * e[0] * b;
      big[1][at + k] += v * e[1] * b;
    }
  }

  for (i = 0; i < n; i++) {
    excite *= keep;
    var hot = Math.exp(p.heat * Math.LN2 * (2 * heat(i / rate) - 1));

    if (rnd() >= ((p.rate + excite) * hot * Math.pow(lap[i], p.couple)) / rate)
      continue;

    excite += jump;

    var a = Math.min(60, Math.pow(1 - rnd(), -1 / p.tail)),
      e = D.ears((2 * rnd() - 1) * p.width),
      clicks = 1 + Math.floor(-Math.log(1 - rnd()) * Math.max(0, p.clicks - 1)),
      span = (p.spanMs / 1000) * rate;

    if (p.flame === "puffs" && a >= p.puffAt)
      puff(flame, rnd, w, rate, i, Math.sqrt(a / p.puffAt), p);
    click(i, a, e);
    for (var k = 1; k < clicks; k++) {
      var u = rnd(),
        at = i + Math.round(u * u * span);

      if (at < m) click(at, a * lin(0.2, 0.8, rnd()) * (1 - 0.6 * u), e);
    }

    if (rnd() < p.fizz) {
      var ft = log(p.fizzMs[0], p.fizzMs[1], rnd()) / 1000,
        fl = Math.min(m - i, Math.round(ft * rate * 4));

      for (k = 0; k < fl; k++) {
        var fv =
          w() *
          a *
          p.fizzGain *
          Math.exp(-k / (ft * rate)) *
          Math.min(1, k / (0.002 * rate));

        crack[0][i + k] += fv * e[0];
        crack[1][i + k] += fv * e[1];
      }
    }
  }

  //the sizzle: the smallest bursts, too many to hear one by one, as the flames go
  var fizzle = [new Float32Array(m), new Float32Array(m)];

  for (i = 0; i < m; i++) {
    if (rnd() >= (p.sizzle * lap[i]) / rate) continue;

    var sz = rnd() * p.sizzleGain,
      se = D.ears((2 * rnd() - 1) * p.width),
      sl = Math.min(m - i, Math.round(0.0015 * rate));

    for (k = 0; k < sl; k++) {
      var sv = w() * sz * Math.exp(-k / (0.0003 * rate));

      fizzle[0][i + k] += sv * se[0];
      fizzle[1][i + k] += sv * se[1];
    }
  }

  //the crackle has little low down: the bursts are small and fast
  for (c = 0; c < 2; c++) {
    var hp = new D.Biquad(rate, "highpass", p.crackleHz, 0.6),
      hp2 = new D.Biquad(rate, "highpass", p.crackleHz, 0.6),
      hpBig = new D.Biquad(rate, "highpass", p.bigHz, 0.6),
      hpS = new D.Biquad(rate, "highpass", p.sizzleHz, 0.7),
      ch = c ? R : L;

    for (i = 0; i < m; i++)
      ch[i] +=
        (hp2.run(hp.run(crack[c][i])) + hpBig.run(big[c][i])) *
          p.crackle *
          0.05 +
        hpS.run(fizzle[c][i]) * 0.05;
  }

  if (p.flame === "puffs")
    for (i = 0; i < n; i++)
      if (rnd() < (p.puffs * lap[i]) / rate)
        puff(flame, rnd, w, rate, i, lin(0.4, 1, rnd()), p);

  //the flames as loud as round 02's times flameLevel
  var fr = 0;

  for (c = 0; c < 2; c++)
    for (i = 0; i < m; i++) fr += flame[c][i] * flame[c][i];
  fr = Math.sqrt(fr / (2 * m)) || 1;
  for (c = 0; c < 2; c++) {
    ch = c ? R : L;
    for (i = 0; i < m; i++)
      ch[i] += (flame[c][i] * noiseRms * p.flameLevel) / fr;
  }

  for (c = 0; c < 2; c++) {
    var top = [
      new D.Biquad(rate, "lowpass", p.top, 0.7),
      new D.Biquad(rate, "lowpass", p.top, 0.7),
    ];

    ch = c ? R : L;
    for (i = 0; i < m; i++) ch[i] = top[1].run(top[0].run(ch[i]));
  }

  return [D.seamless(L, n, over), D.seamless(R, n, over)];
}

var lin = (a, b, u) => a + (b - a) * u;
var log = (a, b, u) => a * Math.pow(b / a, u);

/**
 * Farnell's lapping (Practical 11, his patch as written): noise through a
 * resonance at 30 Hz, Q 5, driven a hundredfold into a clip at 0.9 between
 * two 25 Hz high-passes - a low flapping putter, flames in the air rather
 * than air blowing. Pd's bp~ and hip~ as Pd computes them. Its level
 * follows the flames' lapping here.
 */
function lapping(w, rate, m, lap) {
  var out = [];

  for (var c = 0; c < 2; c++) {
    var omega = (30 * 2 * Math.PI) / rate,
      omr = Math.min(1, omega / 5),
      r = 1 - omr,
      c1 = 2 * Math.cos(omega) * r,
      c2 = -r * r,
      gain = 2 * omr * (omr + r * omega),
      y1 = 0,
      y2 = 0,
      hip = [pdHip(rate, 25), pdHip(rate, 25)],
      x = new Float32Array(m);

    for (var i = 0; i < m; i++) {
      var y = gain * w() + c1 * y1 + c2 * y2;

      y2 = y1;
      y1 = y;

      var v = hip[0](y * 100);

      x[i] = hip[1](Math.max(-0.9, Math.min(0.9, v))) * 0.6 * Math.sqrt(lap[i]);
    }

    out.push(x);
  }

  return out;
}

//Pd's hip~: a one-pole high-pass, its gain made 1 at the top
function pdHip(rate, f) {
  var coef = Math.max(0, Math.min(1, 1 - (f * 2 * Math.PI) / rate)),
    normal = 0.5 * (1 + coef),
    last = 0;

  return function (x) {
    var nw = x + coef * last,
      out = normal * (nw - last);

    last = nw;

    return out;
  };
}

/**
 * A puff of flame: gas out of the wood catching - a soft, low swell of
 * noise (under 250 Hz), up in 30-80 ms, gone in a few tenths. A guess from
 * the physics (no source has measured one).
 */
function puff(flame, rnd, w, rate, at, size, p) {
  var up = lin(0.03, 0.08, rnd()) * rate,
    down = lin(0.15, 0.45, rnd()) * rate,
    hz = lin(p.puffHz[0], p.puffHz[1], rnd()),
    f = [
      new D.Biquad(rate, "lowpass", hz, 0.7),
      new D.Biquad(rate, "lowpass", hz, 0.7),
    ],
    hp = new D.Biquad(rate, "highpass", p.puffLow, 0.7),
    e = D.ears((2 * rnd() - 1) * 0.4),
    len = Math.min(flame[0].length - at, Math.round(up + down * 5));

  for (var k = 0; k < len; k++) {
    var env =
        k < up
          ? (1 - Math.cos((Math.PI * k) / up)) / 2
          : Math.exp(-(k - up) / down),
      v = hp.run(f[1].run(f[0].run(w()))) * env * size;

    flame[0][at + k] += v * e[0];
    flame[1][at + k] += v * e[1];
  }
}
