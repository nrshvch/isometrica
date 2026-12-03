/**
 * Distance from the camera, live: zoomed all the way in a sound is as it was
 * made, dry and near; out to the sky it is quieter and duller - the air
 * takes the highs first. Volume and a low-pass only, nothing added (no
 * reverb: the city is open). The curve is sound-design round 05's B, picked
 * (V7); sound-design/tools/distance.mjs renders it offline from these. A
 * thing that moves bends too, coming and going (BEND).
 * See isometrica/.claude/skills/sound/in-game.md (Distance).
 */

//how much quieter from the sky, dB, and how it gets there (d^curve:
//Unreal's "natural sound", between log and inverse); the low-pass all the
//way in .. from the sky, Hz, on a log scale; how fast a voice follows the
//camera, s
export var FAR = { db: -12, curve: 0.8, top: [16000, 1200], follow: 0.08 };

/**
 * The bend (Doppler), after the sound is made, whatever it is: a thing that
 * moves heard through a delay as long as its sound takes to come to the
 * ear, so coming it is all a little higher, going a little lower. The ear
 * `ear` m over the street at the screen's middle - someone stood there; from
 * up at the camera a car going by hardly bends. Only the thing's own going
 * bends it, never the camera's (dragging the city would bend every car):
 * the delay drifts back to the distance over `settle` s, at most `drift`
 * (s a s - a few cents) meanwhile. `more`: how much more than real - twice,
 * as games do (sound-design round 12's C, V13);
 * `speed` of sound, m/s; `follow`, s; the longest delay, s.
 */
export var BEND = {
  ear: 8,
  more: 2,
  speed: 343,
  settle: 4,
  drift: 0.005,
  follow: 0.12,
  max: 2,
};

//Web Audio's low-pass Q is in dB: -3.01 is Butterworth, no bump at the cutoff
var BUTTERWORTH = -3.01;

/**
 * How far off the camera hears the city at a zoom: 0 all the way in (2) ..
 * 1 from the sky (0.5) - each zoom step (client/cameracontrol ZOOMS) about
 * as far again as the last.
 */
export function far(zoom) {
  var d = Math.log(2 / zoom) / Math.log(4);

  return d < 0 ? 0 : d > 1 ? 1 : d;
}

//the gain at d, 1 .. FAR.db
export function gainAt(d) {
  return Math.pow(10, (FAR.db * Math.pow(d, FAR.curve)) / 20);
}

//the low-pass at d, Hz
export function cutoffAt(d) {
  return FAR.top[0] * Math.pow(FAR.top[1] / FAR.top[0], d);
}

/**
 * A sound at a place in the city: low-pass, gain, panner, into `into`. Its
 * source connects to `voice.input`; `set` puts it where it is heard from.
 * `bend`: a thing that moves - the bend's delay first, `away` each frame.
 */
export function Voice(ctx, into, bend) {
  this.ctx = ctx;
  this.delay = bend ? ctx.createDelay(BEND.max) : null;
  //the delay now, s (none yet)
  this.late = NaN;
  this.lp = ctx.createBiquadFilter();
  this.lp.type = "lowpass";
  this.lp.Q.value = BUTTERWORTH;
  this.gain = ctx.createGain();
  this.gain.gain.value = 0;
  this.pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
  this.input = this.delay || this.lp;
  if (this.delay !== null) this.delay.connect(this.lp);
  this.lp.connect(this.gain);
  if (this.pan === null) this.gain.connect(into);
  else this.gain.connect(this.pan).connect(into);
  //as last set: nothing set again that has not moved
  this.level = this.d = this.side = NaN;
}

/**
 * @param level {number} how loud, near
 * @param d {number} how far off, 0..1 (far)
 * @param side {number} where across the screen, -1 left .. 1 right
 * @param [now] {boolean} there at once - a voice just started - rather than
 *        following
 */
Voice.prototype.set = function (level, d, side, now) {
  if (
    Math.abs(level - this.level) < 1e-3 &&
    Math.abs(d - this.d) < 1e-3 &&
    Math.abs(side - this.side) < 1e-3
  )
    return;

  this.level = level;
  this.d = d;
  this.side = side;

  var t = this.ctx.currentTime,
    gain = level * gainAt(d),
    cut = cutoffAt(d),
    pan = this.pan === null ? null : this.pan.pan;

  if (now) {
    this.gain.gain.setValueAtTime(gain, t);
    this.lp.frequency.setValueAtTime(cut, t);
    if (pan !== null) pan.setValueAtTime(side, t);
    return;
  }

  this.gain.gain.setTargetAtTime(gain, t, FAR.follow);
  this.lp.frequency.setTargetAtTime(cut, t, FAR.follow);
  if (pan !== null) pan.setTargetAtTime(side, t, FAR.follow);
};

/**
 * How far a thing that moves is from the ear, for its bend: `r` m now, of
 * which `moved` m its own going since the last call (+ away), `dt` s
 * since. The first call puts it there at once.
 */
Voice.prototype.away = function (r, moved, dt) {
  if (this.delay === null) return;

  var t = this.ctx.currentTime,
    k = BEND.more / BEND.speed,
    at = r * k;

  if (!(this.late >= 0)) {
    this.late = at;
    this.delay.delayTime.setValueAtTime(at, t);
    return;
  }

  var back = ((at - this.late) * dt) / BEND.settle,
    most = BEND.drift * dt;

  this.late += moved * k + Math.max(-most, Math.min(most, back));
  this.late = Math.max(0, Math.min(BEND.max * 0.95, this.late));
  this.delay.delayTime.setTargetAtTime(this.late, t, BEND.follow);
};

Voice.prototype.stop = function () {
  if (this.delay !== null) this.delay.disconnect();
  this.lp.disconnect();
  this.gain.disconnect();
  if (this.pan !== null) this.pan.disconnect();
};
