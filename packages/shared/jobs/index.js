/**
 * Jobs: work asked of other threads by a number key, the most urgent
 * first, only so many in flight a worker - what waits can still be
 * re-ordered or dropped, what was sent is answered. No Worker in it: it is
 * handed how to post.
 *
 *   var jobs = new Jobs(function (worker, key, what) { ... post ... },
 *                       { workers: 2, flight: 2 });
 *   jobs.ask(key, urgency, what);  // lower urgency first; asked again: moved
 *   jobs.drop(key);                // if it still waits
 *   jobs.clear();                  // all that waits
 *   jobs.prune(function (key, what) { ... });  // what waits and fails it
 *   jobs.done(key);                // its answer came: the next goes out
 *   jobs.has(key); jobs.waiting; jobs.flying;
 *
 * What waits is a few hundred at most: picked by a scan, not a heap.
 */
export default function Jobs(post, options) {
  var o = options || {};

  this.post = post;
  this.workers = o.workers || 1;
  this.flight = o.flight || 2;
  // what waits: key -> what, and its urgency
  this.what = new Map();
  this.urgency = new Map();
  // what is in flight: key -> the worker it went to
  this.sent = new Map();
  this.load = new Int32Array(this.workers);
}

Object.defineProperty(Jobs.prototype, "waiting", {
  get: function () {
    return this.what.size;
  },
});

Object.defineProperty(Jobs.prototype, "flying", {
  get: function () {
    return this.sent.size;
  },
});

/** Whether key waits or is in flight. */
Jobs.prototype.has = function (key) {
  return this.what.has(key) || this.sent.has(key);
};

/** Whether key is in flight. */
Jobs.prototype.flies = function (key) {
  return this.sent.has(key);
};

/**
 * Key's work wanted at this urgency (the lowest first). One in flight
 * stays as it was sent; one waiting takes the new urgency and what.
 */
Jobs.prototype.ask = function (key, urgency, what) {
  if (this.sent.has(key)) return;
  this.what.set(key, what);
  this.urgency.set(key, urgency);
};

/** Key no longer wanted: gone if it still waits. Whether it did. */
Jobs.prototype.drop = function (key) {
  this.urgency.delete(key);

  return this.what.delete(key);
};

/** All that waits, gone. */
Jobs.prototype.clear = function () {
  this.what.clear();
  this.urgency.clear();
};

/** What waits and keep(key, what) says no to, gone. How many went. */
Jobs.prototype.prune = function (keep) {
  var urgency = this.urgency,
    what = this.what,
    gone = 0;

  what.forEach(function (w, key) {
    if (keep(key, w)) return;
    what.delete(key);
    urgency.delete(key);
    gone++;
  });

  return gone;
};

/** Key's answer came. Whether it was in flight. */
Jobs.prototype.done = function (key) {
  var worker = this.sent.get(key);

  if (worker === undefined) return false;
  this.sent.delete(key);
  this.load[worker]--;

  return true;
};

/** Sends what there is room for, the most urgent first. How many went. */
Jobs.prototype.pump = function () {
  var went = 0;

  while (this.what.size > 0) {
    var worker = 0;

    for (var w = 1; w < this.workers; w++)
      if (this.load[w] < this.load[worker]) worker = w;
    if (this.load[worker] >= this.flight) break;

    var best = 0,
      least = Infinity;

    this.urgency.forEach(function (u, key) {
      if (u < least) {
        least = u;
        best = key;
      }
    });

    var what = this.what.get(best);

    this.what.delete(best);
    this.urgency.delete(best);
    this.sent.set(best, worker);
    this.load[worker]++;
    this.post(worker, best, what);
    went++;
  }

  return went;
};
