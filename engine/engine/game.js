import namespace from "namespace";
import Graphics from "./graphics.js";
import Time from "./time.js";
import Scene from "./world.js";
import Stats from "./stats.js";
import Flags from "./flags.js";
import Counters from "./counters.js";

var Engine = namespace("Isometrica.Engine");

//the loop's levers (engine/perf steps 04, 06; engine/CLAUDE.md, Frames), on
//by default; both off, it wakes every refresh and draws every frame the cap
//lets through
Flags.define("wakeDue", "B2: a timer to the next frame due, then one rAF; dt from the rAF timestamp", true);
Flags.define("idleSkip", "B1: no tick and render while nothing changed nor asked for a frame", true);

//what a frame takes: all of it, the world going on, and it drawn
var FRAME = Stats.section("frame"),
    UPDATE = Stats.section("update"),
    RENDER = Stats.section("render");

var counts = Counters.counts;

/*RAF shim*/
//put on window when the first Game is made, not on import, so the engine
//loads where there is no window (Node)
var shimmed = false;

function shimAnimFrame() {
    if (shimmed)
        return;
    shimmed = true;

    window.requestAnimFrame = (function () {
        return  window.requestAnimationFrame ||
            window.webkitRequestAnimationFrame ||
            window.mozRequestAnimationFrame ||
            window.oRequestAnimationFrame ||
            window.msRequestAnimationFrame/* ||
            function (callback) {
                window.setTimeout(callback, 1000 / 60);
            };
        */
    })();
}

//what anyone says to the page asks for a frame (idleSkip)
var INPUT = ["pointerdown", "pointermove", "pointerup", "wheel", "keydown",
    "keyup", "touchstart", "touchmove", "touchend"];

/**
 * @constructor
 */
function Game() {
    shimAnimFrame();

    this.scene = new Scene(this);
    this.graphics = new Graphics(this);
    this.time = new Time();

    this.logic = {world:this.scene};

    //who asks for frames (requestFrame, requestFrames), by number: a name; a
    //standing rate and when it next wants a frame by it; when a one-off
    //request of it wants one; how many frames it asked for, and how many
    //times it changed the world (changed); whether it paces its own (pace)
    this.sourceIds = new Map();
    this.sourceNames = [];
    this.sourceRate = new Float64Array(8);
    this.sourceNext = new Float64Array(8).fill(Infinity);
    this.sourcePending = new Float64Array(8).fill(Infinity);
    this.sourceAsked = new Float64Array(8);
    this.sourceChanged = new Float64Array(8);
    this.sourcePaced = new Float64Array(8);
    //the earliest a one-off request wants its frame, the soonest a standing
    //one does
    this.dueAt = Infinity;
    this.standingAt = Infinity;
    //the new loop's own: the clock of the last frame drawn, whether it is
    //inside one and its clock, what it waits on (a rAF; a timer, and when),
    //and its counts
    this.lastFrame = -Infinity;
    this.inFrame = false;
    this.frameAt = 0;
    this.rafPending = false;
    this.timer = null;
    this.timerAt = Infinity;
    //the display's refresh, as the shortest time seen between a rAF and
    //the one it asked for; the last rAF's clock, and whether it asked
    this.refreshMs = 1000 / 60;
    //how long after its timestamp a rAF runs (a browser draws a frame a
    //while after the refresh it is stamped with)
    this.lag = 0;
    //when the last timer ran out (-1: none since its rAF)
    this.wokeAt = -1;
    this.rafAt = -1;
    this.rafChained = false;
    this.wakeups = 0;
    this.timerWakeups = 0;
    this.framesDrawn = 0;
    this.listening = false;

    var self = this,
        time = this.time,
        scene = this.scene,
        graphics = this.graphics,
        last = -Infinity;

    //the loop as it was (no flag on): every refresh, every frame drawn
    function always() {
        requestAnimFrame(self.tick);

        //at most fps frames a second, whatever the screen's rate - a
        //frame of it now and then comes a hair early, so a little is
        //allowed for
        var now = performance.now();

        if (now - last < 1000 / self.fps - SLACK && !self.uncapped)
            return;
        last = now;

        Stats.begin(FRAME);
        time.tick();
        Stats.begin(UPDATE);
        scene.tick(time);
        Stats.end(UPDATE);
        Stats.begin(RENDER);
        graphics.render();
        Stats.end(RENDER);
        Stats.end(FRAME);
        Stats.frame();
    }

    this.tick = function(ts){
        //paused: the loop stops here, until resume starts it again
        if (self.paused) {
            self.rafPending = false;
            self.running = false;
            return;
        }

        if (Flags.on.wakeDue || Flags.on.idleSkip)
            due(self, typeof ts === "number" ? ts : performance.now());
        else
            always();
    };

    //a timer run out (wakeDue): the rAF of the frame due
    this.wake = function () {
        var at = self.timerAt;

        self.timer = null;
        self.timerAt = Infinity;
        self.timerWakeups++;
        if (self.paused)
            return;
        //a hop of a long wait: the rest of it
        if (at - (performance.now() - self.lag) > 2) {
            setTimer(self, at);
            return;
        }
        self.wokeAt = performance.now();
        raf(self);
    };
}

//how many milliseconds early a frame may come and still be drawn; and
//early for one asked for at a time - a timer goes by whole ms, and is
//set a hair early for its rAF not to miss the refresh it is due at
var SLACK = 4,
    EARLY = 1,
    //the longest a timer is set for at once: Chrome on Windows runs those of
    //32 ms and over by the system's 15.6 ms tick, a refresh late at worst;
    //a longer wait hops to within this of its end first
    HOP = 30;

/**
 * The clock the loop's timers go by (wakeDue) - the page's; the bench
 * (engine/perf/bench/harness.mjs) puts its own fake one in.
 */
Game.timers = {
    set: function (fn, ms) {
        return setTimeout(fn, ms);
    },
    clear: function (id) {
        clearTimeout(id);
    }
};

Engine.Game = Game;

function raf(self) {
    if (self.rafPending)
        return;
    self.rafPending = true;
    requestAnimFrame(self.tick);
}

//the number of a source of frames, by its name - given the first time
function sourceId(self, name) {
    var id = self.sourceIds.get(name);

    if (id !== undefined)
        return id;

    id = self.sourceNames.length;
    self.sourceIds.set(name, id);
    self.sourceNames.push(name);
    if (id >= self.sourceRate.length) {
        self.sourceRate = grow(self.sourceRate, 0);
        self.sourceNext = grow(self.sourceNext, Infinity);
        self.sourcePending = grow(self.sourcePending, Infinity);
        self.sourceAsked = grow(self.sourceAsked, 0);
        self.sourceChanged = grow(self.sourceChanged, 0);
        self.sourcePaced = grow(self.sourcePaced, 0);
    }

    return id;
}

function grow(a, fill) {
    var b = new Float64Array(a.length * 2).fill(fill);

    b.set(a);
    return b;
}

//the clock now: the frame's inside one, else the page's
function clock(self) {
    return self.inFrame ? self.frameAt : performance.now();
}

//whether the new loop runs and may be woken now
function wakeable(self) {
    return !self.inFrame && self.running && !self.paused && (Flags.on.idleSkip || Flags.on.wakeDue);
}

/**
 * A rAF of the new loop (wakeDue, idleSkip): the frame drawn if it is due
 * - with idleSkip, and wanted - then the next wakeup set.
 */
function due(self, now) {
    self.rafPending = false;
    self.wakeups++;

    //the rAF of a timer, stamped before it ran out: run at once in the
    //refresh it was asked in (Chrome, its compositor still awake), its frame
    //shown at the next - that one's time. Else at the next (Firefox, Chrome
    //asleep), stamped with it
    if (self.wokeAt >= 0) {
        if (now < self.wokeAt - EARLY)
            now += self.refreshMs;
        self.wokeAt = -1;
    } else
        self.lag = Math.max(0, performance.now() - now);

    //the refresh, from rAFs one after another: a faster screen at once, else
    //by a little each time (their stamps jitter)
    var gap = now - self.rafAt;

    if (self.rafChained && gap > 2)
        if (gap < self.refreshMs * 0.75)
            self.refreshMs = gap;
        else if (gap < self.refreshMs * 1.5)
            self.refreshMs += (gap - self.refreshMs) * 0.1;
    self.rafAt = now;
    self.rafChained = false;

    var capped = !self.uncapped;

    if (capped && now - self.lastFrame < 1000 / self.fps - SLACK) {
        schedule(self, now, true);
        return;
    }

    var standing = self.standingAt <= now + SLACK;

    if (Flags.on.idleSkip && capped && !standing && self.dueAt > now + EARLY) {
        schedule(self, now, true);
        return;
    }

    //asleep till a one-off asked for this frame: dt counts from then - not
    //while a rate stands, the world going on all the while
    var still = self.standingAt < Infinity || !Flags.on.idleSkip ? -1 : Math.max(self.lastFrame, self.dueAt),
        time = self.time;

    account(self, now);
    self.lastFrame = now;
    self.inFrame = true;
    self.frameAt = now;
    self.scene.quiet = true;

    Stats.begin(FRAME);
    time.tickAt(now, still);
    Stats.begin(UPDATE);
    self.scene.tick(time);
    Stats.end(UPDATE);
    Stats.begin(RENDER);
    self.graphics.render();
    Stats.end(RENDER);
    Stats.end(FRAME);
    Stats.frame();

    self.inFrame = false;
    self.framesDrawn++;
    schedule(self, now, true);
}

//the frame drawn at now counted to whoever asked for it, what they asked
//for met; the next of each found again
function account(self, now) {
    var n = self.sourceNames.length,
        rate = self.sourceRate,
        next = self.sourceNext,
        pending = self.sourcePending,
        asked = self.sourceAsked,
        dueAt = Infinity,
        standingAt = Infinity,
        counted,
        i;

    for (i = 0; i < n; i++) {
        counted = false;
        if (rate[i] > 0 && next[i] <= now + SLACK) {
            asked[i]++;
            counted = true;
            next[i] = now + 1000 / rate[i];
        }
        if (next[i] < standingAt)
            standingAt = next[i];

        if (pending[i] <= now + EARLY) {
            if (!counted)
                asked[i]++;
            pending[i] = Infinity;
        } else if (pending[i] < dueAt)
            dueAt = pending[i];
    }

    self.dueAt = dueAt;
    self.standingAt = standingAt;
}

/**
 * Sets what the loop waits on for its next frame: nothing while nothing is
 * wanted (idleSkip), a timer to the frame due (wakeDue), else the next rAF.
 * The timer goes off half a refresh before the refresh the frame is due at,
 * on the grid of refreshes the rAFs came at: a timer comes late now and
 * then, and one past that refresh would draw a refresh late; one before
 * the refresh ahead of it, early, for a wakeup of nothing. Reckoned on the
 * rAFs' clock, their stamps; the timer on the page's, that much later
 * (lag). fromRaf: called from a rAF.
 */
function schedule(self, now, fromRaf) {
    if (self.paused)
        return;

    now = performance.now() - self.lag;

    var next;

    if (self.uncapped)
        next = now;
    else {
        var earliest = self.lastFrame + 1000 / self.fps - SLACK;

        next = Flags.on.idleSkip
            ? Math.max(earliest, Math.min(self.dueAt, self.standingAt - SLACK))
            : earliest;
    }

    //asleep: requestFrame wakes it
    if (next === Infinity) {
        cancelTimer(self);
        return;
    }

    var r = self.refreshMs,
        at = next - r / 2;

    if (self.rafAt >= 0)
        at = self.rafAt + Math.ceil((next - self.rafAt) / r - 0.01) * r - r / 2;

    //a rAF too early for a frame due within a refresh: the next rAF (and
    //the refresh learnt from the two)
    if (Flags.on.wakeDue && !self.uncapped && at - now > 1 && !(fromRaf && next - now < r)) {
        if (self.rafPending)
            return;
        if (self.timer !== null) {
            if (self.timerAt <= at)
                return;
            cancelTimer(self);
        }
        setTimer(self, at);
        return;
    }

    cancelTimer(self);
    if (!self.rafPending) {
        raf(self);
        self.rafChained = fromRaf === true;
    }
}

//the timer to at (rAFs' clock), in hops of HOP at most
function setTimer(self, at) {
    var ms = Math.floor(at - (performance.now() - self.lag));

    self.timerAt = at;
    self.timer = Game.timers.set(self.wake, ms > HOP ? ms - HOP : ms);
}

//the soonest a standing request wants a frame, found again
function standing(self) {
    var at = Infinity;

    for (var i = 0; i < self.sourceNames.length; i++)
        if (self.sourceRate[i] > 0 && self.sourceNext[i] < at)
            at = self.sourceNext[i];
    self.standingAt = at;
}

function cancelTimer(self) {
    if (self.timer === null)
        return;
    Game.timers.clear(self.timer);
    self.timer = null;
    self.timerAt = Infinity;
}

//input anywhere on the page asks for a frame
function listen(self) {
    if (self.listening || typeof window === "undefined" || typeof window.addEventListener !== "function")
        return;
    self.listening = true;

    function input() {
        self.requestFrame("input");
    }

    for (var i = 0; i < INPUT.length; i++)
        window.addEventListener(INPUT[i], input, {capture: true, passive: true});
}

var p = Game.prototype;

p.time = null;

/**
 * @type {Logic}
 */
p.scene = null;

/**
 * @type {Graphics}
 */
p.graphics = null;

/**
 * @type {void}
 */
p.run = function () {
    this.scene.run();
    this.graphics.start();
    listen(this);
    //the world as it was made: its first frame (asked for before it runs,
    //drawn by the tick below, not by a rAF of its own)
    this.requestFrame("start");
    this.running = true;
    this.tick();
};

/**
 * Whether the loop is held, and whether it is still going round - it
 * stops at its next turn once paused.
 * @type {boolean}
 */
p.paused = false;
p.running = false;

/**
 * How many frames a second it is drawn at, at most - fewer to go easier
 * on a phone's battery while less is going on (the game's to say).
 * Whatever moves goes by the time gone, not by the frames, so it moves
 * as far in a second however many there are.
 * @type {number}
 */
p.fps = 30;

/**
 * Whether it is drawn as often as the screen is, rather than at most fps
 * frames a second - to see how much time a frame leaves (a debug panel's).
 * Every refresh is drawn then, changed or not.
 * @type {boolean}
 */
p.uncapped = false;

/**
 * Asks for a frame: the next one due (as soon as fps lets it), or one ms
 * from now - for whatever changes the picture on its own rather than
 * through the world (a move, a sprite set, a game object added or taken
 * out ask by themselves). With idleSkip on, no frame is drawn unless
 * something asked for it; a frame asked for many times is drawn once.
 * source names the asker, for the counts (asked). Inside a frame "now" is
 * the frame's clock, as the time ticked goes (Time#tickAt). One request a
 * source stands - the soonest asked for - till a frame meets it: whoever
 * wants more asks again each frame it is ticked or drawn. See
 * engine/CLAUDE.md, Frames.
 *
 * @param {string} [source] "world" unless said
 * @param {number} [ms] how long from now; the next frame unless said
 */
p.requestFrame = function (source, ms) {
    this.requestFrameAt(source, clock(this) + (ms > 0 ? ms : 0));
};

/**
 * Asks for a frame drawn at the page's clock at (performance.now's) or
 * after - as requestFrame, for whoever goes by that clock.
 *
 * @param {string} source
 * @param {number} at
 */
p.requestFrameAt = function (source, at) {
    var id = sourceId(this, source || "world");

    counts[Counters.FRAME_REQUESTS]++;

    if (at >= this.sourcePending[id])
        return;
    this.sourcePending[id] = at;
    if (at < this.dueAt) {
        this.dueAt = at;
        if (wakeable(this))
            schedule(this, performance.now());
    }
};

/**
 * Asks for frames fps times a second from now on, till asked again with 0
 * - for whatever goes on moving by the clock while it is seen. The loop
 * draws at the highest rate asked for, fps at most.
 *
 * @param {string} source who asks
 * @param {number} fps 0 for none any more; Infinity for every frame there is
 */
p.requestFrames = function (source, fps) {
    var id = sourceId(this, source),
        was = this.sourceRate[id];

    fps = fps > 0 ? fps : 0;
    if (fps === was)
        return;

    this.sourceRate[id] = fps;
    if (fps === 0) {
        this.sourceNext[id] = Infinity;
        standing(this);
        return;
    }
    if (was === 0)
        this.sourceNext[id] = clock(this);
    if (this.sourceNext[id] < this.standingAt) {
        this.standingAt = this.sourceNext[id];
        if (wakeable(this))
            schedule(this, performance.now());
    }
};

/**
 * Something of the world changed (World#invalidate, a game object added or
 * taken out, the viewport resized): the next frame is wanted. source says
 * what, for the counts.
 *
 * @param {string} [source]
 */
p.changed = function (source) {
    var id = sourceId(this, source || "world");

    this.sourceChanged[id]++;
    if (this.sourcePaced[id] === 0)
        this.requestFrame(source);
};

/**
 * source paces its own frames: what it changes of the world (World#
 * invalidate in its ticker, Game#changed in its name) is counted, and asks
 * for no frame - it asks for those it wants (requestFrame, requestFrames),
 * at the rate what it moves needs. A frame drawn for anything else draws
 * its changes as well.
 *
 * @param {string} source
 * @param {boolean} [on] false to have its changes ask again
 */
p.pace = function (source, on) {
    this.sourcePaced[sourceId(this, source)] = on === false ? 0 : 1;
};

/**
 * How many frames each source asked for since the game began, and how
 * many times each changed the world - {sources: {name: n}, changes: {name:
 * n}} - with the new loop's counts: wakeups (rAF), timers, frames drawn.
 * For a page to measure what it asks of the loop
 * (isometrica/tools/world/frames.mjs).
 */
p.asked = function (out) {
    var sources = {},
        changes = {};

    for (var i = 0; i < this.sourceNames.length; i++) {
        sources[this.sourceNames[i]] = this.sourceAsked[i];
        changes[this.sourceNames[i]] = this.sourceChanged[i];
    }

    out = out || {};
    out.sources = sources;
    out.changes = changes;
    out.wakeups = this.wakeups;
    out.timers = this.timerWakeups;
    out.frames = this.framesDrawn;

    return out;
};

/**
 * Holds the loop: nothing moves and nothing is drawn until resume -
 * for while the page is out of sight.
 */
p.pause = function () {
    this.paused = true;

    //the new loop waiting on a timer, or on nothing: stopped now
    if (!this.rafPending && (Flags.on.idleSkip || Flags.on.wakeDue)) {
        cancelTimer(this);
        this.running = false;
    }
};

p.resume = function () {
    this.paused = false;

    if (!this.running) {
        this.running = true;
        if (Flags.on.wakeDue || Flags.on.idleSkip) {
            //the time held does not go by (Time#tick caps it the same)
            this.time.at = -1;
            this.requestFrame("resume");
            schedule(this, performance.now());
        } else
            this.tick();
    }
};

export default Game;
