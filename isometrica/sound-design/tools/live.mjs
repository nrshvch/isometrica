/**
 * Renders a live model - Web Audio, as the game would run it - in a real
 * browser's OfflineAudioContext (headless Chromium), so what the owner hears
 * is the very code that would ship, not a copy of it in node. A round's
 * module exports MODELS: name -> constructor (ctx, out) with .voice(source)
 * and voice.set(d, pan, at) (rounds/03-space/space.js).
 *
 * Usage: node sound-design/tools/live.mjs <models.js> <dry.wav> <outdir> [name...]
 *   writes <outdir>/<name>-zoom.wav: the camera's zoom tour (tour below).
 */
import fs from "fs";
import http from "http";
import path from "path";
import { createRequire } from "module";
import { pathToFileURL } from "url";
import { wav } from "./audition.mjs";

var RATE = 44100;

/**
 * The camera's tour: each of the game's zooms (cameracontrol ZOOMS, from
 * the sky in) held `hold` s, eased between in `move` s, then back out to
 * the sky: [t, d] points, d 0 zoomed all the way in .. 1 from the sky.
 */
export function tour(hold = 5, move = 0.8) {
  var zooms = [0.5, 0.667, 1, 1.5, 2, 0.5],
    d = (z) => Math.log(2 / z) / Math.log(4),
    pts = [],
    t = 0;

  zooms.forEach(function (z, i) {
    if (i > 0) {
      var from = d(zooms[i - 1]);

      for (var k = 1; k <= 12; k++) {
        var u = k / 12;

        pts.push([t + u * move, from + (d(z) - from) * u * u * (3 - 2 * u)]);
      }
      t += move;
    }
    pts.push([t, d(z)], [t + hold, d(z)]);
    t += hold;
  });

  return { secs: t, points: pts };
}

var PAGE = `<!doctype html><meta charset="utf-8"><script type="module">
import { MODELS } from "/models.js";
const plan = await (await fetch("/plan.json")).json();
const ctx = new OfflineAudioContext(2, Math.round(plan.secs * plan.rate), plan.rate);
const dry = await ctx.decodeAudioData(await (await fetch("/dry.wav")).arrayBuffer());
const out = ctx.createGain();
out.connect(ctx.destination);
const model = new MODELS[plan.model](ctx, out);
const src = ctx.createBufferSource();
src.buffer = dry;
src.loop = true;
const voice = model.voice(src);
for (const [t, d] of plan.points) voice.set(d, 0, t);
src.start(0);
const r = await ctx.startRendering();
const L = r.getChannelData(0), R = r.getChannelData(1), both = new Float32Array(L.length * 2);
both.set(L); both.set(R, L.length);
await fetch("/out", { method: "POST", body: both.buffer });
document.title = "done";
</script>`;

async function main() {
  var [models, dry, outdir, ...names] = process.argv.slice(2),
    require = createRequire(import.meta.url),
    { chromium } = require("playwright"),
    plan = tour(),
    got = null,
    mod = await import(pathToFileURL(path.resolve(models)).href),
    server = http.createServer(function (req, res) {
      if (req.method === "POST") {
        var parts = [];

        req.on("data", (c) => parts.push(c));
        req.on("end", function () {
          got = Buffer.concat(parts);
          res.end("ok");
        });

        return;
      }

      var body =
        req.url === "/models.js"
          ? fs.readFileSync(models)
          : req.url === "/dry.wav"
            ? fs.readFileSync(dry)
            : req.url === "/plan.json"
              ? JSON.stringify(plan)
              : PAGE;

      res.setHeader(
        "content-type",
        req.url.endsWith(".js")
          ? "text/javascript"
          : req.url.endsWith(".wav")
            ? "audio/wav"
            : "text/html",
      );
      res.end(body);
    });

  await new Promise((ok) => server.listen(0, ok));

  var browser = await chromium.launch(),
    page = await browser.newPage(),
    port = server.address().port;

  fs.mkdirSync(outdir, { recursive: true });
  page.on("pageerror", (e) => console.error("page:", e.message));

  for (var name of names.length ? names : Object.keys(mod.MODELS)) {
    plan.model = name;
    plan.rate = RATE;
    got = null;
    await page.goto("http://localhost:" + port + "/");
    await page.waitForFunction(() => document.title === "done", null, {
      timeout: 120000,
    });

    var f = new Float32Array(got.buffer, got.byteOffset, got.length / 4),
      n = f.length / 2,
      ch = [f.slice(0, n), f.slice(n)],
      top = 0;

    for (var c of ch) for (var v of c) top = Math.max(top, Math.abs(v));
    for (c of ch) for (var i = 0; i < n; i++) c[i] *= 0.9 / (top || 1);

    wav(ch, path.join(outdir, name + "-zoom.wav"));
    console.log(
      name,
      "rendered",
      (n / RATE).toFixed(1) + " s, peak was",
      top.toFixed(2),
    );
  }

  await browser.close();
  server.close();
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  main();
