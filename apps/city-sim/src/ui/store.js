/**
 * What the game's screens show that is not React's own to know: set from
 * the world's side - isometrica-view's tools, through the bridge (bridge.js), and
 * the game coming up (session.js) - and read by the screens.
 */
import { createStore, useStore } from "zustand";

//where the debug panel is kept up or put away in the browser
var DEBUG_STORE = "isometrica.debug";

//whether the debug panel is up: as asked in the address (?debug=on), or as
//kept, or not
function debugWanted() {
  var asked = /[?&]debug=(on|off)/.exec(location.search);

  if (asked) return asked[1] === "on";

  try {
    return localStorage.getItem(DEBUG_STORE) === "on";
  } catch {
    return false;
  }
}

//where the grid over the ground and the day and the night going by are
//kept on or off in the browser - 2D's own keys (isometrica client/terrain,
//client/lighting), so a player's choice carries over
var GRID_STORE = "isometrica.grid",
  DAY_NIGHT_STORE = "isometrica.daynight",
  //the ground's heights in numbers, for debugging
  HEIGHTS_STORE = "city-sim.heights";

//what is kept under key, or null
function kept(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function keep(key, on) {
  try {
    localStorage.setItem(key, on ? "on" : "off");
  } catch {
    //not kept: as it is now, then
  }
}

//where the tilt the player left the camera at is kept in the browser, so
//the world opens at it next time (no 2D key: its tilt was fixed)
var TILT_STORE = "isometrica.tilt";

/** The camera's tilt as kept, degrees, or null (the view's own, then). */
export function keptTilt() {
  var tilt = parseFloat(kept(TILT_STORE));

  return isFinite(tilt) ? tilt : null;
}

/** Keeps the camera's tilt for next time. */
export function keepTilt(tilt) {
  try {
    localStorage.setItem(TILT_STORE, String(Math.round(tilt * 10) / 10));
  } catch {
    //not kept: 2D's tilt next time, then
  }
}

/** The hours the light can be held at by hand (the menu), by name. */
export var HOURS = [
  { name: "Morning", hour: 7 },
  { name: "Noon", hour: 13.25 },
  { name: "Evening", hour: 20 },
  { name: "Night", hour: 1 },
];

export var store = createStore(function () {
  return {
    //"loading" till the world is up and the city in it, then "ready"
    phase: "loading",
    //the city the game is playing, once it knows - for the address bar
    cityId: null,
    //whether there is a city yet: the money over the world is the city's
    hasCity: false,
    //a line of what to do, over the world
    hint: "",
    //true while an action (build, lay a road, shape the ground...) holds the
    //buttons
    busy: false,
    //the buttons along the bottom, five slots: {icon, label, on, go,
    //disabled, action} each, or undefined for an empty one
    buttons: [],
    //the building looked at in the world - tapped, its footprint outlined
    //(isometrica client/serviceman) - for what can be done to it over the
    //buttons (WorldHud): {tile, code} of the core's building, or null
    inspected: null,
    //whether the world is drawn at night - the screens over it dark with it
    //(hold.js, by the hour the view is lit at)
    night: false,
    //the grid over the ground: as kept, or on (2D's)
    grid: kept(GRID_STORE) !== "off",
    //the ground's heights in numbers while it is shaped: as kept, or off
    heights: kept(HEIGHTS_STORE) === "on",
    //whether the day and the night go by with the clock: as kept, or the
    //world lit at ten in the morning all the while (2D's)
    dayNight: kept(DAY_NIGHT_STORE) === "on",
    //the hour the light is held at by hand (HOURS), or null - not kept
    hour: null,
    //asking the player for a word: {message, placeholder, submit(value),
    //discard()} - or null
    prompt: null,
    //the player welcomed back, after a while away - what the city did
    //meanwhile: {away, went (game time, ms), money, capped, name} - or null
    //(session showCaughtUp)
    welcome: null,
    //whether the debug panel is up over the world (DebugPanel)
    debug: debugWanted(),
    //whether the map of the whole world is up over it, to look about and
    //jump anywhere - for debugging, players only ever pan (WorldMap)
    worldMap: false,
    //how the game is put on the home screen here: "prompt", "ios", "mac",
    //or null for not at all (install.js)
    install: null,
    //whether a new release of the game is ready, the page to be reloaded on
    //it (updates.js)
    update: false,
  };
});

/**
 * Puts the debug panel up or away - the other way round from now, unless
 * told - and keeps it so for next time.
 *
 * @param [on] {boolean}
 */
export function setDebug(on) {
  var debug = on === undefined ? !store.getState().debug : on === true;

  try {
    localStorage.setItem(DEBUG_STORE, debug ? "on" : "off");
  } catch {
    //not kept: as it is now, then
  }

  store.setState({ debug: debug });
}

/** The grid over the ground on or off - the other way round, unless told. */
export function setGrid(on) {
  var grid = on === undefined ? !store.getState().grid : on === true;

  keep(GRID_STORE, grid);
  store.setState({ grid: grid });
}

/** The ground's heights in numbers while it is shaped, or not. */
export function setHeights(on) {
  var heights = on === undefined ? !store.getState().heights : on === true;

  keep(HEIGHTS_STORE, heights);
  store.setState({ heights: heights });
}

/**
 * The day and the night going by with the clock, or not - the other way
 * round, unless told; going by, no hour is held by hand.
 */
export function setDayNight(on) {
  var dayNight = on === undefined ? !store.getState().dayNight : on === true;

  keep(DAY_NIGHT_STORE, dayNight);
  store.setState({ dayNight: dayNight, hour: null });
}

/**
 * The light held at hour (HOURS), the day's cycle stopped there - or with
 * null, or the hour it is held at already, let go: as before it was held.
 */
export function setHour(hour) {
  var s = store.getState();

  if (hour === null || hour === s.hour) store.setState({ hour: null });
  else {
    keep(DAY_NIGHT_STORE, false);
    store.setState({ dayNight: false, hour: hour });
  }
}

/**
 * Puts the map of the world up or away - the other way round from now,
 * unless told.
 *
 * @param [on] {boolean}
 */
export function setWorldMap(on) {
  store.setState({
    worldMap: on === undefined ? !store.getState().worldMap : on === true,
  });
}

export function useGame(selector) {
  return useStore(store, selector);
}
