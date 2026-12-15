/**
 * A height grid's relief, a tile at a time: how steep each tile is, which
 * way it falls, how far it stands above or below the ground round it
 * (ridges and tops, valleys and hollows), and the gentle benches on steep
 * ground (terraces). Windowed means come from a summed-area table, so any
 * radius costs the same.
 *
 *   var r = Relief(w, h);
 *   r.measure(points);            //(w + 1) * (h + 1) corner heights, rows
 *   r.spread[t], r.mid[t], r.gx[t], r.gy[t]   //t = y * w + x
 *   r.mean(r.mid, radius, out);   //out[t]: the field's mean within radius
 *   r.position(radius, out);      //mid less the mean round it (+ ridge)
 *   r.benches(flat, steep, radius, least, out);  //1: a bench, 0 not
 */
export function Relief(w, h) {
  var n = w * h,
    //per tile: highest corner less lowest, mean of the four, fall along x
    //and along y (+ = up towards +x, +y)
    spread = new Float32Array(n),
    mid = new Float32Array(n),
    gx = new Float32Array(n),
    gy = new Float32Array(n),
    sat = new Float64Array((w + 1) * (h + 1)),
    scratch = new Float32Array(n);

  function measure(points) {
    var W = w + 1;

    for (var y = 0; y < h; y++)
      for (var x = 0; x < w; x++) {
        var a = points[y * W + x],
          b = points[y * W + x + 1],
          c = points[(y + 1) * W + x],
          d = points[(y + 1) * W + x + 1],
          lo = Math.min(a, b, c, d),
          hi = Math.max(a, b, c, d),
          t = y * w + x;

        spread[t] = hi - lo;
        mid[t] = (a + b + c + d) / 4;
        gx[t] = (b + d - a - c) / 2;
        gy[t] = (c + d - a - b) / 2;
      }
  }

  //the summed-area table of field: sat[(y + 1) * (w + 1) + x + 1] = the sum
  //over tiles 0..x, 0..y
  function table(field) {
    var W = w + 1;

    for (var x = 0; x <= w; x++) sat[x] = 0;

    for (var y = 0; y < h; y++) {
      var row = 0;

      sat[(y + 1) * W] = 0;

      for (x = 0; x < w; x++) {
        row += field[y * w + x];
        sat[(y + 1) * W + x + 1] = sat[y * W + x + 1] + row;
      }
    }
  }

  //out[t]: the mean of field over the square of tiles within radius of t,
  //cut at the grid's edges
  function mean(field, radius, out) {
    var W = w + 1;

    table(field);

    for (var y = 0; y < h; y++) {
      var y0 = Math.max(0, y - radius),
        y1 = Math.min(h, y + radius + 1);

      for (var x = 0; x < w; x++) {
        var x0 = Math.max(0, x - radius),
          x1 = Math.min(w, x + radius + 1),
          sum =
            sat[y1 * W + x1] -
            sat[y0 * W + x1] -
            sat[y1 * W + x0] +
            sat[y0 * W + x0];

        out[y * w + x] = sum / ((x1 - x0) * (y1 - y0));
      }
    }

    return out;
  }

  //out[t]: how far tile t stands above (+) or below (-) the mean round it
  function position(radius, out) {
    mean(mid, radius, out);

    for (var t = 0; t < n; t++) out[t] = mid[t] - out[t];

    return out;
  }

  //out[t]: 1 where tile t is no steeper than flat while at least least of
  //the tiles within radius are steep or steeper - a bench on a hillside
  function benches(flat, steep, radius, least, out) {
    for (var t = 0; t < n; t++) scratch[t] = spread[t] >= steep ? 1 : 0;

    mean(scratch, radius, scratch);

    for (t = 0; t < n; t++)
      out[t] = spread[t] <= flat && scratch[t] >= least ? 1 : 0;

    return out;
  }

  return {
    w: w,
    h: h,
    spread: spread,
    mid: mid,
    gx: gx,
    gy: gy,
    measure: measure,
    mean: mean,
    position: position,
    benches: benches,
  };
}
