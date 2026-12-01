/**
 * The distance model, offline: what a sound made dry sounds like from d = 0
 * (zoomed all the way in: no distance at all) to d = 1 (from the sky) - the
 * game's own curve (src/client/audio/distance.js: round 05's B, V7), its
 * gain and its low-pass, with a Butterworth biquad as Web Audio's. Why each
 * cue: sound-design/knowledge/spatial.md.
 */
import * as D from "../../src/shared/gen/dsp.js";
import { gainAt, cutoffAt } from "../../src/client/audio/distance.js";

//how many samples the filter is set anew every
var STEP = 64;

/**
 * @param ch {Float32Array[]} dry stereo
 * @param dAt {function(number): number} d for u, 0..1 through the sound
 */
export function distance(ch, rate, dAt) {
  var n = ch[0].length,
    out = [new Float32Array(n), new Float32Array(n)],
    lp = [
      new D.Biquad(rate, "lowpass", cutoffAt(0), Math.SQRT1_2),
      new D.Biquad(rate, "lowpass", cutoffAt(0), Math.SQRT1_2),
    ],
    gain = 1;

  for (var i = 0; i < n; i++) {
    if (i % STEP === 0) {
      var d = dAt(i / n),
        cut = cutoffAt(d);

      gain = gainAt(d);
      lp[0].set("lowpass", cut, Math.SQRT1_2);
      lp[1].set("lowpass", cut, Math.SQRT1_2);
    }

    out[0][i] = lp[0].run(ch[0][i]) * gain;
    out[1][i] = lp[1].run(ch[1][i]) * gain;
  }

  return out;
}

//held far for `hold` s, swept in, held near: d for u through `secs`
export function zoomIn(secs, hold) {
  return function (u) {
    var s = Math.min(1, Math.max(0, (u * secs - hold) / (secs - 2 * hold)));

    return 1 - s * s * (3 - 2 * s);
  };
}
