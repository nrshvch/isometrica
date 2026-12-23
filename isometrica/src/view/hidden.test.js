import { describe, expect, it } from "vitest";
import Hidden from "./hidden";

describe("the tap that hides (2D serviceman toggleLabels)", () => {
  it("a tap on nothing hides, the next brings back", () => {
    var h = new Hidden(),
      told = [];

    h.on((v) => told.push(v));
    h.tap(false, false, false);
    expect(h.hidden).toBe(true);
    h.tap(false, false, false);
    expect(h.hidden).toBe(false);
    expect(told).toEqual([true, false]);
  });

  it("a tap on nothing that lets a building go hides nothing", () => {
    var h = new Hidden();

    h.tap(false, true, false);
    expect(h.hidden).toBe(false);
  });

  it("a tool's tap is the tool's", () => {
    var h = new Hidden();

    h.tap(false, false, true);
    expect(h.hidden).toBe(false);
  });

  it("back with a tap on something, a tool starting, a press off the world", () => {
    var h = new Hidden();

    h.tap(false, false, false);
    h.tap(true, false, false);
    expect(h.hidden).toBe(false);

    h.tap(false, false, false);
    h.busy(false);
    expect(h.hidden).toBe(true);
    h.busy(true);
    expect(h.hidden).toBe(false);

    h.tap(false, false, false);
    h.press();
    expect(h.hidden).toBe(false);
  });

  it("told only on a change; a listener stopped hears no more", () => {
    var h = new Hidden(),
      n = 0,
      stop = h.on(() => n++);

    h.show();
    h.press();
    h.busy(true);
    expect(n).toBe(0);
    h.tap(false, false, false);
    expect(n).toBe(1);
    stop();
    h.show();
    expect(n).toBe(1);
  });

  it("quiet hides for good", () => {
    var h = new Hidden();

    h.quiet();
    h.press();
    h.busy(true);
    h.tap(true, false, false);
    h.tap(false, false, false);
    expect(h.hidden).toBe(true);
  });
});
