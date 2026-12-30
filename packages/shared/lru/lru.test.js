import { describe, expect, it } from "vitest";
import Lru from "./index.js";

describe("Lru", function () {
  it("keeps to its budget, the least recently used going first", function () {
    var gone = [],
      l = new Lru(100, function (key, value) {
        gone.push([key, value]);
      });

    expect(l.set(1, "a", 40)).toBe(true);
    l.set(2, "b", 40);
    l.set(3, "c", 40);
    expect(gone).toEqual([[1, "a"]]);
    expect(l.bytes).toBe(80);
    expect(l.size).toBe(2);
    expect(l.has(1)).toBe(false);
    expect(l.get(1)).toBe(undefined);
  });

  it("a get makes a key the most recent, a peek does not", function () {
    var gone = [],
      l = new Lru(100, function (key) {
        gone.push(key);
      });

    l.set(1, "a", 40);
    l.set(2, "b", 40);
    expect(l.get(1)).toBe("a");
    l.set(3, "c", 40);
    expect(gone).toEqual([2]);
    expect(l.peek(1)).toBe("a");
    l.set(4, "d", 40);
    expect(gone).toEqual([2, 1]);
  });

  it("a key set again weighs what it weighs now, untold", function () {
    var gone = [],
      l = new Lru(100, function (key) {
        gone.push(key);
      });

    l.set(1, "a", 90);
    l.set(1, "b", 10);
    expect(l.bytes).toBe(10);
    expect(l.get(1)).toBe("b");
    expect(gone).toEqual([]);
  });

  it("does not keep what is heavier than the budget", function () {
    var l = new Lru(100);

    l.set(1, "a", 50);
    expect(l.set(2, "b", 101)).toBe(false);
    expect(l.has(2)).toBe(false);
    expect(l.get(1)).toBe("a");
    expect(l.set(1, "big", 101)).toBe(false);
    expect(l.has(1)).toBe(false);
    expect(l.bytes).toBe(0);
  });

  it("delete, trim and clear keep the count of bytes", function () {
    var gone = [],
      l = new Lru(100, function (key) {
        gone.push(key);
      });

    l.set(1, "a", 30);
    l.set(2, "b", 30);
    l.set(3, "c", 30);
    expect(l.delete(2)).toBe(true);
    expect(l.delete(2)).toBe(false);
    expect(l.bytes).toBe(60);
    expect(gone).toEqual([]);
    l.trim(30);
    expect(gone).toEqual([1]);
    expect(l.bytes).toBe(30);
    l.clear();
    expect(l.bytes).toBe(0);
    expect(l.size).toBe(0);
  });
});
