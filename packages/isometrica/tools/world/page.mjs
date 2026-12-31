/**
 * What the browser tools share (the lab's test:3d and test:contract,
 * city-sim's play3d, the server's servertest): Playwright, found wherever it is installed, a browser
 * launched, and Math.random seeded so a world comes out the same every run.
 */
import { createRequire } from "node:module";
import { execSync } from "node:child_process";
import path from "node:path";

var require = createRequire(import.meta.url);

/**
 * Playwright: the repository's, if it has one, or the one installed for the
 * machine (cloud sessions come with it) - not a dependency of the repository,
 * for its browsers are a download of their own.
 */
export function playwright() {
  try {
    return require("playwright");
  } catch {
    var root = execSync("npm root -g").toString().trim();

    return require(path.join(root, "playwright"));
  }
}

//Math.random as mulberry32 from a fixed seed, before anything of the page
//runs: a fresh profile founds the same city in the same place every time
//(seed 9: South Peepswell, where every play3d check has its ground - a
//sloped run beside a road; the golden is of it)
export function seeded(seed) {
  return `(function () {
  var s = ${seed | 0};
  Math.random = function () {
    s |= 0;
    s = (s + 0x6d2b79f5) | 0;
    var t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
})();`;
}

export var SEED = seeded(9);

/**
 * A headless Chromium drawing in WebGL on the CPU (SwiftShader): slow, but
 * the same on every machine - or, gpu, on the machine's own GPU (ANGLE's
 * default), for a tool that needs frames drawn as fast as a game's (never
 * for its timings).
 */
export function launch(extraArgs, gpu) {
  return playwright().chromium.launch({
    args: (gpu
      ? ["--use-gl=angle", "--enable-gpu", "--ignore-gpu-blocklist"]
      : [
          "--use-gl=angle",
          "--use-angle=swiftshader",
          "--enable-unsafe-swiftshader",
        ]
    ).concat(extraArgs || []),
  });
}

//the value of a --name=value flag
export function flag(name, dflt) {
  var a = process.argv.find(function (x) {
    return x.indexOf("--" + name + "=") === 0;
  });

  return a ? a.slice(name.length + 3) : dflt;
}
