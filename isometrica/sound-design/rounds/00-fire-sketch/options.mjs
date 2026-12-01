/**
 * Round 00 - fire, a sketch made before the program (2026-12-01), from
 * memory of Farnell's three-part model (knowledge/fire.md): a roar, a
 * flutter and a hiss as the body, crackle laid over in clumps, timber
 * snaps. Not yet heard by the owner: see OPTIONS.md.
 */
import * as D from "../../../src/shared/gen/dsp.js";

var rate = 44100;

function band(lo, hi, q = 0.7) {
  const h = new D.Biquad(rate, "highpass", lo, q),
    l = new D.Biquad(rate, "lowpass", hi, q);
  return (x) => l.run(h.run(x));
}

// one crackle: a click of noise ringing briefly at a pitch (a snap of wood/ember)
function crackle(rnd, hz, ms, ring) {
  const n = Math.round((ms / 1000) * rate),
    s = new Float32Array(n),
    f = band(hz * 0.6, hz * 1.6, ring),
    w = D.white(rnd);
  for (let i = 0; i < n; i++) {
    const e = Math.exp((-6 * i) / n);
    s[i] = f(w() * e) * (i < 8 ? i / 8 : 1);
  }
  return s;
}

// a timber crack: sharp transient + low knock + short ring
function snap(rnd, big) {
  const n = Math.round((big ? 0.5 : 0.18) * rate),
    s = new Float32Array(n),
    w = D.white(rnd),
    hi = band(1500, 7000),
    knock = 90 + rnd() * 80;
  for (let i = 0; i < n; i++) {
    const t = i / rate;
    s[i] =
      hi(w()) * Math.exp(-t * 60) +
      Math.sin(D.TAU * knock * t) * Math.exp(-t * (big ? 9 : 25)) * 0.8 +
      w() * Math.exp(-t * 14) * 0.15;
  }
  return s;
}

function scatter(ch, rnd, perSec, make, gain, clump = 0) {
  const n = ch[0].length;
  let t = 0;
  while (true) {
    t += -Math.log(1 - rnd()) / perSec;
    if (rnd() < clump) t -= (0.9 * -Math.log(1 - rnd())) / perSec; // clusters
    const at = Math.round(t * rate);
    if (at >= n) break;
    const g = gain * Math.pow(rnd(), 2.2); // most soft, a few loud
    D.lay(ch, make(), at, rnd() * 1.6 - 0.8, g, true);
  }
}

// the body of a fire: roar (low) + flutter (mid, breathing) + hiss (high)
function body(rnd, secs, o) {
  const n = secs * rate,
    L = new Float32Array(n),
    R = new Float32Array(n);
  for (const [ch, seed] of [
    [L, 1],
    [R, 2],
  ]) {
    const r2 = D.seeded(o.seed * 7 + seed),
      roarN = D.brown(r2),
      midN = D.pink(r2),
      hissN = D.white(r2),
      roarF = band(o.roar[0], o.roar[1]),
      midF = band(o.mid[0], o.mid[1]),
      hissF = band(o.hiss[0], o.hiss[1]),
      gust = D.wander(r2, secs, o.gustEvery),
      flick = D.wander(r2, secs, 0.09);
    for (let i = 0; i < n; i++) {
      const t = i / rate,
        g = 0.55 + 0.9 * gust(t),
        fl = 0.4 + 1.2 * flick(t) * flick(t);
      ch[i] =
        roarF(roarN()) * o.roarG * g +
        midF(midN()) * o.midG * g * fl +
        hissF(hissN()) * o.hissG * (0.6 + 0.6 * fl);
    }
  }
  return [L, R];
}

var OPTIONS = {
  // A: close, woody, campfire-like: soft hiss, lots of small crackle, rare pops
  A: (rnd, secs) => {
    const ch = body(rnd, secs, {
      seed: 11,
      gustEvery: 1.6,
      roar: [60, 400],
      roarG: 0.5,
      mid: [300, 1800],
      midG: 0.5,
      hiss: [3000, 9000],
      hissG: 0.05,
    });
    scatter(
      ch,
      rnd,
      35,
      () => crackle(rnd, 2500 + rnd() * 4000, 3 + rnd() * 6, 2),
      0.9,
      0.5,
    );
    scatter(ch, rnd, 1.2, () => crackle(rnd, 800 + rnd() * 900, 25, 3), 1.4);
    return ch;
  },
  // B: a house going: heavy breathing roar, crackle in bursts, timber snaps
  B: (rnd, secs) => {
    const ch = body(rnd, secs, {
      seed: 23,
      gustEvery: 0.9,
      roar: [40, 300],
      roarG: 1.1,
      mid: [200, 1200],
      midG: 0.8,
      hiss: [2500, 8000],
      hissG: 0.035,
    });
    scatter(
      ch,
      rnd,
      22,
      () => crackle(rnd, 1800 + rnd() * 3500, 4 + rnd() * 10, 1.5),
      0.8,
      0.75,
    );
    scatter(ch, rnd, 0.6, () => snap(rnd, rnd() < 0.3), 1.0);
    return ch;
  },
  // C: a blaze: wind-like roar with gusts, dense fine crackle texture, rare collapse thud
  C: (rnd, secs) => {
    const ch = body(rnd, secs, {
      seed: 37,
      gustEvery: 2.5,
      roar: [30, 600],
      roarG: 1.4,
      mid: [400, 2500],
      midG: 0.6,
      hiss: [4000, 12000],
      hissG: 0.06,
    });
    scatter(
      ch,
      rnd,
      120,
      () => crackle(rnd, 3000 + rnd() * 5000, 2 + rnd() * 3, 1),
      0.5,
    );
    scatter(
      ch,
      rnd,
      0.8,
      () => crackle(rnd, 1200 + rnd() * 1500, 15, 2.5),
      1.0,
      0.4,
    );
    scatter(ch, rnd, 0.15, () => snap(rnd, true), 1.3);
    return ch;
  },
};

function option(about, f) {
  return {
    about: about,
    make: function (rnd, secs, r) {
      rate = r;
      return f(rnd, secs);
    },
  };
}

export default {
  name: "fire",
  kind: "loop",
  rms: 0.12,
  options: {
    A: option("woody campfire: fine crackle in clumps, rare pops", OPTIONS.A),
    B: option(
      "house going: breathing roar, crackle bursts, timber snaps",
      OPTIONS.B,
    ),
    C: option(
      "blaze: wind-like gusting roar, dense crackle, rare collapse thud",
      OPTIONS.C,
    ),
  },
};
