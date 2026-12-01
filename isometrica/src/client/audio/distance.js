/**
 * Distance from the camera, live: zoomed all the way in a sound is as it was
 * made, dry and near; out to the sky it is quieter and duller - the air
 * takes the highs first. Volume and a low-pass only, nothing added (no
 * reverb: the city is open). The curve is sound-design round 05's B, picked
 * (V7); sound-design/tools/distance.mjs renders it offline from these.
 * See isometrica/.claude/skills/sound/in-game.md (Distance).
 */

//how much quieter from the sky, dB, and how it gets there (d^curve:
//Unreal's "natural sound", between log and inverse); the low-pass all the
//way in .. from the sky, Hz, on a log scale; how fast a voice follows the
//camera, s
export var FAR = { db: -12, curve: 0.8, top: [16000, 1200], follow: 0.08 };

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
 */
export function Voice(ctx, into) {
  this.ctx = ctx;
  this.lp = ctx.createBiquadFilter();
  this.lp.type = "lowpass";
  this.lp.Q.value = BUTTERWORTH;
  this.gain = ctx.createGain();
  this.gain.gain.value = 0;
  this.pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
  this.input = this.lp;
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

Voice.prototype.stop = function () {
  this.lp.disconnect();
  this.gain.disconnect();
  if (this.pan !== null) this.pan.disconnect();
};
