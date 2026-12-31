import { describe, expect, it } from "vitest";
import Emitter from "./index.js";
import Events from "./events.js";

describe("events", function () {
  it("calls a handler with sender, args and data, in order", function () {
    var host = {},
      log = [];

    Events.on(
      host,
      "go",
      function (s, a, d) {
        log.push(["a", s === host, a, d]);
      },
      "data",
    );
    Events.on(host, "go", function () {
      log.push("b");
    });
    Events.fire(host, "go", 5);
    expect(log).toEqual([["a", true, 5, "data"], "b"]);
  });

  it("fires an explicit sender and args", function () {
    var host = {},
      got = null;

    Events.on(host, "go", function (s, a) {
      got = [s, a];
    });
    Events.fire(host, "go", "me", "args");
    expect(got).toEqual(["me", "args"]);
  });

  it("off by handler and by subscription stops calls", function () {
    var host = {},
      n = 0,
      h = function () {
        n++;
      },
      sub = Events.on(host, "x", function () {
        n += 10;
      });

    Events.on(host, "x", h);
    expect(Events.off(host, "x", h)).toBe(true);
    expect(Events.off(host, "x", sub)).toBe(true);
    Events.fire(host, "x");
    expect(n).toBe(0);
    expect(Events.off(host, "nothing", h)).toBe(false);
  });

  it("once runs one time", function () {
    var host = {},
      n = 0;

    Events.once(host, "x", function () {
      n++;
    });
    Events.fire(host, "x");
    Events.fire(host, "x");
    expect(n).toBe(1);
  });

  it("firing an event nobody listens to does nothing", function () {
    expect(function () {
      Events.fire({}, "none", 1);
    }).not.toThrow();
  });

  it("a handler that is not a function throws", function () {
    expect(function () {
      Events.on({}, "x", 5);
    }).toThrow();
  });

  it("a handler may unsubscribe another while firing", function () {
    var host = {},
      log = [],
      second = function () {
        log.push("second");
      };

    Events.on(host, "x", function () {
      log.push("first");
      Events.off(host, "x", second);
    });
    Events.on(host, "x", second);
    Events.fire(host, "x");
    Events.fire(host, "x");
    expect(log).toEqual(["first", "first"]);
  });

  it("holds nothing of a listener gone: taken off, or once and done", function () {
    var host = {},
      h = function () {},
      event;

    for (var i = 0; i < 100; i++) {
      Events.off(host, "x", Events.on(host, "x", h));
      Events.on(host, "x", h);
      Events.off(host, "x", h);
      Events.once(host, "x", h);
      Events.fire(host, "x");
    }
    //the last once left its place as it was fired: gone at the next
    Events.fire(host, "x");
    event = host._events.x;
    expect(event._subsArr).toEqual([]);
    expect(Object.keys(event._subs)).toEqual([]);
  });

  it("closes the gaps of those gone, and of nobody else", function () {
    var host = {},
      log = [],
      subs = [0, 1, 2, 3, 4, 5].map(function (n) {
        return Events.on(host, "x", function () {
          log.push(n);
        });
      });

    Events.off(host, "x", subs[1]);
    Events.off(host, "x", subs[3]);
    Events.fire(host, "x");
    log = [];
    Events.fire(host, "x");
    expect(log).toEqual([0, 2, 4, 5]);
    expect(host._events.x._subsArr.length).toBe(4);
  });

  it("a once is off before it is called: fired again from it, it is not", function () {
    var host = {},
      n = 0,
      off = null,
      sub = Events.once(host, "x", function () {
        if (++n > 1) return;
        off = Events.off(host, "x", sub);
        Events.fire(host, "x");
      });

    Events.fire(host, "x");
    expect(n).toBe(1);
    expect(off).toBe(false);
  });

  it("a listener put on while firing waits for the next", function () {
    var host = {},
      log = [];

    Events.once(host, "x", function () {
      log.push("first");
      Events.on(host, "x", function () {
        log.push("late");
      });
    });
    Events.fire(host, "x");
    expect(log).toEqual(["first"]);
    Events.fire(host, "x");
    expect(log).toEqual(["first", "late"]);
  });

  //known wrong: the event fired again by a listener closes the gaps of those
  //gone under the one still going, which then passes the next one over. Green
  //while it is so; put right, `fails` goes
  it.fails(
    "fired again from a listener, every listener hears both",
    function () {
      var host = {},
        again = true,
        heard = 0;

      Events.once(host, "x", function () {});
      Events.on(host, "x", function () {
        if (!again) return;
        again = false;
        Events.fire(host, "x");
      });
      Events.on(host, "x", function () {
        heard++;
      });
      Events.fire(host, "x");
      expect(heard).toBe(2);
    },
  );

  it("the callable event subscribes, fires and unsubscribes", function () {
    function Thing() {}
    Thing.prototype.changed = Events.event("changed");

    var t = new Thing(),
      got = [],
      sub = t.changed(function (s, a) {
        got.push(a);
      });

    t.changed(t, 1);
    t.changed(sub);
    t.changed(t, 2);
    expect(got).toEqual([1]);
  });

  it("the emitter's own calls take any object: on, fire, off", function () {
    var host = {},
      got = [],
      h = function (s, a, d) {
        got.push([s === host, a, d]);
      },
      sub = Emitter.on(host, "a", h, "data");

    Emitter.fire(host, "a", 1);
    expect(Emitter.off(host, "a", sub)).toBe(true);
    Emitter.fire(host, "a", 2);
    Emitter.on(host, "a", h);
    expect(Emitter.unsubscribe(host, "a", h)).toBe(true);
    Emitter.fire(host, "a", 3);
    expect(got).toEqual([[true, 1, "data"]]);
  });

  it("the emitter's own once runs one time", function () {
    var host = {},
      got = [];

    Emitter.once(host, "a", function (s, a) {
      got.push(a);
    });
    Emitter.fire(host, "a", 1);
    Emitter.fire(host, "a", 2);
    expect(got).toEqual([1]);
  });

  it("the emitter's event is a method of a class; bare, the event", function () {
    function Thing() {}
    Thing.prototype.changed = Emitter.event("changed");

    var t = new Thing(),
      got = [],
      h = function (s, a) {
        got.push([s, a]);
      };

    t.changed(h);
    t.changed("me", 1);
    expect(t.changed().off(h)).toBe(true);
    t.changed("me", 2);
    expect(got).toEqual([["me", 1]]);
  });

  it("an instance takes a listener off", function () {
    var e = new Emitter(),
      n = 0,
      h = function () {
        n++;
      };

    e.addListener("a", h);
    expect(e.removeListener("a", h)).toBe(true);
    e.emit("a");
    expect(n).toBe(0);
  });

  it("the emitter facade works on instances", function () {
    var e = new Emitter(),
      got = [];

    e.addListener("a", function (s, a) {
      got.push(a);
    });
    e.emit("a", 1);
    e.emit("a", 2);
    expect(got).toEqual([1, 2]);
  });

  it("the emitter facade's once runs one time", function () {
    var e = new Emitter(),
      got = [];

    e.once("a", function (s, a) {
      got.push("once" + a);
    });
    e.emit("a", 1);
    e.emit("a", 2);
    expect(got).toEqual(["once1"]);
  });
});
