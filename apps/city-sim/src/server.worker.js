/**
 * The game's world on a worker (?worker=on): the world as a local server
 * (isometrica core/serve), made as the game makes it, which no message could
 * bring it, its frames posted to the page (isometrica-view view/host OnWorker).
 */
import serve from "isometrica/core/serve";
import { newWorld } from "city-sim-rules/world";

var receive = serve(
  function (message, transfer) {
    self.postMessage(message, transfer);
  },
  true,
  newWorld,
);

self.onmessage = function (e) {
  receive(e.data);
};
