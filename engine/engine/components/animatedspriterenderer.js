import namespace from "namespace";
import SpriteRenderer from "./spriterenderer.js";
import Counters from "../counters.js";
import Flags from "../flags.js";

//on by default with the loop's levers (perf step 06)
Flags.define("animFrames", "B8: an animated sprite sets its sprite (and invalidates) only when its frame changes, a frame per FRAME_MS of time", true);

//how long each frame shows with animFrames: as the old loop showed them,
//one a tick at 30 a second
var FRAME_MS = 1000 / 30;

namespace("Isometrica.Engine").AnimatedSpriteRenderer = AnimatedSprite;

function AnimatedSprite() {
    SpriteRenderer.call(this);

    this.frames = [];
}

var p = AnimatedSprite.prototype = Object.create(SpriteRenderer.prototype);

p.constructor = AnimatedSprite;

p.frames = null;
p.currentFrame = 0;
p.speed = 1; // 0 - 1.  1 = 24FPS
p.profileName = "animations";

p.addFrame = function (sprite) {
    this.frames.push(sprite);
};

p.setAnimationSpeed = function (value) {
    this.speed = value;
};

/**
 * The time (Time#time) of its first tick with animFrames, the frame shown
 * then being 1; -1 before.
 * @type {number}
 */
p.startedAt = -1;

p.tick = function (time) {
    if (Flags.on.animFrames) {
        byTime(this, time);
        return;
    }

    if (this.frames !== null && this.frames.length > 0) {
        var index = this.currentFrame + 1;

        if (index >= this.frames.length)
            index = 0;

        this.currentFrame = index;
        this.setSprite(this.frames[index]);
        Counters.counts[Counters.ANIM_SET_SPRITE]++;

        //the frames not showing are kept wherever they are cached, or
        //they would be put away and back again every time round
        for (var i = 0; i < this.frames.length; i++)
            if (i !== index && this.frames[i].keep !== undefined)
                this.frames[i].keep();
    }
};

//animFrames: the frame of the moment by the time gone since its first tick
//- the old pace, a frame every FRAME_MS, the tick's own dt rounded off - its
//sprite set only when that changes, and a frame asked for when it next does
function byTime(self, time) {
    var frames = self.frames,
        n = frames === null ? 0 : frames.length,
        i;

    if (n === 0)
        return;

    if (self.startedAt < 0)
        self.startedAt = time.time;

    var steps = Math.round((time.time - self.startedAt) / FRAME_MS),
        index = (steps + 1) % n;

    for (i = 0; i < n; i++)
        if (i !== index && frames[i].keep !== undefined)
            frames[i].keep();

    if (index !== self.currentFrame || self._sprite !== frames[index]) {
        self.currentFrame = index;
        self.setSprite(frames[index]);
        Counters.counts[Counters.ANIM_SET_SPRITE]++;
    }

    //the frame of its next change - asked again every tick: a source's
    //request is the soonest any of it asked for (Game#requestFrame)
    var game = self.gameObject.world !== null ? self.gameObject.world.logic : null;

    if (n > 1 && game !== null && typeof game.requestFrame === "function")
        game.requestFrame("animation", self.startedAt + (steps + 0.5) * FRAME_MS - time.time);
}

export default AnimatedSprite;
