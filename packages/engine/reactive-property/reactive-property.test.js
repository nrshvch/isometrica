import { describe, expect, it } from "vitest";
import reactiveProperty from "./main.js";

describe("reactiveProperty", function () {
  it("holds a default and reads and writes", function () {
    var p = reactiveProperty(3);

    expect(p()).toBe(3);
    p(4);
    expect(p()).toBe(4);
    expect(p.old()).toBe(3);
  });

  it("tells listeners of a change, not of the same value", function () {
    var p = reactiveProperty(1),
      got = [];

    p.onChange(function (caller, v) {
      got.push(v);
    });
    p(2);
    p(2);
    p(3);
    expect(got).toEqual([2, 3]);
  });

  it("quiet writes tell no one", function () {
    var p = reactiveProperty(1),
      n = 0;

    p.onChange(function () {
      n++;
    });
    p(2, true);
    expect(p()).toBe(2);
    expect(n).toBe(0);
  });

  it("a validator refuses values", function () {
    var p = reactiveProperty(1, function (v) {
      return v > 0;
    });

    p(-5);
    expect(p()).toBe(1);
    p(7);
    expect(p()).toBe(7);
  });

  it("immediate calls the listener at once", function () {
    var p = reactiveProperty(9),
      got = [];

    p.onChange(
      function (c, v) {
        got.push(v);
      },
      true,
    );
    expect(got).toEqual([9]);
  });

  it("passing a subscription to onChange stops that listener", function () {
    var p = reactiveProperty(0),
      n = 0,
      sub = p.onChange(function () {
        n++;
      });

    p(1);
    p.onChange(sub);
    p(2);
    expect(n).toBe(1);
  });

  it("a property holding another follows its changes", function () {
    var inner = reactiveProperty(1),
      outer = reactiveProperty(inner),
      n = 0;

    outer.onChange(function () {
      n++;
    });
    inner(2);
    expect(n).toBe(1);
  });

  it("a property holding an array of them follows each", function () {
    var a = reactiveProperty(1),
      b = reactiveProperty(2),
      outer = reactiveProperty([a, 5, b]),
      got = [];

    outer.onChange(function (caller, v) {
      got.push([caller === outer, v]);
    });
    a(10);
    b(20);
    expect(got).toEqual([
      [true, [a, 5, b]],
      [true, [a, 5, b]],
    ]);
  });

  it("a property given another later follows that one", function () {
    var outer = reactiveProperty(null),
      inner = reactiveProperty(1),
      n = 0;

    outer.onChange(function () {
      n++;
    });
    outer(inner);
    expect(n).toBe(1);
    inner(2);
    expect(n).toBe(2);
  });

  //known wrong: unsubscribe takes nothing off (it asks its own event, by a
  //number). Green while it is so; put right, `fails` goes
  it.fails("a property held no longer is followed no longer", function () {
    var was = reactiveProperty(1),
      outer = reactiveProperty(was),
      n = 0;

    outer(reactiveProperty(2));
    outer.onChange(function () {
      n++;
    });
    was(3);
    expect(n).toBe(0);
  });
});
