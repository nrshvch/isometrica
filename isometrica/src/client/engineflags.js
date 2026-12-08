//The engine's switches (engine/engine/flags.js) a game starts with: the
//engine's defaults (what engine/perf adopted), else exactly those named in
//the address (?engine=a,b; ?engine= all off - the world tools measure them
//so), else the defaults as a game's debug panel changed them. Read once,
//before the Game is made: some only take hold as the pictures and the canvas
//are first set up.

import engine from "engine";

//the names flipped from the defaults; the switches on, kept before they had
//defaults (OLD), are let go of
var STORE = "isometrica.engineFlipped",
  OLD = "isometrica.engine";

var EngineFlags = {
  /**
   * The switches named in the address, or null when it names none.
   *
   * @returns {string[]|null}
   */
  asked: function () {
    var m =
      typeof location !== "undefined" &&
      /[?&]engine=([\w,]*)/.exec(location.search);

    return m ? names(m[1]) : null;
  },

  /**
   * The switches on at the next start: the defaults, but for those the
   * browser keeps flipped (a name gone from the engine since left out).
   *
   * @returns {string[]}
   */
  kept: function () {
    var flipped = [];

    try {
      localStorage.removeItem(OLD);
      flipped = names(localStorage.getItem(STORE) || "");
    } catch {
      //no storage: the defaults
    }

    return Object.keys(engine.Flags.about).filter(function (name) {
      return engine.Flags.defaults[name] !== flipped.indexOf(name) >= 0;
    });
  },

  /**
   * Keeps these switches on for the next start, the rest off - as the names
   * that differ from the defaults.
   *
   * @param list {string[]}
   */
  keep: function (list) {
    var flipped = Object.keys(engine.Flags.about).filter(function (name) {
      return engine.Flags.defaults[name] !== list.indexOf(name) >= 0;
    });

    try {
      if (flipped.length > 0) localStorage.setItem(STORE, flipped.join(","));
      else localStorage.removeItem(STORE);
    } catch {
      //no storage: they last till the page goes
    }
  },

  /** Turns on what the address names, else what is kept; the rest off. */
  apply: function () {
    //a name in the address the engine doesn't have is an error (Flags.set)
    engine.Flags.only(EngineFlags.asked() || EngineFlags.kept());
  },
};

function names(text) {
  return text.split(",").filter(Boolean);
}

export default EngineFlags;
