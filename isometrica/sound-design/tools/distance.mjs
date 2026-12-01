/**
 * The distance model, offline: what a sound made dry sounds like from d = 0
 * (zoomed all the way in: no distance at all) to d = 1 (from the sky). The
 * game will apply the same model live (BACKLOG S1); until then this is its
 * reference. Why each cue: sound-design/knowledge/spatial.md.
 */
import * as D from "../../src/shared/gen/dsp.js";

export var FAR = {
  loss: 6, // gain 1 / (1 + loss d^2): about -17 dB at d = 1
  top: [16000, 1800], // the air: low-pass Hz near .. far
  bottom: [30, 150], // the body lost far off: high-pass Hz near .. far
  width: 0.25, // stereo width far (1 near): far off a source is a point
  wet: [0, 0], // reverb send near .. far: none - heard as a cave (V3); round 05 sets the rest
  predelay: 0.03, // s before the ring comes
};

/**
 * @param ch {Float32Array[]} dry stereo
 * @param dAt {function(number): number} d for u, 0..1 through the sound
 */
export function distance(ch, rate, dAt, m) {
  m = m || FAR;

  var n = ch[0].length,
    out = [new Float32Array(n), new Float32Array(n)],
    air = [new D.OnePole(rate, m.top[0]), new D.OnePole(rate, m.top[0])],
    low = [new D.OnePole(rate, 30), new D.OnePole(rate, 30)],
    rev = [D.space(rate, 1.3, 0.4, 0), D.space(rate, 1.3, 0.4, 1)],
    pre = Math.max(1, Math.round(m.predelay * rate)),
    delay = [new Float32Array(pre), new Float32Array(pre)];

  for (var i = 0; i < n; i++) {
    var d = dAt(i / n),
      gain = 1 / (1 + m.loss * d * d),
      cut = m.top[0] * Math.pow(m.top[1] / m.top[0], d),
      w = 1 - (1 - m.width) * d,
      wet = m.wet[0] + (m.wet[1] - m.wet[0]) * d,
      mid = (ch[0][i] + ch[1][i]) / 2,
      side = ((ch[0][i] - ch[1][i]) / 2) * w,
      x = [mid + side, mid - side];

    for (var c = 0; c < 2; c++) {
      var y = air[c].set(cut).run(x[c]);

      y -= low[c].set(m.bottom[0] + (m.bottom[1] - m.bottom[0]) * d).run(y);

      var j = i % pre,
        old = delay[c][j];

      delay[c][j] = y;
      out[c][i] = (y * (1 - 0.5 * d) + rev[c](old) * wet) * gain;
    }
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
