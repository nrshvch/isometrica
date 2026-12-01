/**
 * Round 05 - distance by volume and filters only (V3: no reverb, no
 * echoes, nothing added - the city is open). Three curves of the same two
 * things, each Web Audio as the game would run it, a few nodes a voice and
 * nothing shared (OPTIONS.md; why: knowledge/spatial.md). tools/live.mjs
 * renders it in a browser.
 *
 * new Model(ctx, out); model.voice(source); voice.set(d, pan, at) - d 0 all
 * the way in (no distance) .. 1 from the sky.
 *
 * Web Audio's low- and high-pass Q is in dB: -3.01 is Butterworth (no
 * bump at the cutoff), lower is gentler.
 */

var log = (a, b, u) => a * Math.pow(b / a, u),
  TC = 0.08, //how fast a voice follows the camera, s (setTargetAtTime)
  BUTTERWORTH = -3.01;

/**
 * The air's absorption, dB a metre, at f Hz - ISO 9613-1, at 20 C and 50%
 * humidity, at sea level (checked against the standard's table).
 */
export function air(f, T = 293.15, hr = 50) {
  var T0 = 293.15,
    psat = Math.pow(10, -6.8346 * Math.pow(273.16 / T, 1.261) + 4.6151),
    h = hr * psat,
    frO = 24 + (4.04e4 * h * (0.02 + h)) / (0.391 + h),
    frN =
      Math.pow(T / T0, -0.5) *
      (9 + 280 * h * Math.exp(-4.17 * (Math.pow(T / T0, -1 / 3) - 1)));

  return (
    8.686 *
    f *
    f *
    (1.84e-11 * Math.pow(T / T0, 0.5) +
      Math.pow(T / T0, -2.5) *
        ((0.01275 * Math.exp(-2239.1 / T)) / (frO + (f * f) / frO) +
          (0.1068 * Math.exp(-3352 / T)) / (frN + (f * f) / frN)))
  );
}

//the camera's distance, m, for d: beside it zoomed in, 400 m from the sky
export var metres = (d) => 4 * Math.pow(100, d);

//a biquad's loss in dB at f (RBJ's cookbook, as Web Audio computes them)
function loss(type, f0, gainDb, qDb, f, rate) {
  var w0 = (2 * Math.PI * f0) / rate,
    cos = Math.cos(w0),
    sin = Math.sin(w0),
    b0,
    b1,
    b2,
    a0,
    a1,
    a2;

  if (type === "lowpass") {
    var alpha = sin / (2 * Math.pow(10, qDb / 20));

    b0 = (1 - cos) / 2;
    b1 = 1 - cos;
    b2 = b0;
    a0 = 1 + alpha;
    a1 = -2 * cos;
    a2 = 1 - alpha;
  } else {
    var A = Math.pow(10, gainDb / 40),
      al = (sin / 2) * Math.SQRT2,
      sq = 2 * Math.sqrt(A) * al;

    b0 = A * (A + 1 + (A - 1) * cos + sq);
    b1 = -2 * A * (A - 1 + (A + 1) * cos);
    b2 = A * (A + 1 + (A - 1) * cos - sq);
    a0 = A + 1 - (A - 1) * cos + sq;
    a1 = 2 * (A - 1 - (A + 1) * cos);
    a2 = A + 1 - (A - 1) * cos - sq;
  }

  var w = (2 * Math.PI * f) / rate,
    nr = b0 + b1 * Math.cos(w) + b2 * Math.cos(2 * w),
    ni = -b1 * Math.sin(w) - b2 * Math.sin(2 * w),
    dr = a0 + a1 * Math.cos(w) + a2 * Math.cos(2 * w),
    di = -a1 * Math.sin(w) - a2 * Math.sin(2 * w);

  return -10 * Math.log10((nr * nr + ni * ni) / (dr * dr + di * di));
}

/* ------------------------------------------------------------------------
 * A - the air, as physics has it
 * --------------------------------------------------------------------- */

var TEST = [500, 1000, 2000, 3000, 4000, 6000, 8000, 11000, 16000];

/**
 * Per voice: the level falling 3 dB a doubling of the distance (half what
 * physics gives: distance is heard compressed - Zahorik), the air taking
 * each frequency as ISO 9613-1 has it - two filters (a low-pass and a
 * high shelf) fitted to its curve at each distance, the highs going first
 * and fastest - and the sound closing to a point beyond a few metres.
 */
export function Air(ctx, out) {
  this.ctx = ctx;
  this.out = out;
  this.table = [];

  //the two filters fitted to the air's curve, every 2% of d
  for (var k = 0; k <= 50; k++) {
    var r = metres(k / 50),
      //past 40 dB is silence: no use chasing the air's 146 dB at 16 kHz
      want = TEST.map((f) => Math.min(40, air(f) * r)),
      best = null;

    for (var fc = 600; fc <= 20000; fc *= 1.08)
      for (var g = 0; g >= -48; g -= 2) {
        var err = 0;

        for (var i = 0; i < TEST.length; i++) {
          var got =
            loss("lowpass", fc, 0, -6.02, TEST[i], ctx.sampleRate) +
            loss("highshelf", 6000, g, 0, TEST[i], ctx.sampleRate);

          err += (got - want[i]) ** 2;
        }

        if (!best || err < best.err) best = { err, fc, g };
      }

    this.table.push(best);
  }
}

Air.prototype.voice = function (src) {
  var ctx = this.ctx,
    table = this.table,
    gain = ctx.createGain(),
    lp = ctx.createBiquadFilter(),
    shelf = ctx.createBiquadFilter(),
    w = width(ctx),
    pan = ctx.createStereoPanner();

  lp.type = "lowpass";
  lp.Q.value = -6.02;
  shelf.type = "highshelf";
  shelf.frequency.value = 6000;
  src.connect(lp).connect(shelf).connect(gain).connect(w.input);
  w.output.connect(pan).connect(this.out);

  return {
    set: function (d, p, at) {
      var r = metres(d),
        fit = table[Math.round(Math.max(0, Math.min(1, d)) * 50)];

      gain.gain.setTargetAtTime(Math.pow(4 / r, 0.5), at, TC);
      lp.frequency.setTargetAtTime(Math.min(20000, fit.fc), at, TC);
      shelf.gain.setTargetAtTime(fit.g, at, TC);
      w.set(Math.min(1, Math.max(0.1, 8 / r)), at, TC);
      pan.pan.setTargetAtTime(p * Math.min(0.8, 0.3 + r / 200), at, TC);
    },
  };
};

/* ------------------------------------------------------------------------
 * B - the air, as games have it
 * --------------------------------------------------------------------- */

/**
 * Per voice: a volume curve (Unreal's "natural sound": about -12 dB far)
 * and one low-pass sweeping down on a log scale, 16 kHz to 1.2 kHz -
 * stronger than the air, and from the first step out, so the distance
 * reads at a glance. The stereo as it is.
 */
export function Games(ctx, out) {
  this.ctx = ctx;
  this.out = out;
}

Games.prototype.voice = function (src) {
  var ctx = this.ctx,
    gain = ctx.createGain(),
    lp = ctx.createBiquadFilter(),
    pan = ctx.createStereoPanner();

  lp.type = "lowpass";
  lp.Q.value = BUTTERWORTH;
  src.connect(lp).connect(gain).connect(pan).connect(this.out);

  return {
    set: function (d, p, at) {
      gain.gain.setTargetAtTime(
        Math.pow(10, (-12 * Math.pow(d, 0.8)) / 20),
        at,
        TC,
      );
      lp.frequency.setTargetAtTime(log(16000, 1200, d), at, TC);
      pan.pan.setTargetAtTime(p * (0.4 + 0.6 * d), at, TC);
    },
  };
};

/* ------------------------------------------------------------------------
 * C - smaller and fainter
 * --------------------------------------------------------------------- */

/**
 * Per voice: fainter (-15 dB far), duller (a low-pass to 2.5 kHz) and
 * smaller: a high-pass rising to 300 Hz takes its body, and its stereo
 * closes to one point - Unreal's advice for a sound that should feel less
 * big and less dominant far off.
 */
export function Smaller(ctx, out) {
  this.ctx = ctx;
  this.out = out;
}

Smaller.prototype.voice = function (src) {
  var ctx = this.ctx,
    gain = ctx.createGain(),
    lp = ctx.createBiquadFilter(),
    hp = ctx.createBiquadFilter(),
    w = width(ctx),
    pan = ctx.createStereoPanner();

  lp.type = "lowpass";
  lp.Q.value = BUTTERWORTH;
  hp.type = "highpass";
  hp.Q.value = BUTTERWORTH;
  src.connect(hp).connect(lp).connect(gain).connect(w.input);
  w.output.connect(pan).connect(this.out);

  return {
    set: function (d, p, at) {
      gain.gain.setTargetAtTime(
        Math.pow(10, (-15 * Math.pow(d, 0.8)) / 20),
        at,
        TC,
      );
      lp.frequency.setTargetAtTime(log(16000, 2500, d), at, TC);
      hp.frequency.setTargetAtTime(log(20, 300, d), at, TC);
      w.set(1 - d, at, TC);
      pan.pan.setTargetAtTime(p * (0.4 + 0.6 * d), at, TC);
    },
  };
};

//a voice's width: mid and side apart, side turned down
function width(ctx) {
  var split = ctx.createChannelSplitter(2),
    merge = ctx.createChannelMerger(2),
    input = ctx.createGain(),
    mid = ctx.createGain(),
    side = ctx.createGain(),
    inv = ctx.createGain(),
    sideL = ctx.createGain(),
    sideR = ctx.createGain();

  input.channelCountMode = "explicit";
  input.channelCount = 2;
  input.connect(split);
  mid.gain.value = 0.5;
  side.gain.value = 0.5;
  inv.gain.value = -1;
  split.connect(mid, 0);
  split.connect(mid, 1);
  split.connect(side, 0);
  split.connect(inv, 1);
  inv.connect(side);
  side.connect(sideL);
  side.connect(sideR);
  mid.connect(merge, 0, 0);
  mid.connect(merge, 0, 1);
  sideL.connect(merge, 0, 0);
  sideR.connect(merge, 0, 1);

  return {
    input,
    output: merge,
    set: function (v, at, tc) {
      sideL.gain.setTargetAtTime(v, at, tc);
      sideR.gain.setTargetAtTime(-v, at, tc);
    },
  };
}

export var MODELS = { A: Air, B: Games, C: Smaller };
