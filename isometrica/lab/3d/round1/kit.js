/**
 * What round 01's four options share (go3d/rounds/01-block): a builder that
 * keeps, beside shared/mesh's writer, a glow byte, an atlas cell and texel
 * UVs a vertex; the block's ground and water; each building's plan (walls,
 * roof, windows, door) that every option draws in its own way; materials
 * that light windows at night from the glow byte (no light a lamp); the
 * sun and sky rig; the lamp's pool of light.
 */
import {
  BufferAttribute,
  Color,
  DirectionalLight,
  HemisphereLight,
  AmbientLight,
  Fog,
  Mesh,
  MeshBasicMaterial,
  AdditiveBlending,
  DoubleSide,
} from "three";
import { geometryOf } from "engine-three";
import { writer, finish, addQuad, addTriangle } from "shared/mesh";
import { planarUV } from "shared/texel";
import {
  W,
  D,
  STOREY,
  WATER,
  kind,
  road,
  corners,
  heightAt,
  under,
  BUILDINGS,
  SHOP,
} from "./data.js";

/** A writer and, a vertex each, glow (0-255), atlas cell and texel UV. */
export function Build() {
  this.w = writer(4096, 6144);
  this.glow = new Uint8Array(4096);
  this.cell = new Uint8Array(4096);
  this.uv = new Float32Array(8192);
  this.mark = 0;
}

/**
 * The vertices written since the last part get glow, cell and UVs at
 * `scale` atlas cells a world unit, measured from (ox, oy, oz).
 */
Build.prototype.part = function (glow, cell, scale, ox, oy, oz) {
  var w = this.w,
    n = w.v;

  if (n > this.glow.length) {
    var m = Math.max(n, this.glow.length * 2),
      g = new Uint8Array(m),
      c = new Uint8Array(m),
      u = new Float32Array(m * 2);

    g.set(this.glow);
    c.set(this.cell);
    u.set(this.uv);
    this.glow = g;
    this.cell = c;
    this.uv = u;
  }
  this.glow.fill(glow || 0, this.mark, n);
  this.cell.fill(cell || 0, this.mark, n);
  if (scale)
    planarUV(
      w.positions,
      w.normals,
      this.mark,
      n - this.mark,
      scale,
      this.uv,
      ox || 0,
      oy || 0,
      oz || 0,
    );
  this.mark = n;
};

/** The geometry, trimmed, with glow, cell and uv beside. */
Build.prototype.finish = function () {
  this.part(0, 0, 0);

  var g = finish(this.w),
    n = g.vertices;

  g.glow = this.glow.slice(0, n);
  g.cell = this.cell.slice(0, n);
  g.uv = this.uv.slice(0, n * 2);
  return g;
};

/** A three.js geometry of a Build's: glow always, texel UV and cell if asked. */
export function geometry(g, texel) {
  var geo = geometryOf(g);

  geo.setAttribute("glow", new BufferAttribute(g.glow, 1, true));
  if (texel) {
    geo.setAttribute("texUV", new BufferAttribute(g.uv, 2));
    geo.setAttribute("cell", new BufferAttribute(g.cell, 1));
  }
  return geo;
}

/** Bytes of a Build's geometry as uploaded (texel: with uv and cell). */
export function bytes(g, texel) {
  return (
    g.positions.byteLength +
    g.normals.byteLength +
    g.colors.byteLength +
    g.indices.byteLength +
    g.glow.byteLength +
    (texel ? g.uv.byteLength + g.cell.byteLength : 0)
  );
}

// ---- ground and water

// a tile's corner heights, its edge's neighbours (left, right as seen from
// outside: own corner, the neighbour's corner), and the way out
var EDGES = [
  // -z
  { dx: 0, dz: -1, l: 1, r: 0, nl: 3, nr: 2 },
  // +z
  { dx: 0, dz: 1, l: 2, r: 3, nl: 0, nr: 1 },
  // +x
  { dx: 1, dz: 0, l: 3, r: 1, nl: 2, nr: 0 },
  // -x
  { dx: -1, dz: 0, l: 0, r: 2, nl: 1, nr: 3 },
];
var CX = [0, 1, 0, 1],
  CZ = [0, 0, 1, 1];

/** How deep the block's slab goes: its outer walls end here. */
export var FLOOR = -0.75;

/**
 * The block's ground into Build b: tops (a quad where planar, else two
 * triangles) and walls where a neighbour is lower, down to FLOOR at the
 * block's edge. paint(b, tile, wall, x, z) sets the colour (returns [r, g,
 * b]) and is called again with null after the piece, to tag it (b.part).
 */
export function ground(b, paint, facet) {
  for (var tz = 0; tz < D; tz++)
    for (var tx = 0; tx < W; tx++) {
      var t = tz * W + tx,
        c = t * 4,
        h0 = corners[c],
        h1 = corners[c + 1],
        h2 = corners[c + 2],
        h3 = corners[c + 3],
        rgb = paint(b, t, false, tx, tz);

      if (facet) {
        var j1 = jitter(rgb, facet, tx, tz, 1),
          j2 = jitter(rgb, facet, tx, tz, 2),
          diag = (tx + tz) & 1;

        if (diag) {
          addTriangle(
            b.w,
            tx,
            h2,
            tz + 1,
            tx + 1,
            h3,
            tz + 1,
            tx + 1,
            h1,
            tz,
            j1[0],
            j1[1],
            j1[2],
          );
          addTriangle(
            b.w,
            tx,
            h2,
            tz + 1,
            tx + 1,
            h1,
            tz,
            tx,
            h0,
            tz,
            j2[0],
            j2[1],
            j2[2],
          );
        } else {
          addTriangle(
            b.w,
            tx,
            h0,
            tz,
            tx,
            h2,
            tz + 1,
            tx + 1,
            h3,
            tz + 1,
            j1[0],
            j1[1],
            j1[2],
          );
          addTriangle(
            b.w,
            tx,
            h0,
            tz,
            tx + 1,
            h3,
            tz + 1,
            tx + 1,
            h1,
            tz,
            j2[0],
            j2[1],
            j2[2],
          );
        }
      } else if (Math.abs(h0 + h3 - h1 - h2) < 1e-4)
        addQuad(
          b.w,
          tx,
          h2,
          tz + 1,
          tx + 1,
          h3,
          tz + 1,
          tx + 1,
          h1,
          tz,
          tx,
          h0,
          tz,
          rgb[0],
          rgb[1],
          rgb[2],
        );
      else if (Math.abs(h2 - h1) <= Math.abs(h0 - h3)) {
        addTriangle(
          b.w,
          tx,
          h2,
          tz + 1,
          tx + 1,
          h3,
          tz + 1,
          tx + 1,
          h1,
          tz,
          rgb[0],
          rgb[1],
          rgb[2],
        );
        addTriangle(
          b.w,
          tx,
          h2,
          tz + 1,
          tx + 1,
          h1,
          tz,
          tx,
          h0,
          tz,
          rgb[0],
          rgb[1],
          rgb[2],
        );
      } else {
        addTriangle(
          b.w,
          tx,
          h0,
          tz,
          tx,
          h2,
          tz + 1,
          tx + 1,
          h3,
          tz + 1,
          rgb[0],
          rgb[1],
          rgb[2],
        );
        addTriangle(
          b.w,
          tx,
          h0,
          tz,
          tx + 1,
          h3,
          tz + 1,
          tx + 1,
          h1,
          tz,
          rgb[0],
          rgb[1],
          rgb[2],
        );
      }
      paint(b, t, null, tx, tz);

      for (var e = 0; e < 4; e++) {
        var E = EDGES[e],
          nx = tx + E.dx,
          nz = tz + E.dz,
          out = nx < 0 || nz < 0 || nx >= W || nz >= D,
          n = (nz * W + nx) * 4,
          yl = corners[c + E.l],
          yr = corners[c + E.r],
          bl = out ? FLOOR : Math.min(yl, corners[n + E.nl]),
          br = out ? FLOOR : Math.min(yr, corners[n + E.nr]);

        if (yl - bl < 1e-3 && yr - br < 1e-3) continue;

        var xl = tx + CX[E.l],
          zl = tz + CZ[E.l],
          xr = tx + CX[E.r],
          zr = tz + CZ[E.r];

        rgb = paint(b, t, true, tx, tz);
        if (facet && b.role === "cliff" && yl - bl > 0.3)
          jagged(b, xl, zl, xr, zr, bl, br, yl, yr, E.dx, E.dz, rgb, facet);
        else
          addQuad(
            b.w,
            xl,
            bl,
            zl,
            xr,
            br,
            zr,
            xr,
            yr,
            zr,
            xl,
            yl,
            zl,
            rgb[0],
            rgb[1],
            rgb[2],
          );
        paint(b, t, null, tx, tz);
      }
    }
}

function jitter(rgb, facet, x, z, k) {
  return shade(rgb, 1 + facet * (hash3(x, z, k) - 0.5));
}

// a cliff's face as a 3 x 4 grid of triangles, its inner points pushed out
// and about, its border kept so neighbours meet
function jagged(b, xl, zl, xr, zr, bl, br, yl, yr, dx, dz, rgb, facet) {
  var C = 3,
    R = 4,
    P = [];

  for (var j = 0; j <= R; j++)
    for (var i = 0; i <= C; i++) {
      var u = i / C,
        v = j / R,
        x = xl + (xr - xl) * u,
        z = zl + (zr - zl) * u,
        y = (bl + (br - bl) * u) * (1 - v) + (yl + (yr - yl) * u) * v,
        inner = i > 0 && i < C && j > 0 && j < R,
        h = hash3(Math.round(x * 8), Math.round(y * 8), Math.round(z * 8)),
        out = inner ? 0.05 + 0.12 * h : 0;

      P.push([x + dx * out, y + (inner ? (h - 0.5) * 0.12 : 0), z + dz * out]);
    }
  for (j = 0; j < R; j++)
    for (i = 0; i < C; i++) {
      var a = P[j * (C + 1) + i],
        bb = P[j * (C + 1) + i + 1],
        c = P[(j + 1) * (C + 1) + i + 1],
        d = P[(j + 1) * (C + 1) + i],
        k1 = jitter(rgb, facet * 1.6, Math.round(a[0] * 10), j, i),
        k2 = jitter(rgb, facet * 1.6, Math.round(a[0] * 10), j, i + 7);

      addTriangle(
        b.w,
        a[0],
        a[1],
        a[2],
        bb[0],
        bb[1],
        bb[2],
        c[0],
        c[1],
        c[2],
        k1[0],
        k1[1],
        k1[2],
      );
      addTriangle(
        b.w,
        a[0],
        a[1],
        a[2],
        c[0],
        c[1],
        c[2],
        d[0],
        d[1],
        d[2],
        k2[0],
        k2[1],
        k2[2],
      );
    }
}

/** The water's top over the water tiles, and its front and sides to FLOOR. */
export function water(b, rgb, out) {
  // its sides a hair outside the slab's (or `out`), so they never fight
  var o = out || 0.004,
    z0 = 9,
    z1 = D + o,
    y = WATER,
    x0 = -o,
    x1 = W + o;

  addQuad(
    b.w,
    x0,
    y,
    z1,
    x1,
    y,
    z1,
    x1,
    y,
    z0,
    x0,
    y,
    z0,
    rgb[0],
    rgb[1],
    rgb[2],
  );
  addQuad(
    b.w,
    x0,
    FLOOR,
    z1,
    x1,
    FLOOR,
    z1,
    x1,
    y,
    z1,
    x0,
    y,
    z1,
    rgb[0],
    rgb[1],
    rgb[2],
  );
  addQuad(
    b.w,
    x1,
    FLOOR,
    z1,
    x1,
    FLOOR,
    z0,
    x1,
    y,
    z0,
    x1,
    y,
    z1,
    rgb[0],
    rgb[1],
    rgb[2],
  );
  addQuad(
    b.w,
    x0,
    FLOOR,
    z0,
    x0,
    FLOOR,
    z1,
    x0,
    y,
    z1,
    x0,
    y,
    z0,
    rgb[0],
    rgb[1],
    rgb[2],
  );
}

// ---- buildings: what each is, for every option to draw its own way

/**
 * Building i's plan: its walls (x0..x1, z0..z1 inside its footprint), the
 * ground under it (low, base), storeys and eave, roof (gable along x or z,
 * or flat), front side (0 +z, 1 -z), its windows a side and storey, the
 * door and, for a shop, its window and awning.
 */
export function plan(i) {
  var B = BUILDINGS[i],
    g = under(B.x, B.z, B.w, B.d),
    inset = 0.12,
    x0 = B.x + inset,
    x1 = B.x + B.w - inset,
    z0 = B.z + inset,
    z1 = B.z + B.d - inset;

  // the villa stands in its garden: the house the back of the plot
  if (B.code === 4322) {
    x0 = B.x + 0.2;
    x1 = B.x + 1.65;
    z0 = B.z + 0.25;
    z1 = B.z + 1.35;
  }
  // the bungalow's garage: the house shorter, a garage beside
  var garage = null;

  if (B.code === 4121) {
    garage = { x0: B.x + 1.35, x1: B.x + B.w - 0.1, z0: z0 + 0.1, z1: z1 };
    x1 = B.x + 1.3;
  }

  var base = g[1] + 0.03,
    eave = base + B.storeys * STOREY,
    roofAlongX = B.roof === 0,
    span = roofAlongX ? z1 - z0 : x1 - x0,
    p = {
      i: i,
      code: B.code,
      shop: B.type === SHOP,
      seed: B.seed,
      x0: x0,
      x1: x1,
      z0: z0,
      z1: z1,
      low: g[0] - 0.05,
      base: base,
      storeys: B.storeys,
      eave: eave,
      roof: B.roof,
      rise: B.roof === 2 ? 0 : span * (B.code === 4322 ? 0.42 : 0.5),
      front: 0,
      garage: garage,
      windows: [],
    };

  // windows: per side, per storey, evenly; none where the door is
  for (var s = 0; s < 4; s++) {
    var len = s < 2 ? x1 - x0 : z1 - z0,
      n = Math.max(1, Math.round(len / 0.42));

    for (var f = 0; f < B.storeys; f++)
      for (var k = 0; k < n; k++) {
        var at = (k + 0.5) / n;

        if (s === p.front && f === 0 && (p.shop || k === n >> 1)) continue;
        p.windows.push({
          side: s,
          at: at * len,
          y: base + f * STOREY + STOREY * 0.36,
          lit: litWindow(B.seed, s, f, k),
        });
      }
  }
  return p;
}

// whether a window is lit at night: most, not all
function litWindow(seed, s, f, k) {
  var h = Math.imul(seed * 31 + s * 7 + f * 131 + k * 17, 2654435761) >>> 0;

  return h % 7 < 5 ? 160 + (h % 96) : 0;
}

/**
 * A point on side s of plan p: `along` from the side's left as seen from
 * outside, at height y, `out` in front of the wall: into out [x, z], and
 * the side's way right [rx, rz] and out [ox, oz].
 */
export function onSide(p, s, along, outBy, o) {
  if (s === 0) {
    o[0] = p.x0 + along;
    o[1] = p.z1 + outBy;
    o[2] = 1;
    o[3] = 0;
    o[4] = 0;
    o[5] = 1;
  } else if (s === 1) {
    o[0] = p.x1 - along;
    o[1] = p.z0 - outBy;
    o[2] = -1;
    o[3] = 0;
    o[4] = 0;
    o[5] = -1;
  } else if (s === 2) {
    o[0] = p.x1 + outBy;
    o[1] = p.z1 - along;
    o[2] = 0;
    o[3] = -1;
    o[4] = 1;
    o[5] = 0;
  } else {
    o[0] = p.x0 - outBy;
    o[1] = p.z0 + along;
    o[2] = 0;
    o[3] = 1;
    o[4] = -1;
    o[5] = 0;
  }
  return o;
}

/**
 * A flat rectangle standing on side s: from `along` - w/2 to + w/2, y0 to
 * y1, `outBy` in front of the wall, facing out.
 */
export function panel(b, p, s, along, w, y0, y1, outBy, rgb) {
  var o = onSide(p, s, along - w / 2, outBy, [0, 0, 0, 0, 0, 0]),
    ax = o[0],
    az = o[1],
    bx = ax + o[2] * w,
    bz = az + o[3] * w;

  addQuad(
    b.w,
    ax,
    y0,
    az,
    bx,
    y0,
    bz,
    bx,
    y1,
    bz,
    ax,
    y1,
    az,
    rgb[0],
    rgb[1],
    rgb[2],
  );
  return o;
}

/**
 * A box standing out of side s: `along` its middle, w wide, y0 to y1, from
 * `from` to `to` out of the wall (to > from), as six faces less the back.
 */
export function boxOn(b, p, s, along, w, y0, y1, from, to, rgb, add) {
  var o = onSide(p, s, along - w / 2, from, [0, 0, 0, 0, 0, 0]),
    ax = o[0],
    az = o[1],
    rx = o[2] * w,
    rz = o[3] * w,
    ox = o[4] * (to - from),
    oz = o[5] * (to - from);

  add(
    b.w,
    Math.min(ax, ax + rx, ax + ox, ax + rx + ox),
    y0,
    Math.min(az, az + rz, az + oz, az + rz + oz),
    Math.max(ax, ax + rx, ax + ox, ax + rx + ox),
    y1,
    Math.max(az, az + rz, az + oz, az + rz + oz),
    rgb[0],
    rgb[1],
    rgb[2],
  );
}

// ---- materials: windows and lamps lit at night from the glow byte

/**
 * Hooks a three.js material (Lambert, Toon, Standard) to light what has a
 * glow byte at night: emissive = glowColour x glow x night (x the atlas
 * texel's alpha, with an atlas). With atlas {texture, cols, rows, size}, the colour comes from the atlas cell `cell`, repeated by the
 * texel UV, sampled with the UV's own gradients so cells don't bleed.
 */
export function lit(material, u, atlas) {
  material.onBeforeCompile = function (shader) {
    shader.uniforms.uNight = u.night;
    shader.uniforms.uGlow = u.glow;
    var head = "attribute float glow;\nvarying float vGlow;\n",
      fhead =
        "uniform float uNight;\nuniform vec3 uGlow;\nvarying float vGlow;\n",
      vbody = "vGlow = glow;\n",
      fmap = "",
      femit = "totalEmissiveRadiance += uGlow * vGlow * uNight;\n";

    if (atlas) {
      shader.uniforms.uAtlas = { value: atlas.texture };
      shader.uniforms.uCell = { value: [1 / atlas.cols, 1 / atlas.rows] };
      head +=
        "attribute vec2 texUV;\nattribute float cell;\nvarying vec2 vTexUV;\nvarying float vCell;\n";
      fhead +=
        "uniform sampler2D uAtlas;\nuniform vec2 uCell;\nvarying vec2 vTexUV;\nvarying float vCell;\n";
      vbody += "vTexUV = texUV;\nvCell = cell;\n";
      fmap =
        "vec2 cxy = vec2(mod(vCell + 0.5, " +
        atlas.cols.toFixed(1) +
        ") - 0.5, floor((vCell + 0.5) / " +
        atlas.cols.toFixed(1) +
        "));\n" +
        // kept half a texel (of the mip level drawn) inside the cell, so
        // neither a cell's edge nor its mipmaps reach its neighbours
        "vec2 tpx = max(abs(dFdx(vTexUV)), abs(dFdy(vTexUV))) * " +
        atlas.size.toFixed(1) +
        ";\n" +
        "float inset = min(0.5, 0.5 * max(1.0, max(tpx.x, tpx.y)) / " +
        atlas.size.toFixed(1) +
        ");\n" +
        "vec2 fr = clamp(fract(vTexUV), inset, 1.0 - inset);\n" +
        "vec4 tex = textureGrad(uAtlas, (cxy + vec2(fr.x, 1.0 - fr.y)) * uCell, dFdx(vTexUV) * uCell, dFdy(vTexUV) * uCell);\n" +
        "diffuseColor.rgb *= tex.rgb;\n";
      femit = "totalEmissiveRadiance += uGlow * tex.a * vGlow * uNight;\n";
    }
    shader.vertexShader =
      head +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\n" + vbody,
      );
    shader.fragmentShader =
      fhead +
      shader.fragmentShader
        .replace("#include <map_fragment>", "#include <map_fragment>\n" + fmap)
        .replace(
          "#include <emissivemap_fragment>",
          "#include <emissivemap_fragment>\n" + femit,
        );
  };
  material.customProgramCacheKey = function () {
    return "round1-" + (atlas ? "atlas" : "plain");
  };
  return material;
}

// ---- sun, sky and the lamp's pool of light

/** The lights, made once a scene: a sun with shadows, a sky, an ambient. */
export function Rig(scene) {
  this.sun = new DirectionalLight(0xffffff, 1);
  this.sky = new HemisphereLight(0xffffff, 0x000000, 1);
  this.amb = new AmbientLight(0xffffff, 0);
  this.sun.castShadow = true;
  this.sun.shadow.mapSize.set(2048, 2048);
  this.sun.shadow.bias = -0.0004;
  this.sun.shadow.normalBias = 0.01;
  var c = this.sun.shadow.camera;

  c.left = c.bottom = -12;
  c.right = c.top = 12;
  c.near = 1;
  c.far = 60;
  this.sun.target.position.set(W / 2, 0, D / 2);
  scene.add(this.sun, this.sun.target, this.sky, this.amb);
  scene.fog = new Fog(0xffffff, 30, 80);
  this.scene = scene;
}

/**
 * A look's light for a time: {background, fog: [colour, near, far], sun:
 * [colour, intensity, azimuth, elevation (degrees)], sky: [sky, ground,
 * intensity], ambient: [colour, intensity], shadow: radius}.
 */
Rig.prototype.apply = function (L) {
  var az = (L.sun[2] * Math.PI) / 180,
    el = (L.sun[3] * Math.PI) / 180,
    r = 30;

  this.scene.background = new Color(L.background);
  this.scene.fog.color.set(L.fog[0]);
  this.scene.fog.near = L.fog[1];
  this.scene.fog.far = L.fog[2];
  this.sun.color.set(L.sun[0]);
  this.sun.intensity = L.sun[1];
  this.sun.position.set(
    W / 2 + Math.sin(az) * Math.cos(el) * r,
    Math.sin(el) * r,
    D / 2 + Math.cos(az) * Math.cos(el) * r,
  );
  this.sky.color.set(L.sky[0]);
  this.sky.groundColor.set(L.sky[1]);
  this.sky.intensity = L.sky[2];
  this.amb.color.set(L.ambient ? L.ambient[0] : 0xffffff);
  this.amb.intensity = L.ambient ? L.ambient[1] : 0;
  this.sun.shadow.radius = L.shadow || 1;
};

/**
 * A pool of light on the ground round (x, z): a disc of `rings` rings,
 * colour fading out from the middle, added over what is there - one draw
 * call for every lamp's pool (here one lamp). steps > 0: the fade in that
 * many flat bands (a pixel look).
 */
export function pool(x, z, radius, rgb, steps) {
  var b = new Build(),
    sides = 24,
    rings = 6;

  for (var r = 0; r < rings; r++)
    for (var s = 0; s < sides; s++) {
      var a0 = (s / sides) * Math.PI * 2,
        a1 = ((s + 1) / sides) * Math.PI * 2,
        r0 = (r / rings) * radius,
        r1 = ((r + 1) / rings) * radius,
        k0 = fade(r / rings, steps),
        k1 = fade((r + 1) / rings, steps),
        p = [
          [x + Math.cos(a0) * r0, z + Math.sin(a0) * r0, k0],
          [x + Math.cos(a1) * r0, z + Math.sin(a1) * r0, k0],
          [x + Math.cos(a1) * r1, z + Math.sin(a1) * r1, steps ? k0 : k1],
          [x + Math.cos(a0) * r1, z + Math.sin(a0) * r1, steps ? k0 : k1],
        ],
        v = b.w.v;

      addQuad(
        b.w,
        p[0][0],
        heightAt(p[0][0], p[0][1]) + 0.025,
        p[0][1],
        p[3][0],
        heightAt(p[3][0], p[3][1]) + 0.025,
        p[3][1],
        p[2][0],
        heightAt(p[2][0], p[2][1]) + 0.025,
        p[2][1],
        p[1][0],
        heightAt(p[1][0], p[1][1]) + 0.025,
        p[1][1],
        0,
        0,
        0,
      );
      for (var q = 0; q < 4; q++) {
        var k = [p[0][2], p[3][2], p[2][2], p[1][2]][q];

        // added over lit ground: kept well under white
        b.w.colors[(v + q) * 3] = rgb[0] * k * 0.3;
        b.w.colors[(v + q) * 3 + 1] = rgb[1] * k * 0.3;
        b.w.colors[(v + q) * 3 + 2] = rgb[2] * k * 0.3;
      }
    }

  var mesh = new Mesh(
    geometryOf(b.finish()),
    new MeshBasicMaterial({
      vertexColors: true,
      blending: AdditiveBlending,
      transparent: true,
      depthWrite: false,
      fog: false,
      side: DoubleSide,
    }),
  );

  mesh.renderOrder = 2;
  return mesh;
}

function fade(t, steps) {
  if (steps) t = Math.floor(t * steps) / steps;
  return Math.pow(1 - t, 2);
}

/** A colour times k, clamped. */
export function shade(rgb, k) {
  return [
    Math.min(255, rgb[0] * k) | 0,
    Math.min(255, rgb[1] * k) | 0,
    Math.min(255, rgb[2] * k) | 0,
  ];
}

/** The road tile's way (data.js ALONG_X, ALONG_Z, CROSS), 0 off the road. */
export function roadAt(t) {
  return road[t];
}

/** Ground kind of tile t. */
export function kindAt(t) {
  return kind[t];
}

/** An sRGB colour as the linear bytes vertex colours are read as. */
export function linear(c) {
  return [0, 1, 2].map(function (k) {
    return Math.round(255 * Math.pow(c[k] / 255, 2.2));
  });
}

/** A colour table of sRGB colours made linear once. */
export function table(o) {
  var t = {};

  for (var k in o)
    t[k] = Array.isArray(o[k][0]) ? o[k].map(linear) : linear(o[k]);
  return t;
}

/** A small hash of a few numbers, 0..1. */
export function hash3(a, b, c) {
  var h = Math.imul(
    (a * 73856093) ^ (b * 19349663) ^ (c * 83492791),
    2654435761,
  );

  h ^= h >>> 15;
  return (Math.imul(h, 2246822519) >>> 0) / 4294967296;
}
