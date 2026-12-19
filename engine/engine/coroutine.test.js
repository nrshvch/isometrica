import { afterEach, describe, expect, it, vi } from "vitest";
import Coroutine from "./coroutine.js";

afterEach(function () {
  vi.useRealTimers();
});

describe("Coroutine", function () {
  it("runs at once, then after the delay it returned", function () {
    vi.useFakeTimers();
    var n = 0;

    Coroutine.startCoroutine(function () {
      n++;
      return 100;
    });
    expect(n).toBe(1);
    vi.advanceTimersByTime(99);
    expect(n).toBe(1);
    vi.advanceTimersByTime(1);
    expect(n).toBe(2);
  });

  it("a negative return ends it", function () {
    vi.useFakeTimers();
    var n = 0;

    Coroutine.startCoroutine(function () {
      n++;
      return n < 3 ? 10 : -1;
    });
    vi.advanceTimersByTime(1000);
    expect(n).toBe(3);
  });

  it("passes the extra arguments", function () {
    var got = null;

    Coroutine.startCoroutine(
      function (a, b) {
        got = [a, b];
        return -1;
      },
      1,
      2,
    );
    expect(got).toEqual([1, 2]);
  });

  it("stopCoroutine cancels the next call", function () {
    vi.useFakeTimers();
    var n = 0,
      id = Coroutine.startCoroutine(function () {
        n++;
        return 10;
      });

    Coroutine.stopCoroutine(id);
    vi.advanceTimersByTime(100);
    expect(n).toBe(1);
  });
});
