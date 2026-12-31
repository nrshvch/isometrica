/**
 * A fire, by how big it is - four loops, from one window burning to a
 * church ablaze, which the game fades between as the fire grows and dies
 * (fireBlend), however long that takes. Small, the wood's crackle and
 * nothing else - no flame bed, which is heard as wind or as noise:
 * broadband clicks in short runs, clustered as a real fire's are, most
 * small and a few big, some with a breath of steam after, over a sizzle of
 * tiny ones; all of it coming and going with the flames' flutter. Its
 * numbers were fitted to a real fire's statistics. Bigger, the crackle
 * grows - busier, bigger, lower cracks (timbers, not twigs) - and a deep
 * roar rises under it, moving with it and surging at a building's pace.
 * See packages/isometrica-view/.claude/skills/sound/making.md (The real ones: fire).
 */

import { white, Biquad, ears, seamless, level, seeded, wander } from "./dsp.js";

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

/* ------------------------------------------------------------------------
 * A bigger fire (sound-design round 07)
 * --------------------------------------------------------------------- */

//how big each way is: 0 one window .. 1 a church (MOST windows), by log -
//a church has 22 windows (the big blocks of the old town over 120): its
//fire at its height is the biggest there is
var SIZES = [0, 1 / 3, 2 / 3, 1],
  MOST = 24,
  //how long a bigger one is before it comes round, s
  BIGGER = 24,
  //how loud each way is against a church, dB, as made (each is levelled
  //alike; the game puts this back, fireBlend)
  LOUD = [-14.8, -14, -7.2, 0];

/**
 * The crackle at a size: more of it, bigger pieces more often, the big ones
 * reaching lower, longer runs, a denser sizzle, wider.
 */
export function grown(s) {
  return {
    ...CRACKLE,
    rate: log(CRACKLE.rate, CRACKLE.rate * 6, s),
    tail: lin(CRACKLE.tail, 1.25, s),
    bigHz: log(CRACKLE.bigHz, 280, s),
    bigAt: log(CRACKLE.bigAt, 4, s),
    clicks: lin(CRACKLE.clicks, 4, s),
    spanMs: lin(CRACKLE.spanMs, 130, s),
    sizzle: log(CRACKLE.sizzle, CRACKLE.sizzle * 6, s),
    fizz: lin(CRACKLE.fizz, 0.75, s),
    width: lin(CRACKLE.width, 1, s),
  };
}

/**
 * A big fire's roar under its crackle - not a bed of its own: as loud as
 * the crackle is busy (the gas out of the wood feeds the flames), only
 * under 120 Hz (a rumble, not wind's whoosh), surging at the puffing of a
 * fire a building's size (1.5 / sqrt(D): 10 m, about half a second), and
 * louder the bigger the fire (combustion noise grows with the heat; a big
 * fire's lows outweigh its highs). Seamless round the crackle's loop.
 */
function roar(rnd, rate, ch, size) {
  var n = ch[0].length,
    over = Math.round(0.5 * rate),
    m = n + over,
    w = white(rnd),
    out = [new Float32Array(m), new Float32Array(m)],
    act = 0,
    fast = 1 - Math.exp(-1 / (0.25 * rate)),
    puff = wander(rnd, n / rate, 1 / (2 * lin(1.2, 0.5, size))),
    loud = 2 * Math.pow(size, 1.5),
    shape = [0, 1].map(() => [
      new Biquad(rate, "highpass", 25, 0.7),
      new Biquad(rate, "lowpass", 120, 0.7),
      new Biquad(rate, "lowpass", 120, 0.7),
    ]),
    i,
    busy = (j) => (Math.abs(ch[0][j]) + Math.abs(ch[1][j])) * 20;

  //how busy the crackle is, over a quarter second - from a second before
  for (i = n - rate; i < n; i++) act += fast * (busy(i) - act);

  for (i = 0; i < m; i++) {
    var j = i % n;

    act += fast * (busy(j) - act);

    var g = Math.sqrt(act) * (0.4 + 1.2 * puff(j / rate)) * loud,
      common = w();

    for (var c = 0; c < 2; c++) {
      var y = 0.8 * common + 0.6 * w();

      for (var f of shape[c]) y = f.run(y);
      out[c][i] = y * g;
    }
  }

  return [seamless(out[0], n, over), seamless(out[1], n, over)];
}

/**
 * A fire, by its way: 0 one window's crackle, 1 a room, 2 a house, 3 a
 * church ablaze. Each levelled as the town's hum, which rounds the biggest
 * cracks off a little - as it was heard and picked; LOUD says how much
 * quieter each is in truth.
 */
function fire(rnd, way, rate) {
  return level(unlevelled(rnd, way, rate), 0.12);
}

//a way as made, before it is levelled - what LOUD was measured from
export function unlevelled(rnd, way, rate) {
  if (way === 0) return crackle(rnd, rate, SECONDS, CRACKLE);

  var s = SIZES[way],
    ch = crackle(rnd, rate, BIGGER, grown(s)),
    r = roar(seeded(Math.floor(rnd() * 2147483647)), rate, ch, s);

  for (var c = 0; c < 2; c++)
    for (var i = 0; i < ch[c].length; i++) ch[c][i] += r[c][i];

  return ch;
}

/**
 * How loud each of fire's four ways plays for a fire with `windows` of it
 * ablaze (client/fires Blaze#burns times its windows, a window flaring up
 * and dying down counted as part of one): the two nearest its size, faded at
 * equal power, each as loud as it is against a church - so the sound grows
 * from one window to a church however long the fire takes, and falls back
 * as it dies. 1 window: the crackle alone; under one, the crackle going out
 * with it; MOST or more: a church.
 *
 * @returns {number[]} a gain for each way, 0..1
 */
export function fireBlend(windows) {
  var w = Math.max(0, windows || 0),
    s =
      Math.min(1, Math.log(Math.max(1, w)) / Math.log(MOST)) *
      (SIZES.length - 1),
    a = Math.min(SIZES.length - 2, Math.floor(s)),
    u = s - a,
    out = SIZES.map(() => 0);

  out[a] = Math.cos((u * Math.PI) / 2) * Math.pow(10, LOUD[a] / 20);
  out[a + 1] = Math.sin((u * Math.PI) / 2) * Math.pow(10, LOUD[a + 1] / 20);
  if (w < 1) out[0] *= w;

  return out;
}

export var FIRE_SOUND = {
  loop: true,
  make: fire,
  ways: ["crackle", "a room", "a house", "a church"],
};
