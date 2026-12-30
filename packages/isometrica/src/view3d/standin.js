/**
 * Stand-in buildings with detail (go3d step 02b, not art: P3 decides the
 * look) - from a footprint, storeys and a seed, at three levels: 0 full (a
 * body, a pitched or flat roof, framed windows a storey and side, a door, a
 * chimney or a roof unit; 300-2,000 triangles by size), 1 body and roof
 * with the windows as colour bands, 2 a box. Windows and chimneys are unit
 * parts placed by a pose, merged into the writer or handed out as poses
 * for instancing. Trees: unit cones at three levels.
 */
import {
  writer,
  addBox,
  addQuad,
  addGable,
  addCone,
  addPlaced,
  finish,
} from "shared/mesh";

// the most triangles a building's level 0 may take
export var MOST = 2000;

var GLASS = [60, 70, 85],
  FRAME = [225, 225, 220],
  ROOF = [112, 104, 100],
  DOOR = [85, 80, 78],
  BAND = [96, 104, 116];

function unit(make) {
  var w = writer(64, 96);

  make(w);
  return finish(w);
}

// a window in a unit box (x width, y height, z out of the wall): a frame,
// the glass standing out of it, a sill under - 30 triangles
export var WINDOW = unit(function (w) {
  addBox(w, 0, 0, 0, 1, 1, 0.4, FRAME[0], FRAME[1], FRAME[2]);
  addBox(w, 0.12, 0.1, 0, 0.88, 0.92, 0.7, GLASS[0], GLASS[1], GLASS[2]);
  addBox(w, -0.1, -0.12, 0, 1.1, 0.02, 1, FRAME[0], FRAME[1], FRAME[2]);
});

export var CHIMNEY = unit(function (w) {
  addBox(w, 0, 0, 0, 1, 1, 1, 150, 120, 110);
});

// trees by level: a trunk and a cone of 7 sides (17 triangles), 5 sides, 3
export var TREES = [
  unit(function (w) {
    addBox(w, -0.06, 0, -0.06, 0.06, 0.3, 0.06, 110, 85, 60);
    addCone(w, 0, 0.22, 0, 0.32, 0.78, 7, 70, 120, 70);
  }),
  unit(function (w) {
    addCone(w, 0, 0, 0, 0.32, 1, 5, 70, 120, 70);
  }),
  unit(function (w) {
    addCone(w, 0, 0, 0, 0.32, 1, 3, 70, 120, 70);
  }),
];

/** Poses of placed parts, 7 floats each (x, y, z, yaw, sx, sy, sz). */
export function Poses() {
  this.a = new Float32Array(7 * 64);
  this.n = 0;
}

Poses.prototype.push = function (x, y, z, yaw, sx, sy, sz) {
  if ((this.n + 1) * 7 > this.a.length) {
    var b = new Float32Array(this.a.length * 2);

    b.set(this.a);
    this.a = b;
  }
  this.a.set([x, y, z, yaw, sx, sy, sz], this.n * 7);
  this.n++;
};

// windows a tile of wall, most first: the first that keeps level 0 under
// MOST is taken
var DENSITY = [2, 1.5, 1, 0.75, 0.5, 0.35, 0.25];

/** How many windows a side of length len gets at density d. */
function across(len, d) {
  return Math.max(1, Math.round(len * d));
}

export var WINDOW_TRIS = WINDOW.triangles;

/**
 * A building: o = {x0, z0, x1, z1 (its walls), base, storey (height of
 * one), storeys, pitched, seed, front (the side its door is on: 0 +z, 1 -z,
 * 2 +x, 3 -x; without one, by the seed)}. The density its windows get.
 */
export function densityOf(o) {
  var rows = Math.max(1, Math.floor(o.storeys)),
    w = o.x1 - o.x0,
    d = o.z1 - o.z0;

  for (var k = 0; k < DENSITY.length; k++) {
    var n = 2 * (across(w, DENSITY[k]) + across(d, DENSITY[k])) * rows;

    if (n * WINDOW_TRIS + 80 <= MOST) return DENSITY[k];
  }
  return DENSITY[DENSITY.length - 1];
}

/** How many windows and chimneys a building's level 0 has. */
export function partsOf(o) {
  if (o.storeys < 1) return { windows: 0, chimneys: 0 };

  var d = densityOf(o),
    rows = Math.max(1, Math.floor(o.storeys));

  return {
    windows: 2 * (across(o.x1 - o.x0, d) + across(o.z1 - o.z0, d)) * rows - 1,
    chimneys: 1,
  };
}

// a quad on side s (0 +z, 1 -z, 2 +x, 3 -x) of x0..x1, z0..z1 from ya to yb
function side(w, s, x0, z0, x1, z1, ya, yb, c) {
  if (s === 0)
    addQuad(
      w,
      x0,
      ya,
      z1,
      x1,
      ya,
      z1,
      x1,
      yb,
      z1,
      x0,
      yb,
      z1,
      c[0],
      c[1],
      c[2],
    );
  else if (s === 1)
    addQuad(
      w,
      x1,
      ya,
      z0,
      x0,
      ya,
      z0,
      x0,
      yb,
      z0,
      x1,
      yb,
      z0,
      c[0],
      c[1],
      c[2],
    );
  else if (s === 2)
    addQuad(
      w,
      x1,
      ya,
      z1,
      x1,
      ya,
      z0,
      x1,
      yb,
      z0,
      x1,
      yb,
      z1,
      c[0],
      c[1],
      c[2],
    );
  else
    addQuad(
      w,
      x0,
      ya,
      z0,
      x0,
      ya,
      z1,
      x0,
      yb,
      z1,
      x0,
      yb,
      z0,
      c[0],
      c[1],
      c[2],
    );
}

var GREY = [0, 0, 0];

/**
 * Writes building o at `level` into writer w. parts, given ({windows,
 * chimneys}: Poses, chimneys may be null), takes the windows' and
 * chimney's poses instead of their geometry (level 0 only). Returns the triangles written.
 */
export function standin(w, level, o, parts) {
  var t0 = w.t,
    x0 = o.x0,
    z0 = o.z0,
    x1 = o.x1,
    z1 = o.z1,
    base = o.base,
    eave = base + o.storeys * o.storey,
    wide = x1 - x0 >= z1 - z0,
    rise = o.pitched ? 0.35 * Math.min(x1 - x0, z1 - z0) : 0,
    g = o.grey;

  GREY[0] = GREY[1] = GREY[2] = g;
  // a square or a park: a slab at every level
  if (o.storeys < 1) {
    addBox(w, x0, base, z0, x1, eave, z1, g, g, g);
    return (w.t - t0) / 3;
  }
  if (level >= 2) {
    addBox(w, x0, base, z0, x1, eave + rise / 2, z1, g, g, g);
    return (w.t - t0) / 3;
  }
  if (level === 1) {
    var rows1 = Math.max(1, Math.floor(o.storeys)),
      st = o.storey;

    for (var s1 = 0; s1 < 4; s1++) {
      var y = base;

      for (var f1 = 0; f1 < rows1; f1++) {
        var yf = base + f1 * st;

        side(w, s1, x0, z0, x1, z1, y, yf + 0.35 * st, GREY);
        side(w, s1, x0, z0, x1, z1, yf + 0.35 * st, yf + 0.8 * st, BAND);
        y = yf + 0.8 * st;
      }
      side(w, s1, x0, z0, x1, z1, y, eave, GREY);
    }
    roof(w, o, eave, rise, wide, 0);
    return (w.t - t0) / 3;
  }

  // level 0
  addBox(w, x0, base, z0, x1, eave, z1, g, g, g);
  roof(w, o, eave, rise, wide, 0.06);

  var d = densityOf(o),
    rows = Math.max(1, Math.floor(o.storeys)),
    st0 = o.storey,
    ww = 0,
    wh = 0.45 * st0,
    depth = 0.05,
    front = o.front === undefined ? o.seed & 3 : o.front,
    win = parts ? parts.windows : null;

  // the door: in the middle of the front, where a ground-floor window was
  doorOn(w, front, x0, z0, x1, z1, base, st0);
  for (var s = 0; s < 4; s++) {
    var len = s < 2 ? x1 - x0 : z1 - z0,
      n = across(len, d),
      gap = len / n;

    ww = Math.min(0.22, 0.6 * gap);
    for (var f = 0; f < rows; f++) {
      var wy = base + f * st0 + 0.3 * st0;

      for (var k = 0; k < n; k++) {
        if (f === 0 && s === front && k === n >> 1) continue;

        var c = (k + 0.5) * gap,
          px,
          pz,
          yaw;

        if (s === 0) {
          px = x0 + c - ww / 2;
          pz = z1;
          yaw = 0;
        } else if (s === 1) {
          px = x1 - c + ww / 2;
          pz = z0;
          yaw = Math.PI;
        } else if (s === 2) {
          px = x1;
          pz = z1 - c + ww / 2;
          yaw = Math.PI / 2;
        } else {
          px = x0;
          pz = z0 + c - ww / 2;
          yaw = -Math.PI / 2;
        }
        if (win) win.push(px, wy, pz, yaw, ww, wh, depth);
        else addPlaced(w, WINDOW, px, wy, pz, yaw, ww, wh, depth);
      }
    }
  }

  // a chimney on a pitched roof, a roof unit on a flat one
  var u = ((o.seed >> 2) & 7) / 7,
    cx,
    cz,
    cy,
    cw,
    ch;

  if (o.pitched) {
    cw = 0.12;
    cx = wide ? x0 + 0.15 + u * (x1 - x0 - 0.42) : (x0 + x1) / 2 + 0.05;
    cz = wide ? (z0 + z1) / 2 + 0.05 : z0 + 0.15 + u * (z1 - z0 - 0.42);
    cy = eave + rise * 0.45;
    ch = rise * 0.55 + 0.15;
  } else {
    cw = Math.min(0.3, (x1 - x0) * 0.3);
    cx = x0 + 0.1 + u * (x1 - x0 - cw - 0.2);
    cz = z0 + 0.15;
    cy = eave;
    ch = 0.14;
  }
  if (parts && parts.chimneys) parts.chimneys.push(cx, cy, cz, 0, cw, ch, cw);
  else addPlaced(w, CHIMNEY, cx, cy, cz, 0, cw, ch, cw);

  return (w.t - t0) / 3;
}

// a pitched roof (overhang beyond the walls), or a flat one: at level 0 a
// parapet round it
function roof(w, o, eave, rise, wide, over) {
  var x0 = o.x0,
    z0 = o.z0,
    x1 = o.x1,
    z1 = o.z1,
    r = ROOF;

  if (o.pitched) {
    addGable(
      w,
      x0 - over,
      z0 - over,
      x1 + over,
      z1 + over,
      eave,
      eave + rise,
      wide,
      r[0],
      r[1],
      r[2],
    );
    return;
  }
  if (!over) {
    addQuad(
      w,
      x0,
      eave,
      z1,
      x1,
      eave,
      z1,
      x1,
      eave,
      z0,
      x0,
      eave,
      z0,
      r[0],
      r[1],
      r[2],
    );
    return;
  }
  var t = 0.04,
    h = eave + 0.08,
    g = o.grey;

  addBox(w, x0, eave, z0, x1, h, z0 + t, g, g, g);
  addBox(w, x0, eave, z1 - t, x1, h, z1, g, g, g);
  addBox(w, x0, eave, z0 + t, x0 + t, h, z1 - t, g, g, g);
  addBox(w, x1 - t, eave, z0 + t, x1, h, z1 - t, g, g, g);
}

// a door and a canopy over it, in the middle of side s
function doorOn(w, s, x0, z0, x1, z1, base, storey) {
  var dw = 0.08,
    dh = 0.7 * storey,
    d = DOOR,
    mx = (x0 + x1) / 2,
    mz = (z0 + z1) / 2,
    o = 0.03,
    cy = base + dh;

  if (s === 0) {
    addBox(w, mx - dw, base, z1, mx + dw, cy, z1 + o, d[0], d[1], d[2]);
    addBox(
      w,
      mx - dw - 0.03,
      cy,
      z1,
      mx + dw + 0.03,
      cy + 0.03,
      z1 + 0.1,
      d[0],
      d[1],
      d[2],
    );
  } else if (s === 1) {
    addBox(w, mx - dw, base, z0 - o, mx + dw, cy, z0, d[0], d[1], d[2]);
    addBox(
      w,
      mx - dw - 0.03,
      cy,
      z0 - 0.1,
      mx + dw + 0.03,
      cy + 0.03,
      z0,
      d[0],
      d[1],
      d[2],
    );
  } else if (s === 2) {
    addBox(w, x1, base, mz - dw, x1 + o, cy, mz + dw, d[0], d[1], d[2]);
    addBox(
      w,
      x1,
      cy,
      mz - dw - 0.03,
      x1 + 0.1,
      cy + 0.03,
      mz + dw + 0.03,
      d[0],
      d[1],
      d[2],
    );
  } else {
    addBox(w, x0 - o, base, mz - dw, x0, cy, mz + dw, d[0], d[1], d[2]);
    addBox(
      w,
      x0 - 0.1,
      cy,
      mz - dw - 0.03,
      x0,
      cy + 0.03,
      mz + dw + 0.03,
      d[0],
      d[1],
      d[2],
    );
  }
}

/** Tree at level k (0-2) placed: its foot at (x, y, z), `size` tall. */
export function tree(w, level, x, y, z, size) {
  addPlaced(w, TREES[Math.min(level, 2)], x, y, z, 0, size, size, size);
}
