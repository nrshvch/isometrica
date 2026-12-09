/**
 * The game's sound on the lab's fire bench, headless: what the Soundman
 * plays at each zoom and in each zone of the climate - the beds' distance
 * voice (gain, low-pass), the shares of the place it surveys, every loop's
 * gain, the fires' voices, the farms' animals' last calls - and any page
 * error. The check of SKILL §4 for
 * the game's code, in one run.
 *
 * Usage: node sound-design/tools/bench.mjs [url]
 *   the lab's dev server must be up (npm run dev -w isometrica, or
 *   npx vite lab --port 5199), and the pictures built (npm run build -w
 *   isometrica): the bench waits on them.
 */
import { createRequire } from "module";

var URL_ = process.argv[2] || "http://localhost:5199/fire.html",
  ZOOMS = [2, 1, 0.5],
  //°C everywhere (core/climate setHeat): a zone each - the north at its
  //edge, well in, and at its hardest (its storm by how far in: POLAR cold)
  ZONES = {
    "north edge": -30,
    north: -40,
    "north hardest": -48,
    arctic: -20,
    desert: 35,
    savannah: 25,
    green: 10,
  },
  //how long each is listened to, ms: a zone long enough for its first gusts
  WAIT = 3000,
  WAIT_ZONE = 14000;

var { chromium } = createRequire(import.meta.url)("playwright"),
  wait = (ms) => new Promise((r) => setTimeout(r, ms));

//what the Soundman has going, rounded
function read(page) {
  return page.evaluate(() => {
    var s = window.bench.scene.world.client.sound,
      r = (x) => Math.round(x * 1000) / 1000,
      loops = {},
      fires = [];

    for (var k in s.loops) loops[k] = r(s.loops[k].gain.gain.value);
    s.burning.forEach((f) =>
      fires.push([
        r(f.voice.gain.gain.value),
        Math.round(f.voice.lp.frequency.value),
      ]),
    );

    var land = {};

    for (k of ["wild", "cold", "polar", "dry", "sea", "city"])
      land[k] = r(s.land[k]);

    return {
      zoom: s.root.camera.camera.zoom,
      d: r(s.distance()),
      beds: s.beds && [
        r(s.beds.gain.gain.value),
        Math.round(s.beds.lp.frequency.value),
      ],
      fires,
      land,
      loops,
      //the wilds' last gusts (soundman wilds), the animals' last calls
      gusts: s.gusted,
      calls: s.called,
    };
  });
}

async function main() {
  var browser = await chromium.launch({
      args: [
        "--autoplay-policy=no-user-gesture-required",
        "--use-gl=angle",
        "--use-angle=swiftshader",
        "--enable-unsafe-swiftshader",
      ],
    }),
    page = await browser.newPage({ viewport: { width: 1200, height: 800 } }),
    errors = [];

  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(URL_);
  await page.waitForFunction(() => window.bench && window.bench.scene, null, {
    timeout: 60000,
  });
  await page.mouse.click(600, 400);
  //everything heard, not only the bench's fire
  await page.evaluate(() => {
    var s = window.bench.scene.world.client.sound;

    for (var k in s.quiet)
      s.quiet[k] = k === "music" || k === "thunder" || k === "horns";
    window.bench.scene.hear(true);
  });

  for (var z of ZOOMS) {
    await page.evaluate((z) => window.bench.scene.zoom(z), z);
    await wait(WAIT);
    console.log("zoom", z, JSON.stringify(await read(page)));
  }

  await page.evaluate(() => window.bench.scene.zoom(1));

  var climate = await page.evaluate(() =>
    performance
      .getEntriesByType("resource")
      .map((e) => e.name)
      .find((n) => /core\/climate\.js/.test(n)),
  );

  for (var [zone, heat] of Object.entries(ZONES)) {
    await page.evaluate(
      async ([url, heat]) => {
        (await import(url)).default.setHeat(() => heat);
        window.bench.scene.world.client.sound.surveyed = -Infinity;
      },
      [climate, heat],
    );
    await wait(WAIT_ZONE);
    console.log(zone, JSON.stringify(await read(page)));
  }

  console.log("page errors:", errors.length ? errors.slice(0, 5) : "none");
  await browser.close();
}

main();
