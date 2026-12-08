//Pictures as plain pixels - {width, height, data}, data RGBA, not
//premultiplied, the way the generators paint them - and putting them
//together the way a 2d canvas would, without one.
//
//A canvas would keep them on the GPU, and every picture put together on one
//would have to be read back off it to go anywhere else - a wait for the GPU
//on the main thread, every time. Kept as pixels, they never leave the CPU
//until they are uploaded.
//
//Every function puts w by h of src, from sx, sy, at dx, dy of dst - pixels dw
//wide - whatever of it falls outside dst left out.

/**
 * As drawImage would, source-over.
 */
function over(dst, dw, src, sx, sy, w, h, dx, dy) {
  put(dst, dw, src, sx, sy, w, h, dx, dy, OVER, 0, 0, 0, 0);
}

/**
 * The shape of it, all in one colour, source-over - what is behind it hidden
 * as much as it is there.
 */
function silhouette(dst, dw, src, sx, sy, w, h, dx, dy, r, g, b) {
  put(dst, dw, src, sx, sy, w, h, dx, dy, SHAPE, r, g, b, 0);
}

/**
 * The shape of it in white, as much as amount 0..1 of it, added onto what is
 * there ("lighter").
 */
function lighten(dst, dw, src, sx, sy, w, h, dx, dy, amount) {
  put(dst, dw, src, sx, sy, w, h, dx, dy, LIGHTER, 0, 0, 0, amount);
}

var OVER = 0,
  SHAPE = 1,
  LIGHTER = 2;

function put(dst, dw, src, sx, sy, w, h, dx, dy, how, r, g, b, amount) {
  var dh = dst.length / (dw * 4),
    sw = src.width,
    sd = src.data,
    i,
    j;

  //to the nearest whole pixel - a picture put half a pixel over, as a
  //parked car may be, lands on the pixel its middle is nearest, never
  //between rows of the pixels
  dx = Math.floor(dx + 0.5);
  dy = Math.floor(dy + 0.5);
  sx = Math.floor(sx + 0.5);
  sy = Math.floor(sy + 0.5);
  w = Math.floor(w + 0.5);
  h = Math.floor(h + 0.5);

  //what falls outside either picture left out
  if (dx < 0) {
    sx -= dx;
    w += dx;
    dx = 0;
  }
  if (dy < 0) {
    sy -= dy;
    h += dy;
    dy = 0;
  }
  w = Math.min(w, dw - dx, sw - sx);
  h = Math.min(h, dh - dy, src.height - sy);

  for (j = 0; j < h; j++) {
    var s = ((sy + j) * sw + sx) * 4,
      d = ((dy + j) * dw + dx) * 4;

    for (i = 0; i < w; i++, s += 4, d += 4) {
      var sa = sd[s + 3];

      if (sa === 0) continue;

      if (how === LIGHTER) {
        add(dst, d, sa * amount);
        continue;
      }

      var sr = how === SHAPE ? r : sd[s],
        sg = how === SHAPE ? g : sd[s + 1],
        sb = how === SHAPE ? b : sd[s + 2];

      if (sa === 255) {
        dst[d] = sr;
        dst[d + 1] = sg;
        dst[d + 2] = sb;
        dst[d + 3] = 255;
        continue;
      }

      //over what is there, as much as it is there
      var da = dst[d + 3] * (255 - sa),
        oa = sa * 255 + da;

      dst[d] = (sr * sa * 255 + dst[d] * da) / oa;
      dst[d + 1] = (sg * sa * 255 + dst[d + 1] * da) / oa;
      dst[d + 2] = (sb * sa * 255 + dst[d + 2] * da) / oa;
      dst[d + 3] = oa / 255;
    }
  }
}

//white, as much as a of 255 of it, added onto the pixel at d - premultiplied,
//as a canvas adds, and back again
function add(dst, d, a) {
  var da = dst[d + 3],
    oa = Math.min(255, da + a);

  if (oa === 0) return;

  var k = 255 / oa,
    f = da / 255;

  dst[d] = (dst[d] * f + a) * k;
  dst[d + 1] = (dst[d + 1] * f + a) * k;
  dst[d + 2] = (dst[d + 2] * f + a) * k;
  dst[d + 3] = oa;
}

//how halve makes a pixel of four
var MEAN = 0,
  NORMALS = 1,
  NEAREST = 2;

/**
 * The picture half as big, as painted - a half-size variant of a picture
 * (client/canvascache): w by h of src (sw wide) from sx, sy, each 2 by 2 of
 * it one pixel of dst (dw wide) at dx, dy - a w or h odd, the pixel past it
 * taken as not there. A pixel is there where at least two of its four are
 * (a pick of the shape, never a fade at its edges), as see-through as those
 * are on average; otherwise nothing. How:
 *
 * - MEAN: the mean of those there, each by how much of it is there
 *   (premultiplied), as painted again.
 * - NORMALS: a direction a pixel, x, y, z as red, green, blue (0..255 for
 *   -1..1; black, no direction, as +z): the mean of those there, made a
 *   direction again and painted as one - black where all were black.
 * - NEAREST: of those there, the one whose red plus `row` times its row down
 *   is the most, as it is - never a mean.
 */
function halve(src, sw, sx, sy, w, h, dst, dw, dx, dy, how, row) {
  var hw = (w + 1) >> 1,
    hh = (h + 1) >> 1,
    i,
    j,
    u,
    v,
    s,
    a,
    n,
    all,
    r,
    g,
    b,
    k,
    up,
    best,
    at,
    d;

  for (j = 0; j < hh; j++)
    for (i = 0; i < hw; i++) {
      r = g = b = n = all = up = 0;
      best = -Infinity;
      at = -1;

      for (v = 0; v < 2; v++) {
        if (2 * j + v >= h) break;
        for (u = 0; u < 2; u++) {
          if (2 * i + u >= w) break;
          s = ((sy + 2 * j + v) * sw + sx + 2 * i + u) * 4;
          a = src[s + 3];
          if (a === 0) continue;
          n++;
          all += a;

          if (how === MEAN) {
            r += src[s] * a;
            g += src[s + 1] * a;
            b += src[s + 2] * a;
          } else if (how === NORMALS) {
            //weighed by how much of it is there
            if (src[s] + src[s + 1] + src[s + 2] < 1) {
              b += a;
              up++;
            } else {
              r += (src[s] * (2 / 255) - 1) * a;
              g += (src[s + 1] * (2 / 255) - 1) * a;
              b += (src[s + 2] * (2 / 255) - 1) * a;
            }
          } else {
            k = src[s] + row * v;
            if (k > best) {
              best = k;
              at = s;
            }
          }
        }
      }

      d = ((dy + j) * dw + dx + i) * 4;
      if (n < 2) {
        dst[d] = dst[d + 1] = dst[d + 2] = dst[d + 3] = 0;
        continue;
      }
      if (how === NEAREST) {
        dst[d] = src[at];
        dst[d + 1] = src[at + 1];
        dst[d + 2] = src[at + 2];
        dst[d + 3] = src[at + 3];
        continue;
      }

      if (how === NORMALS) {
        k = Math.sqrt(r * r + g * g + b * b);
        if (up === n || k === 0) r = g = b = 0;
        else {
          r = (r / k + 1) * 127.5;
          g = (g / k + 1) * 127.5;
          b = (b / k + 1) * 127.5;
        }
      } else {
        r /= all;
        g /= all;
        b /= all;
      }
      dst[d] = Math.round(r);
      dst[d + 1] = Math.round(g);
      dst[d + 2] = Math.round(b);
      dst[d + 3] = Math.round(all / n);
    }
}

/**
 * The pixels of a picture the browser decoded - an ImageBitmap, an image.
 */
function fromImage(image) {
  var w = image.width,
    h = image.height,
    canvas =
      typeof OffscreenCanvas !== "undefined"
        ? new OffscreenCanvas(w, h)
        : Object.assign(document.createElement("canvas"), {
            width: w,
            height: h,
          }),
    ctx = canvas.getContext("2d", { willReadFrequently: true });

  ctx.drawImage(image, 0, 0);

  return { width: w, height: h, data: ctx.getImageData(0, 0, w, h).data };
}

export default {
  over: over,
  silhouette: silhouette,
  lighten: lighten,
  halve: halve,
  MEAN: MEAN,
  NORMALS: NORMALS,
  NEAREST: NEAREST,
  fromImage: fromImage,
};
