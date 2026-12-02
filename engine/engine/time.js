/**
 * @constructor
 */
function Time() {
    // real (wall-clock) timestamp of the last tick, used only to measure dt
    this._lastReal = Date.now();
    this.now = Date.now();
}

var p = Time.prototype;

/**
 * milliseconds since start
 * @type {Number}
 */
p.time = 0;

/**
 * @type {Number}
 */
p.now = 0;

/**
 * how many ticks - and so frames drawn - there have been
 * @type {Number}
 */
p.frame = 0;

/**
 * milliseconds elapsed since the previous tick, measured against the
 * wall clock so speeds stay the same regardless of frame rate
 * @type {Number}
 */
p.dt = 0;

/**
 * milliseconds of the clock since the previous tick, all of them: dt but
 * for a world asleep (Flags idleSkip), where dt counts from when it was
 * woken - for whatever goes by the clock every so often rather than moves
 * by it (a look round once a second)
 * @type {Number}
 */
p.gone = 0;

// Cap a single tick's elapsed time so a stalled tab (backgrounded,
// debugger paused, ...) doesn't dump one huge dt on resume and make
// everything jump.
var MAX_DT = 200;

p.tick = function(){
    var real = Date.now();
    this.dt = Math.min(real - this._lastReal, MAX_DT);
    this._lastReal = real;
    this.gone = this.dt;

    this.time += this.dt;
    this.now += this.dt;
    this.frame++;
};

/**
 * The page's clock (performance.now, a rAF timestamp) at the last tickAt,
 * or -1 before the first and after the loop was held (Game#resume).
 * @type {Number}
 */
p.at = -1;

/**
 * A tick at ms, the frame's rAF timestamp (Flags wakeDue, idleSkip): the
 * time goes on by all of it since the last; dt counts from still, when the
 * world was asleep (Game: from when a frame was first wanted again), and a
 * stall is capped as in tick. See engine/CLAUDE.md, Frames.
 *
 * @param {Number} ms
 * @param {Number} still the clock it was asleep till, or -1
 */
p.tickAt = function (ms, still) {
    var last = this.at < 0 ? ms : this.at,
        gone = Math.max(0, ms - last),
        dt = still > last ? Math.max(0, ms - still) : gone;

    this.at = ms;
    this.dt = Math.min(dt, MAX_DT);
    this.gone = gone;
    this.time += gone;
    this.now += gone;
    this.frame++;
};

export default Time;
