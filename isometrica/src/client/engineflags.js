//The engine's switches (engine/engine/flags.js) a game starts with: named in
//the address (?engine=a,b - the world tools measure them so), else as kept
//in the browser (a game's debug panel). Read once, before the Game is made:
//some only take hold as the pictures and the canvas are first set up.

import engine from "engine";

var STORE = "isometrica.engine";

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
   * The switches kept in the browser for the next start.
   *
   * @returns {string[]}
   */
  kept: function () {
    try {
      return names(localStorage.getItem(STORE) || "");
    } catch {
      return [];
    }
  },

  /**
   * Keeps these switches for the next start (none: all off).
   *
   * @param list {string[]}
   */
  keep: function (list) {
    try {
      if (list.length > 0) localStorage.setItem(STORE, list.join(","));
      else localStorage.removeItem(STORE);
    } catch {
      //no storage: they last till the page goes
    }
  },

  /** Turns on what the address names, else what is kept. */
  apply: function () {
    var asked = EngineFlags.asked();

    //a name in the address the engine doesn't have is an error (Flags.set);
    //one kept that has gone from the engine since is left out
    (asked || EngineFlags.kept()).forEach(function (name) {
      if (asked || name in engine.Flags.about) engine.Flags.set(name, true);
    });
  },
};

function names(text) {
  return text.split(",").filter(Boolean);
}

export default EngineFlags;
