import namespace from "namespace";

/**
 * Counts of the work the engine does - for the bench (engine/perf/bench) to
 * read per frame: one slot a name in a typed array, added to where the work
 * is done, once a loop where the count is known. Nothing in the engine reads
 * them; they change nothing it does.
 */
var names = [
    //gameObjects' slots gone over by the cull, slots brought up to date
    "cullVisits",
    "slotsRefreshed",
    //entries depth-sorted (all of a sorted layer's, each frame)
    "sorted",
    //pictures handed to Config.gl
    "collects",
    //compact runs over the gameObjects, and slots moved down by them
    "compacts",
    "slotsMoved",
    //tickers ticked, and the components' ticks they ran
    "tickers",
    "ticks",
    //gameObjects listed as stale (World#invalidate)
    "invalidations",
    //transforms' update events dispatched (a move, a turn)
    "updateEvents",
    //setSprite by animated sprites: every tick, or (animFrames) only when
    //the frame changes
    "animSetSprite",
    //frames asked for (Game#requestFrame, a change of the world included)
    "frameRequests",
    //the canvas' size set - its drawing buffer made again (Viewport#setSize)
    "canvasSizes"
];

var counts = new Float64Array(names.length),
    Counters = {
        names: names,
        counts: counts,
        CULL_VISITS: 0,
        SLOTS_REFRESHED: 1,
        SORTED: 2,
        COLLECTS: 3,
        COMPACTS: 4,
        SLOTS_MOVED: 5,
        TICKERS: 6,
        TICKS: 7,
        INVALIDATIONS: 8,
        UPDATE_EVENTS: 9,
        ANIM_SET_SPRITE: 10,
        FRAME_REQUESTS: 11,
        CANVAS_SIZES: 12,

        reset: function () {
            counts.fill(0);
        },

        //{name: count} into out (or a new object)
        read: function (out) {
            out = out || {};
            for (var i = 0; i < names.length; i++)
                out[names[i]] = counts[i];

            return out;
        }
    };

namespace("Isometrica.Engine").Counters = Counters;

export default Counters;
