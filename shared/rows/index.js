/**
 * Rows of whole numbers kept by a key, sparse: a key has none, or a few rows
 * of `width` numbers each, side by side in one typed array - what is known of
 * the few places of a big world where something is. Set as a whole a key at a
 * time. Rows over another Rows are it as changed, the one under untouched, not
 * copied and not to be changed while they are read. A digest of all of it is kept as it changes, the same whatever
 * came first.
 *
 *   var r = Rows(Int16Array, 4);
 *   r.set(key, [1, 2, 3, 4]);        // null or none: the key's gone
 *   n = r.read(key, out);            // how many rows, their numbers into out
 *   var after = Rows(Int16Array, 4, r);
 *
 * Keys are whole numbers from 0 to 2^53.
 */
import { NumMap, grow } from "../typed/index.js";

// a key's block: where it starts, in rows, and how many rows it has, as one
// number
var BITS = 12,
  MOST = 1 << BITS;

/**
 * @param Type the typed array the numbers are kept in
 * @param {number} width how many numbers a row
 * @param {Object} [under] the Rows these are laid over
 */
export function Rows(Type, width, under) {
  var data = new Type(0),
    blocks = NumMap(8),
    used = 0,
    // the blocks let go, by how many rows they have
    free = [],
    lanes = under ? under.lanes() : [0, 0],
    one = [];

  // a block's place in the digest, both lanes: added up, so in any order
  function weigh(key, from, at, n, sign) {
    var a = mix(key | 0, 0x9e3779b9),
      b = mix((key / 4294967296) | 0, a);

    for (var i = 0; i < n * width; i++) {
      a = mix(a ^ from[at + i], 0x85ebca6b);
      b = mix(b + from[at + i], 0xc2b2ae35);
    }
    lanes[0] = (lanes[0] + sign * a) | 0;
    lanes[1] = (lanes[1] + sign * (b ^ a)) | 0;
  }

  var rows = {
    width: width,

    /** How many rows there are, and how many keys have any: to read alone.
     * (Numbers, not getters, which are each object's own: asked before every
     * read, they were most of what one took.) */
    size: under ? under.size : 0,
    keys: under ? under.keys : 0,

    /** Key's rows into out, all their numbers one after another: how many. */
    read: function (key, out) {
      if (rows.keys === 0) return 0;

      var b = blocks.get(key, -1);

      if (b < 0) return under ? under.read(key, out) : 0;

      // (a remainder of a number past 32 bits is dear)
      var small = b < 0x80000000,
        n = small ? b & (MOST - 1) : b % MOST,
        at = (small ? b >> BITS : (b - n) / MOST) * width;

      for (var i = 0; i < n * width; i++) out[i] = data[at + i];

      return n;
    },

    /** How many rows key has. */
    count: function (key) {
      if (rows.keys === 0) return 0;

      var b = blocks.get(key, -1);

      return b >= 0 ? b % MOST : under ? under.count(key) : 0;
    },

    /** Key has these rows from now on, n of them (all of values). */
    set: function (key, values, n) {
      if (!values) n = 0;
      else if (n === undefined) n = values.length / width;
      if (n >= MOST || n !== Math.floor(n))
        throw new RangeError("Rows: " + n + " rows");

      var had = rows.read(key, one),
        b = blocks.get(key, -1);

      if (had > 0) {
        weigh(key, one, 0, had, -1);
        rows.size -= had;
        rows.keys--;
      }
      if (b >= 0) {
        blocks.delete(key);
        if (b % MOST > 0)
          (free[b % MOST] = free[b % MOST] || []).push(Math.floor(b / MOST));
      }
      if (n === 0) {
        // (over others: said to be none)
        if (under && under.count(key) > 0) blocks.set(key, 0);

        return;
      }

      var at = free[n] && free[n].length > 0 ? free[n].pop() : used;

      if (at === used) {
        used += n;
        data = grow(data, used * width);
      }
      for (var i = 0; i < n * width; i++) data[at * width + i] = values[i];
      blocks.set(key, at * MOST + n);
      // (as they are kept: what does not fit the type is not what was given)
      weigh(key, data, at * width, n, 1);
      rows.size += n;
      rows.keys++;
    },

    /** The keys that have rows, the lowest first: a new array. */
    list: function () {
      var out = [];

      blocks.forEach(function (key, b) {
        if (b % MOST > 0) out.push(key);
      });
      if (under)
        under.list().forEach(function (key) {
          if (!blocks.has(key)) out.push(key);
        });

      return out.sort(function (a, b) {
        return a - b;
      });
    },

    /** The keys set here and not in the one under, none left of some too. */
    changed: function () {
      var out = [];

      blocks.forEach(function (key) {
        out.push(key);
      });

      return out.sort(function (a, b) {
        return a - b;
      });
    },

    /** All of it as two numbers of 32 bits: the same rows, the same. */
    lanes: function () {
      return lanes.slice();
    },

    /** And as 16 hex digits. */
    digest: function () {
      return lanes
        .map(function (l) {
          return (l >>> 0).toString(16).padStart(8, "0");
        })
        .join("");
    },
  };

  return rows;
}

function mix(h, by) {
  h = Math.imul(h ^ (h >>> 15), by);
  h = Math.imul(h ^ (h >>> 13), 0x27d4eb2f) + 0x165667b1;

  return (h ^ (h >>> 16)) | 0;
}
