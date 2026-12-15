/**
 * Deterministic math: sin, cos, exp, log, log2, pow, atan, atan2, tanh,
 * hypot out of + - * / and sqrt alone, which IEEE 754 rounds exactly - so
 * the same numbers come out in every JavaScript engine, where Math's
 * functions may differ in the last bit (and a world simulated from them
 * drifts apart). Within ~1e-15 of Math's.
 *
 *   import D from "shared/detmath"; D.sin(x)
 *   D.expMany(x, out, n), D.sinCosMany(x, s, c, n) - the same numbers for
 *   arrays, faster (the series side by side)
 */

var PI = 3.141592653589793,
  TAU = 6.283185307179586,
  HALF_PI = 1.5707963267948966,
  //2 pi split into a part exact in a double's top bits and the rest, so a
  //multiple of it comes off x without losing x's low bits
  TAU_HI = 6.283185307179586,
  TAU_LO = 2.4492935982947064e-16,
  LN2 = 0.6931471805599453,
  LN2_HI = 0.6931471803691238,
  LN2_LO = 1.9082149292705877e-10;

//sin of r in [-pi/4, pi/4], cos of it: Taylor to the 19th / 18th power
function sinPoly(r) {
  var r2 = r * r;

  return (
    r *
    (1 +
      r2 *
        (-1 / 6 +
          r2 *
            (1 / 120 +
              r2 *
                (-1 / 5040 +
                  r2 *
                    (1 / 362880 +
                      r2 *
                        (-1 / 39916800 +
                          r2 *
                            (1 / 6227020800 + r2 * (-1 / 1307674368000))))))))
  );
}

function cosPoly(r) {
  var r2 = r * r;

  return (
    1 +
    r2 *
      (-1 / 2 +
        r2 *
          (1 / 24 +
            r2 *
              (-1 / 720 +
                r2 *
                  (1 / 40320 +
                    r2 *
                      (-1 / 3628800 +
                        r2 *
                          (1 / 479001600 +
                            r2 * (-1 / 87178291200 + r2 / 20922789888000)))))))
  );
}

//x brought into [-pi/4, pi/4] (rq[0]) and which quarter turn it was in
//(rq[1])
var rq = [0, 0];

function reduce(x) {
  var k = Math.round(x / TAU),
    r = x - k * TAU_HI - k * TAU_LO,
    q = Math.round(r / HALF_PI);

  rq[0] = r - q * HALF_PI;
  rq[1] = ((q % 4) + 4) % 4;
}

function sin(x) {
  if (!isFinite(x)) return NaN;

  reduce(x);

  var r = rq[0];

  switch (rq[1]) {
    case 0:
      return sinPoly(r);
    case 1:
      return cosPoly(r);
    case 2:
      return -sinPoly(r);
    default:
      return -cosPoly(r);
  }
}

function cos(x) {
  if (!isFinite(x)) return NaN;

  reduce(x);

  var r = rq[0];

  switch (rq[1]) {
    case 0:
      return cosPoly(r);
    case 1:
      return -sinPoly(r);
    case 2:
      return -cosPoly(r);
    default:
      return sinPoly(r);
  }
}

//2 to the integer k, exactly: halved or doubled k times, kept for the
//k exp asks (+-600)
function pow2Slow(k) {
  var out = 1,
    b = k < 0 ? 0.5 : 2;

  for (k = Math.abs(k); k > 0; k--) out *= b;

  return out;
}

var POW2 = new Float64Array(1201);

for (var k2 = -600; k2 <= 600; k2++) POW2[k2 + 600] = pow2Slow(k2);

function pow2(k) {
  return k >= -600 && k <= 600 ? POW2[k + 600] : pow2Slow(k);
}

function exp(x) {
  if (x !== x) return NaN;
  if (x > 709.7) return Infinity;
  if (x < -745) return 0;

  var k = Math.round(x / LN2),
    r = x - k * LN2_HI - k * LN2_LO,
    //Taylor to the 14th power, |r| <= ln 2 / 2
    s = 1,
    t = 1;

  for (var i = 1; i <= 14; i++) {
    t = (t * r) / i;
    s += t;
  }

  //2^k in two halves, so neither over- nor underflows on the way
  var h = k >> 1;

  return s * pow2(h) * pow2(k - h);
}

//exp of x[0..n) into out, each the same number exp gives - the series
//worked out for all of them a term at a time, so they run side by side
//instead of one after another (n up to 64 at a time)
var MK = new Float64Array(64),
  MR = new Float64Array(64),
  MT = new Float64Array(64),
  MS = new Float64Array(64);

function expMany(x, out, n) {
  for (var at = 0; at < n; at += 64) {
    var m = Math.min(64, n - at),
      c,
      v,
      k;

    for (c = 0; c < m; c++) {
      v = x[at + c];
      k = Math.round(v / LN2);
      MK[c] = k;
      MR[c] = v - k * LN2_HI - k * LN2_LO;
      MT[c] = 1;
      MS[c] = 1;
    }
    for (var i = 1; i <= 14; i++)
      for (c = 0; c < m; c++) {
        var t = (MT[c] * MR[c]) / i;

        MT[c] = t;
        MS[c] += t;
      }
    for (c = 0; c < m; c++) {
      v = x[at + c];
      k = MK[c];

      var h = k >> 1;

      out[at + c] =
        v !== v
          ? NaN
          : v > 709.7
            ? Infinity
            : v < -745
              ? 0
              : MS[c] * pow2(h) * pow2(k - h);
    }
  }
}

//sin and cos of x[0..n) into s and c, each the same number sin and cos
//give: the turn taken off once for both
function sinCosMany(x, s, c, n) {
  for (var i = 0; i < n; i++) {
    var v = x[i];

    if (!isFinite(v)) {
      s[i] = NaN;
      c[i] = NaN;
      continue;
    }
    reduce(v);

    var r = rq[0],
      sp = sinPoly(r),
      cp = cosPoly(r);

    switch (rq[1]) {
      case 0:
        s[i] = sp;
        c[i] = cp;
        break;
      case 1:
        s[i] = cp;
        c[i] = -sp;
        break;
      case 2:
        s[i] = -sp;
        c[i] = -cp;
        break;
      default:
        s[i] = -cp;
        c[i] = sp;
    }
  }
}

function log(x) {
  if (x !== x || x < 0) return NaN;
  if (x === 0) return -Infinity;
  if (x === Infinity) return Infinity;

  //x = m 2^e, m in [sqrt(1/2), sqrt(2))
  var e = 0;

  while (x >= 1.4142135623730951) {
    x *= 0.5;
    e++;
  }
  while (x < 0.7071067811865476) {
    x *= 2;
    e--;
  }

  //log m = 2 atanh((m - 1) / (m + 1)), |z| < 0.172
  var z = (x - 1) / (x + 1),
    z2 = z * z,
    s = 0,
    p = z;

  for (var i = 1; i <= 41; i += 2) {
    s += p / i;
    p *= z2;
  }

  return 2 * s + e * LN2_HI + e * LN2_LO;
}

function log2(x) {
  return log(x) / LN2;
}

function pow(a, b) {
  if (b === 0) return 1;
  if (a === 0) return b > 0 ? 0 : Infinity;

  //a whole power by squaring, exactly as far as the products are exact
  if (b === Math.round(b) && Math.abs(b) <= 64) {
    var out = 1,
      base = b < 0 ? 1 / a : a;

    for (var n = Math.abs(b); n > 0; n >>= 1) {
      if (n & 1) out *= base;
      base *= base;
    }

    return out;
  }

  if (a < 0) return NaN;

  return exp(b * log(a));
}

function atan(x) {
  if (x !== x) return NaN;

  var sign = x < 0 ? -1 : 1,
    off = 0;

  x = Math.abs(x);
  if (x > 1) {
    x = 1 / x;
    off = HALF_PI;
  }
  //halved twice: atan x = 2 atan(x / (1 + sqrt(1 + x^2))), |x| <= 0.2
  var halvings = 0;

  while (x > 0.2) {
    x = x / (1 + Math.sqrt(1 + x * x));
    halvings++;
  }

  var x2 = x * x,
    s = 0,
    p = x;

  for (var i = 1; i <= 41; i += 2) {
    s += ((i & 2 ? -1 : 1) * p) / i;
    p *= x2;
  }
  s *= pow2(halvings);

  return sign * (off ? off - s : s);
}

function atan2(y, x) {
  if (x !== x || y !== y) return NaN;
  if (x === 0) return y > 0 ? HALF_PI : y < 0 ? -HALF_PI : 0;

  var a = atan(y / x);

  if (x > 0) return a;

  return y >= 0 ? a + PI : a - PI;
}

function tanh(x) {
  if (x > 20) return 1;
  if (x < -20) return -1;

  var e = exp(2 * x);

  return (e - 1) / (e + 1);
}

function hypot(a, b) {
  return Math.sqrt(a * a + b * b);
}

export default {
  PI: PI,
  TAU: TAU,
  sin: sin,
  cos: cos,
  exp: exp,
  expMany: expMany,
  sinCosMany: sinCosMany,
  log: log,
  log2: log2,
  pow: pow,
  atan: atan,
  atan2: atan2,
  tanh: tanh,
  hypot: hypot,
};
