/**
 * The Doppler lab: an ear in the middle, a sound you drag round it - or have
 * drive by - heard through the game's own bent Voice (packages/isometrica-view/src/audio
 * distance.js BEND), so what the game does to a car going by can be heard
 * and set against the real thing. Sound skill, in-game.md (Distance).
 */
import { useEffect, useRef, useState } from "react";
import * as Sounds from "isometrica/shared/gen/sounds";
import { Voice, BEND } from "isometrica-view/audio/distance";
import { wake, audio } from "isometrica-view/audio/wake";
import { Article, Button, Choice, Field, Status } from "../ui/kit.jsx";

//how many metres the field is across; how loud the sound is at 15 m, and
//nearer it is no louder; how far to the side is all the way in one ear, m
var ACROSS = 160,
  NEAR = 15,
  SIDE = 30;

//what can be heard: a sound of the game's, or a steady tone
var SOUNDS = [
  { value: "police/0", label: "siren" },
  { value: "motor/0", label: "engine" },
  { value: "tone", label: "tone 660 Hz" },
];

//driving by: how fast, km/h, and how far from the ear it passes, m
var SPEEDS = [30, 50, 90, 130],
  PASS_OFF = 6;

//the game's bend as it is, to put back
var GAME = Object.assign({}, BEND);

//the bend as heard: the game's - held steady, at most BEND.fastest - or as
//fast as it is dragged; twice as much as real, or real. A jump (a click
//away) is put there either way
function setBend(steady, more) {
  BEND.more = more;
  BEND.fastest = steady ? GAME.fastest : Infinity;
  BEND.steady = steady ? GAME.steady : 0.001;
}

var made = {};

function bufferOf(name) {
  if (made[name]) return made[name];

  var ctx = audio(),
    sound = Sounds.generate(name, ctx.sampleRate),
    buf = ctx.createBuffer(
      sound.channels.length,
      sound.channels[0].length,
      sound.rate,
    );

  sound.channels.forEach(function (ch, i) {
    buf.copyToChannel(ch, i);
  });

  return (made[name] = buf);
}

export default function DopplerPage() {
  var canvas = useRef(null),
    //what plays: { source, voice }
    playing = useRef(null),
    //where the sound is, m from the ear (x across, y down the screen); how
    //it moves; the pitch heard, semitones, a while back
    state = useRef({
      x: -50,
      y: -PASS_OFF,
      drag: false,
      drive: 0,
      trace: [],
      shown: "",
    }),
    [sound, setSound] = useState("police/0"),
    [on, setOn] = useState(false),
    [speed, setSpeed] = useState(50),
    [driving, setDriving] = useState(false),
    [steady, setSteady] = useState(true),
    [more, setMore] = useState(GAME.more),
    [status, setStatus] = useState("");

  useEffect(
    function () {
      setBend(steady, more);
    },
    [steady, more],
  );

  //the game's bend put back with the page gone
  useEffect(function () {
    return function () {
      Object.assign(BEND, GAME);
    };
  }, []);

  useEffect(
    function () {
      state.current.drive = driving ? (speed * 1000) / 3600 : 0;
      if (driving) {
        state.current.x = -ACROSS / 2;
        state.current.y = -PASS_OFF;
      }
    },
    [driving, speed],
  );

  function stop() {
    var p = playing.current;

    if (p === null) return;
    p.source.stop();
    p.voice.stop();
    playing.current = null;
  }

  function start(name) {
    stop();

    var ctx = wake(),
      voice = new Voice(ctx, ctx.destination, true),
      source;

    if (name === "tone") {
      source = ctx.createOscillator();
      source.frequency.value = 660;
    } else {
      source = ctx.createBufferSource();
      source.buffer = bufferOf(name);
      source.loop = true;
    }

    source.connect(voice.input);
    source.start();
    playing.current = { source: source, voice: voice, was: NaN, at: 0 };
  }

  //stopped with the page
  useEffect(function () {
    return stop;
  }, []);

  //each frame: the sound moved, heard where it is, the picture drawn
  useEffect(function () {
    var frame = 0,
      last = performance.now();

    function tick(now) {
      var s = state.current,
        dt = Math.min(0.1, (now - last) / 1000),
        p = playing.current;

      last = now;

      if (s.drive > 0 && !s.drag) {
        s.x += s.drive * dt;
        if (s.x > ACROSS / 2) s.x = -ACROSS / 2;
      }

      var r = Math.hypot(s.x, s.y, BEND.ear),
        semis = 0;

      if (p !== null && dt > 0) {
        var v = p.voice,
          late = v.late;

        v.away(r, p.was >= 0 ? r - p.was : 0, dt);
        if (late >= 0 && Math.abs(r - p.was) <= BEND.jump) {
          var ratio = 1 - (v.late - late) / dt;

          semis = ratio > 0 ? 12 * Math.log2(ratio) : 0;
        }
        p.was = r;
        v.set(Math.min(1, NEAR / r), 0, Math.max(-1, Math.min(1, s.x / SIDE)));
      }

      s.trace.push(semis);
      if (s.trace.length > 600) s.trace.shift();

      draw(canvas.current, s, r, p === null ? 0 : p.voice.going);

      var shown =
        r.toFixed(0) +
        " m off, " +
        (p === null ? "-" : (p.voice.going * 3.6).toFixed(0)) +
        " km/h away, heard " +
        (semis >= 0 ? "+" : "") +
        semis.toFixed(2) +
        " semitones";

      if (now - (s.shownAt || 0) > 150) {
        s.shownAt = now;
        setStatus(shown);
      }

      frame = requestAnimationFrame(tick);
    }

    frame = requestAnimationFrame(tick);

    return function () {
      cancelAnimationFrame(frame);
    };
  }, []);

  //metres from where the pointer is
  function grab(e) {
    var c = canvas.current,
      box = c.getBoundingClientRect(),
      per = ACROSS / box.width;

    state.current.x = (e.clientX - box.left - box.width / 2) * per;
    state.current.y = (e.clientY - box.top - box.height / 2) * per;
  }

  return (
    <Article
      page="doppler"
      wide
      title="Doppler lab"
      about="The ear in the middle (8 m up, as the game's), a sound you drag round it or through it - or have drive by - heard through the game's own bent voice (distance.js BEND). Held steady is how the game hears its cars: at most 20 m/s, followed; as dragged is the bend raw."
    >
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <Button
          on={on}
          onClick={function () {
            if (on) {
              stop();
              setOn(false);
            } else {
              start(sound);
              setOn(true);
            }
          }}
        >
          {on ? "stop" : "play"}
        </Button>
        <Field label="sound">
          <Choice
            values={SOUNDS}
            value={sound}
            onChange={function (v) {
              setSound(v);
              if (on) start(v);
            }}
          />
        </Field>
        <Field label="bend">
          <Choice
            values={[
              { value: true, label: "held steady (game)" },
              { value: false, label: "as dragged" },
            ]}
            value={steady}
            onChange={setSteady}
          />
        </Field>
        <Field label="how much">
          <Choice
            values={[
              { value: 1, label: "real" },
              { value: 2, label: "twice (game)" },
            ]}
            value={more}
            onChange={setMore}
          />
        </Field>
      </div>
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <Button
          on={driving}
          onClick={function () {
            setDriving(!driving);
          }}
        >
          drive by
        </Button>
        <Field label="km/h">
          <Choice values={SPEEDS} value={speed} onChange={setSpeed} />
        </Field>
      </div>
      <canvas
        ref={canvas}
        className="block aspect-[2/1] w-full cursor-grab touch-none bg-well"
        onPointerDown={function (e) {
          e.currentTarget.setPointerCapture(e.pointerId);
          state.current.drag = true;
          grab(e);
        }}
        onPointerMove={function (e) {
          if (state.current.drag) grab(e);
        }}
        onPointerUp={function () {
          state.current.drag = false;
        }}
      />
      <Status className="mt-2">{status}</Status>
    </Article>
  );
}

//the field: the ear, rings every 10 m, the sound; under it the pitch heard
//over the last ten seconds or so, a semitone a line
function draw(c, s, r, going) {
  if (!c) return;

  var w = c.clientWidth * devicePixelRatio,
    h = c.clientHeight * devicePixelRatio;

  if (c.width !== w || c.height !== h) {
    c.width = w;
    c.height = h;
  }

  var g = c.getContext("2d"),
    per = w / ACROSS,
    cx = w / 2,
    cy = h / 2,
    i;

  g.clearRect(0, 0, w, h);

  g.strokeStyle = "rgba(255,255,255,0.08)";
  g.lineWidth = devicePixelRatio;
  for (i = 10; i < ACROSS; i += 10) {
    g.beginPath();
    g.arc(cx, cy, i * per, 0, Math.PI * 2);
    g.stroke();
  }

  //the pitch, along the bottom: a line a semitone, the middle none
  var band = h * 0.3,
    base = h - band / 2,
    semi = band / 8;

  g.strokeStyle = "rgba(255,255,255,0.12)";
  for (i = -3; i <= 3; i++) {
    g.beginPath();
    g.moveTo(0, base - i * semi);
    g.lineTo(w, base - i * semi);
    g.stroke();
  }
  g.strokeStyle = "#e0b050";
  g.lineWidth = 2 * devicePixelRatio;
  g.beginPath();
  for (i = 0; i < s.trace.length; i++) {
    var x = (i / 600) * w,
      y = base - Math.max(-4, Math.min(4, s.trace[i])) * semi;

    if (i === 0) g.moveTo(x, y);
    else g.lineTo(x, y);
  }
  g.stroke();

  //the ear
  g.fillStyle = "#4a9a9a";
  g.beginPath();
  g.arc(cx, cy, 8 * devicePixelRatio, 0, Math.PI * 2);
  g.fill();

  //the sound: red coming, blue going
  g.fillStyle = going < -0.5 ? "#e05050" : going > 0.5 ? "#5080e0" : "#eee";
  g.beginPath();
  g.arc(cx + s.x * per, cy + s.y * per, 10 * devicePixelRatio, 0, Math.PI * 2);
  g.fill();

  g.fillStyle = "rgba(255,255,255,0.5)";
  g.font = 11 * devicePixelRatio + "px monospace";
  g.fillText(r.toFixed(0) + " m", cx + s.x * per + 14, cy + s.y * per + 4);
}
