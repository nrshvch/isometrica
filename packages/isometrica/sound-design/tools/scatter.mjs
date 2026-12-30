/**
 * The scatterer, offline: what the game will do live for a sound made of
 * beds and one-shots, so nothing comes round again (knowledge/variation.md).
 * Beds go round and round (any lengths: coprime ones line up rarely), their
 * slow swells put on live (a random walk of their gain, never the same), or
 * are stitched from grains of a longer take at random offsets; each kind of
 * one-shot is laid in after a random wait from the last (FMOD's scatterer),
 * a sound of its pool not among the last few (Wwise's "avoid repeating
 * last"), louder or softer, played faster or slower (playbackRate), panned.
 */
import * as D from "../../src/shared/gen/dsp.js";

var lin = (a, b, u) => a + (b - a) * u;

/**
 * @param beds {Array} [L, R] loops, or {loop: [L, R], sway: [s, depth],
 *   gain} a loop its gain wandering to a new 1 - depth..1 about every s,
 *   times gain (under the scene's level: a near silence), or
 *   {grains: [L, R], len: [s, s], fade: s}
 * @param kinds {Object} name: {pool: [Float32Array] mono or [L, R], peak 1,
 *   every: [s, s] from one start to the next, gain: [a, b], pitch: semitones
 *   either way, pan: 0..1 how far off centre at most, avoid: how many last}
 * @return {{ch: Float32Array[], count: Object}} secs long, and how many of
 *   each kind were laid
 */
export function scatter(rnd, rate, secs, beds, kinds) {
  var n = Math.round(secs * rate),
    ch = [new Float32Array(n), new Float32Array(n)],
    count = {};

  for (var b of beds) {
    if (b.grains) grains(rnd, rate, ch, b);
    else {
      var g = b.sway ? sway(rnd, rate, n, b.sway) : null;

      for (var c = 0; c < 2; c++)
        round(ch[c], (b.loop || b)[c], g, b.gain ?? 1);
    }
  }

  for (var name in kinds) {
    var k = kinds[name],
      avoid = Math.min(k.avoid || 0, k.pool.length - 1),
      last = [],
      t = rnd() * k.every[1] * 0.5;

    count[name] = 0;

    while (t < secs) {
      var i;

      do i = Math.floor(rnd() * k.pool.length);
      while (last.includes(i));

      last.push(i);
      if (last.length > avoid) last.shift();

      var f = Math.pow(2, ((2 * rnd() - 1) * (k.pitch || 0)) / 12);

      layAny(
        ch,
        faster(k.pool[i], f),
        Math.round(t * rate),
        (2 * rnd() - 1) * (k.pan ?? 0.6),
        lin(k.gain[0], k.gain[1], rnd()),
      );
      count[name]++;
      t += lin(k.every[0], k.every[1], rnd());
    }
  }

  return { ch, count };
}

//a loop played round and round from its start, times g if there is one
function round(out, loop, g, gain) {
  for (var i = 0; i < out.length; i++)
    out[i] += loop[i % loop.length] * (g ? g[i] : 1) * gain;
}

/**
 * Lays a one-shot in at `at`, mono into both ears at pan, or [L, R] with
 * pan as a balance - the far ear quieter - as a StereoPannerNode does.
 */
export function layAny(ch, s, at, pan, gain) {
  if (!Array.isArray(s)) return D.lay(ch, s, at, pan, gain, false);

  var e = D.ears(pan);

  for (var c = 0; c < 2; c++) {
    var k = gain * Math.min(1, Math.SQRT2 * e[c]);

    for (var i = 0, j = at; i < s[c].length && j < ch[c].length; i++, j++)
      ch[c][j] += s[c][i] * k;
  }
}

//how long a one-shot is, mono or [L, R]
export function length(s) {
  return Array.isArray(s) ? s[0].length : s.length;
}

/**
 * A gain wandering live: to a new height 1 - depth..1 about every `every`
 * s (half as long to half again), eased there - what setTargetAtTime does
 * on a GainNode. Levelled to 1 on the whole.
 */
function sway(rnd, rate, n, [every, depth]) {
  var g = new Float32Array(n),
    from = 1 - depth * rnd(),
    to = 1 - depth * rnd(),
    t = 0,
    len = Math.round(every * lin(0.5, 1.5, rnd()) * rate),
    sum = 0;

  for (var i = 0; i < n; i++, t++) {
    if (t >= len) {
      t = 0;
      from = to;
      to = 1 - depth * rnd();
      len = Math.round(every * lin(0.5, 1.5, rnd()) * rate);
    }

    g[i] = from + (to - from) * (1 - Math.cos((Math.PI * t) / len)) * 0.5;
    sum += g[i] * g[i];
  }

  for (i = 0, sum = Math.sqrt(sum / n); i < n; i++) g[i] /= sum;

  return g;
}

/**
 * A bed stitched from grains of a longer take: each from a random place in
 * it (not where the last one was), faded into the next at equal power.
 */
function grains(rnd, rate, ch, b) {
  var src = b.grains,
    m = src[0].length,
    fade = Math.round(b.fade * rate),
    t = 0,
    from = -m;

  while (t < ch[0].length) {
    var len = Math.round(lin(b.len[0], b.len[1], rnd()) * rate),
      off;

    do off = Math.floor(rnd() * (m - len - fade));
    while (Math.abs(off - from) < len * 1.5);

    from = off;

    for (var i = 0; i < len + fade && t + i < ch[0].length; i++) {
      var g =
        i < fade
          ? Math.sin(((i / fade) * Math.PI) / 2)
          : i >= len
            ? Math.cos((((i - len) / fade) * Math.PI) / 2)
            : 1;

      for (var c = 0; c < 2; c++) ch[c][t + i] += src[c][off + i] * g;
    }

    t += len;
  }
}

//a sound played f times as fast: higher and shorter, as playbackRate does
export function faster(s, f) {
  if (f === 1) return s;
  if (Array.isArray(s)) return s.map((c) => faster(c, f));

  var n = Math.floor((s.length - 1) / f),
    out = new Float32Array(n);

  for (var i = 0; i < n; i++) {
    var x = i * f,
      j = Math.floor(x),
      u = x - j;

    out[i] = s[j] * (1 - u) + s[j + 1] * u;
  }

  return out;
}
