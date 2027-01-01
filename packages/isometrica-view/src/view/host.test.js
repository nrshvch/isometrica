import { afterEach, describe, expect, it, vi } from "vitest";
import Logic from "isometrica/core/logic";
import { OnWorker } from "./host";

afterEach(() => vi.unstubAllGlobals());

// a worker that is told things as one is: copied, which no function can be
function FakeWorker() {
  this.told = [];
  this.postMessage = (m) => this.told.push(structuredClone(m));
}

describe("the world on a worker", () => {
  it("is asked for with what can be posted, and no more", () => {
    vi.stubGlobal("Worker", FakeWorker);

    var options = {
        tick: 300000,
        saves: "hosttest",
        catchUp: true,
        seed: 7,
        api: "/api",
        initialCity: null,
        storage: null,
        now: () => 1000,
        rules: { tick: function () {} },
      },
      world = new Logic(
        Object.assign({}, options, { rules: undefined, api: null }),
      ),
      host = new OnWorker(world, options, new FakeWorker());

    world.driveBy();
    world.start();
    world.persistence.open("hosttest0001");
    host.open();

    var open = host.worker.told.find((m) => m.type === "open");

    expect(open.options).toEqual({
      tick: 300000,
      saves: "hosttest",
      catchUp: true,
      seed: 7,
    });
    // but that the worker is to have rules of its own
    expect(open.ruled).toBe(true);
    expect(open.opened.id).toBe("hosttest0001");
    // what the page has is the page's still
    expect(typeof options.rules.tick).toBe("function");
  });
});
