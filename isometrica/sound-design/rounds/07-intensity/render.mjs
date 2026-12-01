/**
 * Round 07 - the fire growing: from one window burning (the crackle as it
 * is, fire/0) to a church ablaze, three ways (OPTIONS.md). Each is rendered
 * as the game would play it live - layers of loops made once, faded by how
 * many windows burn - along a ramp: 1 window to 40 over a minute, then
 * held 20 s. Dry and close.
 *
 * Usage: node sound-design/rounds/07-intensity/render.mjs
 *   writes out/<option>-ramp.wav and prints measures at 1, 5, 15, 40 windows
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import * as D from "../../../src/shared/gen/dsp.js";
import { CRACKLE, crackle } from "../../../src/shared/gen/fire.js";
import { measure, wav } from "../../tools/audition.mjs";

var HERE = path.dirname(fileURLToPath(import.meta.url)),
  RATE = 44100,
  LOOP = 24, //s, each layer's loop
  RAMP = 60, //s, 1 window to MOST
  HOLD = 20,
  MOST = 40, //windows ablaze: a church
  ROAR = Number(process.env.ROAR) || 2; //the roar at a church: its lows about twice its highs

var lin = (a, b, u) => a + (b - a) * u,
  log = (a, b, u) => a * Math.pow(b / a, u);

//windows ablaze at t s, and how big the fire is: 0 one window .. 1 MOST
var windowsAt = (t) => Math.min(MOST, 1 + ((MOST - 1) * t) / RAMP),
  sizeOf = (w) => Math.log(w) / Math.log(MOST);

/**
 * The crackle at a size: more of it, bigger pieces more often, the big ones
 * reaching lower (timbers, not twigs), longer runs, a denser sizzle, wider.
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
 * The roar of a big fire, under its crackle - not a bed of its own: it
 * moves with the crackle (gas out of the wood feeding the flames, which
 * roar the louder), only under 120 Hz (a rumble, not wind's whoosh), and
 * surging at the puffing of a fire the building's size (1.5 / sqrt(D):
 * 10 m, about 0.5 Hz).
 */
function roar(rnd, ch, size) {
  var n = ch[0].length,
    w = D.white(rnd),
    out = [new Float32Array(n), new Float32Array(n)],
    act = 0,
    fast = 1 - Math.exp(-1 / (0.25 * RATE)),
    puff = D.wander(rnd, n / RATE, 1 / (2 * lin(1.2, 0.5, size))),
    shape = [0, 1].map(() => [
      new D.Biquad(RATE, "highpass", 25, 0.7),
      new D.Biquad(RATE, "lowpass", 120, 0.7),
      new D.Biquad(RATE, "lowpass", 120, 0.7),
    ]);

  for (var i = 0; i < n; i++) {
    //how busy the crackle is, over a quarter second
    act += fast * ((Math.abs(ch[0][i]) + Math.abs(ch[1][i])) * 20 - act);

    var g = Math.sqrt(act) * (0.4 + 1.2 * puff(i / RATE)),
      common = w();

    for (var c = 0; c < 2; c++) {
      var y = 0.8 * common + 0.6 * w();

      for (var f of shape[c]) y = f.run(y);
      out[c][i] = y * g;
    }
  }

  return out;
}

//layers made once: the crackle at a few sizes, each with its roar or not
function layers(seed, sizes, withRoar) {
  return sizes.map(function (s, k) {
    var rnd = D.seeded(seed + k),
      ch = crackle(rnd, RATE, LOOP, grown(s));

    if (withRoar && s > 0) {
      var r = roar(rnd, ch, s),
        //how much louder the roar is than the crackle: none small, the lows
        //a few times the highs at a church (a crown fire's are 65 times)
        k2 = ROAR * Math.pow(s, 1.5);

      for (var c = 0; c < 2; c++)
        for (var i = 0; i < ch[c].length; i++) ch[c][i] += r[c][i] * k2;
    }

    return ch;
  });
}

//a loop's sample at t s from offset o, played f times as fast
function at(ch, c, t, o, f) {
  var n = ch[c].length,
    x = ((((t * f + o) * RATE) % n) + n) % n,
    j = Math.floor(x),
    u = x - j;

  return ch[c][j] * (1 - u) + ch[c][(j + 1) % n] * u;
}

var OPTIONS = {
  /**
   * A: more places burning. The crackle as it is, a voice for each window
   * ablaze up to eight, spread across the building, each from its own
   * place in the loop and a hair faster or slower; past eight, louder as
   * more burn (+3 dB a doubling: independent sources). Farnell's whole
   * fire is several of his fires at once.
   */
  A: function () {
    var base = layers(701, [0], false)[0],
      n = Math.round((RAMP + HOLD) * RATE),
      out = [new Float32Array(n), new Float32Array(n)],
      rnd = D.seeded(7001),
      voices = [];

    for (var v = 0; v < 8; v++)
      voices.push({
        offset: rnd() * LOOP,
        rate: lin(0.97, 1.03, rnd()),
        pan: v === 0 ? 0 : (v % 2 ? -1 : 1) * lin(0.15, 0.75, v / 8),
      });

    for (var i = 0; i < n; i++) {
      var t = i / RATE,
        w = windowsAt(t),
        more = Math.sqrt(Math.max(1, w / 8));

      //the first is fire/0 itself, as it is; the others each a point
      out[0][i] += base[0][i % base[0].length] * more;
      out[1][i] += base[1][i % base[1].length] * more;

      for (var vi = 1; vi < voices.length; vi++) {
        var vo = voices[vi],
          on = Math.min(1, Math.max(0, w - vi)), //voice vi in as window vi+1 catches
          e = D.ears(vo.pan);

        if (on <= 0) continue;

        var mono =
          (at(base, 0, t, vo.offset, vo.rate) +
            at(base, 1, t, vo.offset, vo.rate)) /
          2;

        out[0][i] += mono * e[0] * on * more;
        out[1][i] += mono * e[1] * on * more;
      }
    }

    return out;
  },

  //B: bigger wood - the crackle grown, four sizes faded by how many burn
  B: () => fade(layers(702, [0, 1 / 3, 2 / 3, 1], false)),

  //C: B and the roar of a big fire, entering as it grows
  C: () => fade(layers(703, [0, 1 / 3, 2 / 3, 1], true)),
};

//the layers faded by size at equal power, as a blend container does
function fade(ls) {
  var n = Math.round((RAMP + HOLD) * RATE),
    out = [new Float32Array(n), new Float32Array(n)],
    k = ls.length - 1;

  for (var i = 0; i < n; i++) {
    var s = sizeOf(windowsAt(i / RATE)) * k,
      a = Math.min(k - 1, Math.floor(s)),
      u = s - a;

    for (var c = 0; c < 2; c++)
      out[c][i] =
        ls[a][c][i % ls[a][c].length] * Math.cos((u * Math.PI) / 2) +
        ls[a + 1][c][i % ls[a + 1][c].length] * Math.sin((u * Math.PI) / 2);
  }

  return out;
}

function main() {
  var out = path.join(HERE, "out"),
    rows = [];

  fs.mkdirSync(out, { recursive: true });

  for (var name in OPTIONS) {
    var ch = OPTIONS[name](),
      held = Math.round(RAMP * RATE);

    //levelled as fire/0 is, by the church ablaze: there at the town's hum,
    //the biggest cracks rounded off over 0.7 (dsp.level)
    D.scale(ch, 0.12 / D.rms(ch.map((x) => x.subarray(held))));
    for (var c of ch)
      for (var i = 0; i < c.length; i++) {
        var x = c[i];

        if (Math.abs(x) > 0.7)
          c[i] =
            Math.sign(x) * (0.7 + 0.29 * Math.tanh((Math.abs(x) - 0.7) / 0.29));
      }
    wav(ch, path.join(out, name + "-ramp.wav"));

    for (var w of [1, 5, 15, 40]) {
      var t = w >= MOST ? RAMP + HOLD / 2 : ((w - 1) / (MOST - 1)) * RAMP,
        a = Math.max(0, Math.round((w === 1 ? 0 : t - 2) * RATE)),
        b = Math.round((w === 1 ? 3 : t + 2) * RATE),
        m = measure(
          ch.map((x) => x.slice(a, b)),
          false,
        );

      rows.push({
        option: name,
        windows: w,
        rms: m.rms,
        crest: m.crest,
        "low/mid/high": m.low + "/" + m.mid + "/" + m.high,
        width: m.width,
      });
    }
  }

  console.table(rows);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
