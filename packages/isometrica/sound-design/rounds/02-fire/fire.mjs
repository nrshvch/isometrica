/**
 * Round 02 - a fire burning, two ways of making it (OPTIONS.md, and
 * knowledge/fire.md for what a real fire measures):
 *
 * - burn: physically informed - the flames' combustion noise (a hump low
 *   down, falling steeply above), lapping: many small tongues of flame each
 *   puffing (1.5 / sqrt(D) Hz: a few cm across, 7-10 Hz), together an
 *   irregular flutter of the flames' level; the wood's crackle as broadband
 *   bursts (steam and gas breaking out of the cells: clicks in every band at
 *   once; a big one reaching lower), each a little run of them over some
 *   ms, the more as the flames
 *   flare (the gas they let out feeds them), clustered as they come
 *   in a real fire (each one makes more likely for a moment: a Hawkes
 *   process), most small and a few big (Pareto), some with a breath of
 *   steam after; under them a sizzle of the smallest, too many to hear
 *   apart; and a floor of hiss. Its numbers are fitted to a real
 *   fire's statistics (fit.mjs).
 * - texture: McDermott & Simoncelli's way - noise made to have a real
 *   fire's statistics: each band's envelope drawn with that band's
 *   distribution, moving at its rates and together with the other bands as
 *   in the real one (a Gaussian copula), put on noise's own fine structure.
 *
 * Both are dry, close and seamless (texture is circular; burn is faded).
 */
import * as D from "../../../src/shared/gen/dsp.js";
import { bands, envelopes, fft } from "../../tools/texture.mjs";

var TAU = Math.PI * 2;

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

  for (i = 0; i < m; i++) {
    var common = w(),
      g = p.roar * lap[i],
      xs = [0.7 * common + 0.7 * w(), 0.7 * common + 0.7 * w()];

    for (var c = 0; c < 2; c++) {
      var y = xs[c];

      for (var f of shape[c]) y = f.run(y);
      (c ? R : L)[i] =
        y * g * 10 + hissF[c].run(w()) * p.hiss * Math.pow(lap[i], p.hissLap);
    }
  }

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
    if (rnd() >= ((p.rate + excite) * Math.pow(lap[i], p.couple)) / rate)
      continue;

    excite += jump;

    var a = Math.min(60, Math.pow(1 - rnd(), -1 / p.tail)),
      e = D.ears((2 * rnd() - 1) * p.width),
      clicks = 1 + Math.floor(-Math.log(1 - rnd()) * Math.max(0, p.clicks - 1)),
      span = (p.spanMs / 1000) * rate;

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

/* ------------------------------------------------------------------------
 * texture
 * --------------------------------------------------------------------- */

//the standard normal's distribution and its inverse (Acklam)
function phi(z) {
  var t = 1 / (1 + 0.2316419 * Math.abs(z)),
    d = 0.3989423 * Math.exp((-z * z) / 2),
    p =
      d *
      t *
      (0.3193815 +
        t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));

  return z > 0 ? 1 - p : p;
}

function unphi(p) {
  var a = [
      -39.6968302866538, 220.946098424521, -275.928510446969, 138.357751867269,
      -30.6647980661472, 2.50662827745924,
    ],
    b = [
      -54.4760987982241, 161.585836858041, -155.698979859887, 66.8013118877197,
      -13.2806815528857,
    ],
    c = [
      -0.00778489400243029, -0.322396458041136, -2.40075827716184,
      -2.54973253934373, 4.37466414146497, 2.93816398269878,
    ],
    d = [
      0.00778469570904146, 0.32246712907004, 2.445134137143, 3.75440866190742,
    ],
    q,
    r;

  p = Math.min(1 - 1e-9, Math.max(1e-9, p));
  if (p < 0.02425) {
    q = Math.sqrt(-2 * Math.log(p));

    return (
      (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
      ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1)
    );
  }
  if (p > 1 - 0.02425) return -unphi(1 - p);

  q = p - 0.5;
  r = q * q;

  return (
    ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) *
      q) /
    (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1)
  );
}

var QUANTILES = 257,
  MODS = 40; //points of each band's modulation spectrum, log-spaced 0.25..200 Hz

var modHz = (k) => 0.25 * Math.pow(800, k / (MODS - 1));

/**
 * What texture needs of a real recording, measured once (the recording is
 * not kept): each band's compressed envelope as quantiles, the correlation
 * of the bands (their envelopes made normal by rank), and how fast each
 * moves (its smoothed modulation spectrum).
 */
export function measure(x, rate) {
  var e = envelopes(x, rate),
    nb = e.envs.length,
    M = e.envs[0].length,
    zs = [],
    out = { envRate: e.envRate, hz: e.hz, quantiles: [], corr: [], mod: [] };

  for (var env of e.envs) {
    var order = Array.from(env.keys()).sort((i, j) => env[i] - env[j]),
      sorted = order.map((i) => env[i]),
      z = new Float64Array(M);

    order.forEach((i, r) => (z[i] = unphi((r + 0.5) / M)));
    zs.push(z);
    out.quantiles.push(
      Array.from({ length: QUANTILES }, (_, q) =>
        round(
          sorted[Math.min(M - 1, Math.round((q / (QUANTILES - 1)) * (M - 1)))],
        ),
      ),
    );
    out.mod.push(spectrum(z, e.envRate).map(round));
  }

  for (var b = 0; b < nb; b++) {
    var row = [];

    for (var b2 = 0; b2 < nb; b2++) row.push(round(corr(zs[b], zs[b2])));
    out.corr.push(row);
  }

  return out;
}

var round = (v) => Math.round(v * 1e5) / 1e5;

function corr(a, b) {
  var s = 0,
    aa = 0,
    bb = 0;

  for (var i = 0; i < a.length; i++) {
    s += a[i] * b[i];
    aa += a[i] * a[i];
    bb += b[i] * b[i];
  }

  return s / Math.sqrt(aa * bb);
}

//power of z at MODS log-spaced rates, each the mean over a third of an octave
function spectrum(z, envRate) {
  var n = 1;

  while (n < z.length) n <<= 1;

  var re = new Float64Array(n),
    im = new Float64Array(n);

  for (var i = 0; i < z.length; i++) re[i] = z[i];
  fft(re, im, false);

  var out = [];

  for (var k = 0; k < MODS; k++) {
    var f = modHz(k),
      p = 0,
      c = 0;

    for (i = 1; i < n / 2; i++) {
      var hz = (i * envRate) / n;

      if (hz >= f / 1.12 && hz < f * 1.12) {
        p += re[i] * re[i] + im[i] * im[i];
        c++;
      }
    }

    out.push(c ? p / c : NaN);
  }

  //where the rate is too slow for the recording to say, the next one known
  for (k = MODS - 2; k >= 0; k--) if (isNaN(out[k])) out[k] = out[k + 1];

  return out;
}

//the lower triangle L with L L' = a
function cholesky(a) {
  var n = a.length,
    l = a.map(() => new Float64Array(n));

  for (var i = 0; i < n; i++)
    for (var j = 0; j <= i; j++) {
      var s = a[i][j] + (i === j ? 1e-4 : 0);

      for (var k = 0; k < j; k++) s -= l[i][k] * l[j][k];
      l[i][j] = i === j ? Math.sqrt(Math.max(s, 1e-9)) : s / l[j][j];
    }

  return l;
}

/**
 * A texture with `ref`'s statistics (measure), 2^p samples long, seamless:
 * every step is circular. `iters` times the bands are taken apart and put
 * back with the envelopes wanted, as the overlapping bands blur them.
 */
export function texture(rnd, rate, p, ref, iters = 2) {
  var n = 1 << p,
    nb = ref.quantiles.length,
    step = Math.round(rate / ref.envRate),
    M = 1;

  while (M * step < n) M <<= 1;

  var envRate = (M / n) * rate,
    gauss = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(TAU * rnd()),
    shaped = [];

  //each band's envelope as a normal process moving at its rates
  for (var b = 0; b < nb; b++) {
    var re = new Float64Array(M),
      im = new Float64Array(M);

    for (var i = 0; i < M; i++) re[i] = gauss();
    fft(re, im, false);
    for (i = 1; i < M; i++) {
      var hz = (Math.min(i, M - i) * envRate) / M,
        g = Math.sqrt(at(ref.mod[b], hz));

      re[i] *= g;
      im[i] *= g;
    }
    re[0] = im[0] = 0;
    fft(re, im, true);

    var v = 0;

    for (i = 0; i < M; i++) v += re[i] * re[i];
    v = Math.sqrt(v / M);
    for (i = 0; i < M; i++) re[i] /= v;
    shaped.push(re);
  }

  //...together, as the bands are; then each through its own distribution
  var l = cholesky(ref.corr),
    env = ref.quantiles.map(() => new Float64Array(M));

  for (i = 0; i < M; i++)
    for (b = 0; b < nb; b++) {
      var z = 0;

      for (var k = 0; k <= b; k++) z += l[b][k] * shaped[k][i];

      var q = phi(z) * (QUANTILES - 1),
        j = Math.min(QUANTILES - 2, Math.floor(q)),
        e =
          ref.quantiles[b][j] +
          (ref.quantiles[b][j + 1] - ref.quantiles[b][j]) * (q - j);

      env[b][i] = Math.pow(Math.max(0, e), 1 / 0.3);
    }

  //noise's own fine structure under them
  var w = D.white(rnd),
    x = new Float64Array(n),
    gains = bands(n, rate);

  for (i = 0; i < n; i++) x[i] = w();

  for (var it = 0; it <= iters; it++) {
    var xr = Float64Array.from(x),
      xi = new Float64Array(n),
      y = new Float64Array(n);

    fft(xr, xi, false);

    for (b = 0; b < nb; b++) {
      var br = new Float64Array(n),
        bi = new Float64Array(n);

      for (i = 1; i < n / 2; i++) {
        br[i] = 2 * xr[i] * gains[b][i];
        bi[i] = 2 * xi[i] * gains[b][i];
      }
      fft(br, bi, true);

      for (i = 0; i < n; i++) {
        var mag = Math.sqrt(br[i] * br[i] + bi[i] * bi[i]) || 1e-12,
          u = (i / n) * M,
          a = Math.floor(u),
          f = u - a,
          target = env[b][a % M] * (1 - f) + env[b][(a + 1) % M] * f;

        y[i] += (br[i] / mag) * target;
      }
    }

    x = y;
  }

  var out = new Float32Array(n);

  for (i = 0; i < n; i++) out[i] = x[i];

  return out;
}

//a smoothed spectrum's value at hz (log-spaced points)
function at(s, hz) {
  if (hz <= modHz(0)) return s[0];

  var k = (Math.log(hz / 0.25) / Math.log(800)) * (MODS - 1);

  if (k >= MODS - 1) return s[MODS - 1];

  var a = Math.floor(k);

  return s[a] + (s[a + 1] - s[a]) * (k - a);
}

/**
 * A fire's statistics made a smaller flame's (a torch): the flames' bands
 * take the statistics of the bands `shift` below them (the hump moves up,
 * as a smaller flame's does), their envelopes move `faster` (puffing goes
 * as 1 / sqrt(D)), and the wood's crackle above `woodHz` is turned down by
 * `wood` dB (a rag of pitch has little wood to crack) - what of it is left
 * keeps its peaks.
 */
export function smaller(ref, o) {
  var nb = ref.quantiles.length,
    out = JSON.parse(JSON.stringify(ref));

  for (var b = 0; b < nb; b++) {
    var hz = ref.hz[b];

    if (hz < o.woodHz) {
      var from = Math.max(0, b - o.shift);

      out.quantiles[b] = ref.quantiles[from].slice();
      out.mod[b] = ref.mod[from].map((_, k) =>
        at(ref.mod[from], modHz(k) / o.faster),
      );
      for (var b2 = 0; b2 < nb; b2++) {
        var f2 = ref.hz[b2] < o.woodHz ? Math.max(0, b2 - o.shift) : b2;

        out.corr[b][b2] = out.corr[b2][b] = b === b2 ? 1 : ref.corr[from][f2];
      }
    } else {
      var k = Math.pow(Math.pow(10, -o.wood / 20), 0.3);

      out.quantiles[b] = ref.quantiles[b].map((v) => v * k);
    }
  }

  return out;
}
