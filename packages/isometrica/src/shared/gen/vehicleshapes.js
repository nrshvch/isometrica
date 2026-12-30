/**
 * The street vehicles' bodies as cross-sections, nose to tail: what a 3D
 * model of a type is lofted from (shared/loft; view3d/carmodels) in place
 * of its boxes - one closed body, sides leaning in to a narrower roof,
 * the glass sloped. The numbers are vehicles.js's own for the type (its
 * length and width, where its bonnet, cabin and boot begin and how high
 * they stand), in its units and frame: l from the front back, z up.
 * See packages/isometrica/.claude/skills/generators/models.md.
 */

/**
 * One section across a body at l: four points up each side, mirrored - the
 * floor's edge (zF, half-width hF), the widest line (zM, hM), the belt
 * under the glass (zB, hB) and the roof's edge (zT, hT). minor: a section
 * that only rounds a corner, left out of the furthest level.
 */
function sec(l, zF, zM, zB, zT, hF, hM, hB, hT, minor) {
  return {
    l: l,
    zF: zF,
    zM: zM,
    zB: zB,
    zT: zT,
    hF: hF,
    hM: hM,
    hB: hB,
    hT: hT,
    minor: !!minor,
  };
}

/**
 * A car of three boxes made one: L long, W wide, its floor at z0, its
 * bonnet and boot at deck, its roof at top; the glass begins at cowl, the
 * roof runs roof[0]..roof[1], the rear glass ends at tail; pillars between
 * the side panes at those l.
 */
function car(L, W, z0, deck, top, cowl, roof, tail, pillars) {
  var h = W / 2,
    zM = z0 + (deck - z0) * 0.42,
    full = [h - 0.35, h, h - 0.05, h - 0.45],
    end = [h - 0.6, h - 0.25, h - 0.3, h - 0.6];

  function s(l, zF, zB, zT, w, hT, minor) {
    return sec(l, zF, zM, zB, zT, w[0], w[1], w[2], hT || w[3], minor);
  }
  // the cabin's side is one plane from the belt to the roof's edge, the
  // screens' feet on it: a pane across two sections has no crease
  function side(z) {
    return full[2] - ((full[2] - (h - 0.8)) * (z - deck)) / (top - deck);
  }
  return {
    sections: [
      s(0, z0 + 0.3, deck - 0.6, deck - 0.5, end),
      s(0.9, z0, deck - 0.25, deck - 0.1, full, 0, true),
      s(cowl, z0, deck, deck + 0.1, full, side(deck + 0.1)),
      s(roof[0], z0, deck, top, full, h - 0.8),
      s(roof[1], z0, deck, top, full, h - 0.8),
      s(tail, z0, deck, deck + 0.15, full, side(deck + 0.15)),
      s(
        Math.max(tail + 0.1, L - 0.8),
        z0,
        deck - 0.15,
        deck + 0.05,
        full,
        0,
        true,
      ),
      s(L, z0 + 0.3, deck - 0.5, deck - 0.4, end),
    ],
    // the glass: across the body between two sections, and down its sides
    // from the first to the last of these but for the pillars
    screens: [
      [2, 3],
      [4, 5],
    ],
    glazed: [2, 5],
    pillars: pillars,
    doors: [cowl + 0.5, tail - 0.9],
    grille: true,
  };
}

/**
 * A cab over its engine, or a bus: a tall box from l0 to l1, its front
 * raked back `rake` from z = screen up (0: upright), its roof's edges
 * drawn in by `cove`; step: [l, top] where its roof drops (a fire engine's
 * body behind its cab).
 */
function tall(l0, l1, W, z0, top, screen, rake, cove, step, both) {
  var h = W / 2,
    zM = z0 + 1.5,
    zB = top - cove * 1.6,
    sections = [];

  function s(l, zF, zb, zT, hF, hB, hT, minor) {
    return sec(l, zF, zM, zb, zT, hF, h, hB, hT, minor);
  }
  if (rake > 0) {
    sections.push(
      s(l0, z0 + 0.3, screen - 0.2, screen, h - 0.4, h - 0.05, h - 0.2),
      s(l0 + rake, z0, Math.min(zB, screen), top, h - 0.3, h - 0.05, h - cove),
    );
  } else sections.push(s(l0, z0, zB, top, h - 0.3, h, h - cove));
  if (step) {
    var zb = step[1] - cove * 1.6;

    sections.push(
      s(step[0], z0, Math.min(zB, screen), top, h - 0.3, h - 0.05, h - cove),
      s(
        step[0],
        z0,
        Math.min(zb, screen),
        step[1],
        h - 0.3,
        h - 0.05,
        h - cove,
      ),
    );
    top = step[1];
    zB = zb;
  }
  if (both)
    sections.push(
      s(l1 - rake, z0, Math.min(zB, screen), top, h - 0.3, h - 0.05, h - cove),
      s(l1, z0 + 0.3, screen - 0.2, screen, h - 0.4, h - 0.05, h - 0.2),
    );
  else
    sections.push(
      s(
        l1,
        z0,
        rake > 0 ? Math.min(zB, screen) : zB,
        top,
        h - 0.3,
        rake > 0 ? h - 0.05 : h,
        h - cove,
      ),
    );
  return { sections: sections };
}

var saloon = car(13, 6, 1.2, 3.8, 6.6, 3.3, [5.0, 8.6], 10.3, [[6.5, 6.95]]);

export var SHAPES = {
  // the saloon's box cabin is 3.6..9.6: its glass leans from there
  sedan: { bodies: [saloon] },
  taxi: { bodies: [saloon] },
  police: { bodies: [saloon] },
  // the hatchback's cabin 3.2..10.6: a long roof and a steep tailgate
  hatchback: {
    bodies: [car(11, 6, 1.2, 3.8, 6.8, 2.9, [4.6, 9.3], 10.6, [[6.6, 7.05]])],
  },
  // a cab 3.6..7.8 and a bed open behind it (its walls stay boxes)
  pickup: { bodies: [pickup()] },
  van: { bodies: [van()] },
  // the cab 0..5.6 and the cargo box 6..21, two bodies as they are in life
  truck: {
    bodies: [
      tall(0, 5.6, 7, 1.5, 9.4, 5.2, 0.7, 0.25),
      tall(6, 21, 7, 2.2, 11.6, 0, 0, 0.15),
    ],
  },
  // cab 0..7 up to 10.4, the body behind it to 10
  firetruck: {
    bodies: [tall(0, 24, 7.5, 1.6, 10.4, 5.6, 0.5, 0.25, [7, 10])],
  },
  // the cab 0..5; its tipping body and the gravel in it stay boxes
  // under the tipper the frame it rests on, as wide as the tipper: where
  // its tail lamps are
  lorry: {
    bodies: [
      tall(0, 5, 7, 1.6, 9.4, 5.2, 0.7, 0.25),
      {
        sections: [
          sec(5.6, 1.7, 2.4, 3.3, 3.4, 3.2, 3.5, 3.5, 3.4),
          sec(17, 1.7, 2.4, 3.3, 3.4, 3.2, 3.5, 3.5, 3.4),
        ],
        base: "chassis",
      },
    ],
  },
  // one long box, its roof coved (the generator's lighter roof, 0.6 in)
  bus: {
    bodies: [tall(0, 25, 7.5, 1.5, 12, 11.2, 0.5, 0.6, null, true)],
  },
};

function pickup() {
  var p = car(14, 6, 1.4, 4.0, 7.2, 3.3, [4.7, 7.5], 8.1, []),
    s = p.sections;

  // behind the cab the bed: square to its edges, its walls stand on it
  s[5] = sec(8.1, 1.4, s[5].zM, 4.0, 4.0, 2.65, 3, 3, 3);
  s[6] = sec(13.2, 1.4, s[5].zM, 4.0, 4.0, 2.65, 3, 3, 3, true);
  s[7] = sec(14, 1.7, s[5].zM, 4.0, 4.0, 2.5, 3, 3, 3);
  p.glazed = [2, 5];
  p.doors = [3.8, 7.6];
  return p;
}

function van() {
  var h = 3.25,
    zM = 2.6;

  return {
    sections: [
      sec(0, 1.6, zM, 3.5, 3.6, 2.65, 3.0, 2.95, 2.7),
      sec(0.8, 1.3, zM, 4.0, 4.1, 2.9, h, h - 0.05, 2.9, true),
      sec(2.1, 1.3, zM, 4.2, 4.4, 2.9, h, h - 0.05, 2.9),
      sec(3.5, 1.3, zM, 4.2, 8.6, 2.9, h, h - 0.05, 2.9),
      sec(12.6, 1.3, zM, 4.2, 8.6, 2.9, h, h - 0.05, 2.9, true),
      sec(13, 1.3, zM, 4.2, 8.3, 2.9, h, h - 0.05, 2.85),
    ],
    // the generator's windscreen stands 5.2..7.8
    screens: [[2, 3, 5.2, 7.8]],
    grille: true,
  };
}
