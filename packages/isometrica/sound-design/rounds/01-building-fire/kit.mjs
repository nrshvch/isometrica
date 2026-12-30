/**
 * Round 01's pieces: the parts of a building on fire, each made dry and
 * close (the distance model adds the rest). The models and whose they are:
 * knowledge/fire.md; how they are played together: tools/scatter.mjs.
 */
import * as D from "../../../src/shared/gen/dsp.js";

export var lin = (a, b, u) => a + (b - a) * u;
export var log = (a, b, u) => a * Math.pow(b / a, u);

var buf = (rate, secs) =>
  new Float32Array(Math.max(1, Math.round(secs * rate)));

//b into a from sample `at`, times g
export function mix(a, b, at, g = 1) {
  for (var i = 0, j = at; i < b.length && j < a.length; i++, j++)
    if (j >= 0) a[j] += b[i] * g;

  return a;
}

export function norm(s, to = 1) {
  var m = 0;

  for (var i = 0; i < s.length; i++) m = Math.max(m, Math.abs(s[i]));
  if (m > 0) for (i = 0; i < s.length; i++) s[i] *= to / m;

  return s;
}

/**
 * Something struck: a click of noise a few ms long rings two resonances of
 * the thing (the second inharmonic, as a stick or a plate has) for `ring`
 * seconds - Cook's PhISEM sound event, a decaying burst of noise through
 * resonance filters. `click` how much of the bare burst is heard.
 */
export function hit(rnd, rate, hz, ring, o = {}) {
  var n = Math.round((ring + 0.01) * rate),
    a = new Float32Array(n),
    c = new Float32Array(n),
    w = D.white(rnd),
    burst = Math.max(
      2,
      Math.round(rate * (o.burst || lin(0.0006, 0.002, rnd()))),
    ),
    q = Math.max(0.8, (Math.PI * hz * ring) / 6.9),
    r1 = new D.Biquad(rate, "bandpass", hz, q),
    r2 = new D.Biquad(
      rate,
      "bandpass",
      hz * (o.ratio || lin(2.3, 2.9, rnd())),
      q * 0.6,
    ),
    hp = new D.Biquad(rate, "highpass", o.clickHp || 1200, 0.7),
    click = o.click ?? 0.35;

  for (var i = 0; i < n; i++) {
    var x = i < burst ? w() * (1 - i / burst) : 0;

    a[i] = r1.run(x) + 0.4 * r2.run(x);
    c[i] = hp.run(x);
  }

  norm(a);
  norm(c);
  for (i = 0; i < n; i++) a[i] = a[i] * (1 - click) + c[i] * click;

  return a;
}

/**
 * Something heavy landing: the floor's low thump (a sine bent down at the
 * blow), a knock of the boards, a puff of dust.
 */
export function thud(rnd, rate, o = {}) {
  var hz = o.hz || lin(50, 85, rnd()),
    decay = o.decay || lin(0.18, 0.4, rnd()),
    s = buf(rate, decay * 1.3 + 0.05),
    knock = hit(rnd, rate, lin(150, 260, rnd()), lin(0.05, 0.1, rnd()), {
      click: 0.15,
    }),
    w = D.white(rnd),
    dust = new D.Biquad(rate, "lowpass", lin(400, 800, rnd()), 0.7),
    p = 0;

  for (var i = 0; i < s.length; i++) {
    var t = i / rate;

    p += (D.TAU * hz * (1 + 0.6 * Math.exp(-t * 25))) / rate;
    s[i] =
      Math.sin(p) * Math.exp((-6.9 * t) / decay) * Math.min(1, t / 0.002) +
      dust.run(w()) * Math.exp(-t * 22) * 1.5;
  }

  return norm(mix(s, knock, 0, 0.5));
}

/**
 * Things falling and settling - Cook's PhISEM: the energy of the heap
 * falls away (`decay` s), each moment a collision is as likely as there is
 * energy left (Poisson, `density` a second at the start), each one a hit;
 * most bits small (high, short, soft), a few big (low, ringing, loud),
 * and a big one or two bouncing to rest. `thud` lands first.
 */
export function debris(rnd, rate, o) {
  var s = buf(rate, o.secs),
    u = 0;

  if (o.thud) mix(s, thud(rnd, rate), 0, o.thud);

  for (;;) {
    u += -Math.log(1 - rnd()) / o.density;
    if (u > o.secs - 0.1) break;

    var e = Math.exp(-u / o.decay);

    if (rnd() > e) continue;

    var size = Math.pow(rnd(), 2.5);

    mix(
      s,
      hit(
        rnd,
        rate,
        log(o.res[1], o.res[0], size),
        lin(o.ring[0], o.ring[1], size),
        {
          click: lin(0.5, 0.2, size),
        },
      ),
      Math.round(u * rate),
      e * lin(0.25, 1, size) * lin(0.6, 1, rnd()),
    );
  }

  for (var b = 0; b < (o.bounce || 0); b++) {
    var at = lin(0.02, 0.2, rnd()),
      gap = lin(0.12, 0.25, rnd()),
      g = lin(0.5, 0.8, rnd()),
      hz = log(o.res[0], o.res[0] * 2.5, rnd()),
      keep = lin(0.45, 0.65, rnd());

    while (g > 0.05 && at < o.secs - 0.1) {
      mix(
        s,
        hit(rnd, rate, hz * lin(0.97, 1.03, rnd()), lin(0.03, 0.06, rnd()), {
          click: 0.3,
        }),
        Math.round(at * rate),
        g,
      );
      at += gap;
      gap *= keep;
      g *= keep;
    }
  }

  return norm(s);
}

/**
 * Heard from inside the building: its walls take the top off, and a small
 * room answers (a few early reflections) - the source's own place, not the
 * distance, which the distance model adds.
 */
export function inside(s, rate, top = 3200) {
  var lp = new D.Biquad(rate, "lowpass", top, 0.7),
    taps = [
      [0.009, 0.35],
      [0.017, 0.25],
      [0.026, 0.18],
      [0.041, 0.1],
    ],
    out = new Float32Array(s.length + Math.round(0.05 * rate));

  for (var i = 0; i < s.length; i++) out[i] = s[i];
  for (var [d, g] of taps) mix(out, s, Math.round(d * rate), g);
  for (i = 0; i < out.length; i++) out[i] = lp.run(out[i]);

  return norm(out);
}

/**
 * A crackle as the fire's are: a pop that rings a moment at a pitch,
 * now and then two or three hard on each other, and a breath of hiss after
 * (Farnell's crackle - a small explosion in the fuel).
 */
export function pop(rnd, rate) {
  var s = buf(rate, 0.3),
    hz = log(700, 3000, rnd()),
    k = rnd() < 0.45 ? 1 + Math.floor(rnd() * 2.5) : 0,
    w = D.white(rnd),
    hp = new D.Biquad(rate, "highpass", 2500, 0.7),
    t = 0;

  mix(s, hit(rnd, rate, hz, lin(0.015, 0.05, rnd()), { click: 0.45 }), 0);

  for (var i = 0; i < k; i++) {
    t += lin(0.008, 0.06, rnd());
    mix(
      s,
      hit(rnd, rate, hz * lin(0.8, 1.25, rnd()), lin(0.01, 0.03, rnd()), {
        click: 0.5,
      }),
      Math.round(t * rate),
      lin(0.3, 0.7, rnd()),
    );
  }

  if (rnd() < 0.35)
    for (i = 0; i < 0.15 * rate; i++)
      s[i] += hp.run(w()) * 0.06 * Math.exp(-i / (0.04 * rate));

  return norm(s);
}

/**
 * A timber breaking: its fibres going one after another, fast at first
 * (a run of small cracks), and the beam's body answering with a knock.
 */
export function crack(rnd, rate, big) {
  var s = buf(rate, big ? 0.6 : 0.3),
    k = Math.round(lin(3, big ? 14 : 8, rnd())),
    span = lin(0.01, big ? 0.12 : 0.05, rnd()),
    bend = lin(1.4, 2.4, rnd());

  for (var i = 0; i < k; i++)
    mix(
      s,
      hit(rnd, rate, log(900, 3200, rnd()), lin(0.006, 0.02, rnd()), {
        click: 0.6,
      }),
      Math.round(Math.pow(i / k, bend) * span * rate),
      lin(1, 0.4, i / k) * lin(0.5, 1, rnd()),
    );

  mix(
    s,
    hit(rnd, rate, lin(110, 240, rnd()), lin(0.08, big ? 0.3 : 0.15, rnd()), {
      click: 0.1,
      ratio: lin(2.6, 3.4, rnd()),
    }),
    0,
    big ? 0.9 : 0.6,
  );

  return norm(s);
}

/**
 * A beam groaning under the load as it burns: stick-slip friction (Farnell's
 * creaking door; van den Doel's JASS) - the wood sticks and slips in pulses,
 * longer stuck (lower) the harder it is pressed, each slip ringing the
 * timber's few resonances. The load rises and eases over `secs`.
 */
export function groan(rnd, rate, o) {
  var s = buf(rate, o.secs),
    n = s.length,
    fm = [190, 430, 980, 1900].map((f) => f * o.scale * lin(0.85, 1.15, rnd())),
    rs = fm.map((f) => new D.Biquad(rate, "bandpass", f, lin(6, 12, rnd()))),
    gs = [1, 0.7, 0.4, 0.2],
    lp = new D.Biquad(rate, "lowpass", 2500, 0.7),
    wob = D.wander(rnd, o.secs, 0.15),
    next = 0;

  for (var i = 0; i < n; i++) {
    var force =
        Math.pow(Math.sin((Math.PI * i) / n), 0.8) *
        (0.6 + 0.4 * wob(i / rate)),
      x = 0;

    if (i >= next) {
      x = force * lin(0.6, 1, rnd());
      next =
        i +
        Math.max(
          1,
          Math.round(
            rate / (lin(o.slip[1], o.slip[0], force) * lin(0.85, 1.15, rnd())),
          ),
        );
    }

    var y = 0;

    for (var k = 0; k < 4; k++) y += rs[k].run(x) * gs[k];
    s[i] = lp.run(y);
  }

  return norm(s);
}

/**
 * Something big inside giving way: now and then a groan first, then it
 * cracks, falls, lands heavily and the bits settle - heard through the
 * walls.
 */
export function fall(rnd, rate) {
  var s = buf(rate, 5),
    t = 0;

  if (rnd() < 0.6) {
    var g = groan(rnd, rate, {
      secs: lin(0.7, 1.6, rnd()),
      slip: [18, 55],
      scale: lin(0.7, 1, rnd()),
    });

    mix(s, g, 0, 0.45);
    t = (g.length / rate) * lin(0.7, 1, rnd());
  }

  mix(s, crack(rnd, rate, true), Math.round(t * rate), 0.8);
  t += lin(0.25, 0.6, rnd());
  mix(
    s,
    debris(rnd, rate, {
      secs: 2.5,
      thud: 1,
      decay: lin(0.4, 0.8, rnd()),
      density: 60,
      res: [250, 1800],
      ring: [0.01, 0.06],
      bounce: 1 + Math.floor(rnd() * 2),
    }),
    Math.round(t * rate),
  );

  return inside(trim(s, rate), rate, lin(2200, 3200, rnd()));
}

/**
 * A pane cracking in the heat: a sharp tick and the glass ringing high,
 * briefly; now and then it gives - shards falling out, tinkling (PhISEM
 * with glass's high, long resonances), and landing.
 */
export function glass(rnd, rate, burst) {
  var s = buf(rate, burst ? 2.2 : 0.4),
    lp = new D.Biquad(rate, "lowpass", 7000, 0.7);

  mix(
    s,
    hit(rnd, rate, log(2200, 4400, rnd()), lin(0.05, 0.14, rnd()), {
      click: 0.5,
      ratio: lin(1.6, 2.4, rnd()),
    }),
    0,
  );

  if (burst) {
    var t = lin(0.05, 0.3, rnd());

    mix(
      s,
      debris(rnd, rate, {
        secs: 1,
        decay: lin(0.2, 0.4, rnd()),
        density: 90,
        res: [2600, 6500],
        ring: [0.02, 0.08],
      }),
      Math.round(t * rate),
      0.8,
    );
    t += lin(0.35, 0.6, rnd());
    mix(
      s,
      debris(rnd, rate, {
        secs: 1,
        decay: 0.2,
        density: 70,
        res: [1500, 4500],
        ring: [0.01, 0.04],
      }),
      Math.round(t * rate),
      0.6,
    );
  }

  for (var i = 0; i < s.length; i++) s[i] = lp.run(s[i]);

  return norm(trim(s, rate));
}

//without the silence at its end
function trim(s, rate) {
  var end = s.length;

  while (end > 1 && Math.abs(s[end - 1]) < 1e-4) end--;

  return s.slice(0, Math.min(s.length, end + Math.round(0.01 * rate)));
}

/**
 * The fire itself as a seamless loop of `secs` - Farnell's three parts:
 * lapping (the flames: low noise and a resonant band, fluttering, breathing
 * by `breath` 0..1 - a loop's slow swells are better put on live, sway in
 * tools/scatter.mjs), hiss (high noise through a sparse envelope, only its peaks
 * heard) and fine crackle laid round the loop, its rate wandering - soft
 * and even, so no one crackle stands out to be heard coming round: the
 * ones that stand out are one-shots, scattered live.
 */
export function bed(rnd, rate, secs, o) {
  var n = Math.round(secs * rate),
    over = Math.round(0.8 * rate),
    breath = D.wander(rnd, secs, o.breathe),
    busy = D.wander(rnd, secs, 1.7),
    ch = [];

  for (var c = 0; c < 2; c++) {
    var r = D.seeded(Math.floor(rnd() * 2147483647)),
      pn = D.pink(r),
      wn = D.white(r),
      body = new D.Biquad(rate, "lowpass", o.lapTop, 0.7),
      floor = new D.Biquad(rate, "highpass", 40, 0.7),
      res = new D.Biquad(rate, "bandpass", o.lap * lin(0.9, 1.1, r()), 1.2),
      hiss = new D.Biquad(rate, "highpass", 3000, 0.7),
      flick = D.wander(r, secs, 0.08),
      spit = D.wander(r, secs, 0.1),
      x = new Float32Array(n + over),
      y = new Float32Array(n + over);

    for (var i = 0; i < n + over; i++) {
      var t = i / rate,
        f = flick(t),
        h = spit(t),
        p = pn();

      x[i] =
        (floor.run(body.run(p)) + res.run(p) * 1.5) *
        (1 - o.breath + o.breath * 2 * breath(t)) *
        (0.7 + 0.6 * f * f);
      y[i] = hiss.run(wn()) * h * h * h * h;
    }

    //lapping at rms 0.1, the hiss `hissG` of it, the crackle's peaks `crackleG`
    D.scale([x], (0.1 * o.lapG) / D.rms([x]));
    D.scale([y], (0.1 * o.hissG) / D.rms([y]));
    for (i = 0; i < x.length; i++) x[i] += y[i];
    ch.push(D.seamless(x, n, over));
  }

  var at = 0;

  for (;;) {
    at += -Math.log(1 - rnd()) / o.crackle;
    if (at >= secs) break;
    if (rnd() > 0.25 + 0.75 * busy(at)) continue;

    D.lay(
      ch,
      hit(
        rnd,
        rate,
        log(o.crackleHz[0], o.crackleHz[1], rnd()),
        lin(0.004, 0.015, rnd()),
        { click: 0.6 },
      ),
      Math.round(at * rate),
      rnd() * 1.4 - 0.7,
      o.crackleG * lin(0.3, 1, rnd() * rnd()),
      true,
    );
  }

  return narrow(ch, o.width ?? 0.6);
}

//as wide as w: 1 as made, 0 one point in the middle
function narrow(ch, w) {
  for (var i = 0; i < ch[0].length; i++) {
    var m = (ch[0][i] + ch[1][i]) / 2,
      s = ((ch[0][i] - ch[1][i]) / 2) * w;

    ch[0][i] = m + s;
    ch[1][i] = m - s;
  }

  return ch;
}

//n sounds of a kind, each its own
export function pool(rnd, n, make) {
  var out = [];

  for (var i = 0; i < n; i++) out.push(make(i));

  return out;
}
