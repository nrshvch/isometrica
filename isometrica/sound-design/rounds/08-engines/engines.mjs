/**
 * Round 08 - the cars' own engines: three ways of making one (OPTIONS.md),
 * each for the three engines asked for - a light car's petrol four, a
 * van's small diesel, a bus's or lorry's big diesel six. Each is made a
 * sample at a time from how fast the engine turns (rpm) and how hard it
 * pulls (load, 0..1), as the game would run it live for each car near the
 * camera. Research: knowledge/vehicles.md.
 */
import * as D from "../../../src/shared/gen/dsp.js";

var TAU = Math.PI * 2;

/**
 * The engines: cylinders; rpm idling, cruising in top gear at the car's own
 * speed, and where it changes up; litres; the exhaust's length, m; how
 * much of a diesel it is (its knock); how many gears it goes through in
 * town, and how much faster each one down turns the engine; how fast it
 * gets up to speed (of its cruise, a second), how long a gear change
 * takes, s; and how fast the engine follows, s.
 */
export var ENGINES = {
  petrol: {
    about: "a light car's petrol four, 1.4 l",
    cyl: 4,
    idle: 820,
    cruise: 2300,
    shift: 3000,
    litres: 1.4,
    pipe: 3,
    diesel: 0,
    gears: 3,
    step: 1.7,
    accel: 0.4,
    change: 0.25,
    inertia: 0.07,
  },
  van: {
    about: "a van's diesel four, 2.3 l",
    cyl: 4,
    idle: 780,
    cruise: 1900,
    shift: 2600,
    litres: 2.3,
    pipe: 3.5,
    diesel: 0.6,
    gears: 3,
    step: 1.6,
    accel: 0.3,
    change: 0.35,
    inertia: 0.1,
  },
  big: {
    about: "a bus's or a lorry's diesel six, 9 l",
    cyl: 6,
    idle: 600,
    cruise: 1350,
    shift: 1850,
    litres: 9,
    pipe: 5,
    diesel: 1,
    gears: 3,
    step: 1.45,
    accel: 0.22,
    change: 0.45,
    inertia: 0.16,
  },
};

/**
 * From how fast a vehicle goes (u, 0 standing .. 1 its cruise) to how fast
 * its engine turns and how hard it pulls: up through the gears pulling
 * away, a moment off the throttle at each change, down them braking,
 * idling standing. Stepped every so often (dt s); rpm and load out.
 */
export function Gearbox(e) {
  this.e = e;
  this.gear = 1;
  this.u = 0;
  this.rpm = e.idle;
  this.load = 0.12;
  this.changing = 0;
}

Gearbox.prototype.ratio = function (g) {
  return this.e.cruise * Math.pow(this.e.step, this.e.gears - g);
};

Gearbox.prototype.step = function (u, dt) {
  var e = this.e,
    a = (u - this.u) / dt,
    want;

  this.u = u;

  if (u < 0.02) {
    this.gear = 1;
    want = 0.12;
  } else if (a > 0.02) want = Math.min(1, 0.6 + (0.4 * a) / e.accel);
  else if (a < -0.02) want = 0.03;
  else want = 0.35;

  //up a gear pulling hard, or sooner going easy; down one slowing
  var turns = u * this.ratio(this.gear),
    easy = a < 0.05 && u * this.ratio(this.gear + 1) > e.idle * 1.5;

  if (this.changing <= 0) {
    if (a >= 0 && this.gear < e.gears && (turns > e.shift || easy)) {
      this.gear++;
      this.changing = e.change;
    } else if (turns < e.idle * 1.15 && this.gear > 1 && u > 0.02) {
      this.gear--;
      this.changing = e.change * 0.6;
    }
  }

  var target = Math.max(u * this.ratio(this.gear), e.idle);

  //pulling away: the clutch slips, the engine a little over idle
  if (this.gear === 1 && want > 0.5)
    target = Math.max(target, e.idle * (1.25 + 0.2 * want));

  if (this.changing > 0) {
    this.changing -= dt;
    want = 0.05;
  }

  var k = 1 - Math.exp(-dt / e.inertia),
    l = 1 - Math.exp(-dt / 0.06);

  this.rpm += (target - this.rpm) * k;
  this.load += (want - this.load) * l;
};

/* ------------------------------------------------------------------------
 * Pieces
 * --------------------------------------------------------------------- */

//a delay line read a fractional number of samples back
function Delay(n) {
  this.buf = new Float32Array(n);
  this.n = n;
  this.w = 0;
}

Delay.prototype.write = function (x) {
  this.buf[this.w] = x;
  this.w = this.w + 1 === this.n ? 0 : this.w + 1;
};

Delay.prototype.read = function (d) {
  if (d < 1) d = 1;
  if (d > this.n - 2) d = this.n - 2;

  var p = this.w - d;

  if (p < 0) p += this.n;

  var i = Math.floor(p),
    f = p - i,
    j = i + 1 === this.n ? 0 : i + 1;

  return this.buf[i] * (1 - f) + this.buf[j] * f;
};

//normal-ish chance: the sum of three uniforms, -1..1 about
function gauss(rnd) {
  return (rnd() + rnd() + rnd() - 1.5) / 0.5;
}

function frac(x) {
  return x - Math.floor(x);
}

/* ------------------------------------------------------------------------
 * A - Farnell's engine (Designing Sound, ch. 45 "Cars", fig. 45.8)
 * --------------------------------------------------------------------- */

/**
 * As the book has it (the SuperCollider port), its numbers kept: the
 * four-stroke cycle a phasor; each cylinder a pulse 1/(1+(k cos)^2),
 * sharper slow, its phase and sharpness jittered by noise; a parabola once
 * a cycle; three overtones off the phasor; all into a ring of four delays
 * - the exhaust - whose lengths warp within each cycle. Made for more
 * cylinders, longer pipes and sharper diesel pulses; the overtones a
 * little brighter pulling.
 */
function farnell(rnd, rate, e) {
  var N = e.cyl,
    white = D.white(rnd),
    lp1 = new D.OnePole(rate, 20),
    lp2 = new D.OnePole(rate, 20),
    jitA = new Delay(Math.ceil(0.04 * rate)),
    jitB = new Delay(Math.ceil(0.04 * rate)),
    hist = new Delay(Math.ceil(0.08 * rate)),
    hp4 = new D.OnePole(rate, 4),
    hp30 = new D.OnePole(rate, 30),
    hpA = new D.OnePole(rate, 200),
    hpB = new D.OnePole(rate, 200),
    fmLp = new D.OnePole(rate, 0.2),
    wg = [0, 1, 2, 3].map(() => new Delay(Math.ceil(0.1 * rate))),
    size = e.pipe / 3,
    sharp = 6 * e.diesel,
    ms = rate / 1000,
    LEN = [0.2, 0.5, 0.3, 0.7].map((x) => x * 40 * ms * size),
    TRANS = [20, 30, 45].map((x) => x * ms),
    OPH = [0.25, 0.35, 0.5],
    OFR = [0.3, 0.47, 0.38],
    OAMP = [0.1, 0.2, 0.2],
    G = [4 * N, 2 * N, N],
    p = 0;

  return function (rpm, load) {
    var s = rpm / 3600;

    p += rpm / 120 / rate;
    if (p >= 1) p -= 1;
    hist.write(p);

    var n = lp2.run(lp1.run(white()));

    jitA.write(n * 0.5);
    jitB.write(n * 30);

    //the cylinders
    var cyl = 0,
      i;

    for (i = 0; i < N; i++) {
      var tap = (5 + (20 * i) / Math.max(1, N - 1)) * ms,
        x =
          Math.cos(TAU * (p + jitA.read(tap) - i / N)) *
          (jitB.read(tap) + (1 - s) * 15 + 7 + sharp);

      cyl += 1 / (x * x + 1);
    }

    cyl *= 0.8;

    var four = cyl - hp4.run(cyl);

    //once a cycle, a parabola
    var q = hist.read(15 * ms) - 0.5,
      par = (1 - 4 * q * q) * 2.7;

    par -= hp30.run(par);

    //the warp
    var pre1 = Math.cos(TAU * hist.read(40 * ms)),
      pre2 = fmLp.run(s * 0.67),
      fm1 = (1 - pre1) * pre2 + 0.5,
      fm2 = pre2 * pre1 + 0.5;

    //the overtones
    var ov = [0, 0, 0],
      bright = 0.6 + 0.6 * load;

    for (i = 0; i < 3; i++) {
      var drive = frac(hist.read(TRANS[i]) * G[i]),
        th = OPH[i],
        v = ((Math.max(drive, th) - th) / (1 - th)) * (OFR[i] * 12 * th),
        w = frac(v) - 0.5;

      ov[i] = (1 - 4 * w * w) * 0.5 * (1 - drive) * OAMP[i] * 12 * bright;
    }

    //the waveguide: a ring of four delays, one place in it fed back less
    var e1b = wg[0].read(LEN[0] * fm1),
      e2b = wg[1].read(LEN[1] * fm1),
      e2a = wg[2].read(LEN[2] * fm2),
      e1a = wg[3].read(LEN[3] * fm1);

    wg[0].write(e2a + ov[0]);
    wg[1].write(e1b + ov[1]);
    wg[3].write(e2b + ov[2]);
    wg[2].write(e1a * 0.35 + par);

    var warp = e1b + e2b + e2a + e1a;

    warp -= hpA.run(warp);
    warp -= hpB.run(warp);

    return (warp + four) * 0.5;
  };
}

/* ------------------------------------------------------------------------
 * B - pressure pulses through the pipes
 * --------------------------------------------------------------------- */

/**
 * Physically informed (Baldan et al. 2015; Doerfler & Wyse 2026): each
 * cylinder in its turn lets out a slug of hot gas - a pressure pulse
 * rising fast and dying in a few ms, a little different each time, rough
 * with turbulence as it pulls - through the manifold and the exhaust pipe
 * (Karplus-Strong resonators, their lengths the pipes'), the silencer
 * (a low-pass) and out of the tail pipe (radiation: a high-pass). A
 * diesel's block clatters at each firing - a click in every band 1-3 kHz,
 * most at idle and light load - and thumps; its turbo whistles faintly as
 * it pulls.
 */
function pipes(rnd, rate, e) {
  var N = e.cyl,
    white = D.white(rnd),
    c = 500,
    diesel = e.diesel,
    offs = [],
    i;

  for (i = 0; i < N; i++) offs.push(D.between(rnd, -0.05, 0.05));

  var ta = diesel ? 0.00035 : 0.0006,
    tb = 0.0035 * Math.pow(e.litres / 1.4, 0.35),
    ka = Math.exp(-1 / (ta * rate)),
    kb = Math.exp(-1 / (tb * rate)),
    kk = Math.exp(-1 / (0.0008 * rate)),
    Lm = rate / (c / (2 * (0.45 + 0.08 * e.litres))),
    Lp = rate / (c / (2 * e.pipe)),
    man = new Delay(Math.ceil(Lm + 4)),
    pipe = new Delay(Math.ceil(Lp + 4)),
    silencer = new D.Biquad(rate, "lowpass", diesel ? 900 : 1200, 0.6),
    silencer2 = new D.Biquad(rate, "lowpass", diesel ? 1400 : 1800, 0.6),
    knock1 = new D.Biquad(rate, "bandpass", 1500, 0.8),
    knock2 = new D.Biquad(rate, "bandpass", 2600, 0.9),
    thud = new D.Biquad(rate, "lowpass", 160, 0.7),
    intake = new D.Biquad(rate, "bandpass", 1700, 0.7),
    hp = new D.Biquad(rate, "highpass", 25, 0.7),
    hunt = new D.OnePole(rate, 1.5),
    boost = 0,
    kBoost = 1 - Math.exp(-1 / (0.8 * rate)),
    whistle = 0,
    cycle = 0,
    next = 0,
    at = offs[0] / N,
    P = 0,
    ea = 0,
    eb = 0,
    kn = 0,
    last = 0,
    out = { exhaust: 0, block: 0 };

  var run = function (rpm, load) {
    //an idling engine hunts a little about its speed
    var f = (rpm / 120) * (1 + 0.012 * hunt.run(white()) * (1 - load));

    P += f / rate;

    //each cylinder in turn, a little early or late, never quite the same
    while (P >= cycle + at) {
      var cov = diesel ? 0.06 : 0.05 + 0.1 * (1 - load),
        amp = 1 + cov * gauss(rnd);

      ea += amp;
      eb += amp;
      kn += diesel * (0.65 + 0.35 * (1 - load)) * (1 + 0.3 * gauss(rnd));

      next++;
      if (next === N) {
        next = 0;
        cycle++;
      }
      at = (next + offs[next]) / N;
    }

    ea *= ka;
    eb *= kb;

    var pulse = eb - ea,
      gas = pulse * (1 + (0.5 + 0.9 * load) * white()),
      m = gas + 0.3 * (0.5 * man.read(Lm) + 0.5 * man.read(Lm + 1));

    man.write(m);

    var y = m + 0.55 * (0.55 * pipe.read(Lp) + 0.45 * pipe.read(Lp + 1));

    pipe.write(y);

    var muffled = silencer2.run(silencer.run(y)),
      exhaust = (muffled - last) * 40;

    last = muffled;

    //the block: a diesel's clatter and thump
    kn *= kk;

    var noise = white() * kn,
      block = diesel
        ? (knock1.run(noise) + 0.7 * knock2.run(noise)) * 1.8 +
          thud.run(pulse) * 0.08
        : 0;

    //the turbo spooling up as it pulls, a faint whistle
    boost += (load * Math.min(1, rpm / e.shift) - boost) * kBoost;
    whistle += (2200 + 3000 * boost) / rate;
    if (whistle >= 1) whistle -= 1;

    var turbo = diesel * Math.sin(TAU * whistle) * boost * boost * 0.004,
      //a petrol engine breathing in, pulling
      breath = diesel ? 0 : intake.run(white() * pulse) * load * 0.25;

    out.exhaust = exhaust;
    out.block = block;

    return hp.run(exhaust + block + turbo + breath);
  };

  run.parts = out;

  return run;
}

/* ------------------------------------------------------------------------
 * C - grains of gas
 * --------------------------------------------------------------------- */

/**
 * The engine as its events, as the fire is its crackle: each firing a
 * grain of noise - the gas rushing out - shaped by a fast rise and a few
 * ms' fall, through the exhaust's few broad resonances (fixed in Hz, so
 * the engine's pitch moves through them, as a real pipe's), with the
 * pulse's push under it; a diesel's grains start with a click in every
 * band (its combustion). No pitched oscillator and nothing ringing: the
 * pitch is only the firings' rhythm.
 */
function grains(rnd, rate, e) {
  var N = e.cyl,
    white = D.white(rnd),
    diesel = e.diesel,
    big = Math.pow(e.litres / 1.4, 0.3),
    offs = [],
    i;

  for (i = 0; i < N; i++) offs.push(D.between(rnd, -0.05, 0.05));

  var ka = Math.exp(-1 / (0.0007 * rate)),
    kb = Math.exp(-1 / (0.006 * big * rate)),
    kc = Math.exp(-1 / (0.0006 * rate)),
    //the pipe's resonances, broad: its own, the silencer's, a higher one
    f0 = 500 / (2 * e.pipe),
    bands = [
      [f0, 1.1, 1],
      [f0 * 3.3, 1.3, 0.55],
      [diesel ? 700 : 900, 1, 0.3],
    ].map(([f, q, g]) => ({ bp: new D.Biquad(rate, "bandpass", f, q), g: g })),
    push = new D.Biquad(rate, "lowpass", 90 / Math.sqrt(big), 0.7),
    click = new D.Biquad(rate, "highpass", 900, 0.7),
    top = new D.Biquad(rate, "lowpass", diesel ? 3500 : 2500, 0.7),
    hp = new D.Biquad(rate, "highpass", 25, 0.7),
    cycle = 0,
    next = 0,
    at = offs[0] / N,
    P = 0,
    ea = 0,
    eb = 0,
    ec = 0;

  return function (rpm, load) {
    P += rpm / 120 / rate;

    while (P >= cycle + at) {
      var amp = 1 + (diesel ? 0.08 : 0.06 + 0.1 * (1 - load)) * gauss(rnd);

      ea += amp;
      eb += amp;
      ec += diesel * (0.7 + 0.3 * (1 - load)) * (1 + 0.3 * gauss(rnd));

      next++;
      if (next === N) {
        next = 0;
        cycle++;
      }
      at = (next + offs[next]) / N;
    }

    ea *= ka;
    eb *= kb;
    ec *= kc;

    var env = eb - ea,
      gas = white() * env * (0.7 + 0.5 * load),
      x = 0;

    for (i = 0; i < bands.length; i++) x += bands[i].bp.run(gas) * bands[i].g;

    var y = x * 4 + push.run(env) * 0.5 + click.run(white() * ec) * 2;

    return hp.run(top.run(y));
  };
}

/**
 * The options: what each is, whose it is, and its engine made for one of
 * ENGINES - a function (rpm, load) → a sample, dry, mono.
 */
export var OPTIONS = {
  A: {
    about: "Farnell's engine: pulses into a warping waveguide",
    whose: "Farnell, Designing Sound ch. 45 (fig. 45.8), its numbers kept",
    make: farnell,
  },
  B: {
    about: "pressure pulses through the pipes, a diesel's block clattering",
    whose: "Baldan et al. 2015; Doerfler & Wyse 2026 (pulses, Karplus-Strong)",
    make: pipes,
  },
  C: {
    about: "grains of gas through the pipe's broad resonances",
    whose: "a guess after the crackle (V6): the engine as its events",
    make: grains,
  },
};
