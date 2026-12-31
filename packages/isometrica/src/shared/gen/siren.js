/**
 * A police car's siren, as sound-design round 13's B was picked (V14): the
 * European two-tone horns - two trumpets a fourth apart (440 / 587 Hz)
 * blown in turn by a compressor, 0.65 s each, every blast catching a shade
 * flat, the compressor's whir under it. A loop of six turns, a whole number
 * of its tone's cycles, so it goes round without a seam; the same in both
 * ears, dry and still (the game pans it, and bends it as the car goes by
 * through the distance model: audio/soundman sirens, distance BEND).
 * See packages/isometrica-view/.claude/skills/sound/making.md (The real ones: sirens).
 */
import { wander, Biquad, saw, soft, level } from "./dsp.js";

var LO = 440,
  HI = 587,
  EACH = 0.65,
  TURNS = 6,
  //made at four times the rate, then filtered and taken down: what the
  //clipped reed throws over the top does not fold back as tones going the
  //wrong way
  OVER = 4;

/**
 * A tone at pitch(t) Hz through a loop secs long, its wave wave(phase,
 * dt) - made at OVER times the rate and brought down - each sample then
 * through post(x, t), twice round so the filters have settled and the loop
 * goes round clean. The pitch is nudged (a hair) to a whole number of
 * cycles in the loop.
 */
function tone(rate, secs, pitch, wave, post) {
  var n = Math.round(secs * rate),
    hi = rate * OVER,
    m = n * OVER,
    cycles = 0,
    i;

  for (i = 0; i < m; i++) cycles += pitch(i / hi) / hi;

  var k = Math.max(1, Math.round(cycles)) / cycles,
    down = [0, 1, 2].map(function () {
      return new Biquad(hi, "lowpass", rate * 0.4, 0.707);
    }),
    raw = new Float32Array(n),
    phase = 0,
    pass;

  for (pass = 0; pass < 2; pass++)
    for (i = 0; i < m; i++) {
      var dt = (pitch(i / hi) * k) / hi;

      phase = (phase + dt) % 1;

      var x = wave(phase, dt);

      for (var f = 0; f < down.length; f++) x = down[f].run(x);
      if (pass === 1 && i % OVER === 0) raw[i / OVER] = x;
    }

  var out = new Float32Array(n);

  for (pass = 0; pass < 2; pass++)
    for (i = 0; i < n; i++) {
      var y = post(raw[i], i / rate);

      if (pass === 1) out[i] = y;
    }

  return out;
}

/**
 * The two trumpets: a reed's buzz (a narrow pulse) through a trumpet - its
 * bell letting little under 350 Hz out, a brassy ring round 1.1 and
 * 2.4 kHz - pushed a little hard; a hair of flutter in the reed.
 */
function twoTone(rnd, rate) {
  var secs = EACH * 2 * TURNS,
    flutter = wander(rnd, secs, 0.09),
    low = [0, 1].map(function () {
      return new Biquad(rate, "highpass", 350, 0.8);
    }),
    brass1 = new Biquad(rate, "bandpass", 1100, 1.6),
    brass2 = new Biquad(rate, "bandpass", 2400, 2),
    top = new Biquad(rate, "lowpass", 6500, 0.707),
    whir = wander(rnd, secs, 0.02),
    hum = new Biquad(rate, "bandpass", 140, 3);

  //which trumpet, and how far into its blast
  function at(t) {
    var u = (t / EACH) % (2 * TURNS),
      k = Math.floor(u);

    return { hi: k % 2 === 1, into: (u - k) * EACH };
  }

  return tone(
    rate,
    secs,
    function (t) {
      var a = at(t);

      //flat as the blast starts, up to pitch in a few hundredths
      return (
        (a.hi ? HI : LO) *
        (1 - 0.035 * Math.exp(-a.into / 0.045)) *
        (1 + 0.004 * (flutter(t) - 0.5))
      );
    },
    function (p, dt) {
      return saw(p, dt) - saw((p + 0.82) % 1, dt) - 0.64;
    },
    function (x, t) {
      var a = at(t),
        //each blast comes up in 25 ms and the other dies in 40
        env =
          Math.min(1, a.into / 0.025) *
          (a.into > EACH - 0.04 ? (EACH - a.into) / 0.04 : 1),
        y = low[1].run(low[0].run(x * (0.6 + 0.4 * env)));

      y = y * 0.5 + brass1.run(y) * 1.4 + brass2.run(y) * 0.9;
      y = soft(y * 1.8, 1.6);

      //the compressor: a low whir, never off while it blows
      var w = hum.run(saw((t * 140 + whir(t) * 3) % 1, 140 / rate) * 0.2);

      return top.run(y) * (0.35 + 0.65 * env) + w * 0.25;
    },
  );
}

//levelled as the town's hum and the fire, as it was auditioned
function police(rnd, way, rate) {
  var out = twoTone(rnd, rate);

  return level([out, out.slice()], 0.12);
}

/** The siren as sounds.js lists its sounds: one way, a loop. */
export var POLICE_SOUND = { loop: true, make: police, ways: ["two-tone"] };
