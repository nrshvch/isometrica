/**
 * Renders a round's options for the owner to hear, and measures them in one
 * table. A round is a folder with options.mjs (format: the sound-design
 * skill's round.md); the .wav files go to <round>/out (not committed).
 *
 * Usage: node sound-design/tools/audition.mjs <round folder> [seconds]
 *   loops: <name>-near.wav, <name>-zoom.wav (held far, swept in, held near)
 *   one-shots: <name>-near.wav, <name>-far.wav
 *   scenes (beds and one-shots, played as the game will: scatter.mjs):
 *   <name>-near.wav, <name>-zoom.wav, a minute unless the round says, and
 *   <name>-parts.wav, its one-shots one after another
 *   a round with dry: true - only <name>-near.wav, as made; with SOUND_REF=
 *   a recording, each one's likeness to it (tools/texture.mjs)
 */
import fs from "fs";
import path from "path";
import { pathToFileURL } from "url";
import * as D from "../../src/shared/gen/dsp.js";
import { distance, zoomIn } from "./distance.mjs";
import { layAny, length, scatter } from "./scatter.mjs";
import { likeness, readWav, stats } from "./texture.mjs";

var RATE = 44100;

export function wav(ch, file) {
  var n = ch[0].length,
    buf = Buffer.alloc(44 + n * 4),
    o = 44;

  buf.write("RIFF", 0);
  buf.writeUInt32LE(36 + n * 4, 4);
  buf.write("WAVEfmt ", 8);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(2, 22);
  buf.writeUInt32LE(RATE, 24);
  buf.writeUInt32LE(RATE * 4, 28);
  buf.writeUInt16LE(4, 32);
  buf.writeUInt16LE(16, 34);
  buf.write("data", 36);
  buf.writeUInt32LE(n * 4, 40);

  for (var i = 0; i < n; i++)
    for (var c = 0; c < 2; c++, o += 2)
      buf.writeInt16LE(
        Math.round(Math.max(-1, Math.min(1, ch[c][i])) * 32767),
        o,
      );

  fs.writeFileSync(file, buf);
}

function db(x) {
  return x > 0 ? (20 * Math.log10(x)).toFixed(1) : "-inf";
}

/**
 * What STYLE.md is kept in: loudness, peak, crest, how the energy falls in
 * low (<250 Hz), mid, high (>2.5 kHz), width (side over mid), and for a
 * loop the step where it comes round over a typical step either side of it
 * (about 1 or less: no seam; 3 or more: a click).
 */
export function measure(ch, loop) {
  var n = ch[0].length,
    lo = new D.OnePole(RATE, 250),
    hi = new D.OnePole(RATE, 2500),
    e = [0, 0, 0],
    mid2 = 0,
    side2 = 0,
    top = 0,
    sum = 0;

  for (var i = 0; i < n; i++) {
    var m = (ch[0][i] + ch[1][i]) / 2,
      s = (ch[0][i] - ch[1][i]) / 2,
      l = lo.run(m),
      h = m - hi.run(m);

    e[0] += l * l;
    e[1] += (m - l - h) * (m - l - h);
    e[2] += h * h;
    mid2 += m * m;
    side2 += s * s;
    sum += (ch[0][i] * ch[0][i] + ch[1][i] * ch[1][i]) / 2;
    top = Math.max(top, Math.abs(ch[0][i]), Math.abs(ch[1][i]));
  }

  var rms = Math.sqrt(sum / n),
    all = e[0] + e[1] + e[2] || 1,
    seam = 0;

  if (loop)
    for (var c = 0; c < 2; c++)
      seam = Math.max(seam, Math.abs(ch[c][n - 1] - ch[c][0]) / near(ch[c]));

  return {
    rms: db(rms),
    peak: db(top),
    crest: (top / (rms || 1)).toFixed(1),
    low: Math.round((100 * e[0]) / all),
    mid: Math.round((100 * e[1]) / all),
    high: Math.round((100 * e[2]) / all),
    width: Math.sqrt(side2 / (mid2 || 1)).toFixed(2),
    seam: loop ? seam.toFixed(2) : "-",
  };
}

async function main() {
  var dir = path.resolve(process.argv[2] || "."),
    mod = (await import(pathToFileURL(path.join(dir, "options.mjs")).href))
      .default,
    scene = mod.kind === "scene",
    secs = Number(process.argv[3]) || mod.secs || (scene ? 60 : 14),
    out = path.join(dir, "out"),
    rows = [];

  fs.mkdirSync(out, { recursive: true });

  for (var name of Object.keys(mod.options)) {
    var o = mod.options[name],
      rnd = D.seeded(D.seedOf(mod.name + "/" + name)),
      loop = mod.kind !== "oneshot",
      extra = {},
      dry;

    if (scene) {
      var made = o.make(rnd, RATE),
        beds = made.beds.map((b) => b.grains || b.loop || b),
        k = (mod.rms || 0.12) / Math.hypot(...beds.map((b) => D.rms(b))),
        played;

      beds.forEach((b) => D.scale(b, k));
      played = scatter(rnd, RATE, secs, made.beds, made.kinds);
      dry = played.ch;
      var loops = made.beds.filter((b) => !b.grains).map((b) => b.loop || b);

      extra.seam = Math.max(
        0,
        ...loops.map((b) => measure(b, true).seam),
      ).toFixed(2);
      extra.repeat = loops.length
        ? Math.max(...loops.map((b) => repeats(dry, b[0].length))).toFixed(2)
        : "-";
      extra.laid = Object.entries(played.count)
        .map(([kind, n]) => kind + " " + n)
        .join(", ");
    } else {
      dry = o.make(rnd, secs, RATE);
      D.level(dry, mod.rms || 0.12);
    }

    if (mod.dry) {
      //only as made, zoomed all the way in: a round about the sound itself
      D.peak(dry, Math.min(0.9, Math.max(...dry.map(peakOf))));
      wav(dry, path.join(out, name + "-near.wav"));
      rows.push({
        option: name,
        ...measure(dry, loop),
        ...likeTo(dry),
        about: o.about,
      });
      continue;
    }

    var near = distance(dry, RATE, () => 0),
      far = loop
        ? distance(dry, RATE, zoomIn(secs, scene ? secs / 4 : 3))
        : distance(dry, RATE, () => 1);

    D.peak(near, Math.min(0.9, Math.max(...near.map(peakOf))));
    D.peak(far, Math.min(0.9, Math.max(...far.map(peakOf))));
    wav(near, path.join(out, name + "-near.wav"));
    wav(far, path.join(out, name + (loop ? "-zoom.wav" : "-far.wav")));
    if (scene) wav(parts(made.kinds), path.join(out, name + "-parts.wav"));
    //a loop's seam as made: the render's filters start cold, the game's
    //do not
    var heard = measure(near, false);

    if (loop && !scene) heard.seam = measure(dry, true).seam;
    rows.push({
      option: name,
      ...heard,
      ...extra,
      about: o.about,
    });
  }

  console.table(rows);
  console.log("wrote", out);
}

/**
 * How much a scene comes round: where it stands out (above 1 kHz, rising
 * more than 6 dB in 10 ms to 6 dB over the half second round it: a
 * crackle, a knock - not a noise's grain dipping and back) against itself
 * `lag` samples on - 0 none come again, 1 all. An even texture going round
 * is not heard as a loop; what stands out in it is.
 */
export function repeats(ch, lag) {
  var frame = Math.round(RATE / 100),
    hp = new D.Biquad(RATE, "highpass", 1000, 0.7),
    es = [],
    on = [];

  for (var i = 0; i + frame <= ch[0].length; i += frame) {
    var sum = 0;

    for (var j = i; j < i + frame; j++) sum += hp.run(ch[0][j] + ch[1][j]) ** 2;

    es.push(10 * Math.log10(1e-12 + sum));
  }

  for (i = 0; i < es.length; i++) {
    var round = es.slice(Math.max(0, i - 25), i + 26).sort((x, y) => x - y);

    on.push(
      i > 0 && es[i] - es[i - 1] > 6 && es[i] - round[round.length >> 1] > 6
        ? 1
        : 0,
    );
  }

  var k = Math.round(lag / frame),
    both = 0,
    either = 0;

  //within a frame either way: the same crackle a sample or two off
  for (i = 1; i + k + 1 < on.length; i++) {
    var a = on[i],
      b = on[i + k - 1] || on[i + k] || on[i + k + 1];

    both += a && b;
    either += a || on[i + k];
  }

  return either ? both / either : 0;
}

//how like a real recording (SOUND_REF, measured only) it is: tools/texture.mjs
var REF = process.env.SOUND_REF
  ? stats(readWav(process.env.SOUND_REF).x, readWav(process.env.SOUND_REF).rate)
  : null;

function likeTo(ch) {
  if (!REF) return {};

  var n = Math.min(ch[0].length, RATE * 12),
    mono = new Float32Array(n);

  for (var i = 0; i < n; i++) mono[i] = (ch[0][i] + ch[1][i]) / 2;

  var l = likeness(REF, stats(mono, RATE));

  return {
    like: l.all.toFixed(1),
    "spec/sparse/corr/mod": [
      l.spectrum,
      l.sparsity,
      l.correlation,
      l.modulation,
    ]
      .map((v) => v.toFixed(0))
      .join("/"),
  };
}

//a scene's one-shots on their own, dry: three of each kind, a kind after another
function parts(kinds) {
  var all = [];

  for (var name in kinds)
    for (var s of kinds[name].pool.slice(0, 3)) all.push(s, null);

  var n = all.reduce((t, s) => t + (s ? length(s) : RATE * 0.6), 0),
    ch = [new Float32Array(n), new Float32Array(n)],
    at = 0;

  for (s of all) {
    if (s) layAny(ch, s, at, 0, 0.6);
    at += s ? length(s) : RATE * 0.6;
  }

  return ch;
}

//a typical step either side of a loop's join (20 ms): what goes on there
function near(c) {
  var n = c.length,
    k = Math.min(882, n >> 2),
    sum = 0;

  for (var i = 1; i < k; i++)
    sum += (c[i] - c[i - 1]) ** 2 + (c[n - i] - c[n - i - 1]) ** 2;

  return Math.sqrt(sum / (2 * (k - 1))) || 1;
}

function peakOf(c) {
  var t = 0;

  for (var i = 0; i < c.length; i++) t = Math.max(t, Math.abs(c[i]));

  return t;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  main();
