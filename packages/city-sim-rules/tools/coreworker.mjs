/**
 * The world as a local server on a thread of its own (core/serve), as the
 * game has it on a Web Worker: what test:core sends it the protocol over.
 */
import { parentPort, workerData } from "node:worker_threads";
import { loader } from "isometrica/tools/coreloader";
import { gameIn } from "./world.mjs";

var server = await loader(),
  // on the Earth, if the test's world is (coretest --earth)
  earth =
    workerData?.earth &&
    (await server.ssrLoadModule("/src/land/index.js")).useTerragen(),
  serve = (await server.ssrLoadModule("/src/core/serve.js")).default,
  receive = serve(
    function (message, transfer) {
      parentPort.postMessage(message, transfer);
    },
    false,
    (await gameIn(server)).newWorld,
  );

parentPort.on("message", function (m) {
  if (m.type === "quit") {
    receive({ type: "close" });
    server.close().then(function () {
      process.exit(0);
    });
    return;
  }
  receive(m);
});
parentPort.postMessage({ type: "ready", earth: !!earth });
