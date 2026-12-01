/**
 * Renders a round's options for the owner to hear, and measures them in one
 * table. A round is a folder with options.mjs (format: the sound-design
 * skill's round.md); the .wav files go to <round>/out (not committed).
 *
 * Usage: node sound-design/tools/audition.mjs <round folder> [seconds]
 *   loops: <name>-near.wav, <name>-zoom.wav (held far, swept in, held near)
 *   one-shots: <name>-near.wav, <name>-far.wav
 */
import fs from "fs";
import path from "path";
import { pathToFileURL } from "url";
import * as D from "../../src/shared/gen/dsp.js";
import { distance, zoomIn } from "./distance.mjs";

var RATE = 44100;

function wav(ch, file) {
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
 * loop the step where it comes round over a typical step (about 1 or less:
 * no seam; 3 or more: a click).
 */
export function measure(ch, loop) {
  var n = ch[0].length,
    lo = new D.OnePole(RATE, 250),
    hi = new D.OnePole(RATE, 2500),
    e = [0, 0, 0],
    mid2 = 0,
    side2 = 0,
    top = 0,
    sum = 0,
    step = 0;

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
    if (i > 0) step += (ch[0][i] - ch[0][i - 1]) ** 2;
  }

  var rms = Math.sqrt(sum / n),
    all = e[0] + e[1] + e[2] || 1,
    seam = 0;

  step = Math.sqrt(step / (n - 1)) || 1;
  if (loop)
    for (var c = 0; c < 2; c++)
      seam = Math.max(seam, Math.abs(ch[c][n - 1] - ch[c][0]) / step);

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
    secs = Number(process.argv[3]) || 14,
    mod = (await import(pathToFileURL(path.join(dir, "options.mjs")).href))
      .default,
    out = path.join(dir, "out"),
    rows = [];

  fs.mkdirSync(out, { recursive: true });

  for (var name of Object.keys(mod.options)) {
    var o = mod.options[name],
      rnd = D.seeded(D.seedOf(mod.name + "/" + name)),
      dry = o.make(rnd, secs, RATE),
      loop = mod.kind !== "oneshot";

    D.level(dry, mod.rms || 0.12);

    var near = distance(dry, RATE, () => 0),
      far = loop
        ? distance(dry, RATE, zoomIn(secs, 3))
        : distance(dry, RATE, () => 1);

    D.peak(near, Math.min(0.9, Math.max(...near.map(peakOf))));
    D.peak(far, Math.min(0.9, Math.max(...far.map(peakOf))));
    wav(near, path.join(out, name + "-near.wav"));
    wav(far, path.join(out, name + (loop ? "-zoom.wav" : "-far.wav")));
    rows.push({ option: name, ...measure(near, loop), about: o.about });
  }

  console.table(rows);
  console.log("wrote", out);
}

function peakOf(c) {
  var t = 0;

  for (var i = 0; i < c.length; i++) t = Math.max(t, Math.abs(c[i]));

  return t;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) main();
