/**
 * Highlights on the 3D view's ground (View#highlight): per token a tint
 * over each tile's top and its border lines - or, with style.outline, the
 * set's border alone (a line, no tint unless style.fill is given). Made once a call, nothing a frame.
 * See isometrica/docs/view.md (Marks).
 */
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  Group,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
} from "three";
import Terrain from "../core/terrain";
import { STEP } from "./ground";

// how far over the ground a mark lies, tiles: clear of it, not floating
var LIFT = 0.03;

var CORNERS = [0, 0, 0, 0];

// a CSS colour into a three Color and an alpha
function parse(css, fallback) {
  var m = /^rgba?\(([^)]+)\)$/.exec((css || fallback).trim()),
    colour = new Color(),
    alpha = 1;

  if (m) {
    var p = m[1].split(",").map(Number);

    colour.setRGB(p[0] / 255, p[1] / 255, p[2] / 255);
    if (p.length > 3) alpha = p[3];
  } else colour.setStyle(css || fallback);

  return { colour: colour, alpha: alpha };
}

/**
 * The marks of one call: tiles (core/terrain indexes) shown as style says,
 * their heights read from terrain now.
 */
export function mark(terrain, tiles, style) {
  var n = tiles.length,
    set = new Set(tiles),
    fill = parse(style.fill, "rgba(0,160,255,0.35)"),
    border = parse(style.border, "rgba(0,192,255,0.9)"),
    positions = new Float32Array(n * 12),
    index = new Uint32Array(n * 6),
    lines = [],
    group = new Group(),
    i;

  for (i = 0; i < n; i++) {
    var t = tiles[i],
      x = Terrain.extractX(t),
      y = Terrain.extractY(t),
      c = terrain.tileCorners(t, CORNERS),
      p = i * 12,
      // the corners at (x, y), (x+1, y), (x, y+1), (x+1, y+1)
      h0 = c[0] * STEP + LIFT,
      h1 = c[1] * STEP + LIFT,
      h2 = c[2] * STEP + LIFT,
      h3 = c[3] * STEP + LIFT;

    positions.set([x, h0, y, x + 1, h1, y, x, h2, y + 1, x + 1, h3, y + 1], p);
    index.set(
      [0, 2, 1, 1, 2, 3].map((k) => k + i * 4),
      i * 6,
    );

    // an edge drawn per tile, or only where the set ends (outline)
    var edges = [
      [x, h0, y, x + 1, h1, y, x, y - 1],
      [x + 1, h1, y, x + 1, h3, y + 1, x + 1, y],
      [x, h2, y + 1, x + 1, h3, y + 1, x, y + 1],
      [x, h0, y, x, h2, y + 1, x - 1, y],
    ];

    for (var e = 0; e < 4; e++) {
      var d = edges[e];

      if (!style.outline || !set.has(Terrain.convertToIndex(d[6], d[7])))
        lines.push(d[0], d[1], d[2], d[3], d[4], d[5]);
    }
  }

  var tint = new BufferGeometry();

  tint.setAttribute("position", new BufferAttribute(positions, 3));
  tint.setIndex(new BufferAttribute(index, 1));

  var surface = new Mesh(
      tint,
      new MeshBasicMaterial({
        color: fill.colour,
        transparent: true,
        opacity: fill.alpha,
        depthWrite: false,
        side: DoubleSide,
        fog: false,
      }),
    ),
    edgeGeometry = new BufferGeometry();

  edgeGeometry.setAttribute(
    "position",
    new BufferAttribute(new Float32Array(lines), 3),
  );

  var edge = new LineSegments(
    edgeGeometry,
    new LineBasicMaterial({
      color: border.colour,
      transparent: border.alpha < 1,
      opacity: border.alpha,
      depthWrite: false,
      fog: false,
    }),
  );

  surface.renderOrder = edge.renderOrder = 1;
  // an outline with no fill asked for (the city's border) is a line alone
  if (style.outline && !style.fill) {
    group.add(edge);
    tint.dispose();
    surface.material.dispose();
  } else group.add(surface, edge);
  group.matrixAutoUpdate = false;

  return { group: group, tiles: set };
}

/** Its GL buffers and materials let go. */
export function dispose(m) {
  m.group.children.forEach(function (o) {
    o.geometry.dispose();
    o.material.dispose();
  });
}
