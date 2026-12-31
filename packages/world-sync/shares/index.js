/**
 * A world cut into shares for its servers: a share is a node of the
 * regions' quadtree some levels up, each kept and moved on by a server of
 * its own; who is subscribed to which, from the regions their rings take
 * in; a share's frames kept since its last whole copy, for a copy coming in
 * late or one that missed a version; a copy's frames played a little behind;
 * and who owns an agent going from one share to the next. Skill
 * `world-sync` (shares).
 *
 *   var shares = Shares(tree, 4);           //tree: shared/spatial Quadtree
 *   shares.shareOf(region);                 //the share a region is in
 *   var cover = Cover(shares, COARSE);      //an observer's shares
 *   cover.change(region, from, to);         //world-sync/interest's changes
 *   cover.take(added, removed);             //shares come and gone
 *   var feed = Feed(); feed.rebase(base); feed.push(bytes);
 *   var follow = Follower(100); follow.push(bytes, now); follow.take(now, fn);
 *   var owners = Owners(); owners.place(a, s); owners.release(a, s, t);
 *   owners.adopt(a, t);
 */
import { List, NumMap } from "shared/typed";

/**
 * Shares(tree, up): the shares of the regions of a quadtree whose deepest
 * level is the regions - a share the node up levels above them, 4^up
 * regions.
 * - shareOf(region) -> the share's key (a key of tree's), -1 for none;
 * - index(share) -> the share's cell along its level, a whole number below
 *   4^level: unique among the shares, to count names apart by;
 * - regionsOf(share, out) -> how many regions are in it, their keys into
 *   out as far as it goes;
 * - level: the shares' level; across: regions a share is across.
 */
export function Shares(tree, up) {
  var depth = tree.depth,
    level = depth - up;

  if (!(up >= 0 && level >= 0)) throw new Error("Shares: up from 0 to depth");

  var scale = Math.pow(2, up);

  return {
    level: level,
    up: up,
    across: scale,

    shareOf: function (region) {
      if (region < 0 || tree.level(region) !== depth) return -1;

      return tree.key(
        Math.floor(tree.cellX(region) / scale),
        Math.floor(tree.cellZ(region) / scale),
        level,
      );
    },

    index: function (share) {
      return Math.floor(share / 32);
    },

    regionsOf: function (share, out) {
      var x0 = tree.cellX(share) * scale,
        z0 = tree.cellZ(share) * scale,
        n = 0;

      for (var x = 0; x < scale; x++)
        for (var z = 0; z < scale; z++) {
          if (n < out.length) out[n] = tree.key(x0 + x, z0 + z, depth);
          n++;
        }

      return n;
    },
  };
}

/**
 * Cover(shares, least): the shares an observer is subscribed to - those
 * with a region of at least level least in its rings (world-sync/interest's
 * levels: COARSE, say) - counted region by region as the levels change.
 * - change(region, from, to): a region's level went from to to;
 * - has(share), count (shares covered);
 * - take(added, removed) -> whether anything came or went since the last
 *   take: the shares newly covered and those no longer, pushed onto the two
 *   arrays, in the order it happened (a share come and gone again since
 *   in neither).
 */
export function Cover(shares, least) {
  //regions in reach a share, and the shares whose count went to or from 0
  var counts = NumMap(16),
    was = NumMap(16),
    touched = List(Float64Array, 16);

  var c = {
    count: 0,

    change: function (region, from, to) {
      var inFrom = from >= least,
        inTo = to >= least;

      if (inFrom === inTo) return;

      var share = shares.shareOf(region);

      if (share < 0) return;

      var n = counts.get(share, 0),
        before = n > 0;

      n += inTo ? 1 : -1;
      if (n > 0) counts.set(share, n);
      else counts.delete(share);

      if (before !== n > 0) {
        c.count += n > 0 ? 1 : -1;
        if (!was.has(share)) {
          was.set(share, before ? 1 : 0);
          touched.push(share);
        }
      }
    },

    has: function (share) {
      return counts.get(share, 0) > 0;
    },

    take: function (added, removed) {
      var any = false;

      for (var i = 0; i < touched.count; i++) {
        var share = touched.items[i],
          before = was.get(share, 0) === 1,
          now = counts.get(share, 0) > 0;

        if (before === now) continue;
        any = true;
        if (now) added.push(share);
        else removed.push(share);
      }
      touched.clear();
      was.clear();

      return any;
    },
  };

  return c;
}

/**
 * Feed(most): what a share hands a copy coming in: the last whole copy
 * (its base - whatever a copy is opened from) and every frame since, in
 * order; once those come to more than most bytes (1 MB) it is due a new
 * base.
 * - rebase(base): a new whole copy, the frames before it let go of;
 * - push(bytes) - a frame (kept as it is: hand over a copy of the
 *   writer's); base, frames (the array), bytes, due.
 */
export function Feed(most) {
  var limit = most || 1 << 20;

  var f = {
    base: null,
    frames: [],
    bytes: 0,
    due: false,

    rebase: function (base) {
      f.base = base;
      f.frames = [];
      f.bytes = 0;
      f.due = false;
    },

    push: function (bytes) {
      f.frames.push(bytes);
      f.bytes += bytes.byteLength;
      if (f.bytes > limit) f.due = true;
    },
  };

  return f;
}

/**
 * Follower(delay): a copy's frames as they come, played delay ms after
 * they came - a little behind, so that frames arriving unevenly are played
 * evenly.
 * - push(item, now): a frame (or anything), come at now;
 * - take(now, play) -> how many were played: play(item) for each come at
 *   now - delay or before, in the order they came;
 * - clear() - those waiting let go of (a copy opened again); waiting.
 */
export function Follower(delay) {
  var items = [],
    times = List(Float64Array, 16),
    head = 0,
    wait = delay > 0 ? delay : 0;

  var f = {
    get waiting() {
      return items.length - head;
    },

    push: function (item, now) {
      items.push(item);
      times.push(now);
    },

    take: function (now, play) {
      var n = 0;

      while (head < items.length && times.items[head] + wait <= now) {
        var item = items[head];

        items[head++] = null;
        n++;
        play(item);
      }

      //what was played let go of, now and then
      if (head > 64 && head * 2 > items.length) {
        items = items.slice(head);
        times.items.copyWithin(0, head, times.count);
        times.count -= head;
        head = 0;
      }

      return n;
    },

    clear: function () {
      items = [];
      times.clear();
      head = 0;
    },
  };

  return f;
}

/**
 * Owners(): who owns each agent (a whole number - a name that lasts), as
 * it is handed from one share to another: owned by one share, or on its
 * way to another - held for that one - never by two, never by none.
 * - place(agent, share): a new one; false if it is owned already;
 * - release(agent, from, to): from lets it go to to; false unless from
 *   owns it and it is not on its way;
 * - adopt(agent, to): to takes it; false unless it was on its way to to;
 * - remove(agent, share): gone (its work done); false unless share owns it;
 * - ownerOf(agent) -> the share that owns it, or the one it is on its way
 *   to; -1 for none; isMoving(agent); count, moving (how many on their way).
 */
export function Owners(capacity) {
  //the share it is with; and, on its way, the share it is going to
  var owner = NumMap(capacity || 64),
    going = NumMap(16);

  var o = {
    count: 0,
    moving: 0,

    place: function (agent, share) {
      if (owner.has(agent)) return false;
      owner.set(agent, share);
      o.count++;

      return true;
    },

    release: function (agent, from, to) {
      if (owner.get(agent, -1) !== from || going.has(agent)) return false;
      owner.set(agent, to);
      going.set(agent, to);
      o.moving++;

      return true;
    },

    adopt: function (agent, to) {
      if (going.get(agent, -1) !== to) return false;
      going.delete(agent);
      o.moving--;

      return true;
    },

    remove: function (agent, share) {
      if (owner.get(agent, -1) !== share || going.has(agent)) return false;
      owner.delete(agent);
      o.count--;

      return true;
    },

    ownerOf: function (agent) {
      return owner.get(agent, -1);
    },

    isMoving: function (agent) {
      return going.has(agent);
    },
  };

  return o;
}
