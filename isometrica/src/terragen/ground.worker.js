import { makeEarth } from "./earth.js";
import { workBlock } from "./ground.js";

//Terragen's ground blocks worked out off the page's thread (client/
//groundahead.js): the same Earth made here as the worker starts (while
//the page makes its own, terragen/index), a block a message.

var earth = makeEarth();

self.onmessage = function (e) {
  var bx = e.data.bx,
    by = e.data.by;

  var b = workBlock(earth, bx, by);

  self.postMessage({ bx: bx, by: by, b: b }, [b.buffer]);
};
