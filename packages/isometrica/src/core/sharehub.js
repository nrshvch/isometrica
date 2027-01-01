import { Owners } from "world-sync/shares";
import Share, { byShare, plan, shareOfTile } from "./share";

/**
 * Shares of one world in one thread (core/share), the way the servers keep
 * them apart: each its own world, stepped by the same real time; a command
 * done in the shares its tiles are in (plan); a bulldozer let go of by one
 * handed to the next (world-sync/shares Owners: owned by exactly one at every
 * moment); clients subscribed share by share, sent a share's base and its
 * frames since, then every frame. What test:shares plays several shares and
 * clients on, with no server; apps/server's Durable Object does the same with
 * one share a server. See packages/isometrica/.claude/skills/buildings/shares.md.
 *
 * @param options {Object} the game's Logic options
 * @param make {function(Object): Logic} the game's way of making a world
 * @param now {function(): number} the real clock
 * @constructor
 */
function ShareHub(options, make, now) {
  this.options = options;
  this.make = make;
  this.now = now;
  this.header = null;
  //what is kept of each share not open yet: rows by region
  this.kept = new Map();
  this.shares = new Map();
  //clients: who -> {send(message), shares: Set}
  this.clients = new Map();
  this.who = 0;
  this.owners = Owners();
  //the bulldozers each share had when last looked at
  this.had = new Map();
  //handed over: bulldozers moved from one share to another
  this.handed = 0;
}

/**
 * The world, from a whole save (CityPersistence#snapshot): cut into shares,
 * those with anything in them, and the city's, opened.
 *
 * @param data {Object}
 */
ShareHub.prototype.open = function (data) {
  var cut = byShare(data),
    self = this;

  this.header = cut.header;
  this.kept = cut.shares;
  Array.from(cut.shares.keys())
    .concat([shareOfTile(cut.header.city.tile)])
    .sort(function (a, b) {
      return a - b;
    })
    .forEach(function (key) {
      self.share(key);
    });
};

/**
 * A share, opened if it was not: from what was kept of it, or - a share
 * nothing has happened in yet - from the header alone.
 *
 * @param key {number}
 * @returns {Share}
 */
ShareHub.prototype.share = function (key) {
  var share = this.shares.get(key);

  if (share !== undefined) return share;

  share = new Share(key, this.options, this.make, this.now);
  this.shares.set(key, share);
  share.open(this.header, this.kept.get(key) || new Map());
  this.kept.delete(key);
  this.place(share);

  return share;
};

//every bulldozer a share has, owned by it if nobody owns it yet; those it
//had and has no more, and did not hand over, done
ShareHub.prototype.place = function (share) {
  var names = share.dozers(),
    now = new Set(names),
    was = this.had.get(share.key),
    owners = this.owners;

  for (var i = 0; i < names.length; i++) owners.place(names[i], share.key);
  if (was !== undefined)
    was.forEach(function (name) {
      if (!now.has(name)) owners.remove(name, share.key);
    });
  this.had.set(share.key, now);
};

/**
 * A client: sent what it is subscribed to, as messages - {type: "hello",
 * who}, {type: "base", share, base, frames}, {type: "frame", share,
 * bytes}.
 *
 * @param send {function(Object)}
 * @returns {number} who it is
 */
ShareHub.prototype.connect = function (send) {
  var who = ++this.who;

  this.clients.set(who, { send: send, shares: new Set() });
  send({ type: "hello", who: who });

  return who;
};

/**
 * What a client sends: {type: "subscribe", added, removed} (shares, as its
 * rings cover them: world-sync/shares Cover), {type: "command", n, text},
 * {type: "resync", share}.
 *
 * @param who {number}
 * @param m {Object}
 */
ShareHub.prototype.receive = function (who, m) {
  var client = this.clients.get(who),
    self = this;

  if (client === undefined) return;

  switch (m.type) {
    case "subscribe":
      (m.removed || []).forEach(function (key) {
        client.shares.delete(key);
      });
      (m.added || []).forEach(function (key) {
        client.shares.add(key);
        self.sendBase(client, self.share(key));
      });
      break;
    case "resync":
      if (client.shares.has(m.share))
        this.sendBase(client, this.share(m.share));
      break;
    case "command":
      this.command(JSON.parse(m.text), who * ID + m.n);
      break;
  }
};

//a client's commands' ids, in the frames: who and its own count
var ID = 1 << 20;

ShareHub.ID = ID;

ShareHub.prototype.sendBase = function (client, share) {
  client.send({
    type: "base",
    share: share.key,
    base: share.feed.base,
    frames: share.feed.frames.slice(),
  });
};

/**
 * A command, in the shares it touches (plan): the answer, the last part's,
 * goes into that share's frame under id.
 *
 * @param c {Object}
 * @param id {number}
 * @returns {*} what it came to, or null for a command refused
 */
ShareHub.prototype.command = function (c, id) {
  var parts = plan(c),
    beyond = [],
    result = null;

  if (parts === null) return null;

  for (var i = 0; i < parts.length; i++) {
    var part = parts[i],
      command = part.command,
      last = i === parts.length - 1;

    if (part.beyond) command = Object.assign({}, command, { beyond: beyond });

    try {
      result = this.share(part.share).command(command, last ? id : 0);
    } catch (e) {
      console.error("A command went wrong in share " + part.share + ":", e);
      result = null;
    }
    if (!last && result && Array.isArray(result.cleared))
      beyond.push.apply(beyond, result.cleared);
  }

  return result;
};

/**
 * Every share moved on by ms of real time, in turn; the bulldozers let go
 * of handed to theirs; every frame sent to whoever is subscribed - and a
 * share whose frames since its base come to too much opened again, its
 * copies too.
 *
 * @param ms {number}
 */
ShareHub.prototype.run = function (ms) {
  var keys = this.keys(),
    out = [],
    i,
    j;

  for (i = 0; i < keys.length; i++) {
    var share = this.shares.get(keys[i]),
      going = share.run(ms);

    for (j = 0; j < going.length; j++) {
      var name = going[j].dozer.name;

      this.owners.place(name, share.key);
      this.owners.release(name, share.key, going[j].to);
      out.push(going[j]);
    }
  }

  //handed over: done in the share it goes to, as a command of its frame
  for (i = 0; i < out.length; i++) {
    this.share(out[i].to).command({ type: "adopt", dozer: out[i].dozer }, 0);
    this.owners.adopt(out[i].dozer.name, out[i].to);
    this.handed++;
  }

  this.flush();
};

//every share's frame since the last, sent on
ShareHub.prototype.flush = function () {
  var keys = this.keys(),
    self = this;

  for (var i = 0; i < keys.length; i++) {
    var share = this.shares.get(keys[i]),
      bytes = share.flush();

    this.place(share);
    if (share.feed.due) {
      share.rebase();
      this.clients.forEach(function (client) {
        if (client.shares.has(share.key)) self.sendBase(client, share);
      });
      continue;
    }
    if (bytes === null) continue;
    this.clients.forEach(function (client) {
      if (client.shares.has(share.key))
        client.send({ type: "frame", share: share.key, bytes: bytes });
    });
  }
};

ShareHub.prototype.keys = function () {
  return Array.from(this.shares.keys()).sort(function (a, b) {
    return a - b;
  });
};

/**
 * Every bulldozer, by share, against who owns it: one in two shares is
 * doubled, one in a share that does not own it wrong; owned, more than
 * there are, is one lost.
 *
 * @returns {{dozers: number, doubled: number[], wrong: number[], owned:
 *          number, moving: number}}
 */
ShareHub.prototype.audit = function () {
  var seen = new Map(),
    self = this,
    out = {
      dozers: 0,
      doubled: [],
      wrong: [],
      owned: this.owners.count,
      moving: this.owners.moving,
    };

  this.shares.forEach(function (share) {
    share.dozers().forEach(function (name) {
      if (seen.has(name)) out.doubled.push(name);
      seen.set(name, share.key);
      out.dozers++;
      if (self.owners.ownerOf(name) !== share.key) out.wrong.push(name);
    });
  });

  return out;
};

ShareHub.prototype.close = function () {
  this.shares.forEach(function (share) {
    share.close();
  });
};

export default ShareHub;
