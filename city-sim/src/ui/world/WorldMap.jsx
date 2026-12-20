/**
 * The map of the world for debugging: the ground from above, coarse on
 * purpose, only what is new to it worked out, a few rows' worth a frame;
 * roads and buildings a pixel at least; a click puts the camera there.
 * See city-sim/.claude/skills/ui/screens.md (Other screens).
 */
import { useEffect, useRef, useState } from "react";
import { camera as cameraRecord } from "isometrica/view/contract";
import Climate from "isometrica/core/climate";
import Rotation from "isometrica/core/rotation";
import Terrain from "isometrica/core/terrain";
import {
  SIZE as REGION,
  cornerX,
  cornerY,
} from "isometrica/core/persistence/regions";
import ClassCode from "isometrica/data/classcode";
import { Container, Icon, cx } from "../kit";
import { setWorldMap, useGame } from "../store";
import { getClient, getView } from "../session";

//how many tiles the world is each way: a tile's x and y are 16 bits each
//(isometrica core/terrain convertToIndex)
var WORLD = 65536;
//how near the world's edges the camera is put at the most, tiles: the
//chunks round it are loaded only where x and y are not below 0, and past
//the 16 bits they would run into one another
var EDGE = 128;
//the map's own pixels each way - a sample of the ground each - and the
//pixels kept, one more each way: the pixels are fixed to the world, so a
//map moved by part of one shows a sliver of the next (Ground)
var PX = 256,
  N = PX + 1;
//how many tiles across the map shows, zoomed out to in
var SPANS = [65536, 32768, 16384, 8192, 4096, 2048, 1024, 512, 256];
//how far in Go to zooms when the whole world is shown: SPANS[GO_ZOOM] -
//and how far in the map opens, over the camera
var GO_ZOOM = 4,
  OPEN_ZOOM = 2;
//how long the ground is worked out a frame, ms, not to hold the game up -
//by the clock, not a count: a sample of Terragen's ground costs ~10x
//the noise's
var BUDGET = 8;
//the passes the ground is worked out in, coarse to fine: a sample every
//so many pixels each way, its block filled with it - the whole map shown
//in a frame or two, then sharper (Google Maps' way)
var PASSES = [16, 8, 4, 2, 1];
//how often the roads and buildings are marked again, ms - they go up
var MARKS = 1000;
//room round the map for the axes' figures, CSS pixels
var LEFT = 40,
  TOP = 6,
  RIGHT = 10,
  BOTTOM = 18;
//how far the pointer goes, pressed, before it drags the map, not clicks it
var DRAG = 4;
//how often the camera's spot is read again, ms
var EVERY = 250;
//how wide the map is on a screen wide enough for it to float over the
//world, CSS pixels - on a narrower one it fills the screen (WorldMap)
var FLOATING = 320;
//what wide enough is: Tailwind's sm, as the HUD goes by
var WIDE = "(min-width: 640px)";

//whether the screen is wide enough for the map to float over the world -
//kept up to date as it turns, or the window is made narrower
function useWide() {
  var [wide, setWide] = useState(function () {
    return window.matchMedia(WIDE).matches;
  });

  useEffect(function () {
    var m = window.matchMedia(WIDE);

    function change() {
      setWide(m.matches);
    }

    m.addEventListener("change", change);

    return function () {
      m.removeEventListener("change", change);
    };
  }, []);

  return wide;
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

//the map over x, y at zoom - as near there as it goes without showing
//past the world's edges
function shown(x, y, zoom) {
  var half = SPANS[zoom] / 2;

  return {
    x: clamp(x, half, WORLD - half),
    y: clamp(y, half, WORLD - half),
    zoom: zoom,
  };
}

//the land of each zone of the climate (isometrica core/climate), low down
//and up high - rock over that, as on the green - and its shore: the
//desert's pale sand, the savannah's gold and red earth, the green, the
//arctic's snow grey with its firs and pines, and the north's white
var LANDS = {
  desert: {
    low: [236, 210, 150],
    high: [204, 164, 108],
    shore: [226, 204, 150],
  },
  savannah: {
    low: [204, 164, 92],
    high: [170, 112, 70],
    shore: [214, 190, 140],
  },
  temperate: {
    low: [96, 164, 72],
    high: [52, 110, 42],
    shore: [214, 200, 146],
  },
  arctic: {
    low: [210, 220, 222],
    high: [170, 186, 186],
    shore: [214, 224, 236],
  },
  polar: {
    low: [246, 248, 252],
    high: [214, 222, 236],
    shore: [230, 236, 244],
  },
};

//the water frozen over, from the shallows out
var ICE = [
  [206, 226, 238],
  [170, 200, 222],
];

/**
 * The colour of ground that high, into out at o: the sea deeper blue the
 * deeper it is - or ice, frozen over - the shore sand, the land the colour
 * of its zone's ground, darker going up, and rock up high.
 *
 * @param zone {Object} the zone of the climate it is in (core/climate)
 */
function colour(h, zone, out, o) {
  var land = LANDS[zone.id] || LANDS.temperate,
    r,
    g,
    b,
    t;

  if (h <= 0 && zone.water !== null) {
    t = Math.min(1, -h / 10);
    r = ICE[0][0] + (ICE[1][0] - ICE[0][0]) * t;
    g = ICE[0][1] + (ICE[1][1] - ICE[0][1]) * t;
    b = ICE[0][2] + (ICE[1][2] - ICE[0][2]) * t;
  } else if (h <= 0) {
    t = Math.min(1, -h / 10);
    r = 74 - 56 * t;
    g = 150 - 104 * t;
    b = 214 - 96 * t;
  } else if (h <= 1) {
    r = land.shore[0];
    g = land.shore[1];
    b = land.shore[2];
  } else {
    t = Math.min(1, (h - 2) / 10);
    if (t < 0.6) {
      t /= 0.6;
      r = land.low[0] + (land.high[0] - land.low[0]) * t;
      g = land.low[1] + (land.high[1] - land.low[1]) * t;
      b = land.low[2] + (land.high[2] - land.low[2]) * t;
    } else {
      t = (t - 0.6) / 0.4;
      r = land.high[0] + (144 - land.high[0]) * t;
      g = land.high[1] + (132 - land.high[1]) * t;
      b = land.high[2] + (114 - land.high[2]) * t;
    }
  }

  out[o] = r;
  out[o + 1] = g;
  out[o + 2] = b;
  out[o + 3] = 255;
}

//Terragen's land by height, a ramp tinted by the zone, as the terrain
//program's world pictures go (isometrica terrain/tools/measure.mjs): its
//mountains are tens of steps high, past the noise's ramp (colour)
var RAMP = [
  [0, [120, 170, 90]],
  [4, [170, 190, 110]],
  [10, [190, 160, 110]],
  [20, [150, 120, 100]],
  [35, [128, 122, 118]],
  [55, [190, 190, 194]],
  [75, [245, 246, 250]],
];

//the zones' tints over the ramp, and how much of them
var COLD = [240, 244, 250],
  DRY = [220, 190, 130];

/**
 * The colour of Terragen's ground that high into out at o, shaded as lit
 * from the north-west by how it rises from the pixels to the west and
 * north of it (west, north: their heights, NaN where not worked out yet),
 * apart pixels of step tiles off; the sea and ice as colour has them.
 */
function relief(h, zone, west, north, step, apart, out, o) {
  if (h <= 0) {
    colour(h, zone, out, o);
    return;
  }

  var c = RAMP[RAMP.length - 1][1],
    tint = null,
    t = 0,
    lo,
    hi,
    q;

  for (q = 1; q < RAMP.length; q++)
    if (h <= RAMP[q][0]) {
      lo = RAMP[q - 1];
      hi = RAMP[q];
      t = (h - lo[0]) / (hi[0] - lo[0]);
      c = [
        lo[1][0] + (hi[1][0] - lo[1][0]) * t,
        lo[1][1] + (hi[1][1] - lo[1][1]) * t,
        lo[1][2] + (hi[1][2] - lo[1][2]) * t,
      ];
      break;
    }

  if (zone.id === "arctic" || zone.id === "polar") {
    tint = COLD;
    t = 0.35;
  } else if (zone.id === "desert" || zone.id === "savannah") {
    tint = DRY;
    t = 0.5;
  }
  if (tint !== null)
    c = [
      c[0] + (tint[0] - c[0]) * t,
      c[1] + (tint[1] - c[1]) * t,
      c[2] + (tint[2] - c[2]) * t,
    ];

  //a tile about 3.5 steps wide; zoomed out, the relief exaggerated (up
  //to 12 times) to show at all
  var run = (3.5 * step * apart) / Math.min(12, Math.max(1, step)),
    gx = west === west ? (h - Math.max(0, west)) / run : 0,
    gy = north === north ? (h - Math.max(0, north)) / run : 0,
    lit = (gx + gy) / Math.SQRT2,
    shade = Math.max(
      0.35,
      Math.min(1.3, 1 - (1.6 * lit) / Math.sqrt(1 + gx * gx + gy * gy)),
    );

  out[o] = Math.min(255, c[0] * shade);
  out[o + 1] = Math.min(255, c[1] * shade);
  out[o + 2] = Math.min(255, c[2] * shade);
  out[o + 3] = 255;
}

//rgb as a pixel of an ImageData's Uint32Array (little-endian: abgr)
function pixel(c) {
  return ((255 << 24) | (c[2] << 16) | (c[1] << 8) | c[0]) >>> 0;
}

//what stands on the ground, a pixel filled wherever any tile of it is:
//roads under the buildings, which are coloured by their class
var ROAD = pixel([64, 64, 72]),
  BUILT = [];
BUILT[ClassCode.municipal] = pixel([244, 244, 250]);
BUILT[ClassCode.house] = pixel([214, 96, 70]);
BUILT[ClassCode.commerce] = pixel([60, 120, 220]);
BUILT[ClassCode.industry] = pixel([226, 180, 40]);

/**
 * The ground of the map as worked out so far: N by N pixels fixed to the
 * world's grid of step = SPANS[zoom] / PX tiles - column i is the tiles
 * from (gx + i) * step on, row j those from (gy - 1 - j) * step on, north
 * up. Moved over, what is still on the map is kept and only what comes
 * into it is worked out (place); zoomed, the old pixels stand in, scaled,
 * till the new ones are.
 */
function Ground() {
  var canvas = document.createElement("canvas"),
    marks = document.createElement("canvas");

  canvas.width = canvas.height = marks.width = marks.height = N;

  var ctx = canvas.getContext("2d"),
    image = ctx.createImageData(N, N),
    mctx = marks.getContext("2d"),
    mimage = mctx.createImageData(N, N);

  return {
    zoom: -1,
    gx: 0,
    gy: 0,
    canvas: canvas,
    ctx: ctx,
    image: image,
    px: new Uint32Array(image.data.buffer),
    //whether each pixel is worked out at this zoom
    done: new Uint8Array(N * N),
    //what was there, moved
    was: new Uint32Array(N * N),
    wasDone: new Uint8Array(N * N),
    //each pixel's height as sampled, for the next ones' shading (relief)
    hts: new Float32Array(N * N),
    wasHts: new Float32Array(N * N),
    //how coarse what each pixel shows is: the block it was filled as
    //(PASSES), 1 worked out, 0 nothing yet
    q: new Uint8Array(N * N),
    wasQ: new Uint8Array(N * N),
    marks: marks,
    mctx: mctx,
    mimage: mimage,
    mpx: new Uint32Array(mimage.data.buffer),
  };
}

//the ground g put at zoom, its corner gx, gy: what of it is still shown
//kept, the rest to work out - whether it moved
function place(g, zoom, gx, gy) {
  var px = g.px,
    done = g.done,
    was = g.was,
    wasDone = g.wasDone,
    i,
    j,
    si,
    sj,
    k;

  if (g.zoom === zoom && g.gx === gx && g.gy === gy) return false;

  was.set(px);
  wasDone.set(done);
  g.wasHts.set(g.hts);
  g.wasQ.set(g.q);

  if (g.zoom === zoom) {
    var dx = gx - g.gx,
      dy = gy - g.gy;

    for (j = 0; j < N; j++) {
      sj = j - dy;
      for (i = 0; i < N; i++) {
        si = i + dx;
        k = j * N + i;
        if (sj >= 0 && sj < N && si >= 0 && si < N) {
          px[k] = was[sj * N + si];
          done[k] = wasDone[sj * N + si];
          g.hts[k] = g.wasHts[sj * N + si];
          g.q[k] = g.wasQ[sj * N + si];
        } else {
          px[k] = 0;
          done[k] = 0;
          g.q[k] = 0;
        }
      }
    }
  } else {
    //another zoom: each pixel what the old one under its middle was, to
    //show till it is worked out again
    var step = SPANS[zoom] / PX,
      old = g.zoom >= 0 ? SPANS[g.zoom] / PX : 0,
      //how coarse the old pixels stand in: zoomed in, one covers this many
      stand = Math.max(1, Math.min(16, old / step));

    done.fill(0);
    g.q.fill(0);
    for (j = 0; j < N; j++)
      for (i = 0; i < N; i++) {
        k = j * N + i;
        px[k] = 0;
        if (old === 0) continue;
        si = Math.floor(((gx + i + 0.5) * step) / old) - g.gx;
        sj = g.gy - 1 - Math.floor(((gy - 1 - j + 0.5) * step) / old);
        if (si >= 0 && si < N && sj >= 0 && sj < N && was[sj * N + si]) {
          px[k] = was[sj * N + si];
          g.q[k] = Math.min(16, Math.max(stand, g.wasQ[sj * N + si]));
        }
      }
  }

  g.zoom = zoom;
  g.gx = gx;
  g.gy = gy;
  g.ctx.putImageData(g.image, 0, 0);

  return true;
}

//the roads and buildings on the ground g, as they stand now: the core's
//buildings by region (core/buildings inRegion), those near enough looked at
function mark(g, buildings) {
  var out = g.mpx,
    step = SPANS[g.zoom] / PX,
    xa = g.gx * step,
    xb = (g.gx + N) * step,
    ya = (g.gy - N) * step,
    yb = g.gy * step,
    //a building stands in the region of its corner tile, reaching out of it
    near = 2 * REGION;

  out.fill(0);

  if (buildings && buildings.regions)
    buildings.regions.forEach(function (list, key) {
      var cx = cornerX(key),
        cy = cornerY(key);

      if (
        cx + near < xa ||
        cx - near >= xb ||
        cy + near < ya ||
        cy - near >= yb
      )
        return;

      for (var n = 0; n < list.length; n++) {
        var b = list[n],
          d = b.data,
          c,
          road;

        if (!d || d.classCode === ClassCode.tree) continue;
        road = d.classCode === ClassCode.road;
        c = road ? ROAD : BUILT[d.classCode] || BUILT[ClassCode.municipal];

        var tx = b.tile & 0xffff,
          ty = b.tile >>> 16,
          i0 = Math.max(0, Math.floor(tx / step) - g.gx),
          i1 = Math.min(
            N - 1,
            Math.floor((tx + Rotation.sizeX(d, b.rotation) - 1) / step) - g.gx,
          ),
          j0 = Math.max(
            0,
            g.gy -
              1 -
              Math.floor((ty + Rotation.sizeY(d, b.rotation) - 1) / step),
          ),
          j1 = Math.min(N - 1, g.gy - 1 - Math.floor(ty / step)),
          i,
          j,
          k;

        for (j = j0; j <= j1; j++)
          for (i = i0; i <= i1; i++) {
            k = j * N + i;
            if (!road || out[k] === 0) out[k] = c;
          }
      }
    });

  g.mctx.putImageData(g.mimage, 0, 0);
}

//a step between the figures along an edge about that many tiles long: 1, 2
//or 5 of some power of ten
function niceStep(raw) {
  var pow = Math.pow(10, Math.floor(Math.log10(raw))),
    m = [1, 2, 5, 10];

  for (var i = 0; i < m.length; i++) if (m[i] * pow >= raw) return m[i] * pow;

  return 10 * pow;
}

//a figure along an edge: thousands as k, from ten thousand on
function figure(n) {
  return n >= 10000 && n % 1000 === 0 ? n / 1000 + "k" : String(n);
}

var CAM = cameraRecord();

//the tile under the middle of the screen, x and y, its middle at whole
//numbers - or null without a view (the view contract's camera)
function cameraTile() {
  var view = getView();

  if (view === null) return null;

  view.getCamera(CAM);

  return [CAM.x - 0.5, CAM.y - 0.5];
}

export default function WorldMap() {
  var client = getClient(),
    terrain = client && client.core ? client.core.terrain : null,
    //floating over the world, or filling a phone's screen, as a screen
    //over the world does there (kit Screen)
    wide = useWide(),
    //how wide the map is, CSS pixels: as wide as it floats, or as the
    //room it has filling the screen
    [size, setSize] = useState(FLOATING),
    room = useRef(null),
    [at, setAt] = useState(function () {
      var c = cameraTile();

      return c ? shown(c[0], c[1], OPEN_ZOOM) : shown(WORLD / 2, WORLD / 2, 0);
    }),
    [hover, setHover] = useState(null),
    [target, setTarget] = useState(null),
    [camera, setCamera] = useState(function () {
      return cameraTile();
    }),
    [asked, setAsked] = useState(""),
    [wrong, setWrong] = useState(false),
    debug = useGame(function (s) {
      return s.debug;
    }),
    canvas = useRef(null),
    //the map as worked out so far (Ground)
    ground = useRef(null),
    //the cities' middles, worked out now and then (centres)
    middles = useRef(null),
    drag = useRef(null),
    //what draw goes by, as it is now - it is called from the work too
    latest = useRef(null);

  latest.current = {
    at: at,
    hover: hover,
    target: target,
    camera: camera,
    size: size,
  };

  function draw() {
    var c = canvas.current;

    if (!c) return;

    var dpr = window.devicePixelRatio || 1,
      s = latest.current,
      size = s.size,
      w = LEFT + size + RIGHT,
      h = TOP + size + BOTTOM,
      g = c.getContext("2d"),
      span = SPANS[s.at.zoom],
      x0 = s.at.x - span / 2,
      y0 = s.at.y - span / 2,
      ink = getComputedStyle(c).color,
      cities = middles.current || centres(),
      i,
      t;

    if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) {
      c.width = Math.round(w * dpr);
      c.height = Math.round(h * dpr);
    }

    function sx(x) {
      return LEFT + ((x - x0) / span) * size;
    }

    function sy(y) {
      return TOP + ((y0 + span - y) / span) * size;
    }

    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);

    g.save();
    g.beginPath();
    g.rect(LEFT, TOP, size, size);
    g.clip();

    //the ground, and what stands on it, where its grid is now
    var gr = ground.current;

    g.imageSmoothingEnabled = false;
    if (gr && gr.zoom >= 0) {
      var st = SPANS[gr.zoom] / PX,
        side = ((N * st) / span) * size;

      g.drawImage(gr.canvas, sx(gr.gx * st), sy(gr.gy * st), side, side);
      g.drawImage(gr.marks, sx(gr.gx * st), sy(gr.gy * st), side, side);
    }

    //the cities: a square each, and its name close enough in
    g.font = "bold 10px ui-sans-serif, system-ui, sans-serif";
    g.textAlign = "left";
    g.textBaseline = "middle";
    for (i = 0; i < cities.length; i++) {
      //its middle, as its name in the world goes (City#center) - not where
      //it was founded, which stays put as the town moves away from it
      var cx0 = sx(cities[i].x),
        cy0 = sy(cities[i].y);

      g.fillStyle = "#fff";
      g.strokeStyle = "#1b2340";
      g.lineWidth = 1.5;
      g.fillRect(cx0 - 3, cy0 - 3, 6, 6);
      g.strokeRect(cx0 - 3, cy0 - 3, 6, 6);
      if (span <= 4096) {
        g.lineWidth = 3;
        g.strokeText(cities[i].name, cx0 + 6, cy0);
        g.fillText(cities[i].name, cx0 + 6, cy0);
      }
    }

    //the tile Go to asked for
    if (s.target) {
      g.strokeStyle = "#f0b23a";
      g.lineWidth = 2;
      g.beginPath();
      g.arc(sx(s.target[0]), sy(s.target[1]), 7, 0, Math.PI * 2);
      g.stroke();
    }

    //the camera: where the middle of the screen is
    if (s.camera) {
      g.fillStyle = "#de5a46";
      g.strokeStyle = "#fff";
      g.lineWidth = 2;
      g.beginPath();
      g.arc(sx(s.camera[0]), sy(s.camera[1]), 4.5, 0, Math.PI * 2);
      g.fill();
      g.stroke();
    }

    g.restore();

    g.strokeStyle = ink;
    g.globalAlpha = 0.5;
    g.lineWidth = 1;
    g.strokeRect(LEFT + 0.5, TOP + 0.5, size - 1, size - 1);
    g.globalAlpha = 1;

    //the tiles' x under it, y to the left of it
    var step = niceStep(span / 5);

    g.fillStyle = ink;
    g.strokeStyle = ink;
    g.font = "10px ui-monospace, monospace";
    g.textAlign = "center";
    g.textBaseline = "top";
    for (t = Math.ceil(x0 / step) * step; t <= x0 + span; t += step) {
      g.fillRect(Math.round(sx(t)), TOP + size, 1, 4);
      g.fillText(
        figure(t),
        clamp(sx(t), LEFT + 8, LEFT + size),
        TOP + size + 5,
      );
    }
    g.textAlign = "right";
    g.textBaseline = "middle";
    for (t = Math.ceil(y0 / step) * step; t <= y0 + span; t += step) {
      g.fillRect(LEFT - 4, Math.round(sy(t)), 4, 1);
      g.fillText(figure(t), LEFT - 6, clamp(sy(t), TOP + 5, TOP + size - 4));
    }
  }

  //the ground of what is shown, the pixels new to the map worked out a
  //few rows' worth a frame - what was on it already moved, not again
  useEffect(
    function () {
      if (!terrain) return;

      var span = SPANS[at.zoom],
        step = span / PX,
        g = ground.current || (ground.current = Ground()),
        //samples a pixel, each way: the noise's ground has nothing bigger
        //than a few hundred tiles to it (core/terrain calcZ), and one
        //sample of every so many tiles is all but noise - an average of a
        //few shows whether it is mostly land or mostly sea there.
        //Terragen's Earth has its shape at every scale: one is enough
        terragen = Terrain.ground() !== null,
        n = terragen ? 1 : step >= 128 ? 3 : step >= 32 ? 2 : 1,
        buildings = client && client.core ? client.core.buildings : null,
        //where the work is: the pass, and the sample in it
        pass = 0,
        k = 0,
        frame;

      if (
        place(
          g,
          at.zoom,
          Math.floor((at.x - span / 2) / step),
          Math.ceil((at.y + span / 2) / step),
        )
      )
        mark(g, buildings);
      draw();

      function work() {
        var data = g.image.data,
          px = g.px,
          done = g.done,
          q = g.q,
          hts = g.hts,
          until = performance.now() + BUDGET,
          changed = false,
          L,
          cols,
          i,
          j,
          p,
          a,
          b,
          c,
          sum,
          zone;

        for (; pass < PASSES.length; pass++, k = 0) {
          L = PASSES[pass];
          cols = Math.ceil(N / L);
          for (; k < cols * cols; k++) {
            //the clock read every 16 samples
            if (k % 16 === 0 && performance.now() > until) break;
            i = (k % cols) * L;
            j = ((k / cols) | 0) * L;
            p = j * N + i;
            //worked out in an earlier pass, or kept from before a move
            if (!done[p]) {
              sum = 0;
              for (a = 0; a < n; a++)
                for (b = 0; b < n; b++)
                  sum += terrain.getRoughHeight(
                    Math.floor((g.gx + i + (a + 0.5) / n) * step),
                    Math.floor((g.gy - 1 - j + 1 - (b + 0.5) / n) * step),
                  );
              zone = Climate.zoneAt(
                Math.floor((g.gx + i + 0.5) * step),
                Math.floor((g.gy - 1 - j + 0.5) * step),
              );
              hts[p] = sum / (n * n);
              if (terragen)
                relief(
                  hts[p],
                  zone,
                  i >= L && done[p - L] ? hts[p - L] : NaN,
                  j >= L && done[p - L * N] ? hts[p - L * N] : NaN,
                  step,
                  L,
                  data,
                  p * 4,
                );
              else colour(hts[p], zone, data, p * 4);
              done[p] = 1;
              q[p] = 1;
              changed = true;
            }
            //its block shown as it, where nothing as fine is yet
            if (L > 1)
              for (b = j; b < Math.min(N, j + L); b++)
                for (a = i; a < Math.min(N, i + L); a++) {
                  c = b * N + a;
                  if (!done[c] && (q[c] === 0 || q[c] > L)) {
                    px[c] = px[p];
                    q[c] = L;
                    changed = true;
                  }
                }
          }
          if (k < cols * cols) break;
        }

        if (changed) {
          g.ctx.putImageData(g.image, 0, 0);
          draw();
        }

        if (pass < PASSES.length) frame = requestAnimationFrame(work);
      }

      frame = requestAnimationFrame(work);

      //the roads and buildings again now and then, as they go up
      var again = setInterval(function () {
        mark(g, buildings);
        draw();
      }, MARKS);

      return function () {
        cancelAnimationFrame(frame);
        clearInterval(again);
      };
    },
    [at.x, at.y, at.zoom],
  );

  //each city by its middle, as its name in the world goes and the camera
  //goes back to (City#center) - not where it was founded, which stays put
  //as the town moves away from it; a walk over its buildings, so kept
  function centres() {
    var cities =
        client && client.core && client.core.cities
          ? client.core.cities.getCities()
          : [],
      out = [];

    for (var i = 0; i < cities.length; i++) {
      var mid = cities[i].center();

      out.push({ x: mid.x, y: mid.y, name: cities[i].name() });
    }

    return (middles.current = out);
  }

  //the cities again now and then, as they grow and move
  useEffect(function () {
    var again = setInterval(function () {
      centres();
      draw();
    }, MARKS);

    return function () {
      clearInterval(again);
    };
  }, []);

  //drawn again as anything on it changes
  useEffect(draw, [hover, target, camera, size, wide]);

  //filling the screen, as big as the room it has - square, and measured
  //again as the phone turns
  useEffect(
    function () {
      if (wide) {
        setSize(FLOATING);
        return;
      }

      var el = room.current,
        watch = new ResizeObserver(function () {
          var r = el.getBoundingClientRect();

          setSize(
            Math.max(
              120,
              Math.floor(
                Math.min(r.width - LEFT - RIGHT, r.height - TOP - BOTTOM),
              ),
            ),
          );
        });

      watch.observe(el);

      return function () {
        watch.disconnect();
      };
    },
    [wide],
  );

  //where the camera is, read again now and then - panned, it moves
  useEffect(function () {
    var every = setInterval(function () {
      var now = cameraTile(),
        was = latest.current.camera;

      if (
        now &&
        (!was ||
          Math.abs(now[0] - was[0]) >= 0.5 ||
          Math.abs(now[1] - was[1]) >= 0.5)
      )
        setCamera(now);
    }, EVERY);

    return function () {
      clearInterval(every);
    };
  }, []);

  //the wheel zooms the map, not the page or the world under it
  useEffect(
    function () {
      var c = canvas.current;

      function wheel(e) {
        var t = tileAt(e);

        e.preventDefault();
        if (t) zoomAbout(t, e.deltaY < 0 ? 1 : -1);
      }

      c.addEventListener("wheel", wheel, { passive: false });

      return function () {
        c.removeEventListener("wheel", wheel);
      };
      //a canvas of its own, floating or filling the screen
    },
    [wide],
  );

  //the tile under the pointer, and where on the map it is - or null off it
  function tileAt(e) {
    var r = canvas.current.getBoundingClientRect(),
      mx = e.clientX - r.left - LEFT,
      my = e.clientY - r.top - TOP,
      s = latest.current,
      size = s.size,
      span = SPANS[s.at.zoom];

    if (mx < 0 || my < 0 || mx > size || my > size) return null;

    return {
      x: s.at.x - span / 2 + (mx / size) * span,
      y: s.at.y + span / 2 - (my / size) * span,
      mx: mx,
      my: my,
    };
  }

  //zoomed in (1) or out (-1), the tile t staying where it is on the map -
  //or the middle of it, with no t
  function zoomAbout(t, by) {
    var s = latest.current.at,
      size = latest.current.size,
      zoom = clamp(s.zoom + by, 0, SPANS.length - 1),
      span = SPANS[zoom];

    if (zoom === s.zoom) return;

    if (!t) setAt(shown(s.x, s.y, zoom));
    else
      setAt(
        shown(
          t.x - (t.mx / size - 0.5) * span,
          t.y + (t.my / size - 0.5) * span,
          zoom,
        ),
      );
  }

  //the camera put over tile x, y - near the edges, as near as it goes
  function jump(x, y) {
    var view = getView();

    if (view === null) return;

    x = clamp(x, EDGE, WORLD - EDGE);
    y = clamp(y, EDGE, WORLD - EDGE);
    view.setCamera({ x: x + 0.5, y: y + 0.5 });
    setCamera([x, y]);
  }

  function go(e) {
    e.preventDefault();

    var m = /^\s*(-?\d+(?:\.\d+)?)\s*[,;\s]\s*(-?\d+(?:\.\d+)?)\s*$/.exec(
      asked,
    );

    if (!m) {
      setWrong(true);
      return;
    }

    var x = clamp(+m[1], 0, WORLD - 1),
      y = clamp(+m[2], 0, WORLD - 1),
      zoom = at.zoom === 0 ? GO_ZOOM : at.zoom;

    setWrong(false);
    setTarget([x, y]);
    setAt(shown(x, y, zoom));
  }

  function onPointerDown(e) {
    canvas.current.setPointerCapture(e.pointerId);
    drag.current = {
      x: e.clientX,
      y: e.clientY,
      at: latest.current.at,
      moved: false,
    };
  }

  function onPointerMove(e) {
    var d = drag.current;

    setHover(tileAt(e));

    if (d === null) return;

    var dx = e.clientX - d.x,
      dy = e.clientY - d.y,
      size = latest.current.size,
      span = SPANS[d.at.zoom];

    if (!d.moved && Math.hypot(dx, dy) < DRAG) return;

    d.moved = true;
    setAt(
      shown(
        d.at.x - (dx / size) * span,
        d.at.y + (dy / size) * span,
        d.at.zoom,
      ),
    );
  }

  function onPointerUp(e) {
    var d = drag.current,
      t;

    drag.current = null;

    if (d !== null && !d.moved && (t = tileAt(e))) jump(t.x, t.y);
  }

  var hx = hover ? clamp(Math.round(hover.x), 0, WORLD - 1) : 0,
    hy = hover ? clamp(Math.round(hover.y), 0, WORLD - 1) : 0,
    height = hover && terrain ? terrain.getGridPointHeight(hx, hy) : null,
    //the zone of the climate under the pointer, and how warm it is there
    climate = hover
      ? Climate.zoneAt(hx, hy).name.toLowerCase() +
        " " +
        Math.round(Climate.heat(hx, hy)) +
        "°"
      : "";

  var across = SPANS[at.zoom].toLocaleString() + " tiles across",
    close = function () {
      setWorldMap(false);
    },
    map = (
      <canvas
        ref={canvas}
        style={{
          width: LEFT + size + RIGHT,
          height: TOP + size + BOTTOM,
        }}
        className="block cursor-crosshair touch-none"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={function () {
          drag.current = null;
        }}
        onPointerLeave={function () {
          setHover(null);
        }}
      />
    ),
    below = (
      <>
        <div className="flex items-center gap-1 px-3 pt-1.5 font-mono text-[11px] text-muted">
          <span className="min-w-0 flex-1 truncate">
            {hover
              ? "x " +
                Math.round(hover.x) +
                "  y " +
                Math.round(hover.y) +
                "  height " +
                height +
                "  " +
                climate
              : camera
                ? "camera  x " +
                  Math.round(camera[0]) +
                  "  y " +
                  Math.round(camera[1])
                : ""}
          </span>
        </div>
        <div className="flex items-center gap-1 px-3 pt-1.5">
          <MapButton
            icon="minus"
            label="Show more"
            onClick={function () {
              zoomAbout(null, -1);
            }}
          />
          <MapButton
            icon="plus"
            label="Show less, closer"
            onClick={function () {
              zoomAbout(null, 1);
            }}
          />
          <button
            type="button"
            className="h-7 cursor-pointer rounded-[3px] px-2 font-extrabold hover:bg-inset"
            onClick={function () {
              setAt(shown(WORLD / 2, WORLD / 2, 0));
            }}
          >
            World
          </button>
          <button
            type="button"
            className="h-7 cursor-pointer rounded-[3px] px-2 font-extrabold hover:bg-inset"
            onClick={function () {
              if (camera)
                setAt(
                  shown(
                    camera[0],
                    camera[1],
                    at.zoom === 0 ? GO_ZOOM : at.zoom,
                  ),
                );
            }}
          >
            Camera
          </button>
        </div>
        <form onSubmit={go} className="flex items-center gap-1.5 px-3 pt-1.5">
          <input
            value={asked}
            onChange={function (e) {
              setAsked(e.target.value);
              setWrong(false);
            }}
            placeholder="x, y"
            aria-label="Go to tile x, y"
            className={cx(
              //16 pixels on a phone, or it zooms the page in to it
              "h-8 min-w-0 flex-1 rounded-[3px] bg-inset px-2 font-mono text-base outline-none sm:text-[12px]",
              wrong && "ring-2 ring-red",
            )}
          />
          <button
            type="submit"
            className="h-8 cursor-pointer rounded-[3px] bg-navy px-3 font-extrabold text-paper"
          >
            Go to
          </button>
        </form>
        <div className="px-3 pt-1.5 pb-2.5 text-[11px] text-muted">
          {wide
            ? "Drag to look about, wheel to zoom. Click to put the camera there."
            : "Drag to look about. Tap to put the camera there."}
        </div>
      </>
    );

  //on a phone, over the whole screen as the game's screens are (kit
  //Screen): the world dimmed behind it
  if (!wide)
    return (
      <div className="pointer-events-auto fixed inset-0 z-40 flex flex-col bg-navy/45 backdrop-blur-sm">
        <Container className="flex min-h-0 flex-1 flex-col pt-[max(0.625rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <section className="card flex min-h-0 flex-1 flex-col overflow-hidden text-xs">
            <header className="flex flex-wrap items-center gap-3 border-b-[1.5px] border-inset px-4 py-3">
              <h2 className="text-xl font-black">World map</h2>
              <div className="text-sm text-muted">{across}</div>
              <button
                type="button"
                aria-label="Close"
                title="Close"
                onClick={close}
                className="-mr-1.5 ml-auto grid size-10 cursor-pointer place-items-center rounded-[3px] hover:bg-inset"
              >
                <Icon name="close" size={22} />
              </button>
            </header>
            <div
              ref={room}
              className="grid min-h-0 flex-1 place-items-center overflow-hidden pt-2"
            >
              {map}
            </div>
            {below}
          </section>
        </Container>
      </div>
    );

  return (
    <div
      className={cx(
        "card pointer-events-auto fixed top-32 z-40 max-h-[calc(100svh-14rem)] overflow-y-auto overscroll-contain text-xs",
        //beside the debug panel, when that is up too
        debug ? "left-[19.75rem]" : "left-4",
      )}
    >
      <div className="flex items-center gap-2 px-3 pt-2.5 pb-1.5">
        <span className="label">World map</span>
        <span className="text-[10px] font-semibold text-muted">{across}</span>
        <button
          type="button"
          aria-label="Close"
          title="Close"
          onClick={close}
          className="-mr-1 ml-auto grid size-7 cursor-pointer place-items-center rounded-[3px] hover:bg-inset"
        >
          <Icon name="close" size={16} />
        </button>
      </div>
      {map}
      {below}
    </div>
  );
}

function MapButton({ icon, label, onClick }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="grid size-7 cursor-pointer place-items-center rounded-[3px] hover:bg-inset"
    >
      <Icon name={icon} size={16} />
    </button>
  );
}
