/**
 * The pitch of each option of a round, tracked through it as made (dry) -
 * for a tonal sound (a siren, a horn, a bell) the check the ear cannot be
 * asked for: does it go where the research says, and when. Autocorrelation
 * over 40 ms windows; a hum under the tone can win a window (an octave or
 * a port's worth down) - read the run, not one number.
 *
 * Usage: node sound-design/tools/pitch.mjs <round folder> [step s] [lo Hz]
 *   [hi Hz]
 */
import path from "path";
import { pathToFileURL } from "url";
import * as D from "../../src/shared/gen/dsp.js";

var RATE = 44100,
  WINDOW = Math.round(RATE * 0.04);

//the strongest period between lo and hi Hz at sample `at`, as Hz
function f0(x, at, lo, hi) {
  var best = 0,
    found = 0;

  for (var lag = Math.floor(RATE / hi); lag <= Math.ceil(RATE / lo); lag++) {
    var s = 0,
      e1 = 0,
      e2 = 0;

    for (var i = 0; i < WINDOW; i++) {
      var a = x[at + i],
        b = x[at + i + lag];

      s += a * b;
      e1 += a * a;
      e2 += b * b;
    }

    var c = s / Math.sqrt(e1 * e2 + 1e-12);

    if (c > best) {
      best = c;
      found = lag;
    }
  }

  return found ? Math.round(RATE / found) : 0;
}

var dir = path.resolve(process.argv[2] || "."),
  step = Number(process.argv[3]) || 0.25,
  lo = Number(process.argv[4]) || 60,
  hi = Number(process.argv[5]) || 2000,
  mod = (await import(pathToFileURL(path.join(dir, "options.mjs")).href))
    .default;

for (var name of Object.keys(mod.options)) {
  var rnd = D.seeded(D.seedOf(mod.name + "/" + name)),
    x = mod.options[name].make(rnd, mod.secs || 14, RATE)[0],
    out = [];

  for (var t = 0; (t + step) * RATE + WINDOW * 2 < x.length; t += step)
    out.push(f0(x, Math.round(t * RATE), lo, hi));

  console.log(name + ":", out.join(" "));
}
