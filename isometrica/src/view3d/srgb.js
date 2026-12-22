/**
 * A colour's channel from sRGB (0..1) to linear light, as three's own
 * conversion does it (ColorManagement SRGBToLinear) - for what is worked
 * out with no three about (the chunks' worker); sky.js's `linear` is this
 * through three itself, and sky.test.js holds the two equal.
 */
export function linear(v) {
  v = Math.max(0, Math.min(1, v));

  return v < 0.04045
    ? v * 0.0773993808
    : Math.pow(v * 0.9478672986 + 0.0521327014, 2.4);
}
