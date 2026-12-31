/**
 * What is dug under a tile's top and heaped over it, as sums on heights: a
 * bound is five numbers, steps - its four corners (x y, x+1 y, x y+1, x+1 y+1)
 * and its middle. Two sets a tile, each side of the top by itself: the dug
 * ones air, the heaped ones rock; an end that is null goes on to the top. What
 * a tile's middle says is so for the tile: spans whose middles touch are one,
 * its corners the furthest of theirs.
 * See packages/isometrica-view/docs/view.md (The ground in three axes).
 */

/** A step of the heights, tiles. */
export var STEP = 0.25;

/** Numbers in a span's row: which kind, its lower bound, its upper. */
export var WIDE = 11,
  DUG = 0,
  HEAPED = 1;

// in a row: a middle the tile's split gives; a bound that is the top
export var SPLIT = -32768,
  TOP = 32767;

/** Whether a tile's two triangles meet along b to c (shared/mesh ground). */
export function splitBC(c) {
  return (
    c[0] + c[3] === c[1] + c[2] || Math.abs(c[0] - c[3]) > Math.abs(c[1] - c[2])
  );
}

/** How high the middle of a tile of corners c is. */
export function middleOf(c) {
  return splitBC(c) ? (c[1] + c[2]) / 2 : (c[0] + c[3]) / 2;
}

/** Four corners as a bound. */
export function boundOf(c) {
  return [c[0], c[1], c[2], c[3], middleOf(c)];
}

function lower(a, b) {
  return a === null || b === null
    ? null
    : a.map(function (h, k) {
        return Math.min(h, b[k]);
      });
}

function upper(a, b) {
  return a === null || b === null
    ? null
    : a.map(function (h, k) {
        return Math.max(h, b[k]);
      });
}

/** A set of spans {lo, hi} with one from lo to hi in it as well. */
export function join(list, lo, hi) {
  var under = [],
    over = [];

  list.forEach(function (o) {
    if (o.hi !== null && lo !== null && o.hi[4] < lo[4]) under.push(o);
    else if (o.lo !== null && hi !== null && o.lo[4] > hi[4]) over.push(o);
    else {
      lo = lower(lo, o.lo);
      hi = upper(hi, o.hi);
    }
  });

  return under.concat({ lo: lo, hi: hi }, over);
}

/** And with what is from lo to hi taken out of it. */
export function cut(list, lo, hi) {
  var out = [];

  list.forEach(function (o) {
    if (
      (o.hi !== null && lo !== null && lo[4] >= o.hi[4]) ||
      (o.lo !== null && hi !== null && hi[4] <= o.lo[4])
    )
      return out.push(o);
    if (lo !== null && (o.lo === null || o.lo[4] < lo[4]))
      out.push({ lo: o.lo, hi: o.hi === null ? lo : lower(o.hi, lo) });
    if (hi !== null && (o.hi === null || hi[4] < o.hi[4]))
      out.push({ lo: o.lo === null ? hi : upper(o.lo, hi), hi: o.hi });
  });

  return out;
}

/**
 * The one form of what is dug under and heaped over a top: nothing past it,
 * nothing on its way to it that has come to it, no bound over the one above it
 * at a corner - digging raises no corner, heaping lowers none.
 *
 * @param {{dug: Object[], heaped: Object[]}} spans
 * @param {number[]} top a bound
 */
export function tidy(spans, top) {
  var dug = [],
    heaped = [],
    next = top;

  for (var i = spans.dug.length - 1; i >= 0; i--) {
    var o = spans.dug[i];

    if (o.lo[4] >= top[4]) continue;

    var hi = o.hi === null || o.hi[4] >= top[4] ? null : below(o.hi, next),
      lo = below(o.lo, hi || next);

    // (air no sample of the field would be in)
    if (hi !== null && Math.floor(hi[4]) - Math.ceil(lo[4]) < 1) continue;
    dug.unshift({ lo: lo, hi: hi });
    next = lo;
  }
  // (over ground that is dug away there is no corner of it to keep)
  next = dug.length > 0 && dug[dug.length - 1].hi === null ? null : top;
  spans.heaped.forEach(function (o) {
    if (o.hi[4] <= top[4]) return;

    var lo = o.lo === null || o.lo[4] <= top[4] ? null : above(o.lo, next),
      hi = above(o.hi, lo || next || o.hi);

    heaped.push({ lo: lo, hi: hi });
    next = hi;
  });

  return { dug: dug, heaped: heaped };
}

// a bound's corners no higher, and no lower, than another's, if any
function below(a, b) {
  return [0, 1, 2, 3]
    .map(function (k) {
      return Math.min(a[k], b[k]);
    })
    .concat(a[4]);
}

function above(a, b) {
  if (b === null) return a;

  return [0, 1, 2, 3]
    .map(function (k) {
      return Math.max(a[k], b[k]);
    })
    .concat(a[4]);
}

/**
 * A tile's surfaces from below, rock ending and beginning by turns: {at:
 * bounds, dug: whether a span has each (else it is the top)}.
 */
export function columnOf(spans, top) {
  var at = [],
    dug = [],
    open = false,
    i,
    k;

  function put(bound, by) {
    at.push(bound.slice());
    dug.push(by);
  }

  spans.dug.forEach(function (o) {
    put(o.lo, true);
    if (o.hi !== null) put(o.hi, true);
    open = o.hi === null;
  });
  // (a heap on ground dug away under it stands where that was)
  if (
    open
      ? spans.heaped.length > 0 && spans.heaped[0].lo === null
      : spans.heaped.length === 0 || spans.heaped[0].lo !== null
  )
    put(top, open);
  spans.heaped.forEach(function (o) {
    if (o.lo !== null) put(o.lo, true);
    put(o.hi, true);
  });
  // air no sample is in is none
  for (i = at.length - 2; i > 0; i -= 2)
    if (Math.floor(at[i][4]) - Math.ceil(at[i - 1][4]) < 1) {
      at.splice(i - 1, 2);
      dug.splice(i - 1, 2);
    }
  for (i = at.length - 2; i >= 0; i--)
    for (k = 0; k < 4; k++) at[i][k] = Math.min(at[i][k], at[i + 1][k]);

  return { at: at, dug: dug };
}

/** Spans out of n rows of numbers, and back, the lowest first. */
export function spansOf(rows, n) {
  var out = { dug: [], heaped: [] };

  function bound(at) {
    if (rows[at] === TOP) return null;

    var c = [rows[at], rows[at + 1], rows[at + 2], rows[at + 3]];

    // (in half steps)
    c.push(rows[at + 4] === SPLIT ? middleOf(c) : rows[at + 4] / 2);

    return c;
  }

  for (var i = 0; i < n; i++)
    (rows[i * WIDE] === DUG ? out.dug : out.heaped).push({
      lo: bound(i * WIDE + 1),
      hi: bound(i * WIDE + 6),
    });

  return out;
}

export function rowsOf(spans) {
  var out = [];

  function bound(b) {
    if (b === null) out.push(TOP, TOP, TOP, TOP, TOP);
    else
      out.push(b[0], b[1], b[2], b[3], b[4] === middleOf(b) ? SPLIT : b[4] * 2);
  }

  spans.dug.forEach(function (o) {
    out.push(DUG);
    bound(o.lo);
    bound(o.hi);
  });
  spans.heaped.forEach(function (o) {
    out.push(HEAPED);
    bound(o.lo);
    bound(o.hi);
  });

  return out;
}
