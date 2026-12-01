/**
 * Round 03 - the space, live: three ways of putting a dry sound at a
 * distance from the camera with Web Audio, every frame (OPTIONS.md; why each
 * cue: knowledge/spatial.md). Plain Web Audio, as the game would run it;
 * tools/live.mjs renders it in a browser's OfflineAudioContext.
 *
 * Each model: new Model(ctx, out) makes what is shared (a reverb, a bus);
 * model.voice(source) a voice's own chain; voice.set(d, pan, at) moves it -
 * d 0 zoomed all the way in (no distance) .. 1 from the sky.
 */

//a seeded chance, so an impulse response is the same every time
function seeded(seed) {
  return function () {
    seed = (seed + 0x6d2b79f5) | 0;

    var t = Math.imul(seed ^ (seed >>> 15), 1 | seed);

    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;

    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * A room's answer made from numbers: decorrelated noise in each ear dying
 * away, the highs faster than the lows (rt and hfRt, seconds to -60 dB),
 * after predelay; `sparse` 0..1 leaves gaps early on (outdoors the first
 * of it is a few separate echoes, not a wash).
 */
export function impulse(ctx, o) {
  var rate = ctx.sampleRate,
    n = Math.round((o.predelay + o.rt * 1.2) * rate),
    buf = ctx.createBuffer(2, n, rate),
    rnd = seeded(o.seed || 7),
    pre = Math.round(o.predelay * rate);

  for (var c = 0; c < 2; c++) {
    var d = buf.getChannelData(c),
      lo = 0,
      a = 1 - Math.exp((-2 * Math.PI * 2500) / rate);

    for (var i = pre; i < n; i++) {
      var t = (i - pre) / rate,
        x = rnd() * 2 - 1;

      //early on, now and then only: separate echoes thickening into a wash
      if (o.sparse && rnd() > Math.min(1, t / (o.sparse * 0.25) + 0.002)) x = 0;

      lo += a * (x - lo);
      d[i] =
        lo * Math.pow(10, (-3 * t) / o.rt) +
        (x - lo) * Math.pow(10, (-3 * t) / o.hfRt);
    }
  }

  //as loud as the sound sent into it, on the whole
  var e = 0;

  for (c = 0; c < 2; c++) for (var v of buf.getChannelData(c)) e += v * v;
  for (c = 0; c < 2; c++) {
    var ch = buf.getChannelData(c);

    for (i = 0; i < n; i++) ch[i] /= Math.sqrt(e / 2) || 1;
  }

  return buf;
}

//a voice's width: mid and side apart, side turned down
function width(ctx) {
  var split = ctx.createChannelSplitter(2),
    merge = ctx.createChannelMerger(2),
    input = ctx.createGain(),
    mid = ctx.createGain(),
    side = ctx.createGain(),
    sideL = ctx.createGain(),
    sideR = ctx.createGain();

  input.channelCountMode = "explicit";
  input.channelCount = 2;
  input.connect(split);
  mid.gain.value = 0.5;
  side.gain.value = 0.5;
  split.connect(mid, 0);
  split.connect(mid, 1);
  split.connect(side, 0);
  var inv = ctx.createGain();

  inv.gain.value = -1;
  split.connect(inv, 1);
  inv.connect(side);
  side.connect(sideL);
  side.connect(sideR);
  sideR.gain.value = -1;
  mid.connect(merge, 0, 0);
  mid.connect(merge, 0, 1);
  sideL.connect(merge, 0, 0);
  sideR.connect(merge, 0, 1);

  return {
    input,
    output: merge,
    set: function (w, at, tc) {
      sideL.gain.setTargetAtTime(w, at, tc);
      sideR.gain.setTargetAtTime(-w, at, tc);
    },
  };
}

var lin = (a, b, u) => a + (b - a) * u,
  log = (a, b, u) => a * Math.pow(b / a, u),
  TC = 0.08; //how fast a voice follows the camera, s (setTargetAtTime)

/* ------------------------------------------------------------------------
 * A - as the engines do it (Unreal's attenuation, Wwise's curves)
 * --------------------------------------------------------------------- */

/**
 * Per voice: a volume curve, an air-absorption low-pass and a high-pass
 * interpolated by distance (log), the stereo spread closing to a point, and
 * a send to one shared reverb that grows with distance. Close in, within
 * the "non-spatialized radius", the sound is as wide as it is.
 */
export function Engine(ctx, out) {
  this.ctx = ctx;
  this.reverb = ctx.createConvolver();
  this.reverb.normalize = false;
  this.reverb.buffer = impulse(ctx, {
    rt: 0.9,
    hfRt: 0.35,
    predelay: 0.02,
    seed: 3,
  });
  this.reverb.connect(out);
  this.out = out;
}

Engine.prototype.voice = function (src) {
  var ctx = this.ctx,
    gain = ctx.createGain(),
    lp = ctx.createBiquadFilter(),
    hp = ctx.createBiquadFilter(),
    w = width(ctx),
    pan = ctx.createStereoPanner(),
    send = ctx.createGain();

  lp.type = "lowpass";
  lp.Q.value = 0.5;
  hp.type = "highpass";
  hp.Q.value = 0.5;
  src.connect(gain).connect(lp).connect(hp).connect(w.input);
  w.output.connect(pan).connect(this.out);
  hp.connect(send).connect(this.reverb);

  return {
    set: function (d, p, at) {
      //a curve as Unreal's "natural sound": -12 dB far, the filters the rest
      gain.gain.setTargetAtTime(
        Math.pow(10, (-12 * Math.pow(d, 0.8)) / 20),
        at,
        TC,
      );
      lp.frequency.setTargetAtTime(log(18000, 1500, d), at, TC);
      hp.frequency.setTargetAtTime(log(20, 120, d), at, TC);
      w.set(Math.max(0, 1 - Math.max(0, d - 0.15) / 0.6), at, TC);
      pan.pan.setTargetAtTime(p * (0.4 + 0.6 * d), at, TC);
      send.gain.setTargetAtTime(lin(0.04, 0.55, d), at, TC);
    },
  };
};

/* ------------------------------------------------------------------------
 * B - outdoors, as physics has it
 * --------------------------------------------------------------------- */

/**
 * The air's absorption, dB a metre, at f Hz - ISO 9613-1, at 20 C and 50%
 * humidity, at sea level.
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

/**
 * Per voice: distance in metres; the level falling 3 dB a doubling (half
 * of what physics gives: heard distance is compressed - Zahorik); the air
 * taking the highs as ISO 9613-1 has it (a low-pass where it has taken 3 dB,
 * a shelf for what it takes above); the stereo closing to a point. Shared:
 * the town answering - a few separate echoes off the buildings round about
 * (each duller than the last, left and right), then a little thin tail -
 * sent at a level that stays put while the direct sound falls away, so the
 * nearer, the drier, as outdoors.
 */
export function Outdoors(ctx, out) {
  this.ctx = ctx;
  this.out = out;
  this.input = ctx.createGain();

  var taps = [
    [0.013, -7, -0.5, 7000],
    [0.021, -9, 0.6, 6000],
    [0.029, -10, -0.2, 5000],
    [0.041, -12, 0.8, 4200],
    [0.057, -14, -0.7, 3600],
    [0.074, -16, 0.3, 3000],
    [0.097, -18, -0.4, 2600],
    [0.125, -20, 0.5, 2200],
  ];

  for (var [t, db, p, f] of taps) {
    var dl = ctx.createDelay(0.2),
      g = ctx.createGain(),
      lp = ctx.createBiquadFilter(),
      pan = ctx.createStereoPanner();

    dl.delayTime.value = t;
    g.gain.value = Math.pow(10, db / 20);
    lp.type = "lowpass";
    lp.frequency.value = f;
    pan.pan.value = p;
    this.input.connect(dl).connect(lp).connect(g).connect(pan).connect(out);
  }

  var tail = ctx.createConvolver(),
    tg = ctx.createGain();

  tail.normalize = false;
  tail.buffer = impulse(ctx, {
    rt: 1.1,
    hfRt: 0.4,
    predelay: 0.06,
    sparse: 0.5,
    seed: 5,
  });
  tg.gain.value = 0.35;
  this.input.connect(tail).connect(tg).connect(out);
}

Outdoors.prototype.voice = function (src) {
  var ctx = this.ctx,
    gain = ctx.createGain(),
    lp = ctx.createBiquadFilter(),
    shelf = ctx.createBiquadFilter(),
    w = width(ctx),
    pan = ctx.createStereoPanner(),
    send = ctx.createGain();

  lp.type = "lowpass";
  lp.Q.value = 0.6;
  shelf.type = "highshelf";
  shelf.frequency.value = 4000;
  //the echoes come through the same air, but not as much fainter for it
  src.connect(lp).connect(shelf).connect(gain).connect(w.input);
  w.output.connect(pan).connect(this.out);
  shelf.connect(send).connect(this.input);
  send.gain.value = 0.22;

  return {
    set: function (d, p, at) {
      var r = metres(d),
        cut = 20000;

      //where the air has taken 3 dB
      for (var f = 500; f < 20000; f *= 1.05)
        if (air(f) * r > 3) {
          cut = f;
          break;
        }

      gain.gain.setTargetAtTime(Math.pow(4 / r, 0.5), at, TC);
      lp.frequency.setTargetAtTime(Math.min(20000, cut * 1.3), at, TC);
      shelf.gain.setTargetAtTime(-Math.min(30, (air(8000) * r) / 2), at, TC);
      w.set(Math.min(1, Math.max(0.15, 10 / r)), at, TC);
      pan.pan.setTargetAtTime(p * Math.min(0.8, 0.3 + r / 200), at, TC);
    },
  };
};

/* ------------------------------------------------------------------------
 * C - the camera's height mixes it (city builders, top-down games)
 * --------------------------------------------------------------------- */

/**
 * Two buses instead of a chain per voice: near (dry, wide, all of it) and
 * far (narrow, dull, held together by a compressor and laid in a dark,
 * soft wash - where the town's hum lives). A voice is faded from one to
 * the other by its distance, at equal power, and turned down a little.
 */
export function Height(ctx, out) {
  this.ctx = ctx;
  this.near = ctx.createGain();
  this.near.connect(out);

  var far = (this.far = ctx.createGain()),
    w = width(ctx),
    lp = ctx.createBiquadFilter(),
    hp = ctx.createBiquadFilter(),
    comp = ctx.createDynamicsCompressor(),
    wash = ctx.createConvolver(),
    wet = ctx.createGain(),
    dry = ctx.createGain();

  lp.type = "lowpass";
  lp.frequency.value = 2400;
  lp.Q.value = 0.5;
  hp.type = "highpass";
  hp.frequency.value = 90;
  comp.threshold.value = -26;
  comp.ratio.value = 3;
  comp.knee.value = 12;
  comp.attack.value = 0.02;
  comp.release.value = 0.4;
  wash.normalize = false;
  wash.buffer = impulse(ctx, { rt: 1.8, hfRt: 0.5, predelay: 0.035, seed: 9 });
  //the compressor makes up what it takes (the Web Audio one does, always)
  far.gain.value = 0.35;
  wet.gain.value = 0.45;
  dry.gain.value = 0.7;
  far.connect(w.input);
  w.set(0.3, 0, 0.01);
  w.output.connect(lp).connect(hp).connect(comp);
  comp.connect(dry).connect(out);
  comp.connect(wash).connect(wet).connect(out);
}

Height.prototype.voice = function (src) {
  var ctx = this.ctx,
    gain = ctx.createGain(),
    pan = ctx.createStereoPanner(),
    toNear = ctx.createGain(),
    toFar = ctx.createGain();

  src.connect(gain).connect(pan);
  pan.connect(toNear).connect(this.near);
  pan.connect(toFar).connect(this.far);

  return {
    set: function (d, p, at) {
      gain.gain.setTargetAtTime(Math.pow(10, (-9 * d) / 20), at, TC);
      pan.pan.setTargetAtTime(p * (0.3 + 0.5 * d), at, TC);
      toNear.gain.setTargetAtTime(Math.cos((d * Math.PI) / 2), at, TC);
      toFar.gain.setTargetAtTime(Math.sin((d * Math.PI) / 2), at, TC);
    },
  };
};

export var MODELS = { A: Engine, B: Outdoors, C: Height };
