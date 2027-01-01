/**
 * How the game holds its view: the smallest start that runs the world and
 * draws it - the world's host and a clock moving it on a frame at a time,
 * the view (isometrica-view view3d) - and what the screens do with it that the
 * view contract leaves to each view; the player's tools (isometrica-view view/tools: placing
 * and roads, founding, looking at a building and its buttons, shaping
 * the ground), the city's border (2D's, city-sim-rules/cityarea), the tap that
 * puts the overlays away (isometrica-view view/hidden: the grid, the border,
 * the names), the N key and the
 * traffic (isometrica/traffic, stepped here, drawn by the view). Left
 * out for later phases: sound.
 * See apps/city-sim/.claude/skills/ui/SKILL.md (The view).
 */
import Host from "isometrica-view/view/host";
import View3D from "isometrica-view/view3d/view3d";
import Events from "shared/events";
import Core from "isometrica/core/main";
import { pick } from "isometrica-view/view/pick";
import Tools from "isometrica-view/view/tools";
import { startTraffic } from "isometrica/traffic/start";
import {
  areaOf,
  areaOfTiles,
  footprints,
  tilesOf,
} from "city-sim-rules/cityarea";
import { citiesOf, playOf } from "city-sim-rules/world";
import { inspected } from "./inspected";
import { warm } from "isometrica-view/view3d/remote";
import { store, setDayNight } from "./store";

// the chunks' worker started as the game loads (session.js): its Earth
// takes seconds to make, as the page's own does meanwhile
export { warm };

var // the view's footprint, tiles (the traffic's regions round it)
  BOX = new Float64Array(4),
  // the city's border as 2D drew it (its client/cityborder; numbers in
  // 2D's frame pixels, isometrica-view view/frame): a line 3 wide, dashed 4 on
  // and 4 off, 3 inside the area's edge, lying on the ground under roads
  // and buildings - the city's white; what is being put down that would
  // stand apart, or the part standing apart that is looked at, amber;
  // every part standing apart, faint, while something is put down
  CITY = "rgba(255,255,255,0.55)",
  APART = "rgba(255,190,70,0.9)",
  DETACHED = "rgba(255,255,255,0.25)";

function lineOf(colour) {
  return {
    border: colour,
    outline: true,
    width: 3,
    dash: [4],
    inset: 3,
    layer: "ground",
  };
}

/**
 * The world as the screens read it (session.js getClient): the core, where
 * it runs, the player's city, the view once up.
 *
 * @param host {Object} where the world runs (isometrica-view view/host), or
 *        null for in the page
 * @param ui {Object} the game's screens (bridge.js), for the tools
 */
export function world(core, host, ui) {
  var cities = citiesOf(core);

  //for the console and the tools
  return (window.world3d = {
    core: core,
    // the cities in it, which it knows nothing of, and what the view asks of
    // them (city-sim-rules play.js)
    cities: cities,
    play: playOf(cities),
    host: host || new Host.InThread(core),
    ui: ui,
    view: null,
    // the tools, once the view is up (isometrica-view view/tools): what the
    // screens' build, demolish... reach
    buildman: null,
    // the tile last clicked on the ground (view/pick), -1 none yet
    picked: -1,
    // the cars (isometrica/traffic/cars), once the view is up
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
        return cities.getCity(0);
      },
    },
  });
}

/**
 * The world moving on by the real time between frames, held while the page
 * is out of sight.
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
  // what the tools tell the game: the building looked at (the buttons
  // along the bottom, the border of the part it stands apart in), what is
  // being put down and where (the border as it would be with it)
  var play = Object.assign({}, client.play, {
    inspecting: function (building) {
      inspected(building);
      if (play.border) play.border.inspecting(building);
    },
    placing: function (what) {
      if (play.border) play.border.placing(what);
    },
    border: null,
  });

  client.buildman = new Tools({
    core: client.core,
    host: client.host,
    view: view,
    ui: client.ui,
    play: play,
  });
  play.border = client.border = border(client);
  names(client);
  light(client);
  home(client, false);
  keys();
  // a press on anything of the page that is not the world brings back
  // what a tap on nothing put away (2D serviceman init)
  document.addEventListener(
    "pointerdown",
    function (e) {
      if (e.target !== view.canvas) client.buildman.hidden.press();
    },
    true,
  );

  return view;
}

// N has the day and the night go by, or not (2D's client/cameracontrol;
// its Q, E and T are dropped: the owner, 2026-12-22)
function keys() {
  window.addEventListener("keydown", function (e) {
    var target = e.target && e.target.tagName;

    if (target === "INPUT" || target === "TEXTAREA" || e.repeat) return;
    if (e.key === "n" || e.key === "N") setDayNight();
  });
}

// the grid and the hours as the screens have them (store.js: the menu's
// Grid, Day and night and the hours held by hand), and whether the world
// is drawn at night told back to them - again as the clock goes on while
// the day goes by
function light(client) {
  var view = client.view,
    time = client.core.time;

  function night() {
    var is = view.hours().night;

    if (store.getState().night !== is) store.setState({ night: is });
  }

  function apply() {
    var s = store.getState();

    // the grid goes with the tap that puts the overlays away
    view.setGrid(s.grid && !client.buildman.hidden.hidden);
    view.setHours(s.dayNight, s.hour);
    client.buildman.setNumbers(s.heights);
    night();
  }

  apply();
  store.subscribe(function (s, was) {
    if (
      s.grid !== was.grid ||
      s.heights !== was.heights ||
      s.dayNight !== was.dayNight ||
      s.hour !== was.hour
    )
      apply();
  });
  client.buildman.hidden.on(apply);
  Events.on(time, time.constructor.events.advance, night);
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
      return tools.drag(sx, sy);
    },
    dragEnd: function () {
      tools.dragEnd();
    },
  };
}

// The player's city's border (2D's city-sim client/cityborder): its area
// outlined, again when what hangs together changed (the city's update, a
// second at most); put away by the tap on nothing, but while something is
// put down - then as the city would be with it, what would stand apart
// with it amber and every part standing apart already faint; the part
// standing apart a building looked at is in, amber. Other cities have no
// border. Returns {placing(what), inspecting(building)}.
function border(client) {
  var view = client.view,
    hidden = client.buildman.hidden,
    tokens = [0, 0, 0],
    version = -1,
    watched = null,
    cityArea = {},
    detached = [],
    detachedAreas = [],
    placing = null,
    inspecting = null,
    // what the city would be with what is put down, and what was asked
    planned = "",
    plan = null,
    stale = false;

  function put(i, tiles, colour, shown) {
    if (tokens[i]) view.unhighlight(tokens[i]);
    tokens[i] =
      shown && tiles.length > 0 ? view.highlight(tiles, lineOf(colour)) : 0;
  }

  // the area of the part standing apart that what is looked at is in
  function lookedAt() {
    if (inspecting !== null)
      for (var i = 0; i < detached.length; i++)
        if (detached[i].indexOf(inspecting) !== -1) return detachedAreas[i];

    return {};
  }

  function lines() {
    var city = client.player.city(),
      shown = placing !== null || !hidden.hidden;

    stale = false;
    if (placing === null) {
      put(0, tilesOf(cityArea), CITY, shown);
      put(1, tilesOf(lookedAt()), APART, inspecting !== null);
      put(2, [], DETACHED, false);
      return;
    }
    // before there is a city, what is put down is the city
    if (!city) {
      put(
        0,
        tilesOf(
          areaOfTiles(
            footprints(placing.anchors, placing.sizeX, placing.sizeY),
          ),
        ),
        CITY,
        true,
      );
      put(1, [], APART, false);
      put(2, [], DETACHED, false);
      return;
    }

    var asked =
      placing.code +
      " " +
      placing.sizeX +
      " " +
      placing.sizeY +
      " " +
      placing.anchors.join(",") +
      " " +
      city.roads.version();

    if (asked !== planned) {
      plan = city.roads.plan(
        placing.code,
        placing.anchors,
        placing.sizeX,
        placing.sizeY,
      );
      planned = asked;
    }

    var added = {},
      rest = {};

    plan.apart.forEach(function (part) {
      areaOfTiles(part.tiles, part.added ? added : rest);
    });
    put(0, tilesOf(areaOfTiles(plan.city)), CITY, true);
    put(1, tilesOf(added), APART, true);
    put(2, tilesOf(rest), DETACHED, true);
  }

  // traced once a frame at most, however often what is put down moves
  function later() {
    if (stale) return;
    stale = true;
    requestAnimationFrame(lines);
  }

  function draw() {
    var city = client.player.city();

    if (!city) return;
    if (watched !== city) {
      watched = city;
      Events.on(city, city.events.update, draw);
    }
    if (city.roads.version() === version) return;
    version = city.roads.version();
    cityArea = areaOf(city.roads.members());
    detached = city.roads.detached();
    detachedAreas = detached.map(function (part) {
      return areaOf(part);
    });
    later();
  }

  draw();
  client.cities.onNewCity().on(draw);
  hidden.on(later);

  return {
    placing: function (what) {
      placing = what && what.anchors.length > 0 ? what : null;
      later();
    },
    inspecting: function (building) {
      inspecting = building;
      later();
    },
    // the tokens of the lines up now: the city's, what is put down, what
    // stands apart (0: not up), for tests
    tokens: function () {
      return tokens.slice();
    },
  };
}

// the names of the cities other than the player's over them (the player's
// is on the HUD), again as one is made or renamed - put away with the
// rest by the tap on nothing
function names(client) {
  var hidden = client.buildman.hidden;

  function draw() {
    var cities = client.cities.getCities(),
      mine = client.player.city();

    for (var i = 0; i < cities.length; i++) {
      var city = cities[i],
        c = city.center();

      client.view.label(
        "city" + city.id(),
        c.x + 0.5,
        c.y + 0.5,
        city === mine || hidden.hidden ? null : city.name(),
      );
    }
  }

  draw();
  client.cities.onNewCity().on(draw);
  hidden.on(draw);
}

/** The camera over the player's city, or where it is with none. */
export function home(client) {
  var city = client.player.city();

  if (city && client.view !== null) {
    var c = city.center();

    client.view.setCamera({ x: c.x + 0.5, y: c.y + 0.5 });
  }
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

/** A building's picture (the view contract's thumbnail). */
export function thumbnail(view, code) {
  return view.thumbnail(code);
}
