/**
 * Two PNGs compared: pixels whose channels differ by more than `channel`
 * count as different; the picture passes when fewer than `fraction` of all
 * pixels do. Also writes a diff image (red where different).
 */
import { PNG } from "pngjs";

export function compare(a, b, options) {
  var channel = (options && options.channel) || 8,
    fraction = (options && options.fraction) || 0.0005,
    A = PNG.sync.read(a),
    B = PNG.sync.read(b);

  if (A.width !== B.width || A.height !== B.height)
    return { ok: false, reason: "size differs", diff: null };

  var diff = new PNG({ width: A.width, height: A.height }),
    bad = 0,
    n = A.width * A.height;

  for (var i = 0; i < n; i++) {
    var o = i * 4,
      d = Math.max(
        Math.abs(A.data[o] - B.data[o]),
        Math.abs(A.data[o + 1] - B.data[o + 1]),
        Math.abs(A.data[o + 2] - B.data[o + 2]),
      ),
      differs = d > channel;

    if (differs) bad++;
    diff.data[o] = differs ? 255 : A.data[o] >> 2;
    diff.data[o + 1] = differs ? 0 : A.data[o + 1] >> 2;
    diff.data[o + 2] = differs ? 0 : A.data[o + 2] >> 2;
    diff.data[o + 3] = 255;
  }

  return {
    ok: bad / n < fraction,
    bad: bad,
    fraction: bad / n,
    diff: PNG.sync.write(diff),
  };
}
