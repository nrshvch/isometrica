/**
 * test:3d's check that a firm's emblem reads forwards (go3d 10e): a
 * truck in a firm's colours on the models page seen square on each side,
 * the emblem's rectangle of the picture against the generator's emblem
 * laid left to right (shared/gen/brands panel) and against its flip - the
 * picture must be nearer the one that reads forwards, on both sides (2D:
 * shared/gen/vehicles livery, "it faces the way it goes on both").
 */
import fs from "node:fs";
import { PNG } from "pngjs";
import { panel } from "../../src/shared/gen/brands.js";
import { TYPES } from "../../src/shared/gen/vehicles.js";

// the truck's emblem as its generator lays it (vehicles.js livery call):
// from l0 along, z0 up, CELLS[0] by CELLS[1] cells of a unit; a tile's units
var L0 = 7,
  Z0 = 3,
  CELLS = [13, 6],
  UNITS = 32,
  FIRM = "orchard";

/**
 * @param browser a Playwright browser; base the lab's address; out, given,
 *   where the two pictures are written (<out>-left.png, -right.png)
 * @returns {Promise<{ok: boolean, detail: string}>}
 */
export async function emblem(browser, base, out) {
  var page = await browser.newPage({
      viewport: { width: 640, height: 400 },
      deviceScaleFactor: 1,
    }),
    T = TYPES.truck,
    ink = panel(FIRM, CELLS[0], CELLS[1]),
    sides = [],
    ok = true;

  await page.goto(base + "/models.html?still=1&w=640&h=400&dpr=1");
  await page.waitForFunction("window.__ready === true", null, {
    timeout: 60000,
  });

  // yaw 0: the eye off towards +y, the truck's left side (it heads +x);
  // 180: its right
  for (var yaw of [0, 180]) {
    await page.evaluate(function (y) {
      window.__show({
        model: "car/truck",
        colour: "orchard",
        level: 0,
        yaw: y,
        tilt: 4,
        d: 1.5,
        // the sun on the side looked at
        shade: y === 180,
      });
    }, yaw);

    // the emblem's corners on the screen: the model's frame to the scene's
    // (carmodels finish), the scene's to three's (space.js: y mirrored)
    var box = await page.evaluate(
        function (a) {
          var camera = window.__stage.camera,
            V = camera.position.constructor,
            xs = [],
            ys = [];

          camera.updateMatrixWorld();
          [a.l0, a.l0 + a.w].forEach(function (l) {
            [a.z0, a.z0 + a.h].forEach(function (z) {
              var p = new V(
                (a.L / 2 - l) / a.units,
                z / a.units,
                -(a.side * a.W) / 2 / a.units,
              ).project(camera);

              xs.push(((p.x + 1) / 2) * 640);
              ys.push(((1 - p.y) / 2) * 400);
            });
          });
          return [
            Math.min.apply(null, xs),
            Math.min.apply(null, ys),
            Math.max.apply(null, xs),
            Math.max.apply(null, ys),
          ];
        },
        {
          l0: L0,
          z0: Z0,
          w: CELLS[0],
          h: CELLS[1],
          L: T.length,
          W: T.width,
          units: UNITS,
          side: yaw === 0 ? 1 : -1,
        },
      ),
      shot = await page.screenshot(),
      png = PNG.sync.read(shot),
      forwards = 0,
      flipped = 0;

    for (var i = 0; i < CELLS[0]; i++)
      for (var j = 0; j < CELLS[1]; j++) {
        // cell i from the picture's left, j from its bottom
        var x = Math.round(box[0] + ((i + 0.5) / CELLS[0]) * (box[2] - box[0])),
          y = Math.round(box[3] - ((j + 0.5) / CELLS[1]) * (box[3] - box[1])),
          o = (y * png.width + x) * 4,
          a = ink(i, j),
          b = ink(CELLS[0] - 1 - i, j);

        for (var k = 0; k < 3; k++) {
          forwards += Math.abs(png.data[o + k] - a[k]);
          flipped += Math.abs(png.data[o + k] - b[k]);
        }
      }
    if (out)
      fs.writeFileSync(out + (yaw === 0 ? "-left" : "-right") + ".png", shot);
    sides.push(
      (yaw === 0 ? "left" : "right") +
        ": off the emblem " +
        forwards +
        ", off its flip " +
        flipped,
    );
    if (!(forwards < flipped * 0.7)) ok = false;
  }
  await page.close();

  return { ok: ok, detail: sides.join("; ") };
}
