/**
 * The block's things drawn out of a style (round 01): houses, the shop,
 * the lamp, the car, trees and the ground, at level 0 (full) or 1
 * (simplified: body, roof, windows as flat panes). A style says each
 * role's colour (S.c), how a box is made (S.box), how a piece is tagged
 * (S.tag: glow, atlas cell, texel UVs) and a few shapes (overhang, trims,
 * crowns). Options a-d are styles over this.
 */
import { addBox, addQuad, addTriangle, addCone } from "shared/mesh";
import {
  STOREY,
  LAMP,
  CAR,
  BUILDINGS,
  ROAD,
  ALONG_X,
  ALONG_Z,
  heightAt,
} from "./data.js";
import {
  Build,
  ground,
  water,
  plan,
  panel,
  boxOn,
  roadAt,
  kindAt,
} from "./kit.js";

/** The block's solid geometry (ground, buildings, lamp, car) at a level. */
export function block(S, level) {
  var b = new Build();

  ground(
    b,
    function (b, t, wall, x, z) {
      if (wall === null) {
        S.tag(b, b.role, 0, x, 0, z);
        return null;
      }
      b.role = wall
        ? kindAt(t) === ROAD || z >= 8
          ? "bank"
          : "cliff"
        : ground_role(t);
      return S.c(b.role, { t: t, x: x, z: z });
    },
    S.facet || 0,
  );
  if (S.marks) marks(b, S, level);
  for (var i = 0; i < BUILDINGS.length; i++) {
    // the plan beside the builder, for a style's tag to read
    b.plan = plan(i);
    building(b, S, b.plan, level);
  }
  b.plan = null;
  lamp(b, S, level);
  car(b, S, level);
  return b;
}

function ground_role(t) {
  var k = kindAt(t);

  return ["grass", "sand", "road", "bed"][k];
}

// the road's middle line, in dashes, a hair over the asphalt
function marks(b, S, level) {
  if (level > 0) return;
  for (var t = 0; t < 16 * 11; t++) {
    var way = roadAt(t),
      x = t % 16,
      z = (t / 16) | 0,
      c = S.c("mark");

    if (way === ALONG_X)
      for (var k = 0; k < 2; k++) {
        var xa = x + 0.1 + k * 0.5,
          xb = xa + 0.28;

        addQuad(
          b.w,
          xa,
          heightAt(xa, z + 0.53) + 0.006,
          z + 0.53,
          xb,
          heightAt(xb, z + 0.53) + 0.006,
          z + 0.53,
          xb,
          heightAt(xb, z + 0.47) + 0.006,
          z + 0.47,
          xa,
          heightAt(xa, z + 0.47) + 0.006,
          z + 0.47,
          c[0],
          c[1],
          c[2],
        );
      }
    else if (way === ALONG_Z)
      for (var j = 0; j < 2; j++) {
        var za = z + 0.1 + j * 0.5,
          zb = za + 0.28,
          y = heightAt(x + 0.5, za) + 0.006,
          y2 = heightAt(x + 0.5, zb) + 0.006;

        addQuad(
          b.w,
          x + 0.47,
          y2,
          zb,
          x + 0.53,
          y2,
          zb,
          x + 0.53,
          y,
          za,
          x + 0.47,
          y,
          za,
          c[0],
          c[1],
          c[2],
        );
      }
  }
  S.tag(b, "mark", 0, 0, 0, 0);
}

function box(b, S, role, p, x0, y0, z0, x1, y1, z1, glow) {
  var c = S.c(role, p);

  S.box(b.w, x0, y0, z0, x1, y1, z1, c[0], c[1], c[2], role);
  S.tag(b, role, glow || 0, x0, y0, z0);
}

/** One building of plan p into b. */
export function building(b, S, p, level) {
  var full = level === 0,
    over = full ? S.over : 0,
    rise = p.rise;

  // the plinth the slope needs, then the body
  box(
    b,
    S,
    "plinth",
    p,
    p.x0 - 0.02,
    p.low,
    p.z0 - 0.02,
    p.x1 + 0.02,
    p.base,
    p.z1 + 0.02,
  );
  box(b, S, "wall", p, p.x0, p.base, p.z0, p.x1, p.eave, p.z1);
  if (full && S.trims) {
    var t = 0.035;

    box(
      b,
      S,
      "trim",
      p,
      p.x0 - 0.01,
      p.base,
      p.z0 - 0.01,
      p.x0 + t,
      p.eave,
      p.z0 + t,
    );
    box(
      b,
      S,
      "trim",
      p,
      p.x1 - t,
      p.base,
      p.z0 - 0.01,
      p.x1 + 0.01,
      p.eave,
      p.z0 + t,
    );
    box(
      b,
      S,
      "trim",
      p,
      p.x0 - 0.01,
      p.base,
      p.z1 - t,
      p.x0 + t,
      p.eave,
      p.z1 + 0.01,
    );
    box(
      b,
      S,
      "trim",
      p,
      p.x1 - t,
      p.base,
      p.z1 - t,
      p.x1 + 0.01,
      p.eave,
      p.z1 + 0.01,
    );
  }

  if (p.roof === 2) flatRoof(b, S, p, full);
  else if (S.profile)
    curved(
      b,
      S,
      p,
      p.roof === 0,
      p.eave,
      rise,
      over,
      full ? S.profile : S.profile1,
    );
  else gable(b, S, p, p.roof === 0, p.eave, rise, over, full);

  // windows, the door
  for (var k = 0; k < p.windows.length; k++)
    window_(b, S, p, p.windows[k], full);
  door(b, S, p, full);

  if (p.shop) shopFront(b, S, p, full);
  if (p.garage) garage(b, S, p, full);
  if (full && p.roof !== 2) chimney(b, S, p);
  if (full && p.code === 4322) hedges(b, S, p);
}

/**
 * A gable roof over plan p, ridge along x (alongX) or z: two slopes (role
 * roof) out `over` past the walls, the slopes `thick` deep with fascias,
 * the gable ends in the wall's colour.
 */
function gable(b, S, p, alongX, eave, rise, over, full) {
  var x0 = p.x0,
    x1 = p.x1,
    z0 = p.z0,
    z1 = p.z1,
    top = eave + rise,
    w = b.w,
    rc = S.c("roof", p),
    wc = S.c(full ? "gable" : "wall", p),
    half = alongX ? (z1 - z0) / 2 : (x1 - x0) / 2,
    drop = over * (rise / half),
    ye = eave - drop,
    thick = full ? S.thick || 0 : 0;

  if (alongX) {
    var zm = (z0 + z1) / 2,
      xa = x0 - over,
      xb = x1 + over;

    addQuad(
      w,
      xa,
      ye,
      z1 + over,
      xb,
      ye,
      z1 + over,
      xb,
      top,
      zm,
      xa,
      top,
      zm,
      rc[0],
      rc[1],
      rc[2],
    );
    addQuad(
      w,
      xb,
      ye,
      z0 - over,
      xa,
      ye,
      z0 - over,
      xa,
      top,
      zm,
      xb,
      top,
      zm,
      rc[0],
      rc[1],
      rc[2],
    );
    if (thick) {
      addQuad(
        w,
        xa,
        ye - thick,
        z1 + over,
        xb,
        ye - thick,
        z1 + over,
        xb,
        ye,
        z1 + over,
        xa,
        ye,
        z1 + over,
        rc[0],
        rc[1],
        rc[2],
      );
      addQuad(
        w,
        xb,
        ye - thick,
        z0 - over,
        xa,
        ye - thick,
        z0 - over,
        xa,
        ye,
        z0 - over,
        xb,
        ye,
        z0 - over,
        rc[0],
        rc[1],
        rc[2],
      );
      addQuad(
        w,
        xb,
        ye - thick,
        z1 + over,
        xb,
        top - thick,
        zm,
        xb,
        top,
        zm,
        xb,
        ye,
        z1 + over,
        rc[0],
        rc[1],
        rc[2],
      );
      addQuad(
        w,
        xb,
        top - thick,
        zm,
        xb,
        ye - thick,
        z0 - over,
        xb,
        ye,
        z0 - over,
        xb,
        top,
        zm,
        rc[0],
        rc[1],
        rc[2],
      );
      addQuad(
        w,
        xa,
        ye - thick,
        z0 - over,
        xa,
        top - thick,
        zm,
        xa,
        top,
        zm,
        xa,
        ye,
        z0 - over,
        rc[0],
        rc[1],
        rc[2],
      );
      addQuad(
        w,
        xa,
        top - thick,
        zm,
        xa,
        ye - thick,
        z1 + over,
        xa,
        ye,
        z1 + over,
        xa,
        top,
        zm,
        rc[0],
        rc[1],
        rc[2],
      );
    }
    S.tag(b, "roof", 0, x0, eave, zm);
    addTriangle(
      w,
      x1,
      eave,
      z1,
      x1,
      eave,
      z0,
      x1,
      top - thick,
      zm,
      wc[0],
      wc[1],
      wc[2],
    );
    addTriangle(
      w,
      x0,
      eave,
      z0,
      x0,
      eave,
      z1,
      x0,
      top - thick,
      zm,
      wc[0],
      wc[1],
      wc[2],
    );
  } else {
    var xm = (x0 + x1) / 2,
      za = z0 - over,
      zb = z1 + over;

    addQuad(
      w,
      x1 + over,
      ye,
      zb,
      x1 + over,
      ye,
      za,
      xm,
      top,
      za,
      xm,
      top,
      zb,
      rc[0],
      rc[1],
      rc[2],
    );
    addQuad(
      w,
      x0 - over,
      ye,
      za,
      x0 - over,
      ye,
      zb,
      xm,
      top,
      zb,
      xm,
      top,
      za,
      rc[0],
      rc[1],
      rc[2],
    );
    if (thick) {
      addQuad(
        w,
        x1 + over,
        ye - thick,
        za,
        x1 + over,
        ye - thick,
        zb,
        x1 + over,
        ye,
        zb,
        x1 + over,
        ye,
        za,
        rc[0],
        rc[1],
        rc[2],
      );
      addQuad(
        w,
        x0 - over,
        ye - thick,
        zb,
        x0 - over,
        ye - thick,
        za,
        x0 - over,
        ye,
        za,
        x0 - over,
        ye,
        zb,
        rc[0],
        rc[1],
        rc[2],
      );
      addQuad(
        w,
        x0 - over,
        ye - thick,
        zb,
        xm,
        top - thick,
        zb,
        xm,
        top,
        zb,
        x0 - over,
        ye,
        zb,
        rc[0],
        rc[1],
        rc[2],
      );
      addQuad(
        w,
        xm,
        top - thick,
        zb,
        x1 + over,
        ye - thick,
        zb,
        x1 + over,
        ye,
        zb,
        xm,
        top,
        zb,
        rc[0],
        rc[1],
        rc[2],
      );
      addQuad(
        w,
        x1 + over,
        ye - thick,
        za,
        xm,
        top - thick,
        za,
        xm,
        top,
        za,
        x1 + over,
        ye,
        za,
        rc[0],
        rc[1],
        rc[2],
      );
      addQuad(
        w,
        xm,
        top - thick,
        za,
        x0 - over,
        ye - thick,
        za,
        x0 - over,
        ye,
        za,
        xm,
        top,
        za,
        rc[0],
        rc[1],
        rc[2],
      );
    }
    S.tag(b, "roof", 0, xm, eave, z0);
    addTriangle(
      w,
      x0,
      eave,
      z1,
      x1,
      eave,
      z1,
      xm,
      top - thick,
      z1,
      wc[0],
      wc[1],
      wc[2],
    );
    addTriangle(
      w,
      x1,
      eave,
      z0,
      x0,
      eave,
      z0,
      xm,
      top - thick,
      z0,
      wc[0],
      wc[1],
      wc[2],
    );
  }
  S.tag(b, full ? "gable" : "wall", 0, x0, p.base, z0);
}

/**
 * A rounded gable: each slope a curve of facets through `profile` ([t, h]
 * pairs, t 0 at the eave to 1 at the ridge, h the share of the rise), the
 * gable ends fanned under it in the wall's colour.
 */
function curved(b, S, p, alongX, eave, rise, over, profile) {
  // a frame where u runs along the ridge and v across it; with the ridge
  // along z, x and z swap and the winding turns over
  var u0 = alongX ? p.x0 : p.z0,
    u1 = alongX ? p.x1 : p.z1,
    v0 = alongX ? p.z0 : p.x0,
    v1 = alongX ? p.z1 : p.x1,
    vm = (v0 + v1) / 2,
    half = (v1 - v0) / 2,
    top = eave + rise,
    ye = eave - over * (rise / half) * 0.6,
    rc = S.c("roof", p),
    wc = S.c("gable", p),
    w = b.w;

  function quad(a, bb, c, d, col) {
    if (alongX)
      addQuad(
        w,
        a[0],
        a[1],
        a[2],
        bb[0],
        bb[1],
        bb[2],
        c[0],
        c[1],
        c[2],
        d[0],
        d[1],
        d[2],
        col[0],
        col[1],
        col[2],
      );
    else
      addQuad(
        w,
        d[2],
        d[1],
        d[0],
        c[2],
        c[1],
        c[0],
        bb[2],
        bb[1],
        bb[0],
        a[2],
        a[1],
        a[0],
        col[0],
        col[1],
        col[2],
      );
  }
  function tri(a, bb, c, col) {
    if (alongX)
      addTriangle(
        w,
        a[0],
        a[1],
        a[2],
        bb[0],
        bb[1],
        bb[2],
        c[0],
        c[1],
        c[2],
        col[0],
        col[1],
        col[2],
      );
    else
      addTriangle(
        w,
        c[2],
        c[1],
        c[0],
        bb[2],
        bb[1],
        bb[0],
        a[2],
        a[1],
        a[0],
        col[0],
        col[1],
        col[2],
      );
  }
  // a point of the profile on side sg (+1 the v1 side), at u, out over
  function at(k, sg, u, out) {
    var t = profile[k][0],
      h = profile[k][1],
      reach = half + out;

    return [
      u,
      (out ? ye : eave) + (top - (out ? ye : eave)) * h,
      vm + sg * (1 - t) * reach,
    ];
  }

  for (var k = 0; k + 1 < profile.length; k++) {
    // the v1 side, then the v0 side
    quad(
      at(k, 1, u0 - over, over),
      at(k, 1, u1 + over, over),
      at(k + 1, 1, u1 + over, over),
      at(k + 1, 1, u0 - over, over),
      rc,
    );
    quad(
      at(k, -1, u1 + over, over),
      at(k, -1, u0 - over, over),
      at(k + 1, -1, u0 - over, over),
      at(k + 1, -1, u1 + over, over),
      rc,
    );
  }
  S.tag(b, "roof", 0, p.x0, eave, p.z0);
  // the ends: fans from the eave's middle
  for (k = 0; k + 1 < profile.length; k++) {
    var m1 = [u1, eave, vm],
      m0 = [u0, eave, vm];

    tri(m1, at(k, 1, u1, 0), at(k + 1, 1, u1, 0), wc);
    tri(m1, at(k + 1, -1, u1, 0), at(k, -1, u1, 0), wc);
    tri(m0, at(k + 1, 1, u0, 0), at(k, 1, u0, 0), wc);
    tri(m0, at(k, -1, u0, 0), at(k + 1, -1, u0, 0), wc);
  }
  S.tag(b, "gable", 0, p.x0, p.base, p.z0);
}

function flatRoof(b, S, p, full) {
  var c = S.c("flat", p),
    y = p.eave;

  addQuad(
    b.w,
    p.x0,
    y,
    p.z1,
    p.x1,
    y,
    p.z1,
    p.x1,
    y,
    p.z0,
    p.x0,
    y,
    p.z0,
    c[0],
    c[1],
    c[2],
  );
  S.tag(b, "flat", 0, p.x0, y, p.z0);
  if (!full) return;
  var t = 0.05,
    h = y + 0.09;

  box(
    b,
    S,
    "parapet",
    p,
    p.x0 - 0.01,
    y,
    p.z0 - 0.01,
    p.x1 + 0.01,
    h,
    p.z0 + t,
  );
  box(
    b,
    S,
    "parapet",
    p,
    p.x0 - 0.01,
    y,
    p.z1 - t,
    p.x1 + 0.01,
    h + 0.08,
    p.z1 + 0.01,
  );
  box(b, S, "parapet", p, p.x0 - 0.01, y, p.z0 + t, p.x0 + t, h, p.z1 - t);
  box(b, S, "parapet", p, p.x1 - t, y, p.z0 + t, p.x1 + 0.01, h, p.z1 - t);
  // a roof unit
  box(
    b,
    S,
    "unit",
    p,
    p.x0 + 0.15,
    y,
    p.z0 + 0.15,
    p.x0 + 0.4,
    y + 0.12,
    p.z0 + 0.35,
  );
}

function window_(b, S, p, win, full) {
  var ww = S.windowW || 0.2,
    wh = S.windowH || 0.2,
    s = win.side,
    y0 = win.y,
    y1 = y0 + wh;

  if (!full || !S.frames) {
    var o = panel(b, p, s, win.at, ww, y0, y1, 0.006, S.c("glass", p));

    S.tag(b, "glass", win.lit, o[0], y0, o[1], s);
    if (full && S.sills) {
      boxOn(
        b,
        p,
        s,
        win.at,
        ww + 0.04,
        y0 - 0.025,
        y0,
        0,
        0.035,
        S.c("sill", p),
        S.box,
      );
      S.tag(b, "sill", 0, o[0], y0, o[1]);
    }
    return;
  }
  // a frame standing out, the glass set into it, a sill
  boxOn(
    b,
    p,
    s,
    win.at,
    ww + 0.04,
    y0 - 0.02,
    y1 + 0.02,
    0,
    0.02,
    S.c("frame", p),
    S.box,
  );
  S.tag(b, "frame", 0, 0, 0, 0);
  var g = panel(b, p, s, win.at, ww, y0, y1, 0.024, S.c("glass", p));

  S.tag(b, "glass", win.lit, g[0], y0, g[1], s);
  if (S.bars) {
    panel(b, p, s, win.at, 0.014, y0, y1, 0.03, S.c("frame", p));
    panel(
      b,
      p,
      s,
      win.at,
      ww,
      y0 + wh * 0.55,
      y0 + wh * 0.55 + 0.014,
      0.03,
      S.c("frame", p),
    );
    S.tag(b, "frame", 0, 0, 0, 0);
  }
  boxOn(
    b,
    p,
    s,
    win.at,
    ww + 0.07,
    y0 - 0.035,
    y0 - 0.01,
    0,
    0.045,
    S.c("sill", p),
    S.box,
  );
  S.tag(b, "sill", 0, 0, 0, 0);
}

function door(b, S, p, full) {
  var s = p.front,
    len = s < 2 ? p.x1 - p.x0 : p.z1 - p.z0,
    at = p.shop ? len * 0.78 : len / 2,
    dw = S.doorW || 0.15,
    dh = STOREY * 0.62,
    o = panel(b, p, s, at, dw, p.base, p.base + dh, 0.008, S.c("door", p));

  S.tag(b, "door", 0, o[0], p.base, o[1], s);
  if (!full) return;
  // a canopy over it, a step under
  boxOn(
    b,
    p,
    s,
    at,
    dw + 0.08,
    p.base + dh + 0.01,
    p.base + dh + 0.04,
    0,
    0.09,
    S.c("canopy", p),
    S.box,
  );
  S.tag(b, "canopy", 0, 0, 0, 0);
  boxOn(
    b,
    p,
    s,
    at,
    dw + 0.06,
    p.base - 0.04,
    p.base + 0.005,
    0,
    0.07,
    S.c("plinth", p),
    S.box,
  );
  S.tag(b, "plinth", 0, 0, 0, 0);
}

// the shop's window and its awning and sign
function shopFront(b, S, p, full) {
  var s = p.front,
    len = p.x1 - p.x0,
    at = len * 0.36,
    ww = len * 0.5,
    y0 = p.base + 0.05,
    y1 = p.base + STOREY * 0.62,
    o = panel(b, p, s, at, ww, y0, y1, 0.008, S.c("shopglass", p));

  S.tag(b, "shopglass", 230, o[0], y0, o[1], s);
  var top = p.base + STOREY * 0.72,
    out = full ? 0.2 : 0.12,
    a = S.c("awning", p),
    x0 = p.x0 + 0.02,
    x1 = p.x1 - 0.02,
    z = p.z1,
    n = full && S.stripes ? 8 : 1,
    a2 = S.c("awning2", p);

  for (var k = 0; k < n; k++) {
    var xa = x0 + ((x1 - x0) * k) / n,
      xb = x0 + ((x1 - x0) * (k + 1)) / n,
      c = k % 2 ? a2 : a;

    addQuad(
      b.w,
      xa,
      top - 0.1,
      z + out,
      xb,
      top - 0.1,
      z + out,
      xb,
      top + 0.02,
      z,
      xa,
      top + 0.02,
      z,
      c[0],
      c[1],
      c[2],
    );
    if (full)
      addQuad(
        b.w,
        xa,
        top - 0.16,
        z + out,
        xb,
        top - 0.16,
        z + out,
        xb,
        top - 0.1,
        z + out,
        xa,
        top - 0.1,
        z + out,
        c[0],
        c[1],
        c[2],
      );
  }
  S.tag(b, "awning", 0, x0, top, z);
  if (!full) return;
  // the sign over the awning, lit at night
  var g = panel(
    b,
    p,
    s,
    len / 2,
    len * 0.8,
    top + 0.05,
    p.eave - 0.03,
    0.012,
    S.c("sign", p),
  );

  S.tag(b, "sign", 140, g[0], top + 0.05, g[1], s);
}

function garage(b, S, p, full) {
  var g = p.garage,
    h = p.base + STOREY * 0.75;

  box(b, S, "garage", p, g.x0, p.base, g.z0, g.x1, h, g.z1);
  var c = S.c("garagedoor", p);

  addQuad(
    b.w,
    g.x0 + 0.06,
    p.base,
    g.z1 + 0.006,
    g.x1 - 0.06,
    p.base,
    g.z1 + 0.006,
    g.x1 - 0.06,
    h - 0.07,
    g.z1 + 0.006,
    g.x0 + 0.06,
    h - 0.07,
    g.z1 + 0.006,
    c[0],
    c[1],
    c[2],
  );
  S.tag(b, "garagedoor", 0, g.x0 + 0.06, p.base, g.z1, 0);
  if (full)
    box(
      b,
      S,
      "flat",
      p,
      g.x0 - 0.03,
      h,
      g.z0 - 0.03,
      g.x1 + 0.03,
      h + 0.04,
      g.z1 + 0.05,
    );
}

function chimney(b, S, p) {
  var alongX = p.roof === 0,
    u = ((p.seed * 7) % 10) / 10,
    cw = 0.09,
    cx = alongX
      ? p.x0 + 0.2 + u * (p.x1 - p.x0 - 0.45)
      : (p.x0 + p.x1) / 2 + 0.06,
    cz = alongX
      ? (p.z0 + p.z1) / 2 + 0.06
      : p.z0 + 0.2 + u * (p.z1 - p.z0 - 0.45),
    top = p.eave + p.rise + 0.12;

  box(b, S, "chimney", p, cx, p.eave + p.rise * 0.3, cz, cx + cw, top, cz + cw);
  box(
    b,
    S,
    "cap",
    p,
    cx - 0.015,
    top,
    cz - 0.015,
    cx + cw + 0.015,
    top + 0.025,
    cz + cw + 0.015,
  );
}

// the villa's garden: a low hedge round it
function hedges(b, S, p) {
  var B = BUILDINGS[p.i],
    x0 = B.x + 0.05,
    x1 = B.x + B.w - 0.05,
    z0 = B.z + 0.05,
    z1 = B.z + B.d - 0.05,
    t = 0.09,
    y = heightAt(x1 - 0.2, z1 - 0.2),
    h = 0.14;

  box(b, S, "hedge", p, x0, y - 0.1, z1 - t, x0 + 0.7, y + h, z1);
  box(b, S, "hedge", p, x0 + 1.0, y - 0.1, z1 - t, x1, y + h, z1);
  box(b, S, "hedge", p, x1 - t, y - 0.1, z0, x1, y + h, z1 - t);
}

function lamp(b, S, level) {
  var x = LAMP[0],
    z = LAMP[1],
    y = heightAt(x, z),
    top = y + 0.62,
    p = null;

  box(b, S, "pole", p, x - 0.018, y, z - 0.018, x + 0.018, top, z + 0.018);
  // the arm over the street, its head lit
  box(
    b,
    S,
    "pole",
    p,
    x - 0.015,
    top - 0.03,
    z - 0.2,
    x + 0.015,
    top,
    z + 0.01,
  );
  box(
    b,
    S,
    "lamp",
    p,
    x - 0.045,
    top - 0.06,
    z - 0.24,
    x + 0.045,
    top - 0.02,
    z - 0.13,
    255,
  );
  if (level === 0)
    box(b, S, "pole", p, x - 0.03, y, z - 0.03, x + 0.03, y + 0.08, z + 0.03);
}

function car(b, S, level) {
  var x = CAR[0],
    z = CAR[1],
    y = heightAt(x, z) + 0.035,
    L = 0.24,
    Wd = 0.12;

  box(b, S, "car", null, x - L, y + 0.03, z - Wd, x + L, y + 0.12, z + Wd);
  box(
    b,
    S,
    "cabin",
    null,
    x - L * 0.55,
    y + 0.12,
    z - Wd * 0.9,
    x + L * 0.35,
    y + 0.2,
    z + Wd * 0.9,
  );
  if (level > 0) return;
  for (var k = 0; k < 4; k++) {
    var wx = x + (k & 1 ? L * 0.6 : -L * 0.6),
      wz = z + (k & 2 ? Wd : -Wd - 0.01);

    box(
      b,
      S,
      "tyre",
      null,
      wx - 0.05,
      y - 0.035,
      wz,
      wx + 0.05,
      y + 0.06,
      wz + 0.01,
    );
  }
  // lamps front and back, lit at night
  box(
    b,
    S,
    "headlamp",
    null,
    x + L,
    y + 0.07,
    z - Wd + 0.02,
    x + L + 0.008,
    y + 0.1,
    z - Wd + 0.05,
    200,
  );
  box(
    b,
    S,
    "headlamp",
    null,
    x + L,
    y + 0.07,
    z + Wd - 0.05,
    x + L + 0.008,
    y + 0.1,
    z + Wd - 0.02,
    200,
  );
}

/** A tree of kind k (0 broadleaf, 1 conifer) a unit tall at level. */
export function tree(S, k, level) {
  var b = new Build(),
    trunk = S.c("trunk"),
    leaf = S.c(k ? "needles" : "leaves");

  if (S.tree) S.tree(b, k, level);
  else if (k === 0) {
    if (level === 0) {
      S.box(
        b.w,
        -0.05,
        0,
        -0.05,
        0.05,
        0.42,
        0.05,
        trunk[0],
        trunk[1],
        trunk[2],
      );
      S.tag(b, "trunk", 0, 0, 0, 0);
      blob(b.w, 0, 0.55, 0, 0.36, 0.3, S.crownSides || 6, leaf);
      blob(
        b.w,
        0.1,
        0.78,
        0.05,
        0.25,
        0.22,
        S.crownSides || 6,
        shadeOf(leaf, 1.12),
      );
    } else blob(b.w, 0, 0.6, 0, 0.36, 0.4, 5, leaf);
    S.tag(b, "leaves", 0, 0, 0, 0);
  } else {
    if (level === 0) {
      S.box(
        b.w,
        -0.04,
        0,
        -0.04,
        0.04,
        0.25,
        0.04,
        trunk[0],
        trunk[1],
        trunk[2],
      );
      S.tag(b, "trunk", 0, 0, 0, 0);
      addCone(b.w, 0, 0.15, 0, 0.3, 0.45, 7, leaf[0], leaf[1], leaf[2]);
      addCone(b.w, 0, 0.42, 0, 0.23, 0.38, 7, leaf[0], leaf[1], leaf[2]);
      addCone(b.w, 0, 0.66, 0, 0.15, 0.34, 7, leaf[0], leaf[1], leaf[2]);
    } else addCone(b.w, 0, 0.08, 0, 0.3, 0.92, 5, leaf[0], leaf[1], leaf[2]);
    S.tag(b, "needles", 0, 0, 0, 0);
  }
  return b;
}

function shadeOf(c, k) {
  return [
    Math.min(255, c[0] * k),
    Math.min(255, c[1] * k),
    Math.min(255, c[2] * k),
  ];
}

/** A crown: a bipyramid of `sides`, its belt at y, r wide, h tall. */
export function blob(w, x, y, z, r, h, sides, c) {
  for (var s = 0; s < sides; s++) {
    var a0 = (s / sides) * Math.PI * 2,
      a1 = ((s + 1) / sides) * Math.PI * 2,
      ax = x + Math.cos(a0) * r,
      az = z + Math.sin(a0) * r,
      bx = x + Math.cos(a1) * r,
      bz = z + Math.sin(a1) * r;

    addTriangle(w, ax, y, az, x, y + h * 0.62, z, bx, y, bz, c[0], c[1], c[2]);
    addTriangle(
      w,
      bx,
      y,
      bz,
      x,
      y - h * 0.38,
      z,
      ax,
      y,
      az,
      c[0] * 0.8,
      c[1] * 0.8,
      c[2] * 0.8,
    );
  }
}

/** The water as its own geometry (a material of its own). */
export function waterOf(S, out) {
  var b = new Build(),
    c = S.c("water");

  water(b, c, out);
  S.tag(b, "water", 0, 0, 0, 0);
  return b;
}

export { addBox };
