/**
 * What lies over the world map's ground, drawn on a 2D canvas: the frame -
 * a chart's black and white bar, its lengths round numbers of tiles - the
 * tiles' figures inside it, the cities and the camera.
 */

// how wide the frame is, CSS pixels: the bar, and its lines either side
export var FRAME = 14;

var BAR = 8,
  // how long a length of the bar is about, CSS pixels
  LENGTH = 72,
  DARK = "#1b2340",
  PAPER = "#f7fbff";

// a round number of tiles near raw: 1, 2 or 5 of some power of ten
export function niceStep(raw) {
  var pow = Math.pow(10, Math.floor(Math.log10(Math.max(1, raw)))),
    m = raw / pow;

  return pow * (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10);
}

// all of an edge the same way: thousands where its step is hundreds
function figure(n, step) {
  return step >= 100 ? n / 1000 + "k" : String(n);
}

function label(g, text, x, y) {
  g.strokeText(text, x, y);
  g.fillText(text, x, y);
}

/**
 * @param v {{x, y, s, width, height}} the middle, tiles a CSS pixel, size
 * @param on {{cities, camera, clear}} cities: [{x, y, name}]; camera [x, y];
 *        clear: how far down the figures of y keep out of the buttons' way
 */
export function drawOverlay(canvas, v, on) {
  var dpr = window.devicePixelRatio || 1,
    w = v.width,
    h = v.height,
    g = canvas.getContext("2d"),
    x0 = v.x - (w / 2) * v.s,
    y1 = v.y + (h / 2) * v.s,
    step = niceStep(LENGTH * v.s),
    k;

  if (
    canvas.width !== Math.round(w * dpr) ||
    canvas.height !== Math.round(h * dpr)
  ) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, w, h);
  g.lineJoin = "round";

  function sx(x) {
    return (x - x0) / v.s;
  }

  function sy(y) {
    return (y1 - y) / v.s;
  }

  // the cities, and their names close enough in
  g.font = "800 13px 'Nunito Variable', system-ui, sans-serif";
  g.textAlign = "center";
  g.textBaseline = "bottom";
  on.cities.forEach(function (c) {
    var x = sx(c.x),
      y = sy(c.y);

    if (x < -100 || y < -20 || x > w + 100 || y > h + 40) return;
    g.fillStyle = PAPER;
    g.strokeStyle = DARK;
    // so near that the town itself shows, its name alone
    if (v.s > 1.5) {
      g.lineWidth = 2;
      g.beginPath();
      g.rect(x - 4, y - 4, 8, 8);
      g.fill();
      g.stroke();
    }
    if (v.s > 60) return;
    g.lineWidth = 3.5;
    label(g, c.name, x, y - 7);
  });

  // where the screen's middle is
  if (on.camera) {
    g.fillStyle = "#de5a46";
    g.strokeStyle = PAPER;
    g.lineWidth = 2.5;
    g.beginPath();
    g.arc(sx(on.camera[0]), sy(on.camera[1]), 6, 0, Math.PI * 2);
    g.fill();
    g.stroke();
  }

  // the figures, over the map
  g.font = "700 11px ui-monospace, monospace";
  g.fillStyle = DARK;
  g.strokeStyle = "rgb(247 251 255 / 0.85)";
  g.lineWidth = 3;
  for (k = Math.ceil(x0 / step); sx(k * step) < w - 60; k++)
    if (sx(k * step) > FRAME + 44)
      label(g, figure(k * step, step), sx(k * step), h - FRAME - 4);
  g.textAlign = "left";
  g.textBaseline = "middle";
  for (k = Math.floor(y1 / step); sy(k * step) < h - FRAME - 26; k--)
    if (sy(k * step) > on.clear)
      label(g, figure(k * step, step), FRAME + 5, sy(k * step));

  // the frame: paper, the bar along each side, and a line either side of it
  var edge = (FRAME - BAR) / 2;

  g.fillStyle = PAPER;
  g.beginPath();
  g.rect(0, 0, w, h);
  g.rect(FRAME, FRAME, w - 2 * FRAME, h - 2 * FRAME);
  g.fill("evenodd");
  g.fillStyle = DARK;
  for (k = Math.floor(x0 / step); sx(k * step) < w; k++) {
    if (k & 1) continue;

    var a = Math.max(FRAME, sx(k * step)),
      b = Math.min(w - FRAME, sx((k + 1) * step));

    if (b <= a) continue;
    g.fillRect(a, edge, b - a, BAR);
    g.fillRect(a, h - edge - BAR, b - a, BAR);
  }
  for (k = Math.floor(y1 / step); sy((k + 1) * step) < h; k--) {
    if (k & 1) continue;

    var c = Math.max(FRAME, sy((k + 1) * step)),
      d = Math.min(h - FRAME, sy(k * step));

    if (d <= c) continue;
    g.fillRect(edge, c, BAR, d - c);
    g.fillRect(w - edge - BAR, c, BAR, d - c);
  }
  // the corners closed
  [edge, w - edge - BAR].forEach(function (x) {
    [edge, h - edge - BAR].forEach(function (y) {
      g.fillRect(x, y, BAR, BAR);
    });
  });
  g.strokeStyle = DARK;
  g.lineWidth = 1;
  g.strokeRect(edge - 0.5, edge - 0.5, w - 2 * edge + 1, h - 2 * edge + 1);
  g.strokeRect(
    edge + BAR + 0.5,
    edge + BAR + 0.5,
    w - 2 * (edge + BAR) - 1,
    h - 2 * (edge + BAR) - 1,
  );
}
