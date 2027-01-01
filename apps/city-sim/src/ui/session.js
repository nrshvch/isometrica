/**
 * The game going: the world put together once and drawn into WorldCanvas,
 * and the ways round the screens by the address (router.jsx, bridge.js).
 * See apps/city-sim/.claude/skills/ui/SKILL.md (Where).
 */
import Game from "../game";
import { TICK, worldOptions } from "city-sim-rules";
import { firstTown } from "city-sim-rules/start";
import { createBridge } from "./bridge";
import { store, keptTilt, keepTilt } from "./store";
import { camera as cameraRecord } from "isometrica-view/view/contract";
import { start as first } from "../start";
import { mod } from "shared/scalar";

//the id of a new city to start from the initial city, rather than from
//nothing - kept over the page going up again on it (startFreshCity)
var FROM_INITIAL_KEY = "isometrica.fromInitial",
  //and of one to start from the big city, Peepstown (Game.bigCity)
  FROM_BIG_KEY = "isometrica.fromBig",
  //and of one to generate, with how: {id, size, seed, near} (Game.generator)
  GENERATE_KEY = "isometrica.generate";

//the city to generate the page is going up on, as asked before it reloaded
//(startGeneratedCity) - read once, and kept till it is generated
var generating = (function () {
  var value = null;

  try {
    value = JSON.parse(window.sessionStorage.getItem(GENERATE_KEY));
    window.sessionStorage.removeItem(GENERATE_KEY);
  } catch {
    //no storage, or nothing sensible in it: nothing was asked
  }

  return value !== null && typeof value === "object" ? value : null;
})();

//whether the city asked for is the one kept under the key - asked once
function asked(key, id) {
  var value = null;

  try {
    value = window.sessionStorage.getItem(key);
    window.sessionStorage.removeItem(key);
  } catch {
    //no storage: nothing was asked
  }

  return id !== null && value === id;
}

//whether the city asked for is a new one to start from the initial city -
//or the big city, to start from in its place (CityPersistence#open)
function fromInitial(id) {
  var initial = asked(FROM_INITIAL_KEY, id),
    big = asked(FROM_BIG_KEY, id);

  if (generator !== null && generating !== null && generating.id === id)
    try {
      return generator.default({
        size: generating.size,
        seed: generating.seed,
        near: generating.near,
      }).save;
    } catch (e) {
      //a city that could not be generated is a blank one, on empty land -
      //not a game that never comes up
      console.error("Could not generate the city", generating, e);
      return false;
    }

  if (big && bigCity !== null) return bigCity;
  if (initial) return initial;

  //a brand new player, nothing of theirs to come back to: a small town
  //generated on Terragen's land to start on
  if (generator !== null && core !== null && nothingToComeBackTo(id))
    try {
      return generator.default(
        //the seed drawn first, then the spot: the other way round is another
        //town
        firstTown(Math.floor(first.next() * 4294967296), startSpot()),
      ).save;
    } catch (e) {
      console.error("Could not generate a first city", e);
    }

  return false;
}

//whether neither the city asked for nor the one played last is in storage
function nothingToComeBackTo(id) {
  var store = core.persistence.store(),
    active = store.activeCityId();

  return !(id && store.has(id)) && !(active && store.has(active));
}

//where a new city goes: low green land somewhere on Terragen's Earth
//(isometrica land startSpot)
function startSpot() {
  return land.startSpot(first.next);
}

var core = null,
  cities = null,
  client = null,
  //Terragen, the world's terrain (isometrica land)
  land = null,
  router = null,
  starting = null,
  //the big city to start over on, once loaded (Game.bigCity)
  bigCity = null,
  //what generates a city, loaded if one is to be (Game.generator)
  generator = null,
  //where the world is drawn, once the world screen has put it up - and who
  //is waiting for it
  container = null,
  waiting = [];

//what the screens do with the view that the contract leaves to it
//(hold.js, loaded with the world), and the view itself once up
//(isometrica-view view3d, docs/view.md)
var hold = null,
  view = null,
  //who hears the camera move (onCamera)
  watchers = [];

//what of the address goes along as the screens change: all of it, so that
//a reload keeps ?worker=on or ?server=on
function kept() {
  return location.search;
}

/** The view the world is drawn by (isometrica-view view/contract), once up. */
export function getView() {
  return view;
}

/** What the screens do with the view beyond the contract (hold.js). */
export function getHold() {
  return hold;
}

/**
 * Has fn told whenever the camera moved, a frame at most (the view's
 * setInput camera); returns what stops it.
 */
export function onCamera(fn) {
  watchers.push(fn);

  return function () {
    var i = watchers.indexOf(fn);

    if (i >= 0) watchers.splice(i, 1);
  };
}

//the tilt last kept (store keptTilt), what waits to keep the camera, and
//how long after it last moved it is kept, ms
var tiltKept = null,
  keepTimer = null,
  //when it is to be kept, by the page's clock, if it moves no more
  keepAt = 0,
  KEEP_AFTER = 300,
  CAM = cameraRecord();

//How the world is looked at now, kept for next time: the tilt in the
//browser (the owner: "should simply preserve last tilt"), and with the
//city, in its save, where 2D kept them (its client/cityman keepView:
//core CityPersistence#view) the place looked at - the tile under the
//middle of the screen, to a hundredth, as 2D wrote it: a tile's middle a
//whole number - and the way it is turned: 3D's free yaw, and the nearest
//of 2D's quarter turns beside it for what reads only those.
function keepCamera() {
  clearTimeout(keepTimer);
  keepTimer = null;
  if (view === null) return;

  var c = view.getCamera(CAM);

  if (c.tilt !== tiltKept) {
    tiltKept = c.tilt;
    keepTilt(tiltKept);
  }
  if (core !== null && core.persistence)
    core.persistence.setView({
      turns: turnsOf(c.yaw),
      yaw: Math.round(c.yaw * 10) / 10,
      at: [
        Math.round((c.x - 0.5) * 100) / 100,
        Math.round((c.y - 0.5) * 100) / 100,
      ],
    });
}

//2D's quarter turns and the yaw each is seen from (isometrica-view
//docs/view.md, Camera: unturned from 225, then 135, 45, 315)
function turnsOf(yaw) {
  return mod(Math.round((225 - yaw) / 90), 4) | 0;
}

function yawOf(turns) {
  return mod(225 - 90 * turns, 360);
}

//The camera where the save says the player left off (2D's cityman
//keepTurns, openWhereLeft): turned as it was - by the yaw, or for a save
//of 2D's by its quarter turns - and over the tile it was over. A save
//from before that was kept, or one that makes no sense, opens unturned
//over the city (hold.js home). Whether it was put anywhere.
function openWhereLeft() {
  var kept = core !== null && core.persistence ? core.persistence.view() : null,
    to = {},
    at = kept !== null ? kept.at : null;

  if (kept === null) return false;
  if (typeof kept.yaw === "number" && isFinite(kept.yaw)) to.yaw = kept.yaw;
  else if (
    typeof kept.turns === "number" &&
    isFinite(kept.turns) &&
    kept.turns % 1 === 0
  )
    to.yaw = yawOf(kept.turns);
  if (Array.isArray(at) && isFinite(at[0]) && isFinite(at[1])) {
    to.x = at[0] + 0.5;
    to.y = at[1] + 0.5;
  }
  view.setCamera(to);

  return to.x !== undefined;
}

// @hot every frame the camera moves
function cameraMoved() {
  for (var i = 0; i < watchers.length; i++) watchers[i]();

  //how it is left is how it opens next time: kept once it rests - one
  //timer waited out and asked again, not one made a frame
  keepAt = performance.now() + KEEP_AFTER;
  if (keepTimer === null) keepTimer = setTimeout(keepRested, KEEP_AFTER);
}

//the camera kept if it has rested since, or waited for the rest of it
function keepRested() {
  var left = keepAt - performance.now();

  keepTimer = null;
  if (left > 1) keepTimer = setTimeout(keepRested, left);
  else keepCamera();
}

//and as the page is put away, how it is looked at then: still moving, or
//moved and not drawn yet. Before the city's last save, which is made as
//the page unloads and as it is hidden (core CityPersistence#watch, whose
//listeners come after these): a browser that says no more than one of the
//two still has it in the save
document.addEventListener("visibilitychange", function () {
  if (document.hidden) keepCamera();
});
window.addEventListener("beforeunload", keepCamera);
window.addEventListener("pagehide", keepCamera);

var bridge = createBridge({
  client: function () {
    return client;
  },
  world: function () {
    go("");
  },
  catalogue: function () {
    go("/catalogue");
  },
  city: function () {
    go("/city");
  },
  build: build,
  roll: roll,
});

export function getCore() {
  return core;
}

export function getClient() {
  return client;
}

export function worldScreen() {
  return bridge.gameScreen().worldScreen();
}

/**
 * The router the screens are found by (router.jsx), for getting about from
 * outside React.
 */
export function connect(r) {
  router = r;
}

//where in the city the address is, under the city's own: "" the world,
//"/catalogue", "/city"
function go(where, replace) {
  var id = store.getState().cityId,
    path = (id ? "/" + id : "") + where;

  if (router !== null && router.state.location.pathname !== (path || "/"))
    router.navigate((path || "/") + kept(), { replace: replace === true });
}

export function goWorld() {
  go("");
}

export function goCatalogue() {
  go("/catalogue");
}

export function goCity() {
  go("/city");
}

/**
 * The catalogue of what can go up in the place of the building on tile -
 * whatever covers its ground, turned one way or another.
 *
 * @param tile {number} the corner of the building
 */
export function goReplace(tile) {
  go("/replace/" + tile);
}

/**
 * Puts code up in the place of the building on tile, back in the world: it
 * comes down as the bulldozers get to it, and code goes up on its ground
 * once they are done (isometrica-view view/tools replace).
 *
 * @param tile {number}
 * @param code {number|string} (isometrica data/buildingcode)
 */
export function replace(tile, code) {
  go("");
  //isometrica-view view/tools (hold.js)
  if (client.buildman) client.buildman.replace(tile, code);
}

/**
 * Clears the building on tile away, as clearing its ground does - paid for
 * at once, fenced off and brought down by the bulldozers where it stands,
 * the ground left clear (isometrica-view view/tools demolish).
 *
 * @param tile {number}
 */
export function demolish(tile) {
  //isometrica-view view/tools (hold.js)
  if (client.buildman) client.buildman.demolish(tile);
}

/**
 * Blows up the building on tile, for nothing: torn into pieces thrown all
 * round in a fireball, heaps of rubble left where it stood till they are
 * cleared away (isometrica-view view/tools explode).
 *
 * @param tile {number}
 */
export function explode(tile) {
  //isometrica-view view/tools (hold.js)
  if (client.buildman) client.buildman.explode(tile);
}

/**
 * Sets the building on tile on fire: it burns through most of a day, the
 * fire spreading from window to window, floor to floor, black smoke rolling
 * up off it over the city - then comes down, and what is left of it burns
 * on and smoulders, a burnt-out ruin till it is cleared
 * (isometrica-view view/tools fireUp).
 *
 * @param tile {number}
 */
export function fireUp(tile) {
  //isometrica-view view/tools (hold.js)
  if (client.buildman) client.buildman.fireUp(tile);
}

/**
 * Upgrades the block of flats or offices on tile to its next level: a
 * storey more goes up on it, paid for now, its people and jobs in it
 * meanwhile (isometrica-view view/tools upgrade, core/levels).
 *
 * @param tile {number}
 */
export function upgrade(tile) {
  //isometrica-view view/tools (hold.js)
  if (client.buildman) client.buildman.upgrade(tile);
}

/**
 * Builds what is picked, in the world: a building out of the catalogue, a
 * road.
 *
 * @param code {number|string} (isometrica data/buildingcode)
 */
export function build(code) {
  go("");
  //isometrica-view view/tools (hold.js)
  if (client.buildman) client.buildman.build(code);
}

/**
 * The world screen's canvas, put up - and taken down, with null. The world
 * goes onto it as soon as it is up.
 */
export function setContainer(el) {
  container = el;

  if (el === null) return;

  waiting.forEach(function (f) {
    f(el);
  });
  waiting = [];
}

function containerReady() {
  if (container !== null) return Promise.resolve(container);

  return new Promise(function (resolve) {
    waiting.push(resolve);
  });
}

//the world put together - once: the core, where it runs, Terragen; drawn
//by the 3D view once the world screen is up (hold.js)
function load() {
  return Promise.all([
    import("./hold"),
    import("isometrica-view/view/host"),
    Game.initialCity ? Game.initialCity() : null,
    Game.bigCity ? Game.bigCity() : null,
    Game.generator ? Game.generator() : null,
    import("isometrica/land/index"),
    import("city-sim-rules/world"),
  ]).then(function (modules) {
    var Host = modules[1].default,
      //the game's way of making a world, the page's and its copies': the worker
      //and the server have it of their own (server.worker.js, apps/server)
      game = modules[6];

    hold = modules[0];
    bigCity = modules[3] ? modules[3].default : null;
    generator = modules[4] || null;
    land = modules[5];
    //the world's ground Terragen's Earth, made once (a few seconds), before
    //anything of the world asks how high it is; the chunks' worker makes
    //its own meanwhile (isometrica-view view3d/remote)
    hold.warm();
    land.useTerragen();

    var options = Object.assign(worldOptions(), {
      api: Game.api,
      initialCity: modules[2] ? modules[2].default : undefined,
    });

    core = game.newWorld(options);
    cities = game.citiesOf(core);
    client = hold.world(
      core,
      //the world on a worker, its copy here (isometrica-view view/host) - asked
      //for with ?worker=on; on the server, a share of it a Durable Object
      //(apps/server), with ?server=on; in the page otherwise
      inAddress("server")
        ? new Host.OnServer(core, options, game.newWorld, Game.api + "/worlds")
        : inAddress("worker")
          ? new Host.OnWorker(core, options, worldWorker())
          : null,
      bridge,
    );
  });
}

//the game's own worker for its world: what it is built of has to be told here,
//where the builder reads it
function worldWorker() {
  return new Worker(new URL("../server.worker.js", import.meta.url), {
    type: "module",
  });
}

//whether the address asks for it: ?worker=on, ?server=on
function inAddress(what) {
  try {
    return new URLSearchParams(location.search).get(what) === "on";
  } catch {
    return false;
  }
}

//the world drawn into the container by its view, kept the container's
//size (isometrica-view view/contract attach); the camera moving told to the
//screens, the pointer to the tools (isometrica-view view/tools)
function attach(el) {
  view = hold.attach(client, el);

  //at the tilt the player left it at, or the view's own (2D's 30)
  var tilt = keptTilt();

  if (tilt !== null) view.setCamera({ tilt: tilt });
  tiltKept = view.getCamera(CAM).tilt;
  //and where the player left off, turned as it was (the city's save)
  openWhereLeft();
  view.setInput(Object.assign({ camera: cameraMoved }, hold.input(client)));
}

//the camera somewhere else on the land, for a city to be founded there
//(the world screen's dice, bridge.js): low green land (land startSpot)
function roll() {
  if (view === null || land === null) return;

  var at = startSpot();

  view.setCamera({ x: at[0] + 0.5, y: at[1] + 0.5 });
}

/**
 * Starts the game on a city: the one asked for by its id, or whichever is
 * the active one - once, however often it is asked.
 *
 * @param requestedId {string|null}
 * @returns {Promise}
 */
export function start(requestedId) {
  if (starting !== null) return starting;

  starting = load()
    .then(function () {
      core.start();

      //the saved city goes into the world before the client puts anything
      //on screen, so that what is drawn is drawn once - the server's save
      //of it, if that is newer than the one here
      return core.persistence.prepare(requestedId);
    })
    .then(function () {
      //on the server, the world is the server's: what would have been
      //opened here is only its first save, if it has none
      if (client.host.connect)
        return client.host.connect(
          core.persistence.pick(requestedId, fromInitial(requestedId)),
        );

      return core.persistence.open(requestedId, fromInitial(requestedId));
    })
    .then(function (id) {
      //in the address bar, so the tab can be bookmarked or shared - the
      //screen it asked for, if any, kept after it
      store.setState({ cityId: id });
      if (id !== requestedId && router !== null) {
        var path = router.state.location.pathname;

        router.navigate(
          "/" +
            id +
            (requestedId ? path.slice(1 + requestedId.length) : "") +
            kept(),
          { replace: true },
        );
      }

      hold.start(client);

      return containerReady().then(function (el) {
        attach(el);
        worldScreen().show();
        //a save there is no opening said so, over empty land (isometrica
        //core/persistence/refusal)
        if (core.persistence.refused !== null)
          worldScreen().showHint(core.persistence.refused);

        //the money over the world is the city's: up once there is one - out of a save,
        //or founded
        store.setState({
          phase: "ready",
          hasCity: cities.getCities().length > 0,
        });
        cities.onNewCity().on(function () {
          store.setState({ hasCity: true });
        });
      });
    });

  return starting;
}

//how long the game has to have been away for the player to be welcomed back
//(Welcome), real ms - a reload is no time away, and what it made then only
//floats up
var WELCOME_AFTER = 60000;

/**
 * What the city made while the game was closed (isometrica core/persistence
 * caughtUp) - once, when the splash is out of the way of it: the player
 * welcomed back with it, after a while away (Welcome), or it floated up over
 * the middle of the city.
 */
export function showCaughtUp() {
  var caught = core === null ? null : core.persistence.caughtUp,
    city = cities === null ? null : cities.getCity(0);

  if (caught === null || !city) return;

  core.persistence.caughtUp = null;

  if (caught.away >= WELCOME_AFTER) {
    store.setState({
      welcome: {
        away: caught.away,
        //game time, ms
        went: caught.ticks * TICK,
        money: Math.round(caught.money),
        //away longer than the city goes on for meanwhile
        capped: caught.capped === true,
        name: city.name(),
      },
    });
    return;
  }

  floatIncome(caught.money);
}

/**
 * Sees the player welcomed back (Welcome), and floats up over the city what
 * it made meanwhile.
 */
export function closeWelcome() {
  var welcome = store.getState().welcome;

  store.setState({ welcome: null });

  if (welcome) floatIncome(welcome.money);
}

function floatIncome(money) {
  var city = cities === null ? null : cities.getCity(0);

  //the view's words (hold.js income)
  if (city && money >= 1) client.income(city, Math.round(money));
}

/**
 * Opens another city, by starting the page over on it. The world, the engine
 * and everything hanging off them are built once on the way up, so this is
 * what switching cities means - and the city being left is written out on the
 * way, the same as closing the tab.
 *
 * @param id {string|null} null opens whichever city is the active one
 */
export function reopen(id) {
  window.location.assign("/" + (id === null ? "" : id));
}

/**
 * The name of the big city to start over on (Game.bigCity), or null for none -
 * for the menu to say what starting over on it starts on.
 *
 * @returns {string|null}
 */
export function bigCityName() {
  return (bigCity && bigCity.city.name) || null;
}

/**
 * Leaves the city behind and starts a new one under an id of its own: blank,
 * the initial city every new player starts on, or the big one. The old one
 * stays in storage, to be come back to by its own address.
 *
 * @param initial {boolean|string} from the initial city, rather than from
 *        nothing - or "big", from the big city
 */
function startFreshCity(initial) {
  var id = core === null ? null : core.persistence.newCityId();

  //the initial city opens where it stands, the camera on it - and nothing
  //asked of a city with no id to go by
  if (initial && id !== null)
    try {
      window.sessionStorage.setItem(
        initial === "big" ? FROM_BIG_KEY : FROM_INITIAL_KEY,
        id,
      );
    } catch {
      //no storage - a blank city, then
    }

  reopen(id);
}

/**
 * Leaves the city behind and starts on one generated afresh, under an id of
 * its own: built up, all of it, on low green land somewhere (land
 * startSpot) - out of a seed of its own. The seed and the spot go over the page
 * reloading on it, and the city is generated as it opens (fromInitial): the
 * same seed and spot, the same city.
 *
 * @param size {string} which size (citygen SIZES)
 */
function startGeneratedCity(size) {
  var id = core === null ? null : core.persistence.newCityId(),
    near = startSpot();

  try {
    window.sessionStorage.setItem(
      GENERATE_KEY,
      JSON.stringify({
        id: id,
        size: size,
        seed: Math.floor(Math.random() * 4294967296),
        near: near,
      }),
    );
  } catch {
    //no storage - a blank city, then
  }

  reopen(id);
}

/**
 * Asks whether the player really means to leave this city behind for one
 * generated afresh, and starts on it if they do (startGeneratedCity).
 *
 * @param size {string} which size (citygen SIZES)
 */
export function startGenerated(size) {
  ask(
    size === "metropolis"
      ? "Do you really want to start on a new Peepsopolis?"
      : size === "tiny"
        ? "Do you really want to start on a new tiny town?"
        : "Do you really want to start on a new random " +
          (size === "town" ? "town" : "city") +
          "?",
    function () {
      startGeneratedCity(size);
    },
  );
}

//asks the player over the world, from whatever screen the menu was opened
//on, and goes on with then if they say yes
function ask(question, then) {
  var world = worldScreen(),
    controls;

  go("");
  world.showHint(question);

  controls = world.showControls();
  controls.canRotate(false);
  controls.onSubmit = function () {
    world.hideHint();
    then();
  };
  controls.onDiscard = function () {
    world.hideHint();
    world.show();
  };
}

/**
 * Asks whether the player really means to leave this city behind, and starts
 * a new one under a new id if they do - blank, the initial city, or the big
 * one. The city they are on is kept - it stays in storage under its own
 * address.
 *
 * @param [initial] {boolean|string} from the initial city, rather than from
 *        nothing - or "big", from the big city, Peepstown
 */
export function startFresh(initial) {
  ask(
    initial
      ? "Do you really want to start over on " +
          (initial === "big" ? bigCityName() : core.persistence.initialName()) +
          "?"
      : "Do you really want to start fresh?",
    function () {
      startFreshCity(initial === "big" ? "big" : initial === true);
    },
  );
}
