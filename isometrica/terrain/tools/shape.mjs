/**
 * The height model's shaping pass, as CONCEPT.md track B has it (a
 * prototype; a pick goes to `shared/`): raw heights at grid points in, a
 * tile's own four corners out. Each tile owns its corners; two tiles that
 * disagree on an edge have a wall between them.
 *
 * - A tile whose edges rise at most MAX steps keeps its corners: a slope,
 *   stretched up to MAX steps a tile.
 * - Steeper, the ground breaks. The tile keeps to one side of the break -
 *   the side most of its corners are on, the lower on a tie - and stretches
 *   up to MAX toward the other: the transitional slope at a cliff's foot
 *   (or its brow). What is left over is wall.
 *
 * corners: a, b, c, d = (i, j), (i+1, j), (i, j+1), (i+1, j+1).
 */
export var MAX = 2;

//four raw corner heights -> the tile's own (a new array)
export function shapeTile(h) {
  var a = h[0],
    b = h[1],
    c = h[2],
    d = h[3];

  if (
    Math.abs(a - b) <= MAX &&
    Math.abs(a - c) <= MAX &&
    Math.abs(b - d) <= MAX &&
    Math.abs(c - d) <= MAX
  )
    return [a, b, c, d];

  //the corners in groups split where they are more than MAX apart
  var s = [a, b, c, d].sort((p, q) => p - q),
    groups = [[s[0]]];

  for (var i = 1; i < 4; i++)
    if (s[i] - s[i - 1] > MAX) groups.push([s[i]]);
    else groups[groups.length - 1].push(s[i]);

  var g = 0;

  for (i = 1; i < groups.length; i++)
    if (groups[i].length > groups[g].length) g = i;

  var lo, hi;

  if (g === groups.length - 1 && g > 0) {
    //the upper side: down at most MAX toward the brow
    hi = groups[g][groups[g].length - 1];
    lo = hi - MAX;
  } else {
    lo = groups[g][0];
    hi = lo + MAX;
  }

  return [a, b, c, d].map((v) => Math.min(hi, Math.max(lo, v)));
}

//a whole grid: (n+1)^2 raw heights -> n*n*4 corners (Int16Array)
export function shapeGrid(g, n) {
  var out = new Int16Array(n * n * 4),
    w = n + 1;

  for (var j = 0; j < n; j++)
    for (var i = 0; i < n; i++) {
      var t = shapeTile([
        g[j * w + i],
        g[j * w + i + 1],
        g[(j + 1) * w + i],
        g[(j + 1) * w + i + 1],
      ]);

      out.set(t, (j * n + i) * 4);
    }

  return out;
}
