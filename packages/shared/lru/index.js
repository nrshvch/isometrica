/**
 * Lru: values kept by a number key up to a budget of bytes, the least
 * recently used let go first. Each value comes with what it weighs;
 * nothing is measured here.
 *
 *   var kept = new Lru(32 << 20, function (key, value) { ... let go ... });
 *   kept.set(key, value, bytes);
 *   kept.get(key);            // the value, now the most recent - or undefined
 *   kept.peek(key);           // the value, its place unchanged
 *   kept.delete(key); kept.bytes; kept.size;
 *
 * A value heavier than the whole budget is not kept (set says false). A
 * Map in insertion order is the list: a get moves its key to the end.
 */
export default function Lru(budget, dropped) {
  this.budget = budget;
  this.dropped = dropped || null;
  this.bytes = 0;
  this.values = new Map();
  this.weights = new Map();
}

Object.defineProperty(Lru.prototype, "size", {
  get: function () {
    return this.values.size;
  },
});

Lru.prototype.has = function (key) {
  return this.values.has(key);
};

Lru.prototype.peek = function (key) {
  return this.values.get(key);
};

Lru.prototype.get = function (key) {
  var value = this.values.get(key);

  if (value !== undefined) {
    this.values.delete(key);
    this.values.set(key, value);
  }

  return value;
};

/**
 * Keeps value under key at `bytes`, in place of what was there (which is
 * not told as dropped); the least recently used go until it fits. Whether
 * it was kept.
 */
Lru.prototype.set = function (key, value, bytes) {
  if (this.values.has(key)) {
    this.bytes -= this.weights.get(key);
    this.values.delete(key);
  }
  if (bytes > this.budget) {
    this.weights.delete(key);

    return false;
  }
  this.values.set(key, value);
  this.weights.set(key, bytes);
  this.bytes += bytes;
  if (this.bytes > this.budget) this.trim(this.budget);

  return true;
};

/** Lets the least recently used go until no more than `bytes` are kept. */
Lru.prototype.trim = function (bytes) {
  var keys = this.values.keys();

  while (this.bytes > bytes) {
    var key = keys.next().value,
      value = this.values.get(key);

    this.bytes -= this.weights.get(key);
    this.values.delete(key);
    this.weights.delete(key);
    if (this.dropped !== null) this.dropped(key, value);
  }
};

/** Key's value gone (not told as dropped). Whether there was one. */
Lru.prototype.delete = function (key) {
  if (!this.values.has(key)) return false;
  this.bytes -= this.weights.get(key);
  this.values.delete(key);
  this.weights.delete(key);

  return true;
};

Lru.prototype.clear = function () {
  this.values.clear();
  this.weights.clear();
  this.bytes = 0;
};
