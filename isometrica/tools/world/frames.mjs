/**
 * What the world asks of the engine's loop while nobody touches it: with the
 * engine's flags as a game starts with them (its defaults; --flags=a,b for
 * exactly those, ?engine=), the camera still, for --seconds (10) - frames
 * asked for a second by each source (engine Game#asked; client/frames), the
 * world's changes by who made them, and the frames, rAF wakeups and timers
 * there were. By day, at night (the day going by, the clock at 23:00), in
 * rain, zoomed out (0.5), and looking at the wild beyond the city (no car in
 * sight), on a city generated from a fixed seed (--city=town|city|
 * metropolis). Headless Chromium on SwiftShader draws a frame or two a
 * second, so what was drawn saturates: "wants" is the frames a second the
 * loop would draw by what was asked after each frame (the soonest wanted, a
 * standing rate's own interval; the fps cap at most) - all of it, and each
 * source's - a model, skewed for what asks by its own clock. --gpu draws on
 * the machine's GPU, fast enough for the frames counted to be the game's
 * own. The counts hold, never the times. Skill rendering, camera.md
 * (Frames); engine/perf/steps/04-idle, 06-fewer-asks.
 *
 *   node tools/world/frames.mjs <url> [--city=town] [--seconds=10]
 *        [--flags=a,b] [--only=day,night,rain,out,wild] [--gpu]
 */
import { args, flag, launch, openWorld } from "./page.mjs";

var [url] = args(),
  seconds = +flag("seconds", 10),
  size = flag("city", "town"),
  flags = flag("flags", null),
  only = flag("only", "day,night,rain,out,wild").split(",");

if (!url) {
  console.log(
    "node tools/world/frames.mjs <url> [--city=town] [--seconds=10] [--flags=a,b] [--only=day,night,rain,out,wild] [--gpu]",
  );
  process.exit(2);
}

//each case: what is done to the page before it is counted
var CASES = {
  day: "",
  //the day going by, held at 23:00
  night:
    "vkaria.lighting.dayNight = true; vkaria.lighting.shownHour = function () { return 23; };",
  //the weather held at rain (client/weather is off in the game for now)
  rain: "Isometrica.Client.Weather.at = function () { return { cloud: 0.95, fog: 0.3, rain: 0.7, storm: 0, wind: 1.3, wet: 0.88, kind: 'rain', name: 'Rain' }; };",
  //zoomed out to the furthest the game goes
  out: "vkaria.camera.cameraScript.zoom(0.5);",
  //the camera ten chunks on, over the wild beyond the town: no car in sight
  wild: "var C = Isometrica.Client.Config, p = vkaria.camera.transform.getPosition([]); vkaria.camera.cameraScript.lookAt(p[0] + 10 * C.chunkSize * C.tileSize, p[2]);",
};

//after each frame drawn, what the loop would wait for the next: the soonest
//any source wants one (a standing rate by its own interval), the cap at the
//least - summed, with how many frames wanted one, all and by source: frames
//a second as the share of frames that want one over the mean wait (rate)
var WANTS = `(function () {
  var g = vkaria.game, gr = g.graphics, render = gr.render,
    w = (window.__wants = { frames: 0, all: { n: 0, ms: 0 }, by: {} });

  gr.render = function () {
    var r = render.apply(this, arguments),
      least = 1000 / g.fps,
      soonest = Infinity;

    for (var i = 0; i < g.sourceNames.length; i++) {
      var d = g.sourcePending[i] - g.frameAt;

      if (g.sourceRate[i] > 0) d = Math.min(d, 1000 / g.sourceRate[i]);
      if (d === Infinity) continue;
      d = Math.max(least, d);
      soonest = Math.min(soonest, d);
      var by = (w.by[g.sourceNames[i]] = w.by[g.sourceNames[i]] || { n: 0, ms: 0 });
      by.n++;
      by.ms += d;
    }
    w.frames++;
    if (soonest < Infinity) {
      w.all.n++;
      w.all.ms += soonest;
    }

    return r;
  };
})()`;

function delta(a, b) {
  var out = {};

  for (var k in b) out[k] = b[k] - (a[k] || 0);
  return out;
}

var browser = await launch([], process.argv.includes("--gpu")),
  rows = [];

for (var name of only) {
  if (!(name in CASES)) throw new Error("frames.mjs: no case " + name);

  var page = await openWorld(
    browser,
    url,
    20000,
    size === "none"
      ? null
      : { id: "frames", size: size, seed: 7, near: [32768, 27000] },
    flags === null ? "" : "&engine=" + flags,
  );

  await page.evaluate(CASES[name]);
  //settled into it: what it set off drawn, the pictures painted
  await page.waitForTimeout(5000);
  await page.evaluate(WANTS);

  var t0 = await page.evaluate(
    "({ asked: vkaria.game.asked(), at: performance.now(), fps: vkaria.game.fps })",
  );

  await page.waitForTimeout(seconds * 1000);

  var t1 = await page.evaluate(
      "({ asked: vkaria.game.asked(), at: performance.now(), fps: vkaria.game.fps, drivers: vkaria.carman.traffic.drivers.length, views: vkaria.carman.cars.length, wants: window.__wants })",
    ),
    s = (t1.at - t0.at) / 1000,
    sources = delta(t0.asked.sources, t1.asked.sources),
    changes = delta(t0.asked.changes, t1.asked.changes);

  rows.push({
    name: name,
    seconds: s,
    fps: t1.fps,
    frames: (t1.asked.frames - t0.asked.frames) / s,
    wakeups: (t1.asked.wakeups - t0.asked.wakeups) / s,
    timers: (t1.asked.timers - t0.asked.timers) / s,
    drivers: t1.drivers,
    views: t1.views,
    wants: t1.wants,
    sources: sources,
    changes: changes,
  });
  await page.close();
}

await browser.close();

//frames a second wanted: the share of frames that wanted one over the mean
//wait
function rate(wants, s) {
  return s && s.n > 0 ? ((s.n / wants.frames) * 1000 * s.n) / s.ms : 0;
}

function fmt(x) {
  return x === 0 ? "0" : x.toFixed(1);
}

for (var r of rows) {
  console.log(
    "\n" +
      r.name +
      " - " +
      r.seconds.toFixed(1) +
      " s, fps cap " +
      r.fps +
      ": frames " +
      fmt(r.frames) +
      "/s, rAF " +
      fmt(r.wakeups) +
      "/s, timers " +
      fmt(r.timers) +
      "/s; wants " +
      fmt(rate(r.wants, r.wants.all)) +
      "/s; drivers awake " +
      r.drivers +
      ", car views " +
      r.views,
  );
  Object.keys(r.sources)
    .filter(function (k) {
      return (
        r.sources[k] > 0 || r.changes[k] > 0 || rate(r.wants, r.wants.by[k]) > 0
      );
    })
    .sort(function (a, b) {
      return rate(r.wants, r.wants.by[b]) - rate(r.wants, r.wants.by[a]);
    })
    .forEach(function (k) {
      console.log(
        "  " +
          k.padEnd(12) +
          " asked " +
          fmt(r.sources[k] / r.seconds).padStart(5) +
          "/s, wants " +
          fmt(rate(r.wants, r.wants.by[k])).padStart(5) +
          "/s" +
          (r.changes[k] > 0
            ? "   changed the world " + fmt(r.changes[k] / r.seconds) + "/s"
            : ""),
      );
    });
}
