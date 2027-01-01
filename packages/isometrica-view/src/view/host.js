import Server from "isometrica/core/server";
import Mirror from "isometrica/core/mirror";
import ShareClient from "isometrica/core/shareclient";
import { shareOfTile } from "isometrica/core/share";

/**
 * Where the world runs, for the client: one interface, three hosts. All
 * take what the player does as commands (core/commands) and hand back the
 * world moved on through frames (world-sync/replica) played by a copy the
 * client reads (core/mirror) - in the page (InThread: the server's world is
 * the copy, so nothing is played twice), on a worker (OnWorker: the world
 * there, the page's a copy following its frames), or on a server (OnServer:
 * the share of the world the city is in, the page's a copy of it). See
 * packages/isometrica/.claude/skills/buildings/server.md, shares.md. Kept, both views
 * (moved out of client/ in go3d step 06).
 *
 *   host.frame(ms)                  every frame, real ms since the last
 *   host.command(c, done)           done(result): at once in the page, a
 *                                   frame later from a worker
 */

//the main thread's ms a frame on the world: moving it on in the page, or
//playing the worker's frames - timed by whoever asks (timed), by no one
//otherwise
var timer = {
  begin: function () {},
  end: function () {},
};

/** Who times the world's ms a frame: {begin(), end()}. */
export function timed(by) {
  timer = by;
}

function counts() {
  return {
    //ms on the main thread, frames played, bytes of them
    ms: 0,
    frames: 0,
    bytes: 0,
    //commands answered, and ms from sent to answered, summed and the last
    commands: 0,
    latency: 0,
    last: 0,
  };
}

/**
 * The world in the page: a server on it (core/server), and the copy the
 * client reads the very same world.
 *
 * @param world {Logic} opened, or to be
 */
export function InThread(world) {
  this.world = world;
  this.inThread = true;
  this.server = new Server(world);
  this.mirror = new Mirror(world, true);
  this.ids = 0;
  this.stats = counts();
}

InThread.prototype.open = function () {
  flush(this);
};

function flush(self) {
  var bytes = self.server.flush();

  if (bytes === null) return;
  self.stats.frames++;
  self.stats.bytes += bytes.length;
  self.mirror.apply(bytes);
}

InThread.prototype.frame = function (ms) {
  var t = performance.now();

  timer.begin();
  this.server.run(ms);
  flush(this);
  timer.end();
  this.stats.ms += performance.now() - t;
};

InThread.prototype.command = function (command, done) {
  var id = ++this.ids,
    result = this.server.receive(JSON.stringify(command), id);

  flush(this);
  this.stats.commands++;
  if (done) done(result);

  return result;
};

InThread.prototype.pause = function () {
  this.server.pause();
  flush(this);
};

InThread.prototype.resume = function () {
  this.server.resume();
  flush(this);
};

//whether the copy is the server's world: here, always
InThread.prototype.check = function () {
  return Promise.resolve({ same: true, version: this.server.version });
};

/**
 * The world on a worker (core/serve): the page's world a copy that plays
 * its frames as they come; its saves written here, where the storage is.
 *
 * @param world {Logic} the page's, opened (CityPersistence#open) before
 *        #open
 * @param options {Object} what the world was made with (Logic options):
 *        the worker's is made the same, but for its rules
 * @param worker {Worker} the game's own, on core/serve with the game's rules:
 *        they cannot be posted to it, and it refuses to open without them
 *        where the page has some
 */
export function OnWorker(world, options, worker) {
  var self = this;

  this.world = world;
  this.inThread = false;
  this.options = options;
  this.mirror = new Mirror(world, false);
  this.ids = 0;
  this.checks = new Map();
  this.stats = counts();

  this.worker = worker;
  this.worker.onmessage = function (e) {
    receive(self, e.data);
  };
  this.worker.onerror = function (e) {
    console.error("The world's worker:", e.message || e);
  };

  //how the player looks at the city goes into its saves, made there
  var persistence = world.persistence,
    setView = persistence.setView;

  persistence.setView = function (view) {
    setView.call(persistence, view);
    self.worker.postMessage({ type: "view", view: view });
  };
}

function receive(self, m) {
  switch (m.type) {
    case "frame":
      var t = performance.now();

      timer.begin();
      self.mirror.apply(m.bytes);
      timer.end();
      self.stats.ms += performance.now() - t;
      self.stats.frames++;
      self.stats.bytes += m.bytes.byteLength;
      break;
    case "save":
      self.world.persistence.writeBatch(m.batch);
      break;
    case "check":
      var done = self.checks.get(m.id);

      self.checks.delete(m.id);
      if (done) done(m);
      break;
  }
}

OnWorker.prototype.open = function () {
  var persistence = this.world.persistence,
    options = Object.assign({}, this.options);

  //what only the page has: its storage, its server
  delete options.storage;
  delete options.api;
  delete options.now;
  delete options.initialCity;
  //and what cannot be posted: the worker has the rules of its own, and is
  //told that it has to (isometrica core/serve)
  delete options.rules;
  this.worker.postMessage({
    type: "open",
    options: options,
    ruled: this.options.rules !== undefined,
    opened: persistence.opened,
    view: persistence.view(),
  });
};

//the worker keeps its own time
OnWorker.prototype.frame = function () {};

OnWorker.prototype.command = function (command, done) {
  var self = this,
    id = ++this.ids,
    sent = performance.now();

  this.mirror.waiting.set(id, function (result) {
    var took = performance.now() - sent;

    self.stats.commands++;
    self.stats.latency += took;
    self.stats.last = took;
    if (done) done(result);
  });
  this.worker.postMessage({
    type: "command",
    id: id,
    text: JSON.stringify(command),
  });
};

OnWorker.prototype.pause = function () {
  this.worker.postMessage({ type: "pause" });
};

OnWorker.prototype.resume = function () {
  this.worker.postMessage({ type: "resume" });
};

/**
 * Whether the page's copy is the worker's world: both saved, the worker's
 * once every frame before has been played here.
 *
 * @returns {Promise<{same: boolean, version: number, ours: string,
 *          theirs: string}>}
 */
OnWorker.prototype.check = function () {
  var self = this,
    id = ++this.ids;

  return new Promise(function (resolve) {
    self.checks.set(id, function (m) {
      var data = self.world.persistence.snapshot();

      if (data !== null) delete data.savedAt;

      var ours = JSON.stringify(data);

      resolve({
        same: ours === m.save,
        version: m.version,
        played: self.mirror.replica.version,
        ours: ours,
        theirs: m.save,
      });
    });
    self.worker.postMessage({ type: "check", id: id });
  });
};

/**
 * The world on a server, a share of it to a server (core/share; city-sim's
 * Durable Object, ?server=on): the page's world the copy of the share its
 * city is in, opened from the share's base and playing its frames a little
 * behind (core/shareclient), over a WebSocket. The server keeps the city:
 * the page's copy saves nothing.
 *
 * @param world {Logic} the page's, not opened yet: #connect opens it
 * @param options {Object} what the world was made with (Logic options)
 * @param url {string} where the shares are: <url>/<city id>/shares/<share>
 */
export function OnServer(world, options, url) {
  var self = this;

  this.world = world;
  this.inThread = false;
  this.options = options;
  this.url = url;
  this.home = -1;
  this.socket = null;
  this.stats = counts();
  this.client = new ShareClient(options, function (m) {
    if (self.socket !== null && self.socket.readyState === 1)
      self.socket.send(JSON.stringify(m));
  });
  //the page's copy cannot be opened twice: a new base for it (a version
  //missed, the share opened again) is the page's to start again
  this.client.reopen = function () {
    if (typeof location !== "undefined") location.reload();
  };
  //the frames of a base, as they come after it
  this.pending = null;
}

/**
 * Opens the page's world as the server has the share its city is in: what
 * the page would have opened (CityPersistence#pick) is the city's first
 * save there, if the server has none.
 *
 * @param opened {{id: string, data: Object|null}}
 * @returns {Promise<string>} the city's id, once its copy is open
 */
OnServer.prototype.connect = function (opened) {
  var self = this,
    data = opened.data,
    city = data === null ? null : data.city !== undefined ? data.city : data,
    tile = city !== null && typeof city.tile === "number" ? city.tile : -1;

  //a city the page has nothing of: the server says which share it is in
  this.home = tile === -1 ? -1 : shareOfTile(tile);
  if (this.home >= 0) this.client.into(this.home, this.world);

  var base = new URL(this.url, location.href);

  base.protocol = base.protocol === "https:" ? "wss:" : "ws:";
  base.pathname =
    base.pathname.replace(/\/$/, "") +
    "/" +
    opened.id +
    "/shares/" +
    (this.home >= 0 ? this.home : "home");

  return new Promise(function (resolve, reject) {
    var socket = new WebSocket(base.href),
      done = false;

    self.socket = socket;
    socket.binaryType = "arraybuffer";
    socket.onopen = function () {
      socket.send(JSON.stringify({ type: "hello", seed: data }));
    };
    socket.onerror = function () {
      if (!done) reject(new Error("The world's server could not be reached"));
    };
    socket.onclose = function () {
      console.warn("The world's server went away");
    };
    socket.onmessage = function (e) {
      receiveShare(self, e.data);
      if (
        !done &&
        self.home >= 0 &&
        self.client.copy(self.home) === self.world
      ) {
        done = true;
        self.world.persistence.opened = self.client.copies.get(
          self.home,
        ).base.opened;
        resolve(opened.id);
      }
    };
  });
};

function receiveShare(self, data) {
  var t = performance.now();

  if (typeof data !== "string") {
    self.stats.bytes += data.byteLength;
    if (self.pending !== null) {
      self.pending.frames.push(data);
      if (self.pending.frames.length === self.pending.count) {
        var m = self.pending;

        self.pending = null;
        self.client.receive(
          { type: "base", share: m.share, base: m.base, frames: m.frames },
          t,
        );
      }
      return;
    }
    self.client.receive({ type: "frame", share: self.home, bytes: data }, t);
    return;
  }

  var m2 = JSON.parse(data);

  if (m2.type === "base") {
    if (self.home < 0) {
      self.home = m2.share;
      self.client.into(self.home, self.world);
    }
    self.pending = {
      share: m2.share,
      base: m2.base,
      count: m2.frames,
      frames: [],
    };
    if (m2.frames === 0) {
      self.pending = null;
      self.client.receive(
        { type: "base", share: m2.share, base: m2.base, frames: [] },
        t,
      );
    }
    return;
  }
  self.client.receive(m2, t);
}

OnServer.prototype.open = function () {};

//the frames come by themselves: those due played, a little behind
OnServer.prototype.frame = function () {
  var t = performance.now(),
    before = this.client.frames;

  timer.begin();
  this.client.tick(t);
  timer.end();
  this.stats.ms += performance.now() - t;
  this.stats.frames += this.client.frames - before;
};

OnServer.prototype.command = function (command, done) {
  var self = this,
    sent = performance.now();

  this.client.command(command, function (result) {
    var took = performance.now() - sent;

    self.stats.commands++;
    self.stats.latency += took;
    self.stats.last = took;
    if (done) done(result);
  });
};

//the server's world goes on while the page is away
OnServer.prototype.pause = OnServer.prototype.resume = function () {};

OnServer.prototype.check = function () {
  return Promise.resolve({
    same: this.client.copies.get(this.home).mirror.diverged === 0,
    version: this.client.copies.get(this.home).mirror.replica.version,
  });
};

/**
 * No world to move on - a stage with only ground on it (lab bench/stage).
 */
export function Still() {
  this.inThread = true;
  this.stats = counts();
}

Still.prototype.open =
  Still.prototype.frame =
  Still.prototype.pause =
  Still.prototype.resume =
  Still.prototype.command =
    function () {};

export default {
  InThread: InThread,
  OnWorker: OnWorker,
  OnServer: OnServer,
  Still: Still,
};
