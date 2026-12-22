import { describe, expect, it } from "vitest";
import Jobs from "./index.js";

function make(options) {
  var posted = [],
    jobs = new Jobs(function (worker, key, what) {
      posted.push([worker, key, what]);
    }, options);

  return { jobs: jobs, posted: posted };
}

describe("Jobs", function () {
  it("sends the most urgent first, so many in flight", function () {
    var m = make({ flight: 2 });

    m.jobs.ask(1, 5, "a");
    m.jobs.ask(2, 1, "b");
    m.jobs.ask(3, 3, "c");
    expect(m.jobs.pump()).toBe(2);
    expect(m.posted).toEqual([
      [0, 2, "b"],
      [0, 3, "c"],
    ]);
    expect(m.jobs.waiting).toBe(1);
    expect(m.jobs.flying).toBe(2);
    expect(m.jobs.pump()).toBe(0);
    expect(m.jobs.done(2)).toBe(true);
    expect(m.jobs.pump()).toBe(1);
    expect(m.posted[2]).toEqual([0, 1, "a"]);
  });

  it("what waits can be moved or dropped, what flies stays", function () {
    var m = make({ flight: 1 });

    m.jobs.ask(1, 1, "a");
    m.jobs.pump();
    m.jobs.ask(1, 9, "again");
    expect(m.jobs.waiting).toBe(0);
    m.jobs.ask(2, 5, "b");
    m.jobs.ask(3, 6, "c");
    m.jobs.ask(3, 2, "c2");
    expect(m.jobs.drop(2)).toBe(true);
    expect(m.jobs.drop(1)).toBe(false);
    expect(m.jobs.has(1)).toBe(true);
    expect(m.jobs.flies(1)).toBe(true);
    expect(m.jobs.has(2)).toBe(false);
    m.jobs.done(1);
    m.jobs.pump();
    expect(m.posted[1]).toEqual([0, 3, "c2"]);
    expect(m.jobs.done(7)).toBe(false);
  });

  it("prunes what waits by a rule", function () {
    var m = make({ flight: 1 });

    m.jobs.ask(1, 1, "old");
    m.jobs.pump();
    m.jobs.ask(2, 2, "old");
    m.jobs.ask(3, 3, "new");
    expect(
      m.jobs.prune(function (key, what) {
        return what === "new";
      }),
    ).toBe(1);
    expect(m.jobs.has(2)).toBe(false);
    expect(m.jobs.has(3)).toBe(true);
    expect(m.jobs.flies(1)).toBe(true);
  });

  it("shares the work between workers, the least loaded next", function () {
    var m = make({ workers: 2, flight: 2 });

    for (var k = 0; k < 6; k++) m.jobs.ask(k, k, k);
    expect(m.jobs.pump()).toBe(4);
    expect(
      m.posted.map(function (p) {
        return p[0];
      }),
    ).toEqual([0, 1, 0, 1]);
    m.jobs.done(1);
    m.jobs.pump();
    expect(m.posted[4]).toEqual([1, 4, 4]);
    m.jobs.clear();
    expect(m.jobs.waiting).toBe(0);
    expect(m.jobs.flying).toBe(4);
  });
});
