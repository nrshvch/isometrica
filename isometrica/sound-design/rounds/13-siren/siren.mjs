/**
 * Round 13 - a police car's siren (OPTIONS.md): the pieces. Each siren is
 * a loop, a whole number of its turns and of its tone's cycles, so it goes
 * round without a seam; mono (a siren is one place - the game pans it).
 * Research: knowledge/siren.md.
 */
import * as D from "../../../src/shared/gen/dsp.js";

var E = Math.E,
  //made at four times the rate, then filtered and taken down: what a
  //clipped wave throws over the top does not fold back as tones going
  //the wrong way
  OVER = 4;

/**
 * Farnell's "RC curve" (Designing Sound, Practical 5: logosc): up as a
 * capacitor charges, 1 - (1 - u)^e, then down as it lets go, slower at
 * the end - over a turn p 0..1, the rise taking `rise` of it (his 0.5).
 */
export function rc(p, rise) {
  return p < rise
    ? 1 - Math.pow(1 - p / rise, E)
    : Math.pow((1 - p) / (1 - rise), E / 2);
}

/**
 * A tone at pitch(t) Hz, t in s through a loop secs long, its wave
 * wave(phase, dt) - made at OVER times the rate and brought down - each
 * sample then through post(x, t) (the horn, the speaker), twice round so
 * the filters have settled and the loop goes round clean. The pitch is
 * nudged (a hair) to a whole number of cycles in the loop.
 */
export function tone(rate, secs, pitch, wave, post) {
  var n = Math.round(secs * rate),
    hi = rate * OVER,
    m = n * OVER,
    cycles = 0,
    i;

  for (i = 0; i < m; i++) cycles += pitch(i / hi) / hi;

  var k = Math.max(1, Math.round(cycles)) / cycles,
    down = [0, 1, 2].map(() => new D.Biquad(hi, "lowpass", rate * 0.4, 0.707)),
    raw = new Float32Array(n),
    phase = 0;

  for (var pass = 0; pass < 2; pass++)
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
 * The loop played on to fill secs, as both ears - for the audition; the
 * game plays the loop itself.
 */
export function fill(loop, rate, secs) {
  var n = Math.max(
      loop.length,
      Math.round(secs / (loop.length / rate)) * loop.length,
    ),
    out = new Float32Array(n);

  for (var i = 0; i < n; i++) out[i] = loop[i % loop.length];

  return [out, out.slice()];
}

/* --- A: the electronic siren (Farnell P5) ------------------------------- */

/**
 * The siren amplifier's tone as Farnell makes it: the same RC curve as a
 * wave (0..1), clipped hard at 0.2 - a pulse with rounded edges - and the
 * horn speaker as his band-pass (1.5 kHz, Q 4); with the speaker's band
 * (J1849: 500-1800 Hz the siren's; nothing heard below 100 or above
 * 5 kHz). Its pitch: lo..hi Hz along the RC curve, a turn every `turn` s.
 *
 * @param o {{lo, hi, turn, rise, turns}}
 */
export function electronic(rate, o) {
  var secs = o.turn * o.turns,
    horn = new D.Biquad(rate, "bandpass", 1500, 4),
    low = new D.Biquad(rate, "highpass", 400, 0.707),
    top = new D.Biquad(rate, "lowpass", 5000, 0.707),
    body = new D.Biquad(rate, "bandpass", 900, 0.9);

  return tone(
    rate,
    secs,
    (t) => o.lo + (o.hi - o.lo) * rc((t / o.turn) % 1, o.rise),
    (p) => Math.min(0.2, rc(p, 0.5)) - 0.16,
    //his horn, and a little of the driver's own body under it
    (x) => top.run(low.run(horn.run(x) * 2.2 + body.run(x) * 0.6)),
  );
}

/* --- B: the two-tone horns (Europe) ------------------------------------- */

/**
 * Two trumpets blown in turn by a compressor, a fourth apart - the German
 * Martinshorn's way (its tones guessed: knowledge/siren.md) - each tone
 * `each` s: a reed's buzz (a narrow pulse) through a trumpet - its bell
 * letting nothing much under 350 Hz out, a brassy ring round 1.1 and
 * 2.4 kHz - pushed a little hard; each blast starting a shade flat as the
 * air comes up, a hair of flutter in the reed, and the compressor's whir
 * under it all.
 *
 * @param o {{lo, hi, each, turns}}
 */
export function twoTone(rnd, rate, o) {
  var secs = o.each * 2 * o.turns,
    flutter = D.wander(rnd, secs, 0.09),
    low = [0, 1].map(() => new D.Biquad(rate, "highpass", 350, 0.8)),
    brass1 = new D.Biquad(rate, "bandpass", 1100, 1.6),
    brass2 = new D.Biquad(rate, "bandpass", 2400, 2),
    top = new D.Biquad(rate, "lowpass", 6500, 0.707),
    whir = D.wander(rnd, secs, 0.02),
    hum = new D.Biquad(rate, "bandpass", 140, 3);

  //which trumpet, and how far into its blast
  function at(t) {
    var u = (t / o.each) % (2 * o.turns),
      k = Math.floor(u);

    return { hi: k % 2 === 1, into: (u - k) * o.each };
  }

  return tone(
    rate,
    secs,
    (t) => {
      var a = at(t),
        f = a.hi ? o.hi : o.lo;

      //flat as the blast starts, up to pitch in a few hundredths
      return (
        f *
        (1 - 0.035 * Math.exp(-a.into / 0.045)) *
        (1 + 0.004 * (flutter(t) - 0.5))
      );
    },
    (p, dt) => D.saw(p, dt) - D.saw((p + 0.82) % 1, dt) - 0.64,
    (x, t) => {
      var a = at(t),
        //each blast comes up in 25 ms and the other dies in 40
        env =
          Math.min(1, a.into / 0.025) *
          (a.into > o.each - 0.04 ? (o.each - a.into) / 0.04 : 1),
        y = low[1].run(low[0].run(x * (0.6 + 0.4 * env)));

      y = y * 0.5 + brass1.run(y) * 1.4 + brass2.run(y) * 0.9;
      y = D.soft(y * 1.8, 1.6);

      //the compressor: a low whir, never off while it blows
      var w = hum.run(D.saw((t * 140 + whir(t) * 3) % 1, 140 / rate) * 0.2);

      return top.run(y) * (0.35 + 0.65 * env) + w * 0.25;
    },
  );
}

/* --- C: the motor siren ------------------------------------------------- */

/**
 * The siren of old (electromechanical, as Federal's Q): a motor spins a
 * rotor whose ports chop the air it blows through the stator's - a puff
 * per port going by, so its pitch is the rotor's speed times its ports.
 * Held on, it winds up; let go, it coasts down on its clutch, slower - the
 * wail is the driver's thumb. Its puffs are rounded pulses (rich in
 * harmonics, a growl when slow), a rush of chopped air over them, the
 * motor's hum at the turns, as loud as it spins fast. The presses: [on,
 * off] s; the top speed's tone in Hz.
 *
 * @param o {{top, up, down, presses, ports}}
 */
export function motor(rnd, rate, o) {
  var secs = o.presses.reduce((s, p) => s + p[0] + p[1], 0),
    n = Math.round(secs * rate),
    speed = new Float32Array(n + 1),
    w = 0;

  //wound up and let go three times round: the third is kept, so the loop
  //ends at the speed it starts at
  for (var round = 0; round < 3; round++) {
    var i = 0;

    for (var p of o.presses)
      for (var phase = 0; phase < 2; phase++) {
        var end = i + Math.round(p[phase] * rate);

        for (; i < end && i < n; i++) {
          w += phase === 0 ? (1 - w) / o.up / rate : -w / o.down / rate;
          if (round === 2) speed[i] = w;
        }
      }
  }
  speed[n] = speed[0];

  //the air's own noise, the same each time round (tone goes round twice)
  var noise = new Float32Array(n + 1);

  var hissing = D.white(rnd);

  for (i = 0; i <= n; i++) noise[i] = hissing();

  //the rotor going round, a whole number of turns in the loop
  var turns = new Float32Array(n + 1),
    sum = 0;

  for (i = 0; i < n; i++) sum += (25 + o.top * speed[i]) / o.ports / rate;
  for (i = 0, w = 0; i <= n; i++) {
    turns[i] = w % 1;
    w += ((25 + o.top * speed[i]) / o.ports / rate) * (Math.round(sum) / sum);
  }

  var at = (t) => speed[Math.min(n, Math.round(t * rate))],
    air = new D.Biquad(rate, "bandpass", 2600, 0.8),
    body = new D.Biquad(rate, "highpass", 120, 0.707),
    top = new D.Biquad(rate, "lowpass", 6000, 0.707),
    hum = new D.Biquad(rate, "lowpass", 400, 0.707);

  return tone(
    rate,
    secs,
    //never quite stopped: the loop is a working siren, not one at rest
    (t) => 25 + o.top * at(t),
    //a puff as each port goes by: a rounded pulse, half the turn open
    (p) => {
      var d = Math.abs(p - 0.5) / 0.28;

      return d < 1 ? Math.pow(Math.cos((d * Math.PI) / 2), 1.6) - 0.36 : -0.36;
    },
    (x, t) => {
      var v = at(t),
        loud = Math.pow(v, 1.3),
        //the air it chops, louder the harder it blows
        hiss =
          air.run(
            noise[Math.min(n, Math.round(t * rate))] *
              (0.6 + 0.8 * Math.max(0, x)),
          ) *
          v *
          v,
        //the rotor going round: a hum at its turns
        turn = turns[Math.min(n, Math.round(t * rate))],
        rumble = hum.run(
          Math.sin(D.TAU * turn) + 0.4 * Math.sin(2 * D.TAU * turn),
        );

      return (
        top.run(body.run(x * loud * 1.4 + hiss * 0.5)) + rumble * loud * 0.06
      );
    },
  );
}
