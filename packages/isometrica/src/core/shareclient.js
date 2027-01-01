import { Follower } from "world-sync/shares";
import Mirror from "./mirror";
import { copyOf, plan } from "./share";
import ErrorCode from "./errorcode";

/**
 * A client of the world's shares (core/share): a copy of every share it is
 * subscribed to, opened from the share's base and the frames since, then
 * playing its frames (core/mirror) a little behind (DELAY, world-sync/shares
 * Follower); a frame not on top of the version it has (one missed) asks for
 * the base again. Commands go to the share of the tile they are on (plan),
 * their answers come as that share's frame is played. Over whatever carries
 * messages: the hub in a thread (core/sharehub), a WebSocket a share
 * (client/host OnServer). See packages/isometrica/.claude/skills/buildings/shares.md.
 *
 * @param options {Object} the game's Logic options
 * @param make {function(Object): Logic} the game's way of making a world
 * @param send {function(Object, number=)} a message to the shares - to the
 *        share named, for one that goes to one
 * @param [delay] {number} ms a frame is played after it came (DELAY)
 * @constructor
 */
function ShareClient(options, make, send, delay) {
  this.options = options;
  this.make = make;
  this.send = send;
  this.delay = delay === undefined ? DELAY : delay;
  this.who = 0;
  this.ids = 0;
  //share -> {world, mirror, follow, stale}
  this.copies = new Map();
  //the world to put a share's copy in, when one is given (a page's)
  this.worlds = new Map();
  //bases opened, and resyncs asked for
  this.opened = 0;
  this.resyncs = 0;
  this.frames = 0;
  this.bytes = 0;
  //told of a share whose copy in the world given (#into) has to be opened
  //again - a new base, a version missed: function(share), or null
  this.reopen = null;
}

//how far behind the shares a copy plays, ms
export var DELAY = 100;

//a client's commands' ids, in the frames: who it is and its own count
var ID = 1 << 20;

/**
 * A share's copy to be put into this world, when it comes (a page's own,
 * the one it draws).
 */
ShareClient.prototype.into = function (share, world) {
  this.worlds.set(share, world);
};

/**
 * A message from the shares: hello {who}, base {share, base, frames},
 * frame {share, bytes}.
 *
 * @param m {Object}
 * @param now {number} ms, when it came
 */
ShareClient.prototype.receive = function (m, now) {
  switch (m.type) {
    case "hello":
      this.who = m.who;
      break;
    case "base":
      this.open(m.share, m.base, m.frames);
      break;
    case "frame":
      var copy = this.copies.get(m.share);

      if (copy === undefined || copy.stale) return;
      copy.follow.push(m.bytes, now);
      break;
  }
};

ShareClient.prototype.open = function (share, base, frames) {
  var old = this.copies.get(share),
    given = this.worlds.get(share),
    world;

  if (old !== undefined && old.world !== given) {
    old.world.pause();
    old.world.persistence.halt();
  }

  //a page's world is opened once: opened again, it is the page's to
  //start again (#reopen), a copy of its own meanwhile
  if (given !== undefined && old !== undefined && old.world === given) {
    this.worlds.delete(share);
    given = undefined;
    if (this.reopen !== null) this.reopen(share);
  }
  world = copyOf(base, this.options, this.make, given);

  var mirror = new Mirror(world, false),
    copy = {
      share: share,
      world: world,
      mirror: mirror,
      follow: Follower(this.delay),
      stale: false,
      base: base,
    };

  //answers still waited for go on being waited for
  if (old !== undefined)
    old.mirror.waiting.forEach(function (done, id) {
      mirror.waiting.set(id, done);
    });

  this.copies.set(share, copy);
  this.opened++;

  //the frames since the base, played at once
  for (var i = 0; i < frames.length; i++) this.play(copy, frames[i]);
};

ShareClient.prototype.play = function (copy, bytes) {
  if (copy.stale) return;

  this.frames++;
  this.bytes += bytes.byteLength;
  if (copy.mirror.apply(bytes)) return;

  //a version missed: the base again
  copy.stale = true;
  copy.follow.clear();
  this.resyncs++;
  this.send({ type: "resync", share: copy.share }, copy.share);
};

/**
 * The frames due played, in every copy.
 *
 * @param now {number} ms
 */
ShareClient.prototype.tick = function (now) {
  var self = this;

  this.copies.forEach(function (copy) {
    copy.follow.take(now, function (bytes) {
      self.play(copy, bytes);
    });
  });
};

/**
 * Subscribes to the shares come into its rings, and from those gone
 * (world-sync/shares Cover take).
 */
ShareClient.prototype.subscribe = function (added, removed) {
  var self = this;

  removed.forEach(function (share) {
    var copy = self.copies.get(share);

    if (copy !== undefined && copy.world !== self.worlds.get(share)) {
      copy.world.pause();
      copy.world.persistence.halt();
      self.copies.delete(share);
    }
  });
  if (added.length + removed.length > 0)
    this.send({
      type: "subscribe",
      added: added.slice(),
      removed: removed.slice(),
    });
};

/**
 * A command to the shares: done(result) once the share that answers it
 * has had its frame played here (the share of its first tile).
 *
 * @param c {Object}
 * @param [done] {function(*)}
 * @returns {boolean} whether it was sent
 */
ShareClient.prototype.command = function (c, done) {
  var parts = plan(c);

  if (parts === null) {
    //what is not in shares yet: said, not kept quiet about
    if (done) done({ error: ErrorCode.CANT_BUILD_HERE, tile: -1, cost: 0 });
    return false;
  }

  var n = ++this.ids,
    answers = parts[parts.length - 1].share,
    copy = this.copies.get(answers);

  if (done && copy !== undefined)
    copy.mirror.waiting.set(this.who * ID + n, done);
  //to the share that answers it, which has the others do their part
  this.send({ type: "command", n: n, text: JSON.stringify(c) }, answers);

  return true;
};

//a share's copy, or null
ShareClient.prototype.copy = function (share) {
  var copy = this.copies.get(share);

  return copy === undefined ? null : copy.world;
};

ShareClient.prototype.close = function () {
  var self = this;

  this.copies.forEach(function (copy) {
    if (copy.world === self.worlds.get(copy.share)) return;
    copy.world.pause();
    copy.world.persistence.halt();
  });
  this.copies.clear();
};

export default ShareClient;
