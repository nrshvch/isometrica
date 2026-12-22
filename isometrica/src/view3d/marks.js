/**
 * Highlights on the 3D view's ground (View#highlight): per token a tint
 * over each tile's top and its border - lines, or with style.width bands
 * lying on the relief - or, with style.outline, the set's border alone (no
 * tint unless style.fill is given); a handle's arrow or square
 * (style.markers), a road's planned surface with its sides
 * (style.surfaces), and what something stands over shown fainter
 * (style.through). Made once a call, nothing a frame.
 * See isometrica/docs/view.md (Marks).
 */
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  GreaterDepth,
  Group,
  LessEqualDepth,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
} from "three";
import Terrain from "../core/terrain";
import { TILE, arrow, band, drape, square, walls } from "../view/relief";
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

// a triangles' layer of a mark: its mesh, and with through (0..1) a
// second one drawing what something stands over, that much fainter
function layer(group, positions, colour, through, order) {
  if (positions.length === 0) return;

  var geometry = new BufferGeometry();

  geometry.setAttribute(
    "position",
    new BufferAttribute(new Float32Array(positions), 3),
  );
  for (var pass = 0; pass < (through > 0 ? 2 : 1); pass++) {
    var mesh = new Mesh(
      geometry,
      new MeshBasicMaterial({
        color: colour.colour,
        transparent: true,
        opacity: colour.alpha * (pass === 0 ? 1 : through),
        depthWrite: false,
        depthFunc: pass === 0 ? LessEqualDepth : GreaterDepth,
        side: DoubleSide,
        fog: false,
      }),
    );

    mesh.renderOrder = order;
    mesh.frustumCulled = false;
    group.add(mesh);
  }
}

// x, h, y triples with h in steps into the world's: h a step STEP high
function scaled(positions) {
  for (var k = 1; k < positions.length; k += 3) positions[k] *= STEP;

  return positions;
}

/**
 * The marks of one call: tiles (core/terrain indexes) shown as style says
 * (docs/view.md, Marks), lying on the ground's relief (view/relief), their
 * heights read from terrain now.
 */
export function mark(terrain, tiles, style) {
  var n = tiles.length,
    set = new Set(tiles),
    fill = parse(style.fill, "rgba(0,160,255,0.35)"),
    border = parse(style.border, "rgba(0,192,255,0.9)"),
    through = style.through || 0,
    lift = LIFT / STEP,
    fills = [],
    bands = [],
    sides = [],
    markers = [],
    lines = [],
    group = new Group(),
    i;

  for (i = 0; i < n; i++) {
    var t = tiles[i],
      x = Terrain.extractX(t),
      y = Terrain.extractY(t),
      g = terrain.tileCorners(t, CORNERS),
      // a road's planned surface there, over the ground, or the ground
      c = (style.surfaces && style.surfaces[i]) || g,
      marker = style.markers ? style.markers[i] : null,
      // its neighbours over each side: -y, +x, +y, -x (relief band)
      next = [
        [x, y - 1],
        [x + 1, y],
        [x, y + 1],
        [x - 1, y],
      ];

    if (!style.outline || style.fill) drape(c, TILE, x, y, lift, fills);
    if (c !== g) walls(g, c, x, y, lift, sides);
    if (marker !== null && marker !== undefined)
      drape(
        c,
        marker === 0 ? square() : arrow(marker[0], marker[1]),
        x,
        y,
        lift * 2,
        markers,
      );

    // an edge drawn per tile, or only where the set ends (outline): a
    // band of the tile style.width wide, or a line a pixel wide
    for (var e = 0; e < 4; e++) {
      if (
        style.outline &&
        set.has(Terrain.convertToIndex(next[e][0], next[e][1]))
      )
        continue;
      if (style.width > 0) drape(c, band(e, style.width), x, y, lift, bands);
      else {
        var i0 = [0, 1, 2, 0][e],
          i1 = [1, 3, 3, 2][e];

        lines.push(
          x + (i0 & 1),
          c[i0] * STEP + LIFT,
          y + (i0 >> 1),
          x + (i1 & 1),
          c[i1] * STEP + LIFT,
          y + (i1 >> 1),
        );
      }
    }
  }

  layer(group, scaled(fills), fill, through, 1);
  layer(
    group,
    scaled(sides),
    parse(style.wall, style.fill || "rgba(170,170,165,0.8)"),
    through,
    1,
  );
  layer(group, scaled(bands), border, through, 2);
  // a handle's arrow or square: seen whatever stands over it
  layer(group, scaled(markers), parse(style.marker, "rgb(255,255,255)"), 1, 3);
  if (lines.length > 0) {
    var edgeGeometry = new BufferGeometry();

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

    edge.renderOrder = 1;
    group.add(edge);
  }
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
