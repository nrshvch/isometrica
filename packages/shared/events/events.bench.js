import { test } from "vitest";
import Events from "./index.js";

var LISTENERS = 8,
  host = { n: 0 },
  quiet = {};

function add(sender, args) {
  sender.n += args;
}

for (var i = 0; i < LISTENERS; i++) Events.on(host, "go", add);

test("events", async function ({ bench }) {
  await bench.compare(
    bench("fire, 8 listeners, 1000 times", function () {
      for (var i = 0; i < 1000; i++) Events.fire(host, "go", i);
    }),
    bench("the functions called straight, 8 of them, 1000 times", function () {
      for (var i = 0; i < 1000; i++)
        for (var k = 0; k < LISTENERS; k++) add(host, i);
    }),
    bench("fire, nobody listens, 1000 times", function () {
      for (var i = 0; i < 1000; i++) Events.fire(quiet, "go", i);
    }),
    //(a listener gone leaves a hole until the event is fired)
    bench("on, fire and off, 1000 times", function () {
      for (var i = 0; i < 1000; i++) {
        var sub = Events.on(host, "come", add);

        Events.fire(host, "come", i);
        Events.off(host, "come", sub);
      }
    }),
  );
});
