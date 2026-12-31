/**
 * The few sums on one number that everything writes again: kept between two
 * others, a remainder never below 0, and an ease from 0 to 1. The worlds'
 * numbers come out of these (terragen, pinned): + - * / % alone, and not to
 * be written another way, however equal it looks.
 *
 *   clamp(v, 0, 1);  mod(-90, 360);  smooth(k);  smoothstep(from, to, v);
 */

/** v, no less than lo and no more than hi; not a number, not one. */
export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

/** v's remainder by n (above 0): 0 or more, less than n - % keeps v's sign. */
export function mod(v, n) {
  return ((v % n) + n) % n;
}

/** 0 up to k 0, 1 from k 1 on, eased in and out between (3k² - 2k³). */
export function smooth(k) {
  k = k < 0 ? 0 : k > 1 ? 1 : k;

  return k * k * (3 - 2 * k);
}

/** smooth of how far x is from a to b: 0 at a, 1 at b, b below a too. */
export function smoothstep(a, b, x) {
  var t = (x - a) / (b - a);

  t = t < 0 ? 0 : t > 1 ? 1 : t;

  return t * t * (3 - 2 * t);
}
// a trial of the deploy paths
