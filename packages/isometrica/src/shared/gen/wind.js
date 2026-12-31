/**
 * The wind over the open north and the desert, as sound-design round 08's C
 * was picked (V9): octaves of noise as loud as a real wind's, between its
 * edges, brighter as it blows harder - a bed going on, and gusts the game
 * scatters over it (WIND; audio/soundman wilds), never coming round.
 * The north blows all the while and gusts often; the desert hardly
 * breathes, and now and then gusts: silence between.
 * See packages/isometrica-view/.claude/skills/sound/making.md (The real ones).
 */
import {
  seeded,
  seedOf,
  between,
  pink,
  wander,
  Biquad,
  seamless,
  level,
  scale,
} from "./dsp.js";
import { clamp } from "shared/scalar";

//a real wind's octaves, Hz and dB (McDermott & Simoncelli's "Wind
//whistling", measured: sound-design/knowledge/wind.md) - and its edges:
//hardly anything under 200 Hz (24 dB an octave), its top falling over
//600 Hz (12), opening to 840 as it blows harder
var OCTAVES = [
  [125, -5],
  [250, 0],
  [500, -2],
  [1000, -5],
  [2000, -6],
  [4000, -10],
];
var EDGES = [200, 600];

//how late the wind gets to the second ear, s
var LAG = 0.35;

/**
 * The places: the bed's wind (how hard on the whole, 0..1, how far either
 * way it wanders and about how often, s; how long a loop of it is, s; how
 * much is always blowing on top; how loud it is, rms) and its gusts (how
 * long, s; how hard at most; how loud the loudest of them peaks, and how
 * loud it is made - GUST_RAW, as it comes out before - so the weak ones
 * stay weak). Each gust a way of `gust`, GUSTS of them a place.
 */
var LOUD = 0.04,
  GUSTS = 8,
  GUST_PEAK = LOUD / 0.12,
  PLACES = [
    {
      place: "north",
      bed: {
        mean: 0.45,
        depth: 0.15,
        every: 6,
        seconds: 47,
        floor: 0.05,
        loud: LOUD,
      },
      gust: { seconds: [5, 12], top: [0.7, 1], raw: 0.3 },
    },
    {
      place: "desert",
      bed: {
        mean: 0.06,
        depth: 0.04,
        every: 8,
        seconds: 41,
        floor: 0,
        loud: LOUD * 0.12,
      },
      gust: { seconds: [4, 9], top: [0.45, 1], raw: 0.29 },
    },
  ];

//how long a gust fades in and out at its ends, s - none heard begins or
//stops on a step
var GUST_EDGE = 0.25;

/**
 * How the game scatters the gusts over each place's bed: the bed's loop,
 * the gusts' names, from one start to the next, s, and how loud, by the
 * loudest; how far either way each is pitched, semitones; how far off the
 * middle it may come from (-1..1); how many of the last are not played
 * again next.
 */
export var WIND = {
  north: { bed: "wind/0", gusts: names(0), every: [5, 11], gain: [0.6, 1] },
  desert: { bed: "wind/1", gusts: names(1), every: [9, 22], gain: [0.4, 1] },
  pitch: 1,
  pan: 0.5,
  avoid: 3,
};

function names(p) {
  var out = [];

  for (var k = 0; k < GUSTS; k++) out.push("gust/" + (p * GUSTS + k));

  return out;
}

/**
 * The bed's wind at t: about `mean`, wandering `depth` either way about
 * every `every` s and a little faster on top - coming round after
 * `seconds`, for a loop.
 */
export function steady(rnd, b) {
  var slow = wander(rnd, b.seconds, b.every),
    quick = wander(rnd, b.seconds, b.every / 5);

  return function (t) {
    return clamp(
      b.mean + b.depth * (2 * slow(t) - 1) + 0.3 * b.depth * (2 * quick(t) - 1),
      0,
      1,
    );
  };
}

/**
 * A gust over `seconds`: up to `top` over a quarter to a half of it, back
 * down slower, swelling on the way and fluttering (Farnell's squall: under
 * 3 Hz). 0 before and after.
 */
export function gusting(rnd, seconds, top) {
  var up = between(rnd, 0.25, 0.45) * seconds,
    flutter = wander(rnd, seconds, between(rnd, 0.25, 0.45)),
    swell = wander(rnd, seconds, between(rnd, 1.2, 2.5));

  return function (t) {
    if (t <= 0 || t >= seconds) return 0;

    var s =
      t < up
        ? (1 - Math.cos((Math.PI * t) / up)) / 2
        : (1 + Math.cos((Math.PI * (t - up)) / (seconds - up))) / 2;

    return clamp(
      top * s * (0.8 + 0.2 * swell(t)) * (0.88 + 0.24 * flutter(t)),
      0,
      1,
    );
  };
}

/**
 * One ear of the wind, n samples, blowing as hard as W(t) (and `floor` on
 * top): each octave wandering a little on its own (a real wind's bands move
 * together only a little, and swell 2-3 dB), all of them with the wind, the
 * higher the more; then its edges.
 */
export function blow(rnd, rate, n, W, floor, seconds) {
  var source = pink(rnd),
    bands = OCTAVES.map(function (o, k) {
      return {
        filter: new Biquad(rate, "bandpass", o[0], 1.4),
        loud: Math.pow(10, o[1] / 20),
        moves: wander(rnd, seconds, between(rnd, 1.5, 4)),
        tilt: 0.6 + 0.15 * k,
        now: 0,
      };
    }),
    low = [
      new Biquad(rate, "highpass", EDGES[0], 0.707),
      new Biquad(rate, "highpass", EDGES[0], 0.707),
    ],
    top = new Biquad(rate, "lowpass", EDGES[1], 0.707),
    out = new Float32Array(n),
    b,
    k;

  for (var i = 0; i < n; i++) {
    if (i % 32 === 0) {
      var t = i / rate,
        s = W(t) + floor;

      for (k = 0; k < bands.length; k++) {
        b = bands[k];
        b.now = b.loud * (0.75 + 0.5 * b.moves(t)) * Math.pow(s, b.tilt);
      }
      top.set("lowpass", EDGES[1] * (0.6 + 0.8 * clamp(s, 0, 1)), 0.707);
    }

    var x = source(),
      y = 0;

    for (k = 0; k < bands.length; k++)
      y += bands[k].filter.run(x) * bands[k].now;

    out[i] = top.run(low[1].run(low[0].run(y)));
  }

  return out;
}

//both ears, each its own noise, the wind reaching the second a moment late
function ears(tag, rate, n, W, floor, seconds) {
  var ch = [];

  for (var side = 0; side < 2; side++)
    ch.push(
      blow(
        seeded(seedOf(tag + " " + side)),
        rate,
        n,
        function (t) {
          return W(t - side * LAG);
        },
        floor,
        seconds,
      ),
    );

  return ch;
}

//the bed of a place: a loop of it, seamless, as loud as `loud`
function bed(rnd, way, rate) {
  var p = PLACES[way],
    b = p.bed,
    tag = "wind " + p.place,
    n = Math.round(b.seconds * rate),
    over = Math.round(1.5 * rate),
    ch = ears(
      tag,
      rate,
      n + over,
      steady(seeded(seedOf(tag + " blowing")), b),
      b.floor,
      b.seconds,
    );

  return level(
    ch.map(function (c) {
      return seamless(c, n, over);
    }),
    b.loud,
  );
}

//a gust of a place, its ends faded: as loud as its strength makes it, the
//loudest a place has peaking at GUST_PEAK
function gust(rnd, way, rate) {
  var p = PLACES[Math.floor(way / GUSTS)],
    g = p.gust,
    tag = "gust " + p.place + " " + (way % GUSTS),
    r = seeded(seedOf(tag)),
    seconds = between(r, g.seconds[0], g.seconds[1]),
    n = Math.round(seconds * rate),
    ch = ears(
      tag,
      rate,
      n,
      gusting(r, seconds, between(r, g.top[0], g.top[1])),
      p.bed.floor,
      seconds,
    ),
    edge = Math.round(GUST_EDGE * rate);

  for (var c = 0; c < 2; c++)
    for (var i = 0; i < edge; i++) {
      var f = (1 - Math.cos((Math.PI * i) / edge)) / 2;

      ch[c][i] *= f;
      ch[c][n - 1 - i] *= f;
    }

  return scale(ch, GUST_PEAK / g.raw);
}

/**
 * The wind as sounds.js lists its sounds: the beds loop; the gusts play
 * once, the north's first.
 */
export var WIND_SOUND = { loop: true, make: bed, ways: ["north", "desert"] };

export var GUST_SOUND = {
  loop: false,
  make: gust,
  ways: names(0)
    .map(function (n, k) {
      return "north " + (k + 1);
    })
    .concat(
      names(1).map(function (n, k) {
        return "desert " + (k + 1);
      }),
    ),
};
