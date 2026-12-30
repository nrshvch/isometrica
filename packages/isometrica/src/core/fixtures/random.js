/**
 * Ground pulled by the core's own rules, dug and heaped by the store's, at
 * random: scenes as the ground's own (its fixtures/random.js), with tiles pulled
 * among what is done.
 */
import Random from "shared/random";
import { DIG, HEAP } from "../../ground/index.js";
import * as ground from "../../ground/fixtures/random.js";
import { weather } from "../scree";
import Terrain from "../terrain";

var { LANDS, X, Y } = ground;

/** Anything over anything: tiles pulled, boxes and balls dug and heaped. */
export function anyScene(seed) {
  var r = Random(seed),
    ops = [];

  for (var n = r.int(2, 6); n > 0; n--) {
    var x = r.int(36, 53),
      y = r.int(14, 29),
      h = r.int(36, 65);

    if (r.chance(0.5))
      ops.push([
        "shape",
        x,
        y,
        r.int(1, 3),
        {
          by: (r.chance(0.5) ? 1 : -1) * r.int(1, 20),
          corner: r.int(-1, 3),
          sharp: r.chance(0.7),
        },
      ]);
    else if (r.chance(0.3))
      ops.push([
        r.chance(0.5) ? DIG : HEAP,
        "ball",
        [x, y, h + 10, r.int(1, 6)],
      ]);
    else
      ops.push([
        r.chance(0.7) ? DIG : HEAP,
        "box",
        [x, x + r.int(1, 8), y, y + r.int(1, 8), h, h + r.int(1, 12)],
      ]);
  }

  return { land: seed % LANDS.length, ops: ops };
}

/** Its two chunks. */
export function meshOf(scene) {
  var high = LANDS[scene.land],
    m;

  Terrain.useGround({ seed: 1, pointHeight: high, roughHeight: high });
  m = ground.meshOf(scene, shape);
  Terrain.useGround(null);

  return m;
}

function shape(g, op) {
  var core = new Terrain({}),
    was = g.save(),
    tiles = Array.from({ length: op[3] * op[3] }, (_, n) =>
      Terrain.convertToIndex(
        X + op[1] + (n % op[3]),
        Y + op[2] + Math.floor(n / op[3]),
      ),
    );

  core.load({ points: was.points, own: was.own, lean: was.lean });

  var plan = core.planMoves(tiles, [op[4]]);

  if (plan !== null)
    g.apply(
      weather(core, plan, function () {
        return false;
      }),
    );
}
