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
    //name -> whether a game starts with it on: an optimisation the program
    //adopted (engine/perf LEDGER); the bench starts from all off (only)
    defaults: {},

    define: function (name, about, value) {
        Flags.about[name] = about;
        Flags.defaults[name] = !!value;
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

namespace("Isometrica.Engine").Flags = Flags;

export default Flags;
