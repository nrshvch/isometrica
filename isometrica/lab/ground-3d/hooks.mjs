/**
 * "Surface Nets, 3D" - the prototype (README.md here): the game's own mesher
 * and field with what is dug and heaped written into the field. It stands as
 * replacements of text in the game's files as they are served - terragen/solid,
 * view3d/solidmesh, view3d/ground - so nothing of the game is changed; made
 * against commit d7614e0, and it throws where a text is not found.
 *
 * edits: [dig 1 | heap 0, "box", [x0, x1, y0, y1, from, to]] - tiles, tiles,
 * steps; [1, "ball", [x, y, z, r]] - tiles, all.
 */
function rep(s, a, b) {
  if (s.split(a).length !== 2) throw new Error("hook: " + a.slice(0, 60));
  return s.replace(a, () => b);
}
export function solidOf(code, edits) {
  code = rep(
    code,
    "z0 = Math.floor(lo) - 3;",
    "z0 = Math.floor(lo) - 3;\n  EDITS.forEach(function (e) { var g = e[2]; if (e[1] === 'ball') { if (e[0]) z0 = Math.min(z0, Math.floor(g[2] - g[3]) - 3); } else { z0 = Math.min(z0, Math.floor(g[4] * STEP) - 3); if (!e[0]) hi = Math.max(hi, g[5] * STEP); } });",
  );
  code = rep(
    code,
    "var LAYERS = 4;",
    `var LAYERS = 4;
var EDITS = ${JSON.stringify(edits)};
// a ball's floor and ceiling on tile x, y: its middle to a whole step, and at each
// corner by itself the ball's own height there, a whole step - out to where it
// is as steep as 45 degrees; past that the corner is a storey's (solidmesh toBall)
// the storey nearest to z where the ball's round is within reach of a line e off its middle
function storey(g, e, z) {
  var best = null, cost = Infinity;
  for (var Y = Math.floor(z) - 2; Y <= Math.ceil(z) + 2; Y++) {
    var u = Y - g[2];
    if (Math.abs(u) >= g[3] || (z - g[2]) * u < 0) continue;
    var far = Math.abs(Math.sqrt(g[3] * g[3] - u * u) - e), c = Math.abs(Y - z) + (far > 0.75 ? 10 * far : 0);
    if (c < cost) { cost = c; best = Y; }
  }
  return best === null ? Math.round(z) : best;
}
function band(g, x, y) {
  var d = Math.hypot(x + 0.5 - g[0], y + 0.5 - g[1]);
  if (d >= g[3]) return null;
  var h = Math.sqrt(g[3] * g[3] - d * d), lo = [], hi = [], rs = function (v) { return Math.round(v / STEP) * STEP; };
  if (rs(g[2] - h) >= rs(g[2] + h)) return null;
  for (var q = 0; q < 4; q++) {
    var e = Math.hypot(x + (q & 1) - g[0], y + (q >> 1) - g[1]);
    if (e <= g[3] * Math.SQRT1_2 + 1e-6) { var u = Math.sqrt(g[3] * g[3] - e * e); lo.push(rs(g[2] - u)); hi.push(rs(g[2] + u)); }
    else { lo.push(storey(g, e, g[2] - h)); hi.push(storey(g, e, g[2] + h)); }
  }
  return { lo: lo.concat(rs(g[2] - h)), hi: hi.concat(rs(g[2] + h)) };
}`,
  );
  code = rep(
    code,
    "  var skins = new Array(nx * nz);",
    `
  var known = new Map();
  for (k = 0; k < nz; k++) for (i = 0; i < nx; i++) {
    var tx = box.x + i - 1, ty = box.y + k - 1, cc = k * nx + i;
    EDITS.forEach(function (e) {
      var g = e[2], lo5, hi5;
      if (e[1] === "ball") { var b = band(g, tx, ty); if (b === null) return; lo5 = b.lo; hi5 = b.hi; }
      else {
        if (tx < g[0] || tx >= g[1] || ty < g[2] || ty >= g[3]) return;
        lo5 = [0, 0, 0, 0, 0].map(function () { return g[4] * STEP; }); hi5 = [0, 0, 0, 0, 0].map(function () { return g[5] * STEP; });
      }
      if (!known.has(cc)) known.set(cc, []);
      known.get(cc).push({ up: e[0] === 1, own: lo5 }, { up: e[0] !== 1, own: hi5 });
      // a layer of rock has its lower bound in it, not its upper one
      for (var j = 0; j < ny; j++) {
        var z = z0 + j / LAYERS, o = cc * ny + j, d = Math.max(lo5[4] - z, z - hi5[4]);
        if (e[0]) f[o] = Math.min(f[o], z === hi5[4] ? 1e-4 : d);
        else f[o] = Math.max(f[o], z === lo5[4] ? 1e-4 : -d);
      }
    });
  }
  var skins = new Array(nx * nz);`,
  );
  code = rep(
    code,
    "      out.push({\n        j: j,\n        z: z0 + (j + a / (a - b)) / LAYERS,\n        own: own,\n        bed: beds.has(c),\n      });\n    }",
    `
      var z1 = z0 + j / LAYERS, up = a > 0, inn = function (v) { return v > z1 + 1e-9 && v <= z1 + 1 / LAYERS + 1e-9; },
        nat = up && inn(tops[c]), kn = nat ? null : (known.get(c) || []).find(function (n) { return n.up === up && inn(n.own[4]); }),
        at = nat ? tops[c] : kn ? kn.own[4] : z0 + (j + a / (a - b)) / LAYERS, r5 = Math.round(at / STEP) * STEP,
        mine = nat ? own : kn ? kn.own.slice() : [r5, r5, r5, r5, at];
      if (!nat && up && at < tops[c]) for (var q5 = 0; q5 < 4; q5++) mine[q5] = Math.min(mine[q5], own[q5]);
      if (!nat && !kn) globalThis.__lost = (globalThis.__lost || 0) + 1;
      out.push({ j: j, z: at, own: mine, edited: !nat, bed: beds.has(c) });
    }
    // a roof is nowhere under nothing: its ceiling no higher than its top
    for (j = 0; j + 1 < out.length; j++) if (f[c * ny + out[j].j] <= 0) for (q = 0; q < 4; q++) out[j].own[q] = Math.min(out[j].own[q], out[j + 1].own[q]);`,
  );
  return code;
}
export function meshOf(code, edits, noise) {
  code = rep(
    code,
    "var PAD = 3,",
    `var BALLS = ${JSON.stringify(edits.filter((e) => e[1] === "ball").map((e) => e[2]))};
// a dug wall's point sideways to its ball, quarters of a tile
function toBall(x, y, z, P) {
  var best = null;
  BALLS.forEach(function (g) {
    var d = Math.hypot(x - g[0], z - g[1]), up = y - g[2];
    if (d <= g[3] * Math.SQRT1_2 + 1e-6 || Math.abs(up) >= g[3]) return;
    // one of the four tiles round the line is dug by it within half a storey
    var by = false;
    for (var q = 0; q < 4; q++) {
      var m = Math.hypot(x - 0.5 + (q & 1) - g[0], z - 0.5 + (q >> 1) - g[1]);
      if (m < g[3] && Math.abs(up) < Math.sqrt(g[3] * g[3] - m * m) + 0.5) by = true;
    }
    if (!by) return;
    var far = Math.sqrt(g[3] * g[3] - up * up) - d;
    if (best === null || far > best[1]) best = [g, far, d];
  });
  if (best === null) return false;
  var most = Math.max(-0.75, Math.min(0.75, best[1])) / best[2] / STEP;
  var ux = x - best[0][0], uz = z - best[0][1], ax = Math.abs(ux), az = Math.abs(uz), R2 = best[2] + best[1];
  // along the axis it lies further out on: lines side by side come to one point,
  // and the step between them closes
  if (Math.min(ax, az) < R2) {
    var to = Math.sqrt(R2 * R2 - (ax > az ? uz * uz : ux * ux)), by1 = Math.max(-4, Math.min(4, Math.round((to - Math.max(ax, az)) / STEP))) * STEP;
    if (ax > az) P[0] += Math.sign(ux) * by1; else P[2] += Math.sign(uz) * by1;
    return true;
  }
  P[0] += Math.round((x - best[0][0]) * most) * STEP;
  P[2] += Math.round((z - best[0][1]) * most) * STEP;
  return true;
}
var nearNow = false;
var PAD = 3,`,
  );
  code = rep(code, "!walled(terrain, x0, y0, w, h)", "false");
  code = rep(code, "    walls = [],", "    walls = [],\n    dugs = [],");
  code = rep(
    code,
    "    walls.push(mid);",
    "    walls.push(mid);\n    var near = seen.some((l) => l.some((e) => e.edited && Math.abs(e.z - y) < 1.6)),\n      cutHere = near && (mid || seen.some((l, q) => l.some((e) => e.edited && Math.abs(e.own[3 - q] - y) < 0.01)));\n    nearNow = near;\n    dugs.push(cutHere);",
  );
  code = rep(
    code,
    "    // (the sea comes up to the tiles' line)",
    `    if (nearNow && toBall(x, y, z, P)) return;
    ${noise ? "" : "return;"}
    // (the sea comes up to the tiles' line)`,
  );
  code = rep(
    code,
    "    breaks.push(!bed && !flat);",
    "    breaks.push(cutHere || (!bed && !flat));",
  );
  code = rep(
    code,
    `          walls[g.indices[t + 1]] ||
          walls[g.indices[t + 2]],`,
    `          walls[g.indices[t + 1]] ||
          walls[g.indices[t + 2]],
        dugs[g.indices[t]] && dugs[g.indices[t + 1]] && dugs[g.indices[t + 2]],`,
  );
  code = rep(
    code,
    "Writer.prototype.facet = function (a, b, c, wall) {",
    "Writer.prototype.facet = function (a, b, c, wall, cut) {",
  );
  code = rep(
    code,
    "  if (wall) y = Math.min(y, 0.4 * Math.hypot(x, z));",
    "  if (wall && !cut) y = Math.min(y, 0.4 * Math.hypot(x, z));",
  );
  // a dug face says it is bare rock, and is lit as it lies
  code = rep(
    code,
    "        q[v],\n        q[v + 1],\n        q[v + 2],",
    "        cut ? 0 : q[v],\n        cut ? 255 : q[v + 1],\n        cut ? 255 : q[v + 2],",
  );
  code = rep(code, "  skirt();\n  g = out.finish();", "  g = out.finish();");
  return code;
}
export function groundOf(code) {
  return rep(
    code,
    '"\\tvec3 gFace = vec3(0.0);\\n" +',
    '"\\tif (vGround.y > 0.95 && vGround.z > 0.95) gRock = 1.0;\\n\\tvec3 gFace = vec3(0.0);\\n" +',
  );
}
