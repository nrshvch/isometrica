import { makeEarth } from "./earth.js";
import { workBlock } from "./ground.js";

//Terragen's ground blocks worked out off the page's thread (client/
//groundahead.js): the page's Earth first (its data(), posted once it is
//made: terragen/index), then a block a message.

var earth = null;

self.onmessage = function (e) {
  if (e.data.earth) {
    earth = makeEarth(e.data.earth);
    return;
  }

  var bx = e.data.bx,
    by = e.data.by;

  var b = workBlock(earth, bx, by);

  self.postMessage({ bx: bx, by: by, b: b }, [b.buffer]);
};
