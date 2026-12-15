/**
 * A function of a grid's whole points kept as it is asked: square pages of
 * values in typed arrays, the least recently used page given up once
 * `pages` are kept. A point asked again is read, not worked out; a point
 * off the whole numbers (or past +-2^31) is worked out each time. For a
 * pure function sampled densely and more than once: neighbours' slopes,
 * blocks that overlap.
 *
 *   var h = GridCache(fn, { page: 64, pages: 16 }); h.get(x, y)
 */

/**
 * @param fn {function(number, number): number}
 * @param o {{page?: number, pages?: number}} - page a power of two
 */
export default function GridCache(fn, o = {}) {
  var P = o.page || 64,
    K = o.pages || 16,
    S = Math.log2(P),
    M = P - 1,
    PP = P * P,
    val = new Float64Array(K * PP),
    have = new Uint8Array(K * PP),
    //each slot's page, when it was last used, and the page -> slot map
    slotX = new Int32Array(K),
    slotY = new Int32Array(K),
    used = new Float64Array(K),
    bySlot = new Map(),
    //the pages last found, 8 x 8 by position: no Map in the hot path
    near = new Int32Array(64).fill(-1),
    clock = 0,
    kept = 0;

  if (P !== 1 << S) throw new Error("GridCache: page must be a power of two");

  //the slot of page kx, ky, made (the least recently used given up) if
  //it isn't kept
  function slotOf(kx, ky) {
    var key = ky * 4294967296 + kx,
      s = bySlot.get(key);

    if (s === undefined) {
      if (kept < K) s = kept++;
      else {
        s = 0;
        for (var i = 1; i < K; i++) if (used[i] < used[s]) s = i;
        bySlot.delete(slotY[s] * 4294967296 + slotX[s]);
        have.fill(0, s * PP, (s + 1) * PP);
      }
      slotX[s] = kx;
      slotY[s] = ky;
      bySlot.set(key, s);
    }
    near[((ky & 7) << 3) | (kx & 7)] = s;

    return s;
  }

  function get(x, y) {
    if ((x | 0) !== x || (y | 0) !== y) return fn(x, y);

    var kx = x >> S,
      ky = y >> S,
      s = near[((ky & 7) << 3) | (kx & 7)];

    if (s < 0 || slotX[s] !== kx || slotY[s] !== ky) s = slotOf(kx, ky);
    used[s] = ++clock;

    var i = s * PP + (((y & M) << S) | (x & M));

    if (have[i] === 1) return val[i];

    var v = fn(x, y);

    val[i] = v;
    have[i] = 1;

    return v;
  }

  return {
    get: get,
    //how many pages are kept
    get size() {
      return kept;
    },
  };
}
