import { afterEach, describe, expect, it, vi } from "vitest";
import Time from "./time.js";

afterEach(function () {
  vi.useRealTimers();
});

describe("Time", function () {
  it("tick measures dt against the wall clock and counts frames", function () {
    vi.useFakeTimers();
    vi.setSystemTime(1000);
    var t = new Time();

    vi.setSystemTime(1016);
    t.tick();
    expect(t.dt).toBe(16);
    expect(t.time).toBe(16);
    expect(t.frame).toBe(1);
    expect(t.gone).toBe(16);
  });

  it("tick caps a stalled frame's dt at 200 ms", function () {
    vi.useFakeTimers();
    vi.setSystemTime(0);
    var t = new Time();

    vi.setSystemTime(5000);
    t.tick();
    expect(t.dt).toBe(200);
    expect(t.time).toBe(200);
  });

  it("tickAt goes by the given clock, first tick has no dt", function () {
    var t = new Time();

    t.tickAt(500, -1);
    expect(t.dt).toBe(0);
    t.tickAt(520, -1);
    expect(t.dt).toBe(20);
    expect(t.gone).toBe(20);
    expect(t.time).toBe(20);
    expect(t.frame).toBe(2);
  });

  it("tickAt caps dt, but gone and time count it all", function () {
    var t = new Time();

    t.tickAt(0, -1);
    t.tickAt(1000, -1);
    expect(t.dt).toBe(200);
    expect(t.gone).toBe(1000);
    expect(t.time).toBe(1000);
  });

  it("tickAt counts dt from when a sleeping world was woken", function () {
    var t = new Time();

    t.tickAt(0, -1);
    t.tickAt(1000, 990);
    expect(t.dt).toBe(10);
    expect(t.gone).toBe(1000);
  });
});
