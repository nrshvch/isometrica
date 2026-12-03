/**
 * Round 12 - the bend (Doppler), after the sound is made: a street zoomed
 * all the way in, cars going by - through the game's own Voice
 * (src/client/audio/distance.js, BEND), rendered in headless Chromium's
 * OfflineAudioContext, so what is heard is the code that ships. The options
 * are where the ear is and how much more than real (OPTIONS.md).
 *
 * Usage: node sound-design/rounds/12-bend/bend.mjs [option...]
 *   out/<option>-bend.wav: the street; and a tone going by, measured
 */
import fs from "fs";
import http from "http";
import path from "path";
import { createRequire } from "module";
import { fileURLToPath } from "url";
import * as D from "../../../src/shared/gen/dsp.js";
import { MOTORS, motor, pulls } from "../../../src/shared/gen/motors.js";
import { CARHORN_SOUND, carhornWay } from "../../../src/shared/gen/horns.js";
import { wav } from "../../tools/audition.mjs";

var HERE = path.dirname(fileURLToPath(import.meta.url)),
  DISTANCE = path.join(HERE, "../../../src/client/audio/distance.js"),
  RATE = 44100,
  //half the screen across, m, zoomed all the way in (a car crossing it at
  //50 km/h takes 4-5 s in the game)
  HALF = 100;

export var OPTIONS = {
  A: {
    about: "real, heard from the camera (30 m up, all the way in)",
    ear: 30,
    more: 1,
  },
  B: { about: "real, heard from the street (8 m over it)", ear: 8, more: 1 },
  C: { about: "twice real, from the street, as games do", ear: 8, more: 2 },
};

/**
 * The street: who goes by - an engine, from x to x m along the street, how
 * far off the middle across it, m, at m/s, from when, s; a horn leant on
 * from when, for how long.
 */
var CARS = [
  { motor: "petrol", from: -75, to: 75, off: 3, speed: 14, at: 0.5 },
  { motor: "big", from: 75, to: -75, off: 18, speed: 11, at: 7 },
  {
    motor: "van",
    from: -70,
    to: 70,
    off: 4,
    speed: 15,
    at: 15,
    horn: { kind: "van", how: "lean", at: 3.6 },
  },
];

var LOUD = { petrol: 0.58, van: 0.75, big: 1.17 },
  SECS = 27;

//an engine cruising, mono, dry, as long as it is going by
function engine(rnd, m, secs) {
  var run = motor(rnd, RATE, MOTORS[m]),
    n = Math.round(secs * RATE),
    out = new Float32Array(n),
    k = pulls(0.35);

  for (var i = 0; i < n; i++) out[i] = run(MOTORS[m].cruise, 0.35) * k;

  return out;
}

function tone(secs) {
  var n = Math.round(secs * RATE),
    out = new Float32Array(n);

  for (var i = 0; i < n; i++)
    out[i] = 0.3 * Math.sin((2 * Math.PI * 1000 * i) / RATE);

  return out;
}

var PAGE = `<!doctype html><meta charset="utf-8"><script type="module">
import { Voice, BEND } from "/distance.js";
const plan = await (await fetch("/plan.json")).json();
BEND.ear = plan.ear;
BEND.more = plan.more;
const ctx = new OfflineAudioContext(2, Math.round(plan.secs * plan.rate), plan.rate);
const out = ctx.createGain();
out.connect(ctx.destination);
const FPS = 60, lanes = [];
for (const [i, car] of plan.cars.entries()) {
  const raw = new Float32Array(await (await fetch("/dry/" + i)).arrayBuffer());
  const buf = ctx.createBuffer(1, raw.length, plan.rate);
  buf.copyToChannel(raw, 0);
  const src = ctx.createBufferSource(), voice = new Voice(ctx, out, true);
  src.buffer = buf;
  src.connect(voice.input);
  voice.set(0, 0, 0, true);
  src.start(car.start);
  lanes.push({ car, voice, x: null });
}
//a frame of the game: each car where it has got to, its voice set
function step(t) {
  for (const lane of lanes) {
    const c = lane.car, u = (t - c.start) / c.secs;
    if (u < 0 || u > 1) continue;
    const x = c.from + (c.to - c.from) * u, side = Math.max(-1, Math.min(1, (x / plan.half) * 0.8));
    const r = Math.hypot(x, c.off, BEND.ear), was = lane.x === null ? r : Math.hypot(lane.x, c.off, BEND.ear);
    lane.voice.away(r, r - was, lane.x === null ? 0 : 1 / FPS);
    lane.voice.set(c.level * (1 - 0.45 * Math.min(1, Math.abs(x) / plan.half)), 0, side);
    lane.x = x;
  }
}
for (let i = 1; i < plan.secs * FPS - 1; i++)
  ctx.suspend(i / FPS).then(() => { step(i / FPS); ctx.resume(); });
step(0);
const r = await ctx.startRendering();
const L = r.getChannelData(0), R = r.getChannelData(1), both = new Float32Array(L.length * 2);
both.set(L); both.set(R, L.length);
await fetch("/out", { method: "POST", body: both.buffer });
document.title = "done";
</script>`;

//render a plan in the browser: [left, right]
async function inBrowser(page, port, state, plan, dry) {
  state.plan = plan;
  state.dry = dry;
  state.got = null;
  await page.goto("http://localhost:" + port + "/");
  await page.waitForFunction(() => document.title === "done", null, {
    timeout: 300000,
  });

  var f = new Float32Array(
      state.got.buffer,
      state.got.byteOffset,
      state.got.length / 4,
    ),
    n = f.length / 2;

  return [f.slice(0, n), f.slice(n)];
}

//the tone's pitch, Hz, a window at a time (zero crossings), mid of L+R
function pitchAt(ch, t0, t1) {
  var a = Math.round(t0 * RATE),
    b = Math.round(t1 * RATE),
    first = -1,
    last = -1,
    count = 0;

  for (var i = a + 1; i < b; i++) {
    var x0 = ch[0][i - 1] + ch[1][i - 1],
      x1 = ch[0][i] + ch[1][i];

    if (x0 <= 0 && x1 > 0) {
      var at = i - 1 + x0 / (x0 - x1);

      if (first < 0) first = at;
      last = at;
      count++;
    }
  }

  return count > 1 ? ((count - 1) * RATE) / (last - first) : 0;
}

async function main() {
  var which = process.argv.slice(2).length
      ? process.argv.slice(2)
      : Object.keys(OPTIONS),
    require = createRequire(import.meta.url),
    { chromium } = require("playwright"),
    state = {},
    out = path.join(HERE, "out"),
    rnd = D.seeded(D.seedOf("round 10")),
    server = http.createServer(function (req, res) {
      if (req.method === "POST") {
        var parts = [];

        req.on("data", (c) => parts.push(c));
        req.on("end", function () {
          state.got = Buffer.concat(parts);
          res.end("ok");
        });
        return;
      }
      if (req.url === "/distance.js") {
        res.setHeader("content-type", "text/javascript");
        res.end(fs.readFileSync(DISTANCE));
      } else if (req.url === "/plan.json") res.end(JSON.stringify(state.plan));
      else if (req.url.startsWith("/dry/")) {
        var d = state.dry[+req.url.slice(5)];

        res.end(Buffer.from(d.buffer, d.byteOffset, d.byteLength));
      } else {
        res.setHeader("content-type", "text/html");
        res.end(PAGE);
      }
    });

  fs.mkdirSync(out, { recursive: true });

  //the street's dry sounds, the same for every option
  var cars = [],
    dry = [];

  for (var c of CARS) {
    var secs = Math.abs(c.to - c.from) / c.speed,
      s = engine(rnd, c.motor, secs);

    cars.push({ ...c, secs, start: c.at, level: LOUD[c.motor] });
    dry.push(s);
    if (c.horn) {
      var [h] = CARHORN_SOUND.make(
        rnd,
        carhornWay(c.horn.kind, c.horn.how),
        RATE,
      );

      cars.push({ ...c, secs, start: c.at, level: 0.9, hornAt: c.horn.at });
      //the horn as a voice of its own, going along with its car
      var held = new Float32Array(Math.round(secs * RATE));

      held.set(
        h.subarray(
          0,
          Math.min(h.length, held.length - Math.round(c.horn.at * RATE)),
        ),
        Math.round(c.horn.at * RATE),
      );
      dry.push(held);
    }
  }

  await new Promise((ok) => server.listen(0, ok));

  var browser = await chromium.launch(),
    page = await browser.newPage(),
    port = server.address().port,
    rows = [];

  page.on("pageerror", (e) => console.error("page:", e.message));

  for (var o of which) {
    var opt = OPTIONS[o],
      plan = {
        rate: RATE,
        secs: SECS,
        half: HALF,
        ear: opt.ear,
        more: opt.more,
        cars,
      },
      ch = await inBrowser(page, port, state, plan, dry),
      top = 0;

    for (var x of ch) for (var v of x) top = Math.max(top, Math.abs(v));
    D.scale(ch, 0.9 / (top || 1));
    wav(ch, path.join(out, o + "-bend.wav"));

    //a 1 kHz tone going by at 14 m/s through the middle: its pitch
    var test = {
        from: -70,
        to: 70,
        off: 3,
        speed: 14,
        secs: 10,
        start: 0,
        level: 1,
      },
      t = await inBrowser(
        page,
        port,
        state,
        { ...plan, secs: 10.5, cars: [test] },
        [tone(10)],
      ),
      at = [1, 3, 4.5, 5, 5.5, 7, 9].map((s) => pitchAt(t, s - 0.1, s + 0.1));

    rows.push({
      option: o,
      about: opt.about,
      "Hz at 1/3/4.5/5/5.5/7/9 s (passing at 5)": at
        .map((f) => f.toFixed(0))
        .join(" "),
      "semitones, coming to going": (12 * Math.log2(at[0] / at[6])).toFixed(2),
      "s for most of it": (() => {
        //how long the middle 80% of the drop takes, s
        var hi = at[0],
          lo = at[6],
          a = null,
          b = null;

        for (var s = 0.5; s < 9.5; s += 0.05) {
          var f = pitchAt(t, s - 0.05, s + 0.05),
            u = (hi - f) / (hi - lo);

          if (a === null && u > 0.1) a = s;
          if (b === null && u > 0.9) b = s;
        }

        return a !== null && b !== null ? (b - a).toFixed(1) : "-";
      })(),
    });
  }

  console.table(rows);
  await browser.close();
  server.close();
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
