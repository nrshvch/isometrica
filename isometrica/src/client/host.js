/**
 * Where the world runs (view/host, kept for both views), its ms a frame
 * timed by the 2D engine's Stats as before.
 */
import engine from "engine";
import Host, { timed } from "../view/host";

//the main thread's ms a frame on the world (engine Stats)
var WORLD = engine.Stats.section("world");

timed({
  begin: function () {
    engine.Stats.begin(WORLD);
  },
  end: function () {
    engine.Stats.end(WORLD);
  },
});

export { InThread, OnWorker, OnServer, Still } from "../view/host";
export default Host;
