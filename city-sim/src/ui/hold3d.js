/**
 * The game on the 3D view (?view=3d): the smallest start that runs the
 * world and draws it without the 2D client - the world's host and a clock
 * moving it on a frame at a time, the view (isometrica view3d) - and what
 * the screens do with it that the view contract leaves to each view (as
 * hold2d.js for 2D). Left out for later phases: sound, cars, the 2D
 * client's tools (building, roads, ground shaping), the city's labels.
 * See city-sim/.claude/skills/ui/SKILL.md (The 3D view).
 */
import Host from "isometrica/client/host";
import View3D from "isometrica/view3d/view3d";
import { pick } from "isometrica/view/pick";
import { camera as cameraRecord } from "isometrica/view/contract";

export var kind = "3d";

var CAM = cameraRecord(),
  // a zoom step: the scale times this
  ZOOM_STEP = 1.5,
  // the tilt the view from above goes back to
  SIDE_TILT = 45;

/**
 * The world as the screens read it (in the place of the 2D client): the
 * core, where it runs, the player's city, the view once up.
 *
 * @param host {Object} where the world runs (isometrica client/host), or
 *        null for in the page
 */
export function world(core, host) {
  //for the console and the tools (as the 2D client is window.vkaria)
  return (window.world3d = {
    kind: kind,
    core: core,
    host: host || new Host.InThread(core),
    view: null,
    // the tile last clicked on the ground (view/pick), -1 none yet
    picked: -1,
    player: {
      city: function () {
        return core.cities.getCity(0);
      },
    },
  });
}

/**
 * The world moving on by the real time between frames (as isometrica
 * client/vkaria CoreClock), held while the page is out of sight.
 */
export function start(client) {
  var host = client.host,
    last = -1;

  host.open();

  function frame(now) {
    requestAnimationFrame(frame);
    host.frame(last < 0 ? 0 : now - last);
    last = now;
  }

  requestAnimationFrame(frame);
  document.addEventListener("visibilitychange", function () {
    if (document.hidden) host.pause();
    else {
      last = -1;
      host.resume();
    }
  });
}

/** The view put up in el, over the player's city, clicks picking tiles. */
export function attach(client, el) {
  var view = (client.view = new View3D(client.core));

  view.attach(el);
  home(client, false);

  return view;
}

/** A click's tile (isometrica view/pick), kept for whoever asks. */
export function click(client, sx, sy) {
  client.picked = pick(client.view, client.core.terrain, sx, sy);
}

export function seen(client) {
  var view = client.view;

  if (view === null) return { top: false, zoom: "" };

  var c = view.getCamera(CAM),
    caps = view.caps();

  return {
    top: c.tilt >= caps.tiltMax - 0.5,
    zoom: Math.round(c.scale / caps.scaleMin) + "x",
  };
}

export function zoomStep(client, dir) {
  if (client.view === null) return;

  client.view.setCamera({
    scale: client.view.getCamera(CAM).scale * Math.pow(ZOOM_STEP, dir),
  });
}

export function toggleTop(client) {
  if (client.view === null) return;

  var top = seen(client).top;

  client.view.setCamera({ tilt: top ? SIDE_TILT : 90 });
}

/** The camera over the player's city, or where it is with none. */
export function home(client) {
  var city = client.player.city();

  if (city && client.view !== null) {
    var c = city.center();

    client.view.setCamera({ x: c.x + 0.5, y: c.y + 0.5 });
  }
}

// nothing beyond the camera: the contract's camera() says it all
export function watch() {
  return function () {};
}

// the ground in sight meshed: the splash goes once it is, or after a while
var MOST_MS = 30000;

export function painting(client, report) {
  var start = performance.now(),
    raf;

  function look() {
    var p = client.view === null ? 0 : client.view.progress();

    if (p >= 1 || performance.now() - start >= MOST_MS) {
      report(1, true);
      return;
    }
    report(p, false);
    raf = requestAnimationFrame(look);
  }

  raf = requestAnimationFrame(look);

  return function () {
    cancelAnimationFrame(raf);
  };
}

export function thumbnail(client, view, code) {
  return view.thumbnail(code);
}
