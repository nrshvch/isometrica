/**
 * The GPU bench's server (npm run perf:gpu): serves the built page, hands
 * it its plan, holds one lease a tag (a browser that opens the page twice
 * would halve every number - measuring.md), samples the browser's
 * processes' CPU when the page asks (/cpu), and takes its result (/result)
 * or failure (/fail). A watchdog fails a tag whose page goes quiet - hidden,
 * covered or stalled - instead of waiting. Listens on every interface and
 * says a LAN URL, for a phone.
 */
import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

var TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".map": "application/json",
};

//a page quiet this long has failed: no lease yet, no beat, no idle end
var LOAD_MS = 90000,
  QUIET_MS = 20000;

export function lanAddress() {
  var nets = os.networkInterfaces();

  for (var name in nets)
    for (var a of nets[name])
      if (a.family === "IPv4" && !a.internal) return a.address;

  return null;
}

/**
 * @param root the built page's directory
 * @param plan(tag) the page's plan
 * @returns {port, url(tag), lan(tag), phase(tag), expect(tag, {sample,
 *          cpuBetween, idleMs, loadMs}) → Promise of {result} or {error},
 *          cancel(tag, why), close()}
 */
export function start(root, plan) {
  //tag -> {id, last, quietMs, sample, cpuBetween, cpuStart, hello, resolve}
  var waiting = new Map(),
    server,
    watchdog;

  function finish(tag, outcome) {
    var w = waiting.get(tag);

    if (!w) return;
    waiting.delete(tag);
    outcome.hello = w.hello;
    w.resolve(outcome);
  }

  function send(res, code, body) {
    res.writeHead(code, {
      "content-type": "application/json",
      "cache-control": "no-store",
    });
    res.end(JSON.stringify(body));
  }

  function read(req) {
    return new Promise(function (resolve) {
      var chunks = [];

      req.on("data", function (c) {
        chunks.push(c);
      });
      req.on("end", function () {
        var text = Buffer.concat(chunks).toString("utf8");

        try {
          resolve(text ? JSON.parse(text) : {});
        } catch {
          resolve({ unparsed: text.slice(0, 2000) });
        }
      });
    });
  }

  function serveFile(res, pathname) {
    var file = path.join(root, pathname === "/" ? "index.html" : pathname);

    if (!file.startsWith(root) || !fs.existsSync(file)) {
      res.writeHead(404);
      res.end("not found");
      return;
    }
    res.writeHead(200, {
      "content-type": TYPES[path.extname(file)] || "application/octet-stream",
      "cache-control": "no-store",
    });
    fs.createReadStream(file).pipe(res);
  }

  async function handle(req, res) {
    var u = new URL(req.url, "http://localhost"),
      route = u.pathname.slice(1),
      tag = (u.searchParams.get("tag") || "").replace(/[^a-z0-9-]/gi, ""),
      id = u.searchParams.get("id") || "",
      w = waiting.get(tag);

    if (req.method === "GET" && route === "plan") return send(res, 200, plan(tag));
    if (req.method !== "POST") return serveFile(res, u.pathname);

    var body = await read(req);

    if (route === "lease") {
      if (!w) return send(res, 409, { error: "no run waits for " + tag });
      if (w.id !== null && w.id !== id)
        return send(res, 409, { error: tag + " is leased to another page" });
      w.id = id;
      w.last = Date.now();
      w.quietMs = QUIET_MS;
      return send(res, 200, { ok: true });
    }
    //everything else only from the page holding the lease
    if (!w || w.id !== id) return send(res, 409, { error: "not the lease" });
    w.last = Date.now();

    if (route === "beat") {
      w.phase = u.searchParams.get("phase") || "";
      return send(res, 200, { ok: true });
    }
    if (route === "hello") {
      w.hello = body;
      return send(res, 200, { ok: true });
    }
    if (route === "cpu") {
      var mark = u.searchParams.get("mark"),
        s;

      try {
        s = w.sample();
      } catch (e) {
        return send(res, 500, { error: "cpu sample: " + e.message });
      }
      w.last = Date.now();
      if (mark === "start") {
        w.cpuStart = s;
        //no beats while idle: quiet as long as the idle phase, and more
        w.quietMs = w.idleMs + QUIET_MS;
        return send(res, 200, { at: s.at, processes: s.procs.length });
      }
      w.quietMs = QUIET_MS;
      if (!w.cpuStart) return send(res, 400, { error: "no cpu start" });
      if (w.cpuStart.procs.length === 0)
        return send(res, 200, {
          unmeasured: "the browser's processes cannot be told apart",
        });
      return send(res, 200, w.cpuBetween(w.cpuStart, s));
    }
    if (route === "result") {
      send(res, 200, { ok: true });
      return finish(tag, { result: body });
    }
    if (route === "fail") {
      send(res, 200, { ok: true });
      return finish(tag, {
        error: body.error || "failed",
        stack: body.stack || null,
      });
    }

    return send(res, 404, { error: "no route " + route });
  }

  server = http.createServer(function (req, res) {
    handle(req, res).catch(function (e) {
      try {
        send(res, 500, { error: String(e) });
      } catch {
        //the connection went
      }
    });
  });
  server.listen(0, "0.0.0.0");

  watchdog = setInterval(function () {
    var now = Date.now();

    waiting.forEach(function (w, tag) {
      if (now - w.last > w.quietMs)
        finish(tag, {
          error:
            (w.id === null
              ? "the page never took the lease"
              : "the page went quiet (hidden, covered or stalled)") +
            " - nothing for " +
            Math.round((now - w.last) / 1000) +
            " s" +
            (w.phase ? ", last at " + w.phase : ""),
        });
    });
  }, 1000);

  return new Promise(function (resolve) {
    server.on("listening", function () {
      var port = server.address().port,
        lan = lanAddress();

      resolve({
        port: port,
        url: function (tag) {
          return "http://127.0.0.1:" + port + "/?tag=" + tag;
        },
        lan: function (tag) {
          return lan ? "http://" + lan + ":" + port + "/?tag=" + tag : null;
        },
        phase: function (tag) {
          var w = waiting.get(tag);

          return w ? w.phase || (w.id ? "started" : "loading") : null;
        },
        expect: function (tag, how) {
          return new Promise(function (done) {
            waiting.set(tag, {
              id: null,
              last: Date.now(),
              quietMs: how.loadMs || LOAD_MS,
              idleMs: how.idleMs,
              sample: how.sample,
              cpuBetween: how.cpuBetween,
              cpuStart: null,
              hello: null,
              phase: "",
              resolve: done,
            });
          });
        },
        cancel: function (tag, why) {
          finish(tag, { error: why });
        },
        close: function () {
          clearInterval(watchdog);
          server.closeAllConnections();
          server.close();
        },
      });
    });
  });
}
