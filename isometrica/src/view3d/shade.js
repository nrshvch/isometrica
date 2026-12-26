/**
 * The relief's shadow shown (go3d 10c; docs/view.md, The relief's
 * shadow): fields of it (shadefield.js) asked of the world's worker for
 * where the view looks and where the light stands, kept in two textures
 * the shaders go between (sky.js skyRelieved) - from the field of the light
 * a while ago to the field of the light a while on as the day runs, so the
 * shadow moves every frame and no field is seen coming; from the old to
 * the new over a moment when the view moved on or the hour was set. Never
 * a mesh made again for it, nothing worked out on the page's thread.
 */
import {
  DataTexture,
  LinearFilter,
  RepeatWrapping,
  RGBAFormat,
  UnsignedByteType,
} from "three";
import { SIZE, fieldBox } from "./shadefield";

// how far round the view's reach a field is asked for, tiles, and how far
// past that again, for the view to move in before the next is due; how
// long one field takes over from another that is not the running day's,
// ms; how far on the running day's next field is, the game's ms (a tick:
// the sun a degree round); the least between fields asked only because
// ground came, ms - twice as long each time one came no better for it (as
// much of it from rough heights: what came was not its ground), to at most
var PAD = 8,
  AHEAD = 32,
  FADE = 400,
  KEY = 300000,
  SETTLE = 1500,
  SETTLE_MOST = 12000;

var BOX = [0, 0, 0, 0];

function texture(data, size) {
  var t = new DataTexture(data, size, size, RGBAFormat, UnsignedByteType);

  t.wrapS = t.wrapT = RepeatWrapping;
  t.magFilter = t.minFilter = LinearFilter;
  t.generateMipmaps = false;
  t.needsUpdate = true;

  return t;
}

function differs(a, b) {
  return (
    Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) > 1e-4
  );
}

/**
 * @param sky {Object} the view's Sky: its uniforms take the fields
 * @param remote {Object|null} the world's worker (remote.js); none, no
 *        relief's shadow (the lab's small worlds, tests)
 */
export default function Shade(sky, remote) {
  var self = this;

  this.sky = sky;
  this.remote = remote;
  // no shadow at all: what the first field comes in from
  this.none = texture(new Uint8Array(4), 1);
  this.textures = [null, null];
  // which of the two is the field the light is going to
  this.to = 0;
  // the fields: the one gone from, the one gone to, the one that came and
  // waits its turn - { box, dir, at (the game's ms it is of, or null),
  // ground (remote.js grounds: which it is of) }
  this.a = null;
  this.b = null;
  this.next = null;
  this.asked = false;
  this.askedAt = 0;
  // blocks of ground came to the worker since the last field was asked
  // for (it may stand in them: remote.js blocksIn)
  this.stale = false;
  this.blocks = 0;
  this.settle = SETTLE;
  // bytes to send for the next field: a field's are 4 MB, never made twice
  this.spare = [];
  // the way from a to b: by the game's clock or the page's, from when to
  // when, and how far it had got when it began
  this.byDay = false;
  this.from = 0;
  this.until = 0;
  this.mix = 1;
  // fields asked for and shown, for tests and a readout
  this.fields = 0;
  sky.uniforms.skyReliefA.value = this.none;
  sky.uniforms.skyReliefB.value = this.none;
  if (remote !== null)
    remote.onShade = function (m) {
      self.asked = false;
      self.next = m;
    };
}

// the field that came takes over: b is gone from, it is gone to
function install(self, day, wall) {
  var n = self.next,
    u = self.sky.uniforms,
    slot = 1 - self.to,
    t = self.textures[slot];

  self.next = null;
  // ground came and the field is no better for it: wait longer next time
  self.settle =
    self.b !== null && n.settled && n.rough >= self.b.rough
      ? Math.min(SETTLE_MOST, self.settle * 2)
      : SETTLE;
  if (t === null) t = self.textures[slot] = texture(n.bytes, SIZE);
  else {
    self.spare.push(t.image.data);
    t.image.data = n.bytes;
    t.needsUpdate = true;
  }
  u.skyReliefA.value = self.b === null ? self.none : self.textures[self.to];
  u.skyReliefB.value = t;
  self.to = slot;
  self.a = self.b;
  self.b = n;
  // the running day's own next field: there when the clock is
  self.byDay = day !== null && n.at !== null && n.at > day;
  self.from = self.byDay ? day : wall;
  self.until = self.byDay ? n.at : wall + FADE;
  self.mix = 0;
  self.fields++;
}

/**
 * A frame's look: cx, cz where the view looks, reach how far it sees;
 * dir the way to the light now; day the game's clock going on smoothly,
 * ms, with the day running (null: the hour is held), dirAt(ms) the way to
 * the light then; wall the page's clock; lit how much of a shadow the
 * light casts, 0..1 (sky.js casts; 0: none shown, none asked for). Whether what the shaders read changed: a frame is due.
 */
Shade.prototype.update = function (cx, cz, reach, dir, day, dirAt, wall, lit) {
  var u = this.sky.uniforms.skyRelief.value,
    b = this.b,
    changed = false;

  if (this.remote === null) return false;
  if (this.remote.blocksIn !== this.blocks) {
    this.blocks = this.remote.blocksIn;
    this.stale = true;
  }

  // how far from a to b
  if (b !== null && this.mix < 1) {
    // the day stopped or began meanwhile: the rest of the way by the
    // page's clock
    if (this.byDay && day === null) {
      this.byDay = false;
      this.from = wall - this.mix * FADE;
      this.until = this.from + FADE;
    }

    var now = this.byDay ? day : wall,
      m = Math.max(
        this.mix,
        Math.min(1, (now - this.from) / Math.max(1, this.until - this.from)),
      );

    if (m !== this.mix) {
      this.mix = m;
      changed = true;
    }
  }
  if (this.next !== null && (b === null || this.mix >= 1)) {
    install(this, day, wall);
    b = this.b;
    changed = true;
  }
  var on = b === null ? 0 : Math.fround(lit);

  if (u[0] !== this.mix || u[1] !== on) {
    u[0] = this.mix;
    u[1] = on;
    changed = true;
  }
  if (this.asked || this.next !== null || !this.remote.ready || lit <= 0)
    return changed;

  // what is wanted next: the light as it will be a KEY on from the field
  // shown (the day running), or as it is
  var at =
      day === null ? null : Math.max(b === null ? day : b.at || 0, day) + KEY,
    want = at === null ? dir : dirAt(at),
    box = fieldBox(cx, cz, reach + PAD, want, BOX);

  var moved =
    b === null ||
    b.ground !== this.remote.grounds ||
    differs(b.dir, want) ||
    box[0] < b.box[0] ||
    box[1] < b.box[1] ||
    box[2] > b.box[2] ||
    box[3] > b.box[3];

  // (ground that came matters only to a field with rough heights in it)
  if (
    moved ||
    (this.stale && b.rough > 0 && wall - this.askedAt > this.settle)
  ) {
    var bytes = this.spare.pop() || new Uint8Array(SIZE * SIZE * 4);

    fieldBox(cx, cz, reach + PAD + AHEAD, want, BOX);
    this.asked = true;
    this.askedAt = wall;
    this.stale = false;
    this.remote.shade(
      {
        shade: true,
        box: BOX.slice(),
        dir: [want[0], want[1], want[2]],
        at: at,
        // asked only because ground came
        settled: !moved,
        rough: 0,
        bytes: bytes,
      },
      [bytes.buffer],
    );
  }

  return changed;
};

/**
 * Whether the shadow shown is all there is to show for now: a field in
 * place, none asked for, coming in or due because ground came (a test
 * waits for it before it looks).
 */
Shade.prototype.idle = function () {
  return (
    this.remote === null ||
    (this.b !== null &&
      !this.asked &&
      this.next === null &&
      this.mix >= 1 &&
      this.b.ground === this.remote.grounds &&
      !(this.stale && this.b.rough > 0))
  );
};

Shade.prototype.dispose = function () {
  this.none.dispose();
  for (var k = 0; k < 2; k++)
    if (this.textures[k] !== null) this.textures[k].dispose();
  if (this.remote !== null) this.remote.onShade = null;
};
