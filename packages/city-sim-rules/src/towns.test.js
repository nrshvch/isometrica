/**
 * Two towns on the ground players stand on, a tick at a time: the money, the
 * people and who of them works where, what the city is told it earns and what
 * its buildings go without, held by value (fixtures/townpins) - every tick of
 * it hashed, and a line of it to read every so often. And the frames such a town
 * goes out in: from the page's server, a worker's and its shares'.
 */
import { Buffer } from "node:buffer";
import { deserialize, serialize } from "node:v8";
import { describe, expect, it } from "vitest";
import Mirror from "isometrica/core/mirror";
import Server from "isometrica/core/server";
import ShareHub from "isometrica/core/sharehub";
import Terrain from "isometrica/core/terrain";
import serve from "isometrica/core/serve";
import {
  COAST,
  away,
  booksOf,
  coastPlan,
  emptied,
  foundPlan,
  foundTown,
  play,
} from "../fixtures/towns";
import { DAY, hash, opened, options } from "../fixtures/play";
import { FRAMES, TOWNS } from "../fixtures/townpins";
import { citiesOf, newWorld as made } from "./world";
import { worldOptions } from "./index";

// played, then on after it was away in every way it can be
function story(world, plan, seconds) {
  var is = [],
    all = [];

  function each(city, second, done) {
    var b = booksOf(city);

    all.push(b.all);
    if (done.length) is.push(second + " " + done.join(", "));
    if (second % 30 === 0) is.push(second + " " + b.line);
  }
  function say(what) {
    var b = booksOf(citiesOf(world).getCities()[0]);

    all.push(b.all);
    is.push(what + " " + b.line);
  }

  play(world, plan, seconds, each);
  world.away(90500);
  say("away 90 s:");

  var back = away(world, 200000);

  world.pause();
  world = back;
  say("opened 200 s later, " + JSON.stringify(back.persistence.caughtUp) + ":");
  play(world, {}, 20, each);
  world.pause();
  is.push("every tick " + hash(all.join("\n")));
  is.push("save " + hash(world.persistence.snapshot()));

  return is;
}

describe("towns on the Earth, tick by tick", function () {
  it("a generated one, its people moving in", function () {
    var world = opened(emptied(COAST)),
      tile = citiesOf(world).getCities()[0].tile();

    expect(story(world, coastPlan(tile), 540)).toEqual(TOWNS.opened);
  });

  it("one founded and built by hand", function () {
    var world = foundTown(),
      tile = citiesOf(world).getCities()[0].tile();

    expect(story(world, foundPlan(tile), 700)).toEqual(TOWNS.founded);
  });
});

describe("the frames a town goes out in, to the byte", function () {
  var data = null,
    SENT = { 0: 0, 2: 1, 3: 2, 4: 3, 20: 4, 40: 5 };

  // what is sent, by the second
  function sent(tile) {
    return [
      { type: "build", code: 4013, tile: Terrain.off(tile, 0, -14) },
      { type: "clear", tiles: [Terrain.off(tile, -4, 0)] },
      { type: "terraform", tiles: [Terrain.off(tile, 0, -40)], direction: 1 },
      // (not the money for it)
      { type: "terraform", tiles: [Terrain.off(tile, 0, -41)], direction: 1 },
      { type: "fire", tile: Terrain.off(tile, 2, 0) },
      { type: "explode", tile: Terrain.off(tile, 3, 0) },
    ];
  }

  function copied() {
    var world = opened(data);

    world.persistence.halt();

    return world;
  }

  // the frames a server sends, told run and command as core/serve is (receive),
  // played on a copy
  function served(receive, frames, copy) {
    var mirror = new Mirror(copy, false),
      commands = sent(citiesOf(copy).getCities()[0].tile()),
      out = [],
      answers = [];

    function take() {
      for (var bytes of frames.splice(0)) {
        out.push(Buffer.from(bytes).toString("base64"));
        mirror.apply(bytes);
      }
    }

    take();
    for (var ms = 0; ms < 60000; ms += 100) {
      var n = ms % 1000 === 0 ? SENT[ms / 1000] : undefined;

      if (n !== undefined) {
        mirror.waiting.set(n + 1, (r) => answers.push(r ? r.error : r));
        receive({
          type: "command",
          id: n + 1,
          text: JSON.stringify(commands[n]),
        });
        take();
      }
      receive({ type: "run", ms: ms === 30000 ? 20000 : 100 });
      take();
    }
    expect(mirror.diverged).toBe(0);

    return out.length + " " + hash(out.join("\n")) + ", answers " + answers;
  }

  it("the page's own server", function () {
    data = emptied(COAST);

    var server = new Server(copied()),
      frames = [];

    function flush() {
      if (server.flush() !== null) frames.push(server.writer.copy());
    }

    flush();
    expect(
      served(
        function (m) {
          if (m.type === "run") server.run(m.ms);
          else server.receive(m.text, m.id);
          flush();
        },
        frames,
        copied(),
      ),
    ).toBe(FRAMES.served);
  });

  // what goes to a worker goes as it is copied to one: no function does
  it("the server on a worker", function () {
    var frames = [],
      saves = [],
      copy = copied(),
      through = (m) => deserialize(serialize(m)),
      receive = serve(
        function (m) {
          if (m.type === "frame") frames.push(through(m).bytes);
          if (m.type === "check") saves.push(m.save);
        },
        false,
        made,
      ),
      send = (m) => receive(through(m));

    send({
      type: "open",
      options: worldOptions(),
      opened: copy.persistence.opened,
    });
    expect(served(send, frames, copy)).toBe(FRAMES.served);
    send({ type: "check", id: 1 });
    send({ type: "close" });
    expect(hash(saves[0])).toBe(FRAMES.save);
  });

  it("its shares", function () {
    var whole = opened(data).persistence.snapshot(),
      at = 0,
      hub = new ShareHub(
        options(() => DAY + at),
        made,
        () => DAY + at,
      ),
      out = [],
      tile = whole.city.tile,
      who;

    hub.open(whole);
    who = hub.connect(function (m) {
      if (m.type === "base") m.frames.forEach((bytes) => out.push(bytes));
      if (m.type === "frame") out.push(m.share, m.bytes);
    });
    hub.receive(who, { type: "subscribe", added: hub.keys() });
    for (; at < 60000; at += 100) {
      var n = at % 1000 === 0 ? SENT[at / 1000] : undefined;

      if (n !== undefined)
        hub.receive(who, {
          type: "command",
          n: n + 1,
          text: JSON.stringify(sent(tile)[n]),
        });
      hub.run(100);
    }
    hub.close();
    expect(
      hub.keys().length +
        " shares, " +
        hash(
          out
            .map((f) =>
              typeof f === "number" ? f : Buffer.from(f).toString("base64"),
            )
            .join("\n"),
        ),
    ).toBe(FRAMES.shares);
  });
});
