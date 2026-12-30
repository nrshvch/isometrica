/**
 * The far north's storm whistling, as sound-design round 14 was picked
 * (V15: A and C, taken in turns): the plain wind (wind.js, V9) blowing
 * harder, and over it aeolian tones - the wind shedding off thin edges at
 * f = St U / d, its pitch the wind's speed, as loud as U^3, each a narrow
 * band of noise (never a sine), gliding as the wind reaches it.
 * `whistle/0` and `squall/0-7` are A, three whistles near; `whistle/1` and
 * `squall/8-15` C, a dozen all round, most far. POLAR is how the game
 * scatters them. See packages/isometrica/.claude/skills/sound/making.md.
 */
import {
  seeded,
  seedOf,
  between,
  white,
  wander,
  Biquad,
  seamless,
  level,
  scale,
  rms,
} from "./dsp.js";
import { steady, gusting, blow } from "./wind.js";

function clamp(x) {
  return x < 0 ? 0 : x > 1 ? 1 : x;
}

function smooth(x) {
  x = clamp(x);
  return x * x * (3 - 2 * x);
}

//the wind's speed from its strength W 0..1, m/s: a storm's 6 to a
//katabatic's 34 (120 km/h)
function speed(W) {
  return 6 + 28 * W;
}

var ST = 0.2,
  U_TOP = speed(1),
  //the plain wind's floor under it (wind.js), how late the second ear hears it
  FLOOR = 0.05,
  LAG = 0.35;

//the storm all the while, harder than the arctic's (wind.js north 0.45);
//its gusts; how loud the bed is (as wind.js's beds), how loud the loudest
//gust of a kind peaks over it and how loud it comes out before (measured)
var BED = { mean: 0.55, depth: 0.15, every: 6, seconds: 47 },
  GUST = { seconds: [6, 14], top: [0.75, 1] },
  GUSTS = 8,
  LOUD = 0.04,
  GUST_PEAK = LOUD / 0.12,
  GUST_EDGE = 0.25;

//A: three edges near, thin to thick: d (m), how late each hears the wind,
//where it is, how much its own turbulence moves it, how loud, from what
//speed (m/s) it sounds
var NEAR = [
  { d: 0.003, lag: 0.2, pan: -0.45, turb: 0.03, loud: 1, from: 13 },
  { d: 0.0045, lag: 0.7, pan: 0.5, turb: 0.035, loud: 0.8, from: 11 },
  { d: 0.0065, lag: 1.2, pan: 0.1, turb: 0.04, loud: 0.6, from: 10 },
];

//C: a dozen all round, most far (far: quieter and duller) - none leading
function field() {
  var rnd = seeded(seedOf("polar whistle field")),
    out = [];

  for (var k = 0; k < 12; k++)
    out.push({
      d: between(rnd, 0.0022, 0.006),
      lag: between(rnd, 0, 3),
      pan: between(rnd, -0.95, 0.95),
      turb: between(rnd, 0.025, 0.05),
      far: between(rnd, 0.2, 0.9),
      loud: between(rnd, 0.35, 1),
      from: between(rnd, 9, 16),
    });

  return out;
}

//the kinds: their seeds' tag, edges, how narrow a tone, the drag's tone,
//how loud the whistles are over the wind at full, the loudest gust's raw peak
var KINDS = [
  { tag: "A", edges: NEAR, q: 30, drag: 0.12, over: 0.9, raw: 4.166 },
  { tag: "C", edges: field(), q: 24, drag: 0.1, over: 1, raw: 4.198 },
];

/**
 * One whistle: noise through two band-passes at its pitch, the drag's tone
 * at twice it, `drag` as loud; levelled once so `run` gives rms ~1.
 */
function Tone(rnd, rate, q, drag) {
  this.w = white(rnd);
  this.q = q;
  this.drag = drag;
  this.a = new Biquad(rate, "bandpass", 1000, q);
  this.b = new Biquad(rate, "bandpass", 1000, q);
  this.c = new Biquad(rate, "bandpass", 2000, q);
  this.d = new Biquad(rate, "bandpass", 2000, q);

  var s = 0;

  for (var i = 0; i < rate; i++) {
    var y = this.b.run(this.a.run(this.w()));

    s += y * y;
  }
  this.k = 1 / Math.sqrt(s / rate);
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
 * An edge's pitch and loudness at t: the wind as it reaches it (late by its
 * lag, smoothed over ~0.3 s - a tone glides, it does not flutter), moved a
 * few % by its own turbulence (never a regular vibrato), silent under its
 * own speed.
 */
function shed(e, W, t) {
  var w = W(t - e.lag);

  e.felt = e.felt === undefined ? w : e.felt + 0.0025 * (w - e.felt);

  var U =
      speed(e.felt) *
      (1 +
        0.3 * e.turb * (2 * e.wobble(t) - 1) +
        e.turb * (2 * e.drift(t) - 1)),
    on = smooth((U - e.from) / 6);

  e.tone.set((ST * U) / e.d);
  e.to = on * Math.pow(U / U_TOP, 3) * e.loud;
}

//the whistles blowing as hard as W(t), both ears: each edge a point, panned
function whistles(rnd, rate, n, W, seconds, kind) {
  var es = kind.edges.map(function (e) {
      var p = ((e.pan || 0) + 1) * (Math.PI / 4);

      return {
        lag: e.lag,
        d: e.d,
        turb: e.turb,
        loud: e.loud,
        from: e.from,
        tone: new Tone(rnd, rate, kind.q, kind.drag),
        wobble: wander(rnd, seconds, between(rnd, 0.5, 0.9)),
        drift: wander(rnd, seconds, between(rnd, 1.5, 4)),
        dull: new Biquad(rate, "lowpass", 6000 - 4500 * (e.far || 0), 0.707),
        l: Math.cos(p),
        r: Math.sin(p),
        now: 0,
        to: 0,
      };
    }),
    L = new Float32Array(n),
    R = new Float32Array(n);

  for (var i = 0; i < n; i++) {
    if (i % 32 === 0)
      for (var k = 0; k < es.length; k++) shed(es[k], W, i / rate);

    for (k = 0; k < es.length; k++) {
      var e = es[k];

      e.now += 0.004 * (e.to - e.now);

      var y = e.dull.run(e.tone.run()) * e.now;

      L[i] += y * e.l;
      R[i] += y * e.r;
    }
  }

  return [L, R];
}

//the plain wind, both ears, each its own noise
function wind(tag, rate, n, W, seconds) {
  var ch = [];

  for (var side = 0; side < 2; side++)
    ch.push(
      blow(
        seeded(seedOf(tag + " wind " + side)),
        rate,
        n,
        function (t) {
          return W(t - side * LAG);
        },
        FLOOR,
        seconds,
      ),
    );

  return ch;
}

//how loud the wind and the whistles of a kind are at full: 2 s of each
var calibrated = {};

function calibrate(kind, rate) {
  var key = kind.tag + " " + rate;

  if (calibrated[key]) return calibrated[key];

  var full = function () {
      return 1;
    },
    n = 2 * rate,
    w = wind("calibrate", rate, n, full, 2),
    h = whistles(seeded(seedOf("calibrate")), rate, n, full, 2, kind);

  return (calibrated[key] = {
    wind: 1 / rms(w),
    whistle: 1 / Math.max(1e-9, rms(h)),
  });
}

//the storm blowing as hard as W(t): the wind and the whistles over it
function storm(tag, rate, n, W, seconds, kind) {
  var k = calibrate(kind, rate),
    w = wind(tag, rate, n, W, seconds),
    h = whistles(seeded(seedOf(tag + " whistles")), rate, n, W, seconds, kind);

  return [0, 1].map(function (c) {
    var x = new Float32Array(n);

    for (var i = 0; i < n; i++)
      x[i] = w[c][i] * k.wind + h[c][i] * k.whistle * kind.over;

    return x;
  });
}

//the bed of a kind: a loop of it, seamless, as loud as LOUD
function bed(rnd, way, rate) {
  var kind = KINDS[way],
    tag = kind.tag + " bed",
    n = Math.round(BED.seconds * rate),
    over = Math.round(1.5 * rate),
    W = steady(seeded(seedOf(tag)), BED),
    ch = storm(tag, rate, n + over, W, BED.seconds, kind);

  return level(
    ch.map(function (c) {
      return seamless(c, n, over);
    }),
    LOUD,
  );
}

/**
 * A gust of a kind, its ends faded: as round 14 drew them, one after
 * another from one seed - the loudest of a kind peaking at GUST_PEAK.
 */
function gust(rnd, way, rate) {
  var kind = KINDS[Math.floor(way / GUSTS)],
    r = seeded(seedOf(kind.tag + " gusts")),
    seconds,
    g;

  for (var k = 0; k <= way % GUSTS; k++) {
    seconds = between(r, GUST.seconds[0], GUST.seconds[1]);
    g = gusting(r, seconds, between(r, GUST.top[0], GUST.top[1]));
  }

  var n = Math.round(seconds * rate),
    ch = storm(kind.tag + " gust " + (way % GUSTS), rate, n, g, seconds, kind),
    edge = Math.round(GUST_EDGE * rate);

  for (var c = 0; c < 2; c++)
    for (var i = 0; i < edge; i++) {
      ch[c][i] *= i / edge;
      ch[c][n - 1 - i] *= i / edge;
    }

  return scale(ch, GUST_PEAK / kind.raw);
}

function names(p) {
  var out = [];

  for (var k = 0; k < GUSTS; k++) out.push("squall/" + (p * GUSTS + k));

  return out;
}

/**
 * How the game has the far north (soundman polar): the two kinds' beds and
 * gusts; one kind held for a while (`hold`, s), then handed to the other
 * over `turn` s; from one gust to the next, s, how loud by the loudest;
 * pitched not at all (the pitch is the wind's), panned a little. How cold
 * it starts and is full (°C, core/climate heat: the north's zone starts at
 * -29, the middle of the world's edges are -49).
 */
export var POLAR = {
  beds: ["whistle/0", "whistle/1"],
  gusts: [names(0), names(1)],
  hold: [60, 150],
  turn: 15,
  every: [5, 11],
  gain: [0.6, 1],
  pan: 0.4,
  avoid: 3,
  cold: [-27, -45],
};

export var WHISTLE_SOUND = {
  loop: true,
  make: bed,
  ways: ["near", "all round"],
};

export var SQUALL_SOUND = {
  loop: false,
  make: gust,
  ways: names(0)
    .map(function (n, k) {
      return "near " + (k + 1);
    })
    .concat(
      names(1).map(function (n, k) {
        return "all round " + (k + 1);
      }),
    ),
};
