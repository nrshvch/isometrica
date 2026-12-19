/**
 * Terragen's ground blocks (terragen/ground) worked out ahead of the camera
 * on its worker (terragen/ground.worker.js, made with the Earth:
 * terragen/index) and handed in, so a chunk coming
 * into view finds its heights there instead of working them out in the
 * frame. The nearest block missing first, two at a time on the worker; one
 * needed before it comes is worked out in the page as before. Skill
 * `rendering`, chunks.md.
 */
import Core from "../core/main";

var AHEAD = 1, //blocks more round the box the camera draws
  IN_FLIGHT = 2;

/**
 * @constructor
 */
export default function GroundAhead() {
  this.worker = null;
  this.ground = null;
  this.pending = new Set();
  this.box = [0, 0, -1, -1];
  this.cx = 0;
  this.cy = 0;
}

function start(self, ground) {
  self.ground = ground;
  self.worker = ground.worker || null;
  if (self.worker === null) return;
  self.worker.onmessage = function (e) {
    var d = e.data;

    self.pending.delete(d.by * 4096 + d.bx);
    self.ground.put(d.bx, d.by, d.b);
    next(self);
  };
  self.worker.onerror = function (e) {
    console.error("The ground's worker:", e.message || e);
    self.worker = null;
  };
}

/**
 * The tiles x0, y0 to x1, y1 drawn round the camera at cx, cy: the blocks
 * over them and AHEAD more round them asked for, the nearest first.
 */
GroundAhead.prototype.look = function (x0, y0, x1, y1, cx, cy) {
  var ground = Core.Terrain.ground();

  if (ground === null || ground.put === undefined) return;
  if (this.ground !== ground) start(this, ground);
  if (this.worker === null) return;

  var B = ground.BLOCK;

  this.box[0] = Math.max(0, Math.floor(x0 / B) - AHEAD);
  this.box[1] = Math.max(0, Math.floor(y0 / B) - AHEAD);
  this.box[2] = Math.min(1023, Math.floor(x1 / B) + AHEAD);
  this.box[3] = Math.min(1023, Math.floor(y1 / B) + AHEAD);
  this.cx = cx / B - 0.5;
  this.cy = cy / B - 0.5;
  next(this);
};

//as many more asked of the worker as it may have, the nearest missing
function next(self) {
  var b = self.box,
    ground = self.ground;

  while (self.pending.size < IN_FLIGHT) {
    var best = -1,
      bx = 0,
      by = 0;

    for (var y = b[1]; y <= b[3]; y++)
      for (var x = b[0]; x <= b[2]; x++) {
        if (ground.has(x, y) || self.pending.has(y * 4096 + x)) continue;

        var d = (x - self.cx) * (x - self.cx) + (y - self.cy) * (y - self.cy);

        if (best < 0 || d < best) {
          best = d;
          bx = x;
          by = y;
        }
      }

    if (best < 0) return;
    self.pending.add(by * 4096 + bx);
    self.worker.postMessage({ bx: bx, by: by });
  }
}
