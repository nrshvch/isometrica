/**
 * The game's world on a worker (?worker=on): the world as a local server
 * (isometrica core/serve) on the game's rules, which no message could bring
 * it, its frames posted to the page (isometrica-view view/host OnWorker).
 */
import serve from "isometrica/core/serve";
import rules from "city-sim-rules/economy";

var receive = serve(
  function (message, transfer) {
    self.postMessage(message, transfer);
  },
  true,
  rules,
);

self.onmessage = function (e) {
  receive(e.data);
};
