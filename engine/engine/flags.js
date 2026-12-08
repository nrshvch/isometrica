import namespace from "namespace";

/**
 * The engine's switches for what is being tried (engine/perf): every
 * optimisation goes in behind one, so the bench (engine/perf/bench, --flags)
 * measures a change against itself, configs interleaved in one process.
 * Engine code reads Flags.on.<name>; a switch is defined where it is used.
 */
var Flags = {
    //name -> whether it is on
    on: {},
    //name -> what it switches, for the bench's list
    about: {},

    define: function (name, about, value) {
        Flags.about[name] = about;
        Flags.on[name] = !!value;
    },

    set: function (name, value) {
        if (!(name in Flags.about))
            throw new Error("no engine flag " + name + " (engine/engine/flags.js)");
        Flags.on[name] = !!value;
    },

    //every switch off but the ones named
    only: function (list) {
        for (var name in Flags.about)
            Flags.on[name] = false;
        for (var i = 0; i < list.length; i++)
            Flags.set(list[i], true);
    }
};

//the renderer's (isometrica's glview, the bench's glsink), with pixelLight
//(viewport.js): zoomed out, half-size variants of the sprites (perf step 05e)
Flags.define("halfSprites", "B18: with screenPixels and pixelLight, a texel half a frame pixel or less (zoom 0.5 and out): sprites from half-size variants made on the fly, a quarter of the page area each - the full slot let go of; zoomed in again the variant stretched until the full one is painted again");

namespace("Isometrica.Engine").Flags = Flags;

export default Flags;
