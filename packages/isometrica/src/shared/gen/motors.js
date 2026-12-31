/**
 * The cars' engines: a light car's petrol four, a van's small diesel, a
 * bus's or lorry's big diesel six - each made a sample at a time from how
 * fast it turns and how hard it pulls, live in the game (a car near the
 * camera, audio/motor.worklet), and as a drive for the lab.
 * Sound-design round 10's C (V11). See
 * packages/isometrica-view/.claude/skills/sound/making.md (The real ones).
 */

import { between, white, Biquad } from "./dsp.js";

/**
 * The engines: cylinders; rpm idling, cruising in top gear at the car's own
 * speed, and where it changes up; litres; the exhaust's length, m; how
 * much of a diesel it is (its knock); how many gears it goes through in
 * town, and how much faster each one down turns the engine; how fast it
 * gets up to speed (of its cruise, a second), how long a gear change
 * takes, s; how fast the engine follows, s; and how loud it is made, for
 * cruising to be as loud as the town's hum (rms 0.12; measured, the mean
 * of a few cars of each).
 */
export var MOTORS = {
  petrol: {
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
    loud: 1.32,
  },
  van: {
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
    loud: 1.29,
  },
  big: {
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
    loud: 1.06,
  },
};

//how much louder pulling hard than idling
export function pulls(load) {
  return 0.45 + 0.55 * load;
}

/**
 * From how fast a car goes (u: 0 standing .. 1 its own cruise) to how fast
 * its engine turns and how hard it pulls: up through the gears pulling
 * away - no faster than the engine pulls, however quickly the car gets
 * going - a moment off the throttle at each change, down them braking,
 * idling standing. Stepped every so often; rpm and load out.
 */
export function Gearbox(m) {
  this.m = m;
  this.gear = 1;
  //the speed as the engine has it
  this.u = 0;
  this.rpm = m.idle;
  this.load = 0.12;
  this.changing = 0;
}

Gearbox.prototype.ratio = function (g) {
  return this.m.cruise * Math.pow(this.m.step, this.m.gears - g);
};

//already going at u: in the gear for it, cruising
Gearbox.prototype.at = function (u) {
  var m = this.m;

  this.u = u;
  this.gear = m.gears;
  while (this.gear > 1 && u * this.ratio(this.gear) < m.idle * 1.3) this.gear--;
  this.rpm = Math.max(m.idle, u * this.ratio(this.gear));
  this.load = u < 0.02 ? 0.12 : 0.35;
};

Gearbox.prototype.step = function (speed, dt) {
  if (!(dt > 0)) return;

  var m = this.m,
    u =
      speed > this.u
        ? Math.min(speed, this.u + m.accel * dt)
        : Math.max(speed, this.u - 1.5 * dt),
    a = (u - this.u) / dt,
    want;

  this.u = u;

  if (u < 0.02) {
    this.gear = 1;
    want = 0.12;
  } else if (a > 0.02) want = Math.min(1, 0.6 + (0.4 * a) / m.accel);
  else if (a < -0.02) want = 0.03;
  else want = 0.35;

  //up a gear pulling hard, or sooner going easy; down one slowing
  var turns = u * this.ratio(this.gear),
    easy = a < 0.05 && u * this.ratio(this.gear + 1) > m.idle * 1.5;

  if (this.changing <= 0) {
    if (a >= 0 && this.gear < m.gears && (turns > m.shift || easy)) {
      this.gear++;
      this.changing = m.change;
    } else if (turns < m.idle * 1.15 && this.gear > 1 && u > 0.02) {
      this.gear--;
      this.changing = m.change * 0.6;
    }
  }

  var target = Math.max(u * this.ratio(this.gear), m.idle);

  //pulling away: the clutch slips, the engine a little over idle
  if (this.gear === 1 && want > 0.5)
    target = Math.max(target, m.idle * (1.25 + 0.2 * want));

  if (this.changing > 0) {
    this.changing -= dt;
    want = 0.05;
  }

  this.rpm += (target - this.rpm) * (1 - Math.exp(-dt / m.inertia));
  this.load += (want - this.load) * (1 - Math.exp(-dt / 0.06));
};

//normal-ish chance: the sum of three uniforms, -1..1 about
function gauss(rnd) {
  return (rnd() + rnd() + rnd() - 1.5) / 0.5;
}

/**
 * An engine as its events, as the fire is its crackle: each firing a grain
 * of noise - the gas rushing out - shaped by a fast rise and a few ms'
 * fall, through the exhaust's few broad resonances (fixed in Hz, so the
 * engine's pitch moves through them, as a real pipe's), with the pulse's
 * push under it; a diesel's grains each start with a click in every band
 * (its combustion, 1-3 kHz and up). No pitched oscillator, nothing
 * ringing: the pitch is only the firings' rhythm - each cylinder a little
 * early or late, never two firings quite alike.
 *
 * @returns {function(number, number): number} (rpm, load 0..1) → the next
 *          sample, mono, dry, as loud as `loud` makes it cruising
 */
export function motor(rnd, rate, m) {
  var N = m.cyl,
    noise = white(rnd),
    diesel = m.diesel,
    big = Math.pow(m.litres / 1.4, 0.3),
    offs = [],
    i;

  for (i = 0; i < N; i++) offs.push(between(rnd, -0.05, 0.05));

  var ka = Math.exp(-1 / (0.0007 * rate)),
    kb = Math.exp(-1 / (0.006 * big * rate)),
    kc = Math.exp(-1 / (0.0006 * rate)),
    //the pipe's resonances, broad: its own, the silencer's, a higher one
    f0 = 500 / (2 * m.pipe),
    bands = [
      [f0, 1.1, 1],
      [f0 * 3.3, 1.3, 0.55],
      [diesel ? 700 : 900, 1, 0.3],
    ].map(function (b) {
      return { bp: new Biquad(rate, "bandpass", b[0], b[1]), g: b[2] };
    }),
    push = new Biquad(rate, "lowpass", 90 / Math.sqrt(big), 0.7),
    click = new Biquad(rate, "highpass", 900, 0.7),
    top = new Biquad(rate, "lowpass", diesel ? 3500 : 2500, 0.7),
    hp = new Biquad(rate, "highpass", 25, 0.7),
    next = 0,
    at = offs[0] / N,
    P = 0,
    ea = 0,
    eb = 0,
    ec = 0;

  return function (rpm, load) {
    P += rpm / 120 / rate;

    //each cylinder in its turn
    while (P >= at) {
      var amp = 1 + (diesel ? 0.08 : 0.06 + 0.1 * (1 - load)) * gauss(rnd);

      ea += amp;
      eb += amp;
      ec += diesel * (0.7 + 0.3 * (1 - load)) * (1 + 0.3 * gauss(rnd));

      next++;
      if (next === N) {
        next = 0;
        P -= 1;
      }
      at = (next + offs[next]) / N;
    }

    ea *= ka;
    eb *= kb;
    ec *= kc;

    var env = eb - ea,
      gas = noise() * env * (0.7 + 0.5 * load),
      x = 0;

    for (var k = 0; k < bands.length; k++)
      x += bands[k].bp.run(gas) * bands[k].g;

    var y = x * 4 + push.run(env) * 0.5 + click.run(noise() * ec) * 2;

    return hp.run(top.run(y)) * m.loud;
  };
}

/**
 * A drive, for the lab and the previews: idling, pulling away up through
 * the gears, cruising, braking, idling again - as the game plays a car
 * near the camera, zoomed all the way in.
 */
function drive(rnd, way, rate) {
  var m = MOTORS[["petrol", "van", "big"][way]],
    run = motor(rnd, rate, m),
    box = new Gearbox(m),
    secs = 2 + 1 / m.accel + 3 + 2.5,
    n = Math.round(secs * rate),
    out = new Float32Array(n),
    step = 64,
    dt = step / rate;

  for (var i = 0; i < n; i += step) {
    var t = i / rate;

    box.step(t < 2 || t > secs - 4 ? 0 : 1, dt);

    var k = pulls(box.load);

    for (var j = i; j < i + step && j < n; j++)
      out[j] = run(box.rpm, box.load) * k;
  }

  //pulling hard goes over 1 now and then: the game's limiter takes it, the lab has none
  var top = out.reduce(function (a, x) {
    return Math.max(a, Math.abs(x));
  }, 0);

  if (top > 0.9) for (i = 0; i < n; i++) out[i] *= 0.9 / top;

  return [out, Float32Array.from(out)];
}

/**
 * The engines as sounds.js lists its sounds: for the lab and the
 * previews - in the game each is made live (motor.worklet).
 */
export var MOTOR_SOUND = {
  loop: false,
  make: drive,
  ways: ["a light car, petrol", "a van, diesel", "a bus or a lorry, diesel"],
};
