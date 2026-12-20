/**
 * The view contract's test page (npm run test:contract): the bench's world
 * (lab/bench/world.js) on its patch of flat ground, a slope and a cliff,
 * a view behind the contract over it - ?view=2d (client/view2d) or 3d
 * (view3d, the bench's 2D client drawing out of sight under it) - and
 * window.__c for tools/go3d/contract.mjs to drive.
 * See isometrica/docs/view.md (Tests).
 */
import { open, kinds, GROUND } from "../bench/world.js";
import View2D from "../../src/client/view2d.js";
import View3D from "../../src/view3d/view3d.js";
import Feed from "../../src/view/feed.js";
import { pick } from "../../src/view/pick.js";
import { conforms, camera, SHOWS, CHANGE } from "../../src/view/contract.js";
import CityBuildings from "../../src/core/city/citybuildings.js";

var params = new URLSearchParams(location.search),
  kind = params.get("view") || "2d",
  // the patch: 24 tiles a side from 12 west and north of the bench's middle;
  // flat for 8 tiles along x, a slope of a step a tile for 8, then a cliff
  // 8 steps up and flat on top
  PATCH = { dx: -12, dy: -12, w: 24, h: 24 };

function height(i) {
  return i <= 8 ? GROUND : i <= 16 ? GROUND + i - 8 : GROUND + 16;
}

function frames(n) {
  return new Promise(function (resolve) {
    function next() {
      if (n-- <= 0) resolve();
      else requestAnimationFrame(next);
    }
    next();
  });
}

var CORNERS = [0, 0, 0, 0];

// the middle of a tile's top, as the ground is drawn (shared/mesh, tileray)
function centre(core, tile, out) {
  var c = core.terrain.tileCorners(tile, CORNERS),
    a = c[0],
    b = c[1],
    cc = c[2],
    d = c[3];

  out[0] = (tile & 0xffff) + 0.5;
  out[1] = (tile >>> 16) + 0.5;
  out[2] =
    a + d === b + cc
      ? (a + b + cc + d) / 4
      : Math.abs(a - d) <= Math.abs(b - cc)
        ? (a + d) / 2
        : (b + cc) / 2;

  return out;
}

// where the bench's 2D client draws on 3D: small and out of sight
function aside() {
  var el = document.createElement("div");

  el.style.cssText =
    "position:fixed;left:-200px;top:0;width:64px;height:64px;overflow:hidden";
  document.body.appendChild(el);

  return el;
}

var el = document.getElementById("world");

open(kind === "3d" ? aside() : el).then(function (world) {
  world.ground(PATCH.dx, PATCH.dy, PATCH.w, PATCH.h, {
    heights: function (i) {
      return height(i);
    },
  });

  var view = kind === "2d" ? new View2D(world.client) : new View3D(world.core);

  if (kind === "3d") view.attach(el);

  var feed = new Feed(world.core);

  window.__c = {
    kind: kind,
    view: view,
    feed: feed,
    world: world,
    SHOWS: SHOWS,
    CHANGE: CHANGE,
    camera: camera,
    conforms: function () {
      return conforms(view);
    },
    // the patch's tiles, by part: x from the patch's west edge
    tiles: function () {
      var out = { flat: [], slope: [], cliff: [], edge: [] };

      for (var i = 0; i < PATCH.w; i++)
        for (var j = 0; j < PATCH.h; j++) {
          var t = world.tile(PATCH.dx + i, PATCH.dy + j),
            part =
              i < 8 ? "flat" : i < 16 ? "slope" : i > 16 ? "cliff" : "edge";

          out[part].push(t);
        }

      return out;
    },
    // whether a tile is at the patch's rim, where the bench stops drawing
    // the ground (bench/world only) and the 2D view's sprites end
    rim: function (tile) {
      var i = (tile & 0xffff) - (world.tile(PATCH.dx, PATCH.dy) & 0xffff),
        j = (tile >>> 16) - (world.tile(PATCH.dx, PATCH.dy) >>> 16);

      return i === 0 || j === 0 || i === PATCH.w - 1 || j === PATCH.h - 1;
    },
    centre: function (tile) {
      return Array.from(centre(world.core, tile, new Float64Array(3)));
    },
    // the kept pick, and the hit's t and the t of a point along the same ray
    pick: function (sx, sy) {
      var hit = new Float64Array(4),
        tile = pick(view, world.core.terrain, sx, sy, hit);

      return { tile: tile, t: hit[2], face: hit[3] };
    },
    ray: function (sx, sy) {
      return Array.from(view.ray(sx, sy, new Float64Array(6)));
    },
    // the 2D view's own pick, by its sprites' pixels (client/terrain tileAt)
    legacy: function (sx, sy) {
      if (kind !== "2d") return null;
      var k = world.client.camera.camera.viewport.pixelSize;

      return world.client.terrain.tileAt(
        world.client.camera.cameraScript,
        sx / k,
        sy / k,
      );
    },
    size: function () {
      var el = document.getElementById("world");

      return [el.clientWidth, el.clientHeight];
    },
    // the catalogue's first and smallest, built through the world's own
    // commands (core/commands)
    build: function (dx, dy) {
      var tile = world.tile(dx, dy),
        code = CityBuildings.variantOf(+kinds()[0].value);

      world.client.host.command({
        type: "build",
        code: code,
        tile: tile,
        rotation: 0,
      });

      return {
        tile: tile,
        there: world.core.buildingService.get(tile) !== null,
      };
    },
    frames: frames,
  };
  window.__ready = true;
});
