/**
 * Round 01, option A - texel: flat, simple geometry with pixel textures at
 * one density (?texels=32 a tile, or 16), nearest filtered, out of one
 * small palette, painted by code (shared/texel) into one atlas. Lit windows
 * are texels that glow (the atlas's alpha), so the night needs no geometry
 * of its own. Lambert, hard sun shadows.
 */
import {
  MeshLambertMaterial,
  DataTexture,
  RGBAFormat,
  SRGBColorSpace,
  NearestFilter,
  LinearMipmapLinearFilter,
  RepeatWrapping,
} from "three";
import { addBox } from "shared/mesh";
import {
  palette,
  tile,
  rect,
  fill,
  speckle,
  courses,
  atlas,
} from "shared/texel";
import { lit } from "./kit.js";
import { block, tree, waterOf } from "./draw.js";

var S = 16;

// the palette: 40 colours, ramps dark to light
var NAMES = [],
  COLOURS = [];

function col(name, rgb) {
  NAMES.push(name);
  COLOURS.push(rgb);
  return COLOURS.length - 1;
}

var P = {
  g0: col("g0", [62, 104, 44]),
  g1: col("g1", [82, 128, 52]),
  g2: col("g2", [104, 150, 62]),
  g3: col("g3", [132, 172, 74]),
  flower: col("flower", [232, 220, 120]),
  s0: col("s0", [196, 170, 112]),
  s1: col("s1", [218, 194, 134]),
  s2: col("s2", [234, 214, 156]),
  a0: col("a0", [62, 62, 68]),
  a1: col("a1", [76, 76, 84]),
  a2: col("a2", [92, 92, 100]),
  white: col("white", [238, 236, 226]),
  r0: col("r0", [98, 86, 76]),
  r1: col("r1", [124, 110, 96]),
  r2: col("r2", [150, 136, 118]),
  d0: col("d0", [88, 64, 44]),
  d1: col("d1", [112, 82, 56]),
  w0: col("w0", [36, 92, 132]),
  w1: col("w1", [52, 116, 160]),
  w2: col("w2", [84, 148, 190]),
  b0: col("b0", [138, 58, 42]),
  b1: col("b1", [166, 74, 52]),
  b2: col("b2", [186, 96, 70]),
  mortar: col("mortar", [196, 184, 166]),
  p0: col("p0", [214, 200, 172]),
  p1: col("p1", [232, 220, 196]),
  o0: col("o0", [208, 168, 88]),
  o1: col("o1", [228, 192, 112]),
  bl0: col("bl0", [118, 146, 164]),
  bl1: col("bl1", [146, 172, 188]),
  t0: col("t0", [138, 52, 40]),
  t1: col("t1", [170, 70, 50]),
  sl0: col("sl0", [56, 64, 80]),
  sl1: col("sl1", [76, 86, 104]),
  glass: col("glass", [40, 58, 80]),
  glass2: col("glass2", [70, 98, 124]),
  lamp: col("lamp", [255, 226, 150]),
  lit: col("lit", [255, 206, 120]),
  dark: col("dark", [30, 30, 34]),
  red: col("red", [196, 56, 52]),
  blue: col("blue", [40, 104, 196]),
  wood: col("wood", [124, 80, 52]),
};

// the glass's texels glow when the window is lit; the lamp's fully
var PAL = palette(COLOURS, [
  [P.glass, 255],
  [P.glass2, 255],
  [P.lamp, 255],
]);

// cells by role, painted once a density (the windows' sizes are texels)
function paint(texels) {
  var cells = [],
    index = {},
    seed = 1;

  function cell(name, fn) {
    var t = tile(S);

    fn(t);
    index[name] = cells.length;
    cells.push(t);
  }

  var wTex = Math.round(0.19 * texels),
    hTex = Math.round(0.2 * texels);

  cell("grass", function (t) {
    speckle(t, S, [P.g1, P.g2, P.g2, P.g3], seed++, 0.55);
    t[37] = t[150] = P.flower;
  });
  cell("sand", (t) => speckle(t, S, [P.s0, P.s1, P.s2], seed++, 0.7));
  cell("road", (t) => speckle(t, S, [P.a0, P.a1, P.a2], seed++, 0.6));
  cell("bed", (t) => speckle(t, S, [P.d0, P.r0, P.d1], seed++, 0.8));
  // rock in strata: bands of speckle, a dark seam now and then
  cell("cliff", function (t) {
    speckle(t, S, [P.r0, P.r1, P.r1, P.r2], seed++, 0.7);
    for (var y = 0; y < S; y++)
      for (var x = 0; x < S; x++)
        if ((y + ((x * 5) >> 3)) % 9 === 0 && (x * 3 + y) % 4 === 0)
          t[y * S + x] = P.d0;
  });
  cell("bank", (t) => speckle(t, S, [P.d0, P.d1, P.r0], seed++, 0.8));
  cell("mark", (t) => fill(t, S, P.white));
  cell("water", function (t) {
    speckle(t, S, [P.w0, P.w1, P.w1, P.w2], seed++, 0.5);
  });
  // walls: brick, cream plaster, blue boards, ochre plaster
  cell("brick", (t) =>
    courses(t, S, {
      h: 2,
      w: 4,
      offset: 2,
      joint: P.mortar,
      ramp: [P.b0, P.b1, P.b2],
      seed: seed++,
    }),
  );
  cell("plaster", (t) => speckle(t, S, [P.p0, P.p1, P.p1], seed++, 0.6));
  cell("boards", (t) =>
    courses(t, S, {
      h: 3,
      w: 16,
      offset: 0,
      joint: P.bl0,
      ramp: [P.bl1],
      seed: seed++,
    }),
  );
  cell("ochre", (t) => speckle(t, S, [P.o0, P.o1, P.o1], seed++, 0.6));
  cell("tiles", (t) =>
    courses(t, S, {
      h: 3,
      w: 3,
      offset: 1,
      joint: P.t0,
      ramp: [P.t1, P.b1, P.t1],
      seed: seed++,
    }),
  );
  cell("slate", (t) =>
    courses(t, S, {
      h: 3,
      w: 4,
      offset: 2,
      joint: P.sl0,
      ramp: [P.sl1, P.sl0, P.sl1],
      seed: seed++,
    }),
  );
  cell("stone", (t) =>
    courses(t, S, {
      h: 4,
      w: 8,
      offset: 4,
      joint: P.r0,
      ramp: [P.r1, P.r2],
      seed: seed++,
    }),
  );
  cell("gravel", (t) => speckle(t, S, [P.a1, P.a2, P.r2], seed++, 0.9));
  // a window: frame round glass, a bar across, at the cell's bottom left
  cell("window", function (t) {
    fill(t, S, P.white);
    rect(t, S, 1, S - hTex + 1, wTex - 1, S - 1, P.glass);
    rect(t, S, 1, S - hTex + 1, Math.max(2, wTex >> 1), S - hTex + 2, P.glass2);
    if (wTex >= 6)
      rect(t, S, wTex >> 1, S - hTex + 1, (wTex >> 1) + 1, S - 1, P.white);
  });
  cell("shopglass", function (t) {
    fill(t, S, P.glass);
    for (var x = 0; x < S; x += 6) rect(t, S, x, 0, x + 1, S, P.white);
    rect(t, S, 0, S - 1, S, S, P.white);
    rect(t, S, 2, 2, 4, 3, P.glass2);
  });
  cell("door", function (t) {
    courses(t, S, {
      h: 16,
      w: 2,
      offset: 0,
      joint: P.d0,
      ramp: [P.wood],
      seed: seed++,
    });
    t[(S - 4) * S + 3] = P.s2;
  });
  cell("garagedoor", (t) =>
    courses(t, S, {
      h: 2,
      w: 16,
      offset: 0,
      joint: P.r2,
      ramp: [P.p1],
      seed: seed++,
    }),
  );
  cell("awning", function (t) {
    for (var x = 0; x < S; x++)
      rect(t, S, x, 0, x + 1, S, (x >> 1) % 2 ? P.white : P.red);
  });
  cell("sign", function (t) {
    fill(t, S, P.blue);
    for (var x = 1; x < S; x += 2)
      if ((x * 7) % 5 < 3) rect(t, S, x, S - 4, x + 1, S - 2, P.lamp);
  });
  cell("leaves", (t) => speckle(t, S, [P.g0, P.g1, P.g2, P.g3], seed++, 1));
  cell("needles", (t) => speckle(t, S, [P.g0, P.g0, P.g1, P.w0], seed++, 0.8));
  cell("bark", (t) =>
    courses(t, S, {
      h: 16,
      w: 2,
      offset: 0,
      joint: P.d0,
      ramp: [P.d1, P.wood],
      seed: seed++,
    }),
  );
  cell("metal", (t) => speckle(t, S, [P.a0, P.a1], seed++, 0.4));
  cell("lamp", (t) => fill(t, S, P.lamp));
  cell("car", function (t) {
    fill(t, S, P.blue);
    rect(t, S, 0, 0, S, 1, P.bl1);
  });
  cell("cabin", (t) => fill(t, S, P.glass));
  cell("tyre", (t) => fill(t, S, P.dark));
  cell("white", (t) => fill(t, S, P.white));
  cell("hedge", (t) => speckle(t, S, [P.g0, P.g1, P.g1, P.g2], seed++, 1));
  cell("chimney", (t) =>
    courses(t, S, {
      h: 2,
      w: 4,
      offset: 2,
      joint: P.mortar,
      ramp: [P.b0, P.b1],
      seed: seed++,
    }),
  );
  cell("grey", (t) => speckle(t, S, [P.a1, P.a2], seed++, 0.4));

  return { cells: cells, index: index, wTex: wTex, hTex: hTex };
}

var WALLS = ["plaster", "brick", "boards", "ochre"],
  ROOFS = ["tiles", "slate", "tiles", "tiles"],
  ROLE = {
    gable: null,
    parapet: null,
    garage: null,
    trim: "white",
    frame: "white",
    glass: "window",
    sill: "white",
    door: "door",
    canopy: "grey",
    plinth: "stone",
    cap: "grey",
    flat: "gravel",
    unit: "metal",
    pole: "metal",
    headlamp: "lamp",
    trunk: "bark",
  };

var made = {};

// the atlas for a density, and the style that maps onto it
function at(texels) {
  if (made[texels]) return made[texels];

  var p = paint(texels),
    a = atlas(p.cells, S, PAL),
    tex = new DataTexture(a.data, a.width, a.height, RGBAFormat),
    scale = texels / S,
    WHITE = [255, 255, 255];

  tex.colorSpace = SRGBColorSpace;
  tex.magFilter = NearestFilter;
  tex.minFilter = LinearMipmapLinearFilter;
  tex.wrapS = tex.wrapT = RepeatWrapping;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;

  var style = {
    c: function () {
      return WHITE;
    },
    box: addBox,
    tag: function (b, role, glow, ox, oy, oz) {
      var name = ROLE[role] !== undefined ? ROLE[role] : role,
        q = b.plan;

      if (name === null || role === "wall")
        name = q ? WALLS[q.seed % 4] : "plaster";
      if (role === "roof") name = q ? ROOFS[q.seed % 4] : "tiles";
      b.part(glow, p.index[name] || 0, scale, ox, oy, oz);
    },
    over: 0.05,
    thick: 0.03,
    trims: false,
    frames: false,
    sills: true,
    stripes: false,
    marks: true,
    windowW: p.wTex / texels,
    windowH: p.hTex / texels,
  };

  made[texels] = { atlas: a, texture: tex, style: style };
  return made[texels];
}

export default {
  name: "texel",
  texel: true,
  glow: [1.8, 1.25, 0.6],
  pool: { rgb: [255, 196, 120], steps: 4 },
  day: {
    background: 0xa9d0ee,
    fog: [0xa9d0ee, 40, 90],
    sun: [0xfff4e0, 2.3, 35, 48],
    sky: [0xd8e8ff, 0x6a5c44, 1.2],
    shadow: 1,
  },
  night: {
    background: 0x0e1830,
    fog: [0x0e1830, 30, 80],
    sun: [0x9fb4ff, 0.7, -40, 42],
    sky: [0x4a5e90, 0x14141c, 1.1],
    shadow: 1,
  },
  textureBytes: function (params) {
    var a = at(texels(params)).atlas;

    // and its mipmaps, a third more
    return Math.round((a.width * a.height * 4 * 4) / 3);
  },
  materials: function (u, params) {
    var m = at(texels(params)),
      A = {
        texture: m.texture,
        cols: m.atlas.cols,
        rows: m.atlas.height / S,
        size: S,
      };

    return {
      solid: lit(new MeshLambertMaterial({ vertexColors: true }), u, A),
      tree: lit(new MeshLambertMaterial({ vertexColors: true }), u, A),
      water: lit(
        new MeshLambertMaterial({
          vertexColors: true,
          transparent: true,
          opacity: 0.85,
        }),
        u,
        A,
      ),
    };
  },
  build: function (level, params) {
    var st = at(texels(params)).style;

    return {
      solid: block(st, level).finish(),
      trees: [tree(st, 0, level).finish(), tree(st, 1, level).finish()],
      water: waterOf(st).finish(),
    };
  },
};

function texels(params) {
  return params && params.get("texels") === "16" ? 16 : 32;
}
