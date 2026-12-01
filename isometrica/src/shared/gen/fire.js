/**
 * A fire's crackle - the wood's and nothing else: no flame bed, which is
 * heard as wind or as noise. Broadband clicks in short runs, clustered as
 * a real fire's are, most small and a few big, some with a breath of steam
 * after, over a sizzle of tiny ones; all of it coming and going with the
 * flames' flutter, though the flames themselves are not heard. Its numbers
 * were fitted to a real fire's statistics. Loops.
 * See isometrica/.claude/skills/sound/making.md (The real ones: fire).
 */

import { white, Biquad, ears, seamless, level } from "./dsp.js";

/**
 * The crackle's numbers (sound-design rounds 02 and 06: fitted to a real
 * fire's statistics, the flames and hiss then taken out).
 */
export var CRACKLE = {
  //the flames' flutter - lapping: how fast at most, how much (log-normal)
  flutterHz: 14.2,
  flutter: 0.564,
  //how much the crackle follows it (gas out of the wood feeds the flames)
  couple: 0.244,
  //crackles a second when nothing has just cracked; how many more each one
  //brings on average, and for how long (a Hawkes process)
  rate: 13.1,
  cluster: 0.489,
  clusterMs: 400,
  //Pareto: how many are big
  tail: 1.6,
  //clicks in a crackle on average, over how long; how short each click is
  clicks: 2.04,
  spanMs: 78.1,
  decayMs: [0.504, 5.75],
  //what of a small crackle below this is lost; a big one reaches down to
  //bigHz, and is big from bigAt (Pareto sizes start at 1)
  crackleHz: 1630,
  bigHz: 1250,
  bigAt: 10.4,
  crackle: 1.22,
  //how many have a breath of steam after, how long, how loud
  fizz: 0.57,
  fizzMs: [7.9, 24.4],
  fizzGain: 0.147,
  //the sizzle: tiny clicks a second, too many to hear apart
  sizzle: 323,
  sizzleHz: 2830,
  sizzleGain: 0.0611,
  //how far apart the crackles are, left to right; nothing above top, Hz
  width: 0.7,
  top: 9000,
};

//how long it is before it comes round, s (as long as the town's hum)
var SECONDS = 36;

var lin = (a, b, u) => a + (b - a) * u,
  log = (a, b, u) => a * Math.pow(b / a, u);

/**
 * The crackle, `secs` long, stereo, seamless.
 */
export function crackle(rnd, rate, secs, p) {
  var n = Math.round(secs * rate),
    over = Math.round(0.5 * rate),
    m = n + over,
    w = white(rnd),
    small = [new Float32Array(m), new Float32Array(m)],
    big = [new Float32Array(m), new Float32Array(m)],
    tiny = [new Float32Array(m), new Float32Array(m)],
    lap = flutter(w, rate, m, p),
    i,
    k,
    c;

  //a click of noise decaying in a fraction of a ms to a few; a big one
  //goes to its own, lower-reaching, filter
  function click(at, a, e) {
    var tau = log(p.decayMs[0], p.decayMs[1], rnd()) / 1000,
      len = Math.min(m - at, Math.round(tau * rate * 7)),
      b = Math.min(1, (a - 1) / p.bigAt);

    for (var j = 0; j < len; j++) {
      var v = w() * a * Math.exp(-j / (tau * rate));

      small[0][at + j] += v * e[0] * (1 - b);
      small[1][at + j] += v * e[1] * (1 - b);
      big[0][at + j] += v * e[0] * b;
      big[1][at + j] += v * e[1] * b;
    }
  }

  //the crackles: each makes more likely for a while (excite); each a run
  //of clicks, the first the strongest; some with a breath of steam
  var excite = 0,
    keep = Math.exp(-1 / ((p.clusterMs / 1000) * rate)),
    jump = p.cluster / (p.clusterMs / 1000),
    span = (p.spanMs / 1000) * rate;

  for (i = 0; i < n; i++) {
    excite *= keep;
    if (rnd() >= ((p.rate + excite) * Math.pow(lap[i], p.couple)) / rate)
      continue;

    excite += jump;

    var a = Math.min(60, Math.pow(1 - rnd(), -1 / p.tail)),
      e = ears((2 * rnd() - 1) * p.width),
      clicks = 1 + Math.floor(-Math.log(1 - rnd()) * Math.max(0, p.clicks - 1));

    click(i, a, e);
    for (k = 1; k < clicks; k++) {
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

        small[0][i + k] += fv * e[0];
        small[1][i + k] += fv * e[1];
      }
    }
  }

  //the sizzle, as the flames go
  for (i = 0; i < m; i++) {
    if (rnd() >= (p.sizzle * lap[i]) / rate) continue;

    var sz = rnd() * p.sizzleGain,
      se = ears((2 * rnd() - 1) * p.width),
      sl = Math.min(m - i, Math.round(0.0015 * rate));

    for (k = 0; k < sl; k++) {
      var sv = w() * sz * Math.exp(-k / (0.0003 * rate));

      tiny[0][i + k] += sv * se[0];
      tiny[1][i + k] += sv * se[1];
    }
  }

  //little low down: the bursts are small and fast; nothing above top
  var out = [];

  for (c = 0; c < 2; c++) {
    var hp = [
        new Biquad(rate, "highpass", p.crackleHz, 0.6),
        new Biquad(rate, "highpass", p.crackleHz, 0.6),
      ],
      hpBig = new Biquad(rate, "highpass", p.bigHz, 0.6),
      hpTiny = new Biquad(rate, "highpass", p.sizzleHz, 0.7),
      top = [
        new Biquad(rate, "lowpass", p.top, 0.7),
        new Biquad(rate, "lowpass", p.top, 0.7),
      ],
      ch = new Float32Array(m);

    for (i = 0; i < m; i++) {
      var x =
        (hp[1].run(hp[0].run(small[c][i])) + hpBig.run(big[c][i])) *
          p.crackle *
          0.05 +
        hpTiny.run(tiny[c][i]) * 0.05;

      ch[i] = top[1].run(top[0].run(x));
    }

    out.push(seamless(ch, n, over));
  }

  return out;
}

/**
 * The flames' flutter, log-normal around 1: many small tongues of flame
 * each puffing at 1.5 / sqrt(D) Hz, together a noise as fast as flutterHz
 * at the most.
 */
function flutter(w, rate, m, p) {
  var out = new Float32Array(m),
    lp = new Biquad(rate, "lowpass", p.flutterHz, 0.7),
    hp = new Biquad(rate, "highpass", 0.7, 0.7),
    sum = 0,
    i;

  for (i = 0; i < m; i++) {
    out[i] = hp.run(lp.run(w()));
    sum += out[i] * out[i];
  }

  var k = Math.sqrt(m / (sum || 1));

  for (i = 0; i < m; i++)
    out[i] = Math.exp(p.flutter * out[i] * k - (p.flutter * p.flutter) / 2);

  return out;
}

/**
 * A fire, by its way: 0 its crackle. Levelled as the town's hum, which
 * rounds the biggest cracks off a little - as it was heard and picked.
 */
function fire(rnd, way, rate) {
  return level(crackle(rnd, rate, SECONDS, CRACKLE), 0.12);
}

export var FIRE_SOUND = { loop: true, make: fire, ways: ["crackle"] };
