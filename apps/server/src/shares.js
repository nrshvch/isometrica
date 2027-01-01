/**
 * The world on the server, a share of it a Durable Object (isometrica
 * core/share: 16 by 16 regions, 384 tiles across), by city and share:
 *   GET /api/worlds/<city id>/shares/<share | home> - a WebSocket (Upgrade;
 *     home: the share the city is in, for a page with nothing of it):
 *     in, JSON: hello {seed} (the city as the page would have opened it -
 *     its first save here, if there is none yet), command {n, text}, resync;
 *     out: hello {who}; base {share, base, frames: n} then the n frames
 *     since it (binary); then every frame (binary).
 * Its world runs while anyone is connected or its bulldozers are out, by
 * real time in steps (core/server); its regions are kept in its storage, a
 * row a region, only those changed written. A command over its edge is
 * done in the next share too; a bulldozer come up to its edge handed to
 * that share.
 * See apps/server/.claude/skills/server.
 */
import { DurableObject } from "cloudflare:workers";
import Share, {
  byShare,
  plan,
  shareOfTile,
  wholeSave,
} from "isometrica/core/share";
import { STEP } from "isometrica/core/server";
import { readRow, rowOf } from "isometrica/core/persistence/regions";
import { worldOptions } from "city-sim-rules";
import rules from "city-sim-rules/economy";

var PATH =
  /^\/api\/worlds\/([0-9A-Za-z]{6}(?:[0-9A-Za-z]{6})?)\/shares\/(\d+|home)$/;

//a client's commands' ids in the frames: who it is and its own count
//(core/shareclient)
var ID = 1 << 20;

//frames kept since a share's base, bytes: an hour or so at a kilobyte a
//second; past it the share is opened again, and every page on it reloads
var MOST = 4 << 20;

//the world's options, the same as the page's (city-sim src/ui/session.js), the
//economy too
var OPTIONS = Object.assign(worldOptions(), { rules: rules });

/**
 * @param request {Request}
 * @param env {Object} WORLD_SHARES, CITY_SAVES
 * @param url {URL}
 * @returns {Promise<Response>}
 */
export async function handleShares(request, env, url) {
  var match = PATH.exec(url.pathname);

  if (match === null || !env.WORLD_SHARES)
    return new Response("no such thing", { status: 404 });
  if (request.headers.get("Upgrade") !== "websocket")
    return new Response("a WebSocket", { status: 426 });

  var key = match[2];

  //a page that has nothing of the city asks for the share it is in
  if (key === "home") {
    key = await homeOf(env, match[1]).home();
    if (key === null) return new Response("no such city", { status: 404 });
    url = new URL(url);
    url.pathname = "/api/worlds/" + match[1] + "/shares/" + key;
    request = new Request(url, request);
  }

  return shareOf(env, match[1], +key).fetch(request);
}

//where a city's world keeps which share its city is in
function homeOf(env, world) {
  return env.WORLD_SHARES.get(env.WORLD_SHARES.idFromName(world + ":home"));
}

function shareOf(env, world, key) {
  return env.WORLD_SHARES.get(env.WORLD_SHARES.idFromName(world + ":" + key));
}

//the city's latest save on the game's saves server (CITY_SAVES, bound to its
//Worker: load() gives {type, data}), as JSON - or null
async function savedCity(env, id) {
  if (!env.CITY_SAVES) return null;

  var save = await env.CITY_SAVES.get(env.CITY_SAVES.idFromName(id)).load();

  if (save === null) return null;

  var body = new Response(save.data).body;

  if (save.type === "application/gzip")
    body = body.pipeThrough(new DecompressionStream("gzip"));

  return JSON.parse(await new Response(body).text());
}

/**
 * One share of one city's world.
 */
export class WorldShare extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);

    this.world = null;
    this.key = -1;
    this.share = null;
    this.opening = null;
    this.sockets = new Map();
    this.who = 0;
    this.timer = null;
    this.last = 0;
  }

  async fetch(request) {
    var match = PATH.exec(new URL(request.url).pathname),
      pair = new WebSocketPair(),
      socket = pair[1],
      self = this,
      who = ++this.who;

    this.world = match[1];
    this.key = +match[2];

    socket.accept();
    this.sockets.set(who, socket);
    socket.addEventListener("message", function (e) {
      self.message(who, socket, e.data).catch(function (err) {
        console.error("share " + self.key + ":", err);
      });
    });
    socket.addEventListener("close", function () {
      self.sockets.delete(who);
      self.idle();
    });

    return new Response(null, { status: 101, webSocket: pair[0] });
  }

  async message(who, socket, data) {
    if (typeof data !== "string") return;

    var m = JSON.parse(data);

    switch (m.type) {
      case "hello":
        await this.ready(m.seed || null);
        socket.send(JSON.stringify({ type: "hello", who: who }));
        this.sendBase(socket);
        break;
      case "resync":
        if (this.share !== null) this.sendBase(socket);
        break;
      case "command":
        if (this.share !== null) await this.command(m.text, who * ID + m.n);
        break;
    }
  }

  sendBase(socket) {
    var feed = this.share.feed;

    socket.send(
      JSON.stringify({
        type: "base",
        share: this.key,
        base: feed.base,
        frames: feed.frames.length,
      }),
    );
    feed.frames.forEach(function (bytes) {
      socket.send(bytes);
    });
  }

  /**
   * The share's world open: from its storage, or - the first time - cut
   * from the save every share of the city is cut from, kept by its
   * directory (#first): the saves server's, or the seed the first page
   * sent.
   */
  ready(seed) {
    if (this.share !== null) return Promise.resolve();
    if (this.opening === null)
      this.opening = this.open(seed).finally(() => {
        this.opening = null;
      });

    return this.opening;
  }

  async open(seed) {
    var storage = this.ctx.storage,
      header = await storage.get("header"),
      rows = new Map();

    if (header === undefined) {
      var dir = homeOf(this.env, this.world),
        data = await dir.first(null);

      if (data === null) {
        data =
          (await savedCity(this.env, this.world)) ||
          (seed && wholeSave(this.world, seed, OPTIONS, Date.now())) ||
          null;
        if (data !== null) data = await dir.first(data);
      }
      if (data === null) throw new Error("no city to open");

      var cut = byShare(data),
        mine = cut.shares.get(this.key) || new Map(),
        put = { header: cut.header };

      header = cut.header;
      mine.forEach(function (row, key) {
        put["region:" + key] = rowOf(row[0], row[1]);
      });
      await storage.put(put);
    }

    var listed = await storage.list({ prefix: "region:" });

    listed.forEach(function (text, k) {
      var row = readRow(text);

      if (row !== null) rows.set(+k.slice(7), row);
    });

    var share = new Share(this.key, OPTIONS, Date.now, MOST),
      self = this;

    share.keep = function (batch) {
      self.write(batch);
    };
    share.open(header, rows);
    this.share = share;
    this.start();
  }

  //the rows a save changed, written
  write(batch) {
    var put = { header: batch.header },
      gone = [];

    batch.rows.forEach(function (r) {
      if (r[1] === null) gone.push("region:" + r[0]);
      else put["region:" + r[0]] = r[1];
    });
    this.ctx.storage.put(put);
    if (gone.length > 0) this.ctx.storage.delete(gone);
  }

  start() {
    if (this.timer !== null) return;

    var self = this;

    this.last = Date.now();
    this.timer = setInterval(function () {
      self.step().catch(function (err) {
        console.error("share " + self.key + ":", err);
      });
    }, STEP);
  }

  async step() {
    if (this.share === null) return;

    var now = Date.now(),
      going = this.share.run(now - this.last);

    this.last = now;
    this.broadcast();

    for (var i = 0; i < going.length; i++) await this.handOver(going[i]);
    this.idle();
  }

  //a bulldozer to the share its next tile is in; back here, to be handed
  //over again, if that one cannot be reached
  async handOver(out) {
    try {
      await shareOf(this.env, this.world, out.to).adopt(
        this.world,
        out.to,
        JSON.stringify(out.dozer),
      );
    } catch (err) {
      console.error("share " + this.key + ": handing over", err);
      this.share.command({ type: "adopt", dozer: out.dozer }, 0);
    }
  }

  broadcast() {
    var share = this.share,
      bytes = share.flush(),
      self = this;

    if (share.feed.due) {
      share.rebase();
      this.sockets.forEach(function (socket) {
        self.sendBase(socket);
      });
      return;
    }
    if (bytes === null) return;
    this.sockets.forEach(function (socket) {
      try {
        socket.send(bytes);
      } catch {
        //gone: its close comes
      }
    });
  }

  //a command from a client: its parts in the other shares first (plan),
  //then here, answered in this share's frame
  async command(text, id) {
    var parts = plan(JSON.parse(text)),
      beyond = [];

    if (parts === null) return;

    for (var i = 0; i < parts.length; i++) {
      var part = parts[i],
        command = part.command,
        last = i === parts.length - 1,
        result = null;

      if (part.beyond) command = Object.assign({}, command, { beyond: beyond });

      if (part.share === this.key)
        result = this.share.command(command, last ? id : 0);
      else
        result = await shareOf(this.env, this.world, part.share).part(
          this.world,
          part.share,
          JSON.stringify(command),
        );
      if (!last && result && Array.isArray(result.cleared))
        beyond.push.apply(beyond, result.cleared);
    }
    this.broadcast();
  }

  /**
   * Another share's: a part of a command over its edge, done here.
   *
   * @returns {Object|null} what it came to, as JSON's worth
   */
  async part(world, key, text) {
    this.world = world;
    this.key = key;
    await this.ready(null);

    var result = this.share.command(JSON.parse(text), 0);

    this.broadcast();

    return result && Array.isArray(result.cleared)
      ? { cleared: result.cleared, cost: result.cost }
      : null;
  }

  //another share's bulldozer, come up to the edge: on from here
  async adopt(world, key, text) {
    this.world = world;
    this.key = key;
    await this.ready(null);
    this.share.command({ type: "adopt", dozer: JSON.parse(text) }, 0);
    this.broadcast();
  }

  //a city's directory (the DO named <city>:home): the save its shares are
  //all cut from - the first given, kept - and the share its city is in
  async first(data) {
    var kept = await this.ctx.storage.get("first");

    if (kept !== undefined) return kept;
    if (data === null) return null;
    await this.ctx.storage.put("first", data);

    return data;
  }

  async home() {
    var kept = await this.ctx.storage.get("first");

    return kept === undefined ? null : shareOfTile(kept.city.tile);
  }

  //nobody connected and no bulldozer out: saved, and let go of till asked
  idle() {
    var share = this.share;

    if (share === null || this.sockets.size > 0) return;
    if (share.world.works.count() > 0 || share.world.works.waitingCount() > 0)
      return;

    clearInterval(this.timer);
    this.timer = null;
    share.close();
    this.share = null;
  }
}
