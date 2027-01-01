/**
 * The world as it was made, on a worker (world.worker.js), for the view:
 * a chunk's ground and trees asked for by urgency (shared/jobs), a few in
 * flight, what came kept by a budget of bytes (shared/lru) - a chunk left
 * behind comes back without being meshed again - and the blocks of
 * Terragen's ground handed to the page's own (terragen/ground put), so
 * the page's thread works none out. Only what the player has not touched
 * is asked of it and kept (chunkmesh.js touched): the world as made never
 * changes, so nothing kept goes stale. One for the page, whatever views
 * come and go; none where the ground is not Terragen's or there are no
 * workers (the lab's pages, tests: the view meshes on its own thread).
 */
import Jobs from "shared/jobs";
import Lru from "shared/lru";
import { bytesOf } from "shared/mesh";
import Terrain from "isometrica/core/terrain";
import { BLOCK } from "terragen/ground";
import { ACROSS, CHUNK, GROUND, BLOCKS } from "./chunkmesh";

// bytes kept of what came, the grounds' and the trees' apart (a view's
// worth and more of each, so neither pushes the other out); how many asks are in
// flight at once; how far round a chunk the page reads the ground, tiles
// (the rock's rule, a tile's far corners)
var BUDGET = 24 << 20,
  TREES_BUDGET = 34 << 20,
  FLIGHT = 3,
  REACH = 5;

var one = null,
  NEED = [];

/** An ask's id: the chunk and what of it. */
// @hot every chunk asked for or looked up, every frame
export function idOf(kind, key) {
  return key * 8 + kind;
}

function Remote() {
  var self = this;

  this.worker = new Worker(new URL("./world.worker.js", import.meta.url), {
    type: "module",
  });
  this.ready = false;
  // who takes the relief's shadow as it comes (shade.js)
  this.onShade = null;
  // the grounds (about 80 KB a chunk) and the trees (0.4 MB a
  // chunk of deep wood far off, to 6 at its nearest level), each to its own budget: a wood's trees do not
  // push the ground out
  this.kept = new Lru(BUDGET);
  this.keptTrees = new Lru(TREES_BUDGET);
  // an ask waits with the frame it was last wanted in: one nobody asked
  // for again is dropped (pump); its message is made as it goes out
  this.frame = 0;
  // pump's, made once: an ask waiting is kept if it was asked in this frame
  this.asked = 0;
  this.keep = function (id, asked) {
    return asked === self.asked;
  };
  this.jobs = new Jobs(
    function (w, id) {
      var key = Math.floor(id / 8);

      self.worker.postMessage({
        id: id,
        kind: id % 8,
        key: key,
        need: need(key).slice(),
      });
    },
    { flight: FLIGHT },
  );
  // something came since `arrived` was last put down: the view draws
  this.arrived = false;
  // how many answers came, and how many asks were met from what was kept
  this.answers = 0;
  // blocks of ground that came: the worker worked them out (shade.js)
  this.blocksIn = 0;
  this.hits = 0;
  this.worker.onmessage = function (e) {
    var m = e.data,
      ground = Terrain.ground();

    if (m.ready) {
      self.ready = true;
      return;
    }
    // a field of the relief's shadow came (shade.js)
    if (m.shade) {
      if (self.onShade !== null) self.onShade(m);
      return;
    }
    self.blocksIn += m.blocks.length;
    if (ground !== null)
      for (var i = 0; i < m.blocks.length; i++)
        ground.put(m.blocks[i].bx, m.blocks[i].by, m.blocks[i].b);
    if (m.data !== null) {
      if (m.kind !== GROUND)
        m.data.bytes = m.data.trees === null ? 64 : bytesOf(m.data.trees);
      (m.kind === GROUND ? self.kept : self.keptTrees).set(
        m.id,
        m.data,
        m.data.bytes,
      );
    }
    self.jobs.done(m.id);
    self.jobs.pump();
    self.answers++;
    self.arrived = true;
  };
}

/**
 * The page's Remote - made the first time it is asked for - or null where
 * there is none to be had.
 */
export function remote() {
  if (Terrain.ground() === null || typeof Worker === "undefined") return null;
  if (one === null) one = new Remote();

  return one;
}

/**
 * The worker started before the world needs it (a game, as it loads: its
 * Earth takes seconds to make, as the page's own does meanwhile).
 */
export function warm() {
  if (one === null && typeof Worker !== "undefined") one = new Remote();
}

// the blocks of Terragen's ground chunk key stands on that the page has
// not got, into NEED as bx, by pairs
// @hot every chunk asked after, every frame
function need(key) {
  var ground = Terrain.ground(),
    cx = (key % ACROSS) * CHUNK,
    cy = ((key / ACROSS) | 0) * CHUNK,
    b0x = Math.floor(Math.max(0, cx - REACH) / BLOCK),
    b0y = Math.floor(Math.max(0, cy - REACH) / BLOCK),
    b1x = Math.floor(Math.min(0xffff, cx + CHUNK + REACH) / BLOCK),
    b1y = Math.floor(Math.min(0xffff, cy + CHUNK + REACH) / BLOCK);

  NEED.length = 0;
  for (var by = b0y; by <= b1y; by++)
    for (var bx = b0x; bx <= b1x; bx++)
      if (!ground.has(bx, by)) NEED.push(bx, by);

  return NEED;
}

/** Whether the page has every block chunk key stands on. */
Remote.prototype.grounded = function (key) {
  return need(key).length === 0;
};

/** What was kept of chunk key (GROUND, TREES + a level), or undefined. */
// @hot every chunk wanted, every frame
Remote.prototype.get = function (kind, key) {
  return (kind === GROUND ? this.kept : this.keptTrees).get(idOf(kind, key));
};

/**
 * Chunk key's `kind` wanted, the lower the urgency the sooner: asked of
 * the worker unless it is kept, waiting or in flight already. BLOCKS: only
 * the ground under it, where the page lacks any.
 */
// @hot every chunk still to come, every frame
Remote.prototype.ask = function (kind, key, urgency) {
  if (this.wants(kind, key))
    this.jobs.ask(idOf(kind, key), urgency, this.frame);
};

/**
 * Whether an ask for chunk key's `kind` would go anywhere: it is not kept
 * nor in flight. Asked first, an urgency that is no whole number need not be
 * made for an ask that comes to nothing.
 */
// @hot every chunk a turn away, every frame
Remote.prototype.wants = function (kind, key) {
  var id = idOf(kind, key);

  if (this.jobs.flies(id)) return false;

  return kind === BLOCKS
    ? need(key).length !== 0
    : !(kind === GROUND ? this.kept : this.keptTrees).has(id);
};

/**
 * A frame's asks are in: what waits from before and was not asked again is
 * forgotten, and what there is room for goes out.
 */
// @hot every frame
Remote.prototype.pump = function () {
  this.asked = this.frame++;
  this.jobs.prune(this.keep);
  this.jobs.pump();
};

/** A field of the relief's shadow asked for (shade.js): m, its bytes moved. */
Remote.prototype.shade = function (m, moved) {
  this.worker.postMessage(m, moved);
};

/** Bytes kept. */
Remote.prototype.bytes = function () {
  return this.kept.bytes + this.keptTrees.bytes;
};
