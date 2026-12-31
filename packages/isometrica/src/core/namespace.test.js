import { afterEach, describe, expect, it } from "vitest";
import namespace from "./namespace.js";

afterEach(function () {
  delete globalThis.NsTestA;
});

describe("namespace", function () {
  it("makes nested objects on the global", function () {
    var ns = namespace("NsTestA.B.C");

    expect(ns).toBe(globalThis.NsTestA.B.C);
  });

  it("returns the same object the second time and keeps what is in it", function () {
    namespace("NsTestA.B").x = 1;
    expect(namespace("NsTestA.B.C")).toBe(globalThis.NsTestA.B.C);
    expect(namespace("NsTestA.B").x).toBe(1);
  });

  it("calls f with the namespace and the global", function () {
    var seen = null;

    namespace("NsTestA.D", function (ns, g) {
      seen = [ns === this, ns === globalThis.NsTestA.D, g === globalThis];
    });
    expect(seen).toEqual([true, true, true]);
  });
});
