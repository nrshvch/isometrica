/**
 * Terragen's ground blocks (terragen/ground) worked out ahead of the camera
 * on its workers (terragen/ground.worker.js, handed the page's Earth:
 * terragen/index) and handed in, so a chunk coming into view finds its
 * heights there instead of working them out in the frame. The box drawn
 * and a ring round it, stretched along the camera's motion; the nearest
 * to where the camera is going first, two at a time a worker, each to the
 * worker that did the block nearest it (their margins shared); one needed
 * before it comes is worked out in the page as before. Skill `rendering`,
 * chunks.md.
 */
import Core from "../core/main";

var AHEAD = 2, //blocks more round the box the camera draws (what is
  //drawn, and what asks round it - the traffic's and the sound's rings)
  LEAD = 1500, //ms of the camera's motion looked ahead along it
  FAR = 4, //blocks: the most that looks ahead
  IN_FLIGHT = 2; //blocks asked of a worker at a time

/**
 * @constructor
 */
export default function GroundAhead() {
  this.workers = [];
  //by worker: blocks asked and not back, the last block asked (x, y)
  this.asked = [];
  this.lastX = [];
  this.lastY = [];
  this.ground = null;
  this.pending = new Set();
  this.box = [0, 0, -1, -1];
  this.cx = 0;
  this.cy = 0;
  //the camera's motion: where it was last, when, and its speed (tiles a ms)
  this.at = [NaN, NaN, 0];
  this.vx = 0;
  this.vy = 0;
}

function start(self, ground) {
  self.ground = ground;
  self.workers = (ground.workers || []).slice();
  self.workers.forEach(function (worker, k) {
    self.asked[k] = 0;
    self.lastX[k] = self.lastY[k] = -1e9;
    worker.onmessage = function (e) {
      var d = e.data;

      self.asked[k]--;
      self.pending.delete(d.by * 4096 + d.bx);
      self.ground.put(d.bx, d.by, d.b);
      next(self);
    };
    worker.onerror = function (e) {
      console.error("The ground's worker:", e.message || e);
      self.asked[k] = Infinity;
    };
  });
}

/**
 * The tiles x0, y0 to x1, y1 drawn round the camera at cx, cy: the blocks
 * over them and AHEAD more round them asked for, the nearest first.
 */
GroundAhead.prototype.look = function (x0, y0, x1, y1, cx, cy) {
  var ground = Core.Terrain.ground();

  if (ground === null || ground.put === undefined) return;
  if (this.ground !== ground) start(this, ground);
  if (this.workers.length === 0) return;

  var B = ground.BLOCK,
    now = performance.now(),
    at = this.at,
    dt = now - at[2];

  //its speed eased over a few looks; still after a pause
  if (dt > 0 && dt < 1000) {
    this.vx += 0.3 * ((cx - at[0]) / dt - this.vx);
    this.vy += 0.3 * ((cy - at[1]) / dt - this.vy);
  } else this.vx = this.vy = 0;
  at[0] = cx;
  at[1] = cy;
  at[2] = now;

  //the box, stretched along the motion; the nearest to where the camera
  //will be in a moment first
  var lx = Math.max(-FAR, Math.min(FAR, (this.vx * LEAD) / B)),
    ly = Math.max(-FAR, Math.min(FAR, (this.vy * LEAD) / B));

  this.box[0] = Math.max(
    0,
    Math.floor(x0 / B) - AHEAD + Math.min(0, Math.floor(lx)),
  );
  this.box[1] = Math.max(
    0,
    Math.floor(y0 / B) - AHEAD + Math.min(0, Math.floor(ly)),
  );
  this.box[2] = Math.min(
    1023,
    Math.floor(x1 / B) + AHEAD + Math.max(0, Math.ceil(lx)),
  );
  this.box[3] = Math.min(
    1023,
    Math.floor(y1 / B) + AHEAD + Math.max(0, Math.ceil(ly)),
  );
  this.cx = cx / B - 0.5 + lx / 3;
  this.cy = cy / B - 0.5 + ly / 3;
  next(this);
};

//as many more asked of the workers as they may have, the nearest missing
function next(self) {
  var b = self.box,
    ground = self.ground;

  for (;;) {
    var best = -1,
      bx = 0,
      by = 0,
      w = -1,
      k;

    //a worker with room
    for (k = 0; k < self.workers.length; k++)
      if (self.asked[k] < IN_FLIGHT) break;
    if (k === self.workers.length) return;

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

    //of the workers with room, the one whose last block was nearest
    for (k = 0, best = Infinity; k < self.workers.length; k++) {
      if (self.asked[k] >= IN_FLIGHT) continue;

      var near = Math.abs(self.lastX[k] - bx) + Math.abs(self.lastY[k] - by);

      if (near < best) {
        best = near;
        w = k;
      }
    }

    self.asked[w]++;
    self.lastX[w] = bx;
    self.lastY[w] = by;
    self.pending.add(by * 4096 + bx);
    self.workers[w].postMessage({ bx: bx, by: by });
  }
}
