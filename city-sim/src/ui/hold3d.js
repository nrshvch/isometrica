/**
 * The game on the 3D view (?view=3d): the smallest start that runs the
 * world and draws it without the 2D client - the world's host and a clock
 * moving it on a frame at a time, the view (isometrica view3d) - and what
 * the screens do with it that the view contract leaves to each view (as
 * hold2d.js for 2D); the player's tools (isometrica view/tools: placing
 * and roads, founding, looking at a building and its buttons, shaping
 * the ground), the city's border (an outline, client/cityarea) and the
 * traffic (isometrica view/traffic, stepped here, drawn by the view). Left
 * out for later phases: sound.
 * See city-sim/.claude/skills/ui/SKILL.md (The 3D view).
 */
import Host from "isometrica/view/host";
import View3D from "isometrica/view3d/view3d";
import Events from "events";
import Core from "isometrica/core/main";
import { pick } from "isometrica/view/pick";
import { camera as cameraRecord } from "isometrica/view/contract";
import Tools from "isometrica/view/tools";
import { startTraffic } from "isometrica/view/traffic/start";
import { area } from "../client/cityarea";
import { inspected } from "./inspected";

export var kind = "3d";

var CAM = cameraRecord(),
  // the view's footprint, tiles (the traffic's regions round it)
  BOX = new Float64Array(4),
  // a zoom step: the scale times this
  ZOOM_STEP = 1.5,
  // the tilt the view from above goes back to
  SIDE_TILT = 45,
  // the city's border (client/cityborder CITY's look on 2D)
  BORDER = { border: "rgba(255,255,255,0.8)", outline: true };

/**
 * The world as the screens read it (in the place of the 2D client): the
 * core, where it runs, the player's city, the view once up.
 *
 * @param host {Object} where the world runs (isometrica view/host), or
 *        null for in the page
 * @param ui {Object} the game's screens (bridge.js), for the tools
 */
export function world(core, host, ui) {
  //for the console and the tools (as the 2D client is window.vkaria)
  return (window.world3d = {
    kind: kind,
    core: core,
    host: host || new Host.InThread(core),
    ui: ui,
    view: null,
    // the tools, once the view is up (isometrica view/tools): what the
    // screens' build, demolish... reach as 2D's buildman
    buildman: null,
    // the tile last clicked on the ground (view/pick), -1 none yet
    picked: -1,
    // the cars (isometrica view/traffic/cars), once the view is up
    traffic: null,
    // what a city made floated over it (session.js floatIncome)
    income: function (city, amount) {
      var c = city.center(),
        tools = window.world3d.buildman;

      if (tools)
        tools.income(
          Core.Terrain.convertToIndex(Math.round(c.x), Math.round(c.y)),
          amount,
        );
    },
    // the Terrain button's (bridge.js): shaping the ground by the tools
    terrainman: {
      enter: function () {
        if (window.world3d.buildman) window.world3d.buildman.shape();
      },
    },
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
    var gone = last < 0 ? 0 : now - last,
      traffic = client.traffic;

    requestAnimationFrame(frame);
    host.frame(gone);
    last = now;
    //the cars by the regions round what the view wants, then a step
    if (traffic !== null && client.view !== null) {
      traffic.regions.update(client.view.footprint(BOX), now);
      traffic.frame(gone, now);
    }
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
  client.traffic = startTraffic(client.core, client.host);
  view.drive(client.traffic);
  client.buildman = new Tools({
    core: client.core,
    host: client.host,
    view: view,
    ui: client.ui,
    play: { inspecting: inspected },
  });
  border(client);
  names(client);
  home(client, false);

  return view;
}

/** What the view's pointer does: the tools', a click's tile kept. */
export function input(client) {
  var tools = client.buildman;

  return {
    click: function (sx, sy) {
      client.picked = pick(client.view, client.core.terrain, sx, sy);
      tools.click(sx, sy);
    },
    dragStart: function (sx, sy) {
      return tools.dragStart(sx, sy);
    },
    drag: function (sx, sy) {
      tools.drag(sx, sy);
    },
    dragEnd: function () {
      tools.dragEnd();
    },
  };
}

// the player's city's area outlined, again when its roads changed (as
// client/cityborder on 2D: the city's update, a second at most)
function border(client) {
  var core = client.core,
    token = 0,
    version = -1,
    watched = null;

  function draw() {
    var city = client.player.city();

    if (!city) return;
    if (watched !== city) {
      watched = city;
      Events.on(city, Core.City.events.update, draw);
    }
    if (city.roads.version() === version) return;
    version = city.roads.version();
    if (token) client.view.unhighlight(token);
    token = client.view.highlight(area(city), BORDER);
  }

  draw();
  core.cities.onNewCity().on(draw);
}

// the names of the cities other than the player's over them (the player's
// is on the HUD, as 2D's play.js leaves it), again as one is made or renamed
function names(client) {
  var core = client.core;

  function draw() {
    var cities = core.cities.getCities(),
      mine = client.player.city();

    for (var i = 0; i < cities.length; i++) {
      var city = cities[i],
        c = city.center();

      client.view.label(
        "city" + city.id(),
        c.x + 0.5,
        c.y + 0.5,
        city === mine ? null : city.name(),
      );
    }
  }

  draw();
  core.cities.onNewCity().on(draw);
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
