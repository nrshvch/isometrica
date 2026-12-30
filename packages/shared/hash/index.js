/**
 * A 64-bit hash fed a piece at a time - numbers, strings and the bytes of
 * typed arrays, in the order given: the same pieces, the same digest. Two
 * 32-bit lanes with murmur3's mixing. For telling streams of data apart
 * (frames, command streams), not for anything secret.
 *
 *   var h = Hash();
 *   h.u32(7); h.f64(0.5); h.str("draw"); h.bytes(floats, 0, 96);
 *   h.digest();   //"16 hex digits"; h.reset() starts again
 *
 * Allocates nothing per piece; bytes() keeps a view of the last buffer seen.
 */
var f64 = new Float64Array(1),
  f64Words = new Uint32Array(f64.buffer);

function rotl(x, r) {
  return (x << r) | (x >>> (32 - r));
}

function fmix(h) {
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;

  return h >>> 0;
}

function hex(x) {
  return (x >>> 0).toString(16).padStart(8, "0");
}

export default function Hash(seed) {
  var start = seed >>> 0,
    a = start,
    b = start ^ 0x9e3779b9,
    count = 0,
    //views of the last buffer bytes() went over
    lastBuffer = null,
    words = null,
    octets = null;

  function word(k) {
    var k1 = Math.imul(rotl(Math.imul(k, 0xcc9e2d51), 15), 0x1b873593),
      k2 = Math.imul(rotl(Math.imul(k, 0x85ebca6b), 16), 0xc2b2ae35);

    a = (Math.imul(rotl(a ^ k1, 13), 5) + 0xe6546b64) | 0;
    b = (Math.imul(rotl(b ^ k2, 17), 5) + 0x561ccd1b) | 0;
    count++;
  }

  var hash = {
    reset: function () {
      a = start;
      b = start ^ 0x9e3779b9;
      count = 0;

      return hash;
    },

    //a whole number, taken as 32 bits
    u32: function (x) {
      word(x | 0);

      return hash;
    },

    //any number, all 64 bits of it
    f64: function (x) {
      f64[0] = x;
      word(f64Words[0]);
      word(f64Words[1]);

      return hash;
    },

    str: function (s) {
      var n = s.length,
        i;

      word(n);
      for (i = 0; i + 1 < n; i += 2)
        word(s.charCodeAt(i) | (s.charCodeAt(i + 1) << 16));
      if (i < n) word(s.charCodeAt(i));

      return hash;
    },

    /**
     * The bytes of view (any typed array or DataView) from byte start to
     * byte end (default: all of it) - the same bytes give the same hash
     * wherever they lie in their buffer.
     */
    bytes: function (view, start, end) {
      var from = view.byteOffset + (start || 0),
        to = view.byteOffset + (end === undefined ? view.byteLength : end),
        i;

      if (view.buffer !== lastBuffer) {
        lastBuffer = view.buffer;
        words = new Uint32Array(lastBuffer, 0, lastBuffer.byteLength >> 2);
        octets = new Uint8Array(lastBuffer);
      }

      word(to - from);

      if ((from & 3) === 0) {
        for (i = from >> 2; i < to >> 2; i++) word(words[i]);
        i <<= 2;
      } else {
        for (i = from; i + 4 <= to; i += 4)
          word(
            octets[i] |
              (octets[i + 1] << 8) |
              (octets[i + 2] << 16) |
              (octets[i + 3] << 24),
          );
      }
      //what is left past the last whole word, little-endian as the words
      if (i < to) {
        var k = 0,
          shift = 0;

        for (; i < to; i++, shift += 8) k |= octets[i] << shift;
        word(k);
      }

      return hash;
    },

    //how many 32-bit words went in
    get count() {
      return count;
    },

    digest: function () {
      var x = fmix(a ^ count),
        y = fmix(b ^ count);

      x = (x + y) >>> 0;
      y = (y + x) >>> 0;

      return hex(x) + hex(y);
    },
  };

  return hash;
}
