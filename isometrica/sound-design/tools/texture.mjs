/**
 * How like a real sound texture a made one is - the statistics McDermott &
 * Simoncelli (Neuron 2011) found the ear goes by: split into bands as the
 * cochlea does, each band's envelope (compressed), and of those the mean
 * (the spectrum), how spread, lopsided and peaky they are (sparsity), how
 * they move together across bands (a crackle is in all of them at once) and
 * how fast they move (modulation power). knowledge/fire.md says what a real
 * fire measures. A reference recording is only measured here, never used.
 *
 * Usage: node sound-design/tools/texture.mjs ref.wav made.wav [more.wav...]
 *   prints each one's likeness to the first, by kind of statistic (dB, more
 *   is closer; about 20 dB or more is hard to tell apart in their work).
 */
import fs from "fs";
import { pathToFileURL } from "url";

var BANDS = 30,
  LO = 50,
  HI = 8800,
  ENV_HZ = 400,
  MODS = [0.5, 1, 2, 4, 8, 16, 32, 64, 128];

//Glasberg & Moore's ERB-number scale, and back
var erb = (f) => 21.4 * Math.log10(1 + 0.00437 * f),
  unerb = (e) => (Math.pow(10, e / 21.4) - 1) / 0.00437;

//radix-2 complex FFT in place; inverse if inv
export function fft(re, im, inv) {
  var n = re.length;

  for (var i = 1, j = 0; i < n; i++) {
    var bit = n >> 1;

    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }

  for (var len = 2; len <= n; len <<= 1) {
    var ang = ((inv ? 2 : -2) * Math.PI) / len,
      wr = Math.cos(ang),
      wi = Math.sin(ang);

    for (i = 0; i < n; i += len) {
      var cr = 1,
        ci = 0;

      for (j = 0; j < len / 2; j++) {
        var a = i + j,
          b = a + len / 2,
          xr = re[b] * cr - im[b] * ci,
          xi = re[b] * ci + im[b] * cr;

        re[b] = re[a] - xr;
        im[b] = im[a] - xi;
        re[a] += xr;
        im[a] += xi;

        var t = cr * wr - ci * wi;

        ci = cr * wi + ci * wr;
        cr = t;
      }
    }
  }

  if (inv)
    for (i = 0; i < n; i++) {
      re[i] /= n;
      im[i] /= n;
    }
}

/**
 * The bands as the cochlea has them: for an FFT of n at rate, each band's
 * gain at each bin below n / 2 - half a cosine on the ERB scale from one
 * neighbour's centre to the other's, so together they sum flat.
 */
export function bands(n, rate) {
  var lo = erb(LO),
    hi = erb(HI),
    centres = [],
    out = [];

  for (var b = 0; b < BANDS + 2; b++)
    centres.push(lo + ((hi - lo) * (b - 0.5)) / (BANDS - 1));

  for (b = 1; b <= BANDS; b++) {
    var g = new Float64Array(n / 2),
      a = centres[b - 1],
      c = centres[b + 1];

    for (var i = 1; i < n / 2; i++) {
      var e = erb((i * rate) / n);

      if (e > a && e < c)
        g[i] = Math.cos((Math.PI * (e - centres[b])) / (c - a));
    }

    out.push(g);
  }

  out.hz = centres.slice(1, BANDS + 1).map(unerb);

  return out;
}

/**
 * Each band's envelope, compressed (^0.3) and at about ENV_HZ: what the
 * statistics are of. Also the analytic band itself if `keep`.
 */
export function envelopes(x, rate, keep) {
  var n = 1;

  while (n * 2 <= x.length) n <<= 1; //the whole power of two that fits

  var re = new Float64Array(n),
    im = new Float64Array(n);

  for (var i = 0; i < n; i++) re[i] = x[i];
  fft(re, im, false);

  var gains = bands(n, rate),
    step = Math.round(rate / ENV_HZ),
    m = Math.floor(n / step),
    envs = [],
    analytic = [];

  for (var g of gains) {
    var br = new Float64Array(n),
      bi = new Float64Array(n);

    //positive frequencies only, doubled: the analytic signal
    for (i = 1; i < n / 2; i++) {
      br[i] = 2 * re[i] * g[i];
      bi[i] = 2 * im[i] * g[i];
    }

    fft(br, bi, true);

    var env = new Float64Array(m);

    for (var k = 0; k < m; k++) {
      var s = 0;

      for (i = k * step; i < (k + 1) * step; i++)
        s += Math.sqrt(br[i] * br[i] + bi[i] * bi[i]);
      env[k] = Math.pow(s / step, 0.3);
    }

    envs.push(env);
    if (keep) analytic.push([br, bi]);
  }

  return { envs, envRate: rate / step, step, n, analytic, hz: gains.hz };
}

/**
 * The statistics of a mono sound at `rate`: per band m (mean), cv2
 * (variance over mean squared), skew, kurt of the compressed envelope; the
 * envelopes' correlations between bands; each band's modulation power in
 * octave bands (MODS, Hz), over its variance.
 */
export function stats(x, rate) {
  var e = envelopes(x, rate),
    envs = e.envs,
    envRate = e.envRate,
    m = envs[0].length,
    k,
    b;

  var out = { m: [], cv2: [], skew: [], kurt: [], corr: [], mod: [] };

  for (var env2 of envs) {
    var mu = 0,
      v = 0,
      s3 = 0,
      s4 = 0;

    for (k = 0; k < m; k++) mu += env2[k];
    mu /= m;
    for (k = 0; k < m; k++) {
      var d = env2[k] - mu;

      v += d * d;
      s3 += d * d * d;
      s4 += d * d * d * d;
    }
    v /= m;

    out.m.push(mu);
    out.cv2.push(v / (mu * mu || 1));
    out.skew.push(s3 / m / Math.pow(v || 1, 1.5));
    out.kurt.push(s4 / m / (v * v || 1));
    out.mod.push(modulation(env2, mu, v, envRate));
  }

  for (b = 0; b < BANDS; b++)
    for (var b2 = b + 1; b2 < Math.min(BANDS, b + 9); b2++)
      out.corr.push(pearson(envs[b], envs[b2]));

  return out;
}

//power in octave bands of how an envelope moves, over its variance
function modulation(env, mu, v, envRate) {
  var n = 1;

  while (n < env.length) n <<= 1;

  var re = new Float64Array(n),
    im = new Float64Array(n);

  for (var i = 0; i < env.length; i++) re[i] = env[i] - mu;
  fft(re, im, false);

  return MODS.map(function (f) {
    var p = 0;

    for (i = 1; i < n / 2; i++) {
      var hz = (i * envRate) / n;

      if (hz >= f / Math.SQRT2 && hz < f * Math.SQRT2)
        p += re[i] * re[i] + im[i] * im[i];
    }

    return (2 * p) / (n * env.length * (v || 1));
  });
}

export function pearson(a, b) {
  var n = a.length,
    ma = 0,
    mb = 0,
    ab = 0,
    aa = 0,
    bb = 0;

  for (var i = 0; i < n; i++) {
    ma += a[i];
    mb += b[i];
  }
  ma /= n;
  mb /= n;
  for (i = 0; i < n; i++) {
    ab += (a[i] - ma) * (b[i] - mb);
    aa += (a[i] - ma) ** 2;
    bb += (b[i] - mb) ** 2;
  }

  return ab / Math.sqrt(aa * bb || 1);
}

/**
 * How close b's statistics are to a's, dB by kind (as their synthesis
 * reports it: the reference's power over the difference's): spectrum (the
 * bands' means, each over the loudest), sparsity (cv2, skew, kurt),
 * correlation, modulation; and all of them together.
 */
export function likeness(a, b) {
  var top = Math.max(...a.m),
    snr = (x, y) => {
      var s = 0,
        d = 0;

      for (var i = 0; i < x.length; i++) {
        s += x[i] * x[i];
        d += (x[i] - y[i]) ** 2;
      }

      return 10 * Math.log10(s / (d || 1e-12));
    },
    flat = (o, k) => (k === "mod" ? o.mod.flat() : o[k]),
    topB = Math.max(...b.m),
    out = {
      spectrum: snr(
        a.m.map((v) => v / top),
        b.m.map((v) => v / topB),
      ),
      sparsity:
        (snr(a.cv2, b.cv2) + snr(a.skew, b.skew) + snr(a.kurt, b.kurt)) / 3,
      correlation: snr(a.corr, b.corr),
      modulation: snr(flat(a, "mod"), flat(b, "mod")),
    };

  out.all =
    (out.spectrum + out.sparsity + out.correlation + out.modulation) / 4;

  return out;
}

//a 16-bit PCM wav as mono samples and its rate
export function readWav(file) {
  var buf = fs.readFileSync(file),
    o = 12,
    rate = 0,
    chans = 1,
    bits = 16;

  while (o < buf.length - 8) {
    var id = buf.toString("ascii", o, o + 4),
      size = buf.readUInt32LE(o + 4);

    if (id === "fmt ") {
      chans = buf.readUInt16LE(o + 10);
      rate = buf.readUInt32LE(o + 12);
      bits = buf.readUInt16LE(o + 22);
    } else if (id === "data") {
      var n = Math.floor(size / (chans * (bits / 8))),
        x = new Float32Array(n);

      for (var i = 0; i < n; i++) {
        var s = 0;

        for (var c = 0; c < chans; c++)
          s += buf.readInt16LE(o + 8 + (i * chans + c) * 2) / 32768;
        x[i] = s / chans;
      }

      return { x, rate };
    }

    o += 8 + size + (size & 1);
  }

  throw new Error("no data in " + file);
}

function main() {
  var files = process.argv.slice(2),
    ref = readWav(files[0]),
    a = stats(ref.x, ref.rate),
    rows = [];

  for (var f of files.slice(1)) {
    var w = readWav(f),
      l = likeness(a, stats(w.x, w.rate)),
      row = { sound: f.split("/").pop() };

    for (var k in l) row[k] = l[k].toFixed(1);
    rows.push(row);
  }

  console.log("likeness to", files[0].split("/").pop(), "(dB, more is closer)");
  console.table(rows);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  main();
