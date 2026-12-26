import { describe, expect, it } from "vitest";
import Shade from "./shade";

describe("the relief's shadow", function () {
  it("is asked for again once all of the ground changed, the hour held", function () {
    var asks = [],
      remote = {
        ready: true,
        blocksIn: 0,
        grounds: 0,
        shade: (m) => asks.push(Object.assign(m, { ground: remote.grounds })),
      },
      uniforms = {
        skyReliefA: {},
        skyReliefB: {},
        skyRelief: { value: [0, 0] },
      },
      shade = new Shade({ uniforms }, remote),
      now = 0,
      run = () => {
        for (var i = 0; i < 100; i++)
          shade.update(
            100,
            100,
            40,
            [0.5, 0.5, 0.7],
            null,
            null,
            (now += 50),
            1,
          );
      };

    run();
    remote.onShade(asks[0]);
    run();
    expect(asks.length).toBe(1);
    expect(shade.idle()).toBe(true);
    remote.grounds++;
    expect(shade.idle()).toBe(false);
    run();
    expect(asks.length).toBe(2);
    // one of the ground before last came late
    remote.grounds++;
    remote.onShade(asks[1]);
    run();
    expect(asks.length).toBe(3);
    remote.onShade(asks[2]);
    run();
    expect(asks.length).toBe(3);
    expect(shade.idle()).toBe(true);
  });
});
