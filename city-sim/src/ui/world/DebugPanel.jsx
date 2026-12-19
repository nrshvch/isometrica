/**
 * The debug panel (menu, or ?debug=on): frames a second, what a frame costs,
 * draw calls, pictures, the heap - green easy on a phone, red too much.
 * See city-sim/.claude/skills/ui/screens.md (Other screens).
 */
import { useEffect, useState } from "react";
import engine from "engine";
import EngineFlags from "isometrica/client/engineflags";
import { cx } from "../kit";
import { setDebug } from "../store";
import { getClient } from "../session";

var Stats = engine.Stats;

//how often it is read again, ms
var EVERY = 250;

//the parts of the frame, in the order they go in - each part's own parts
//under it - and what comes between frames, now and then
var TOP = ["frame", "update", "render"],
  NOW_AND_THEN = [
    "pick",
    "city tick",
    "city catch-up",
    "traffic save",
    "sprites: paint",
    "hud: read",
    "hud: render",
  ];

//nothing to show on a line, yet or this time
var NONE = "–";

//why the world is drawn fewer times a second than it could be (client/pace)
var WHY = {
  covered: "a screen over it",
  idle: "left alone",
  battery: "battery low",
};

/**
 * How much is easy on a phone and how much too much, by line: for each of
 * its figures, at most good is green and past bad is red (at least good and
 * under bad, for higher) - no good, never green. A frame at 30 a second has
 * 33 ms, of which the script should leave most to the GPU, the browser and
 * the rest of the page.
 */
var LIMITS = {
  "between frames": [null, { good: 40, bad: 50 }],
  //how long of every second the script, and the GPU, are kept at it - what
  //the battery goes on
  "script a second": [{ good: 150, bad: 400 }],
  "gpu a second": [{ good: 150, bad: 400 }],
  frame: [
    { good: 8, bad: 16 },
    { good: 16, bad: 33 },
  ],
  update: [{ good: 2, bad: 6 }, { bad: 16 }],
  render: [{ good: 6, bad: 12 }, { bad: 33 }],
  pick: [{ good: 2, bad: 16 }, { bad: 33 }],
  "city tick": [{ good: 4, bad: 16 }, { bad: 33 }],
  "hud: render": [{ bad: 8 }, { bad: 16 }],
  "pixels read back": [{ bad: 0 }, { bad: 0 }],
  "sprites evicted": [{ bad: 0 }, { bad: 0 }],
  "draw calls": [{ bad: 150 }, { bad: 150 }],
  allocated: [{ good: 1, bad: 5 }],
  "sprite pages": [null, { bad: 89 }],
};

//and for every line of a kind: a part of the render, a layer, anything else
//between frames, a ticker, a part of the GPU's frame
var PART = [{ bad: 4 }, { bad: 16 }],
  LAYER = [{ bad: 4 }, { bad: 4 }],
  BETWEEN = [{ bad: 16 }, { bad: 33 }],
  TICKER = [{ bad: 2 }],
  GPU = [{ good: 4, bad: 12 }, { bad: 16 }];

//how a figure reads against its limit: "good", "bad", or as it is (null)
function tone(v, limit) {
  if (!limit || typeof v !== "number" || isNaN(v)) return null;

  if (limit.higher) {
    if (limit.bad !== undefined && v < limit.bad) return "bad";
    if (limit.good !== undefined && v >= limit.good) return "good";
    return null;
  }

  if (limit.bad !== undefined && v > limit.bad) return "bad";
  if (limit.good !== undefined && v <= limit.good) return "good";
  return null;
}

//each of a line's figures, read against its limits
function tones(nums, limits) {
  return nums.map(function (v, i) {
    return tone(v, limits && limits[i]);
  });
}

function ms(v) {
  return v >= 10 ? v.toFixed(1) : v.toFixed(2);
}

function n(v) {
  return v >= 100 ? Math.round(v).toLocaleString() : String(+v.toFixed(1));
}

function mb(bytes) {
  return (bytes / 1048576).toFixed(1);
}

/**
 * The sections as they are shown, always the same lines in the same order:
 * the frame's parts, then the render's own in the order they were first
 * timed and whatever else there is; the layers, one line each in the
 * order they are drawn, with what drawing and submitting each took; and
 * what comes between frames.
 */
function order(sections) {
  var byName = {},
    frame = [],
    layers = [],
    between = [],
    names = engine.Config.layerNames || [];

  sections.forEach(function (s) {
    byName[s.name] = s;
  });

  TOP.forEach(function (name) {
    frame.push({ name: name, s: byName[name] || null });
  });

  sections.forEach(function (s) {
    if (TOP.indexOf(s.name) !== -1 || NOW_AND_THEN.indexOf(s.name) !== -1)
      return;
    if (/^(draw|submit): /.test(s.name)) return;
    frame.push({ name: s.name, s: s, part: /^render: /.test(s.name) });
  });

  names.forEach(function (name) {
    layers.push({
      name: name,
      draw: byName["draw: " + name] || null,
      submit: byName["submit: " + name] || null,
    });
  });

  NOW_AND_THEN.forEach(function (name) {
    between.push({ name: name, s: byName[name] || null });
  });

  return { frame: frame, layers: layers, between: between };
}

//a section that has had anything at all in the frames kept
function ran(s) {
  return s !== null && (s.avg > 0 || s.max > 0);
}

/**
 * A heading, and what each column under it is.
 */
function Head({ children, cols }) {
  return (
    <div className="label flex items-end gap-2 border-t-[1.5px] border-inset px-3 pt-2 pb-1">
      <span className="min-w-0 flex-1 truncate">{children}</span>
      {(cols || []).map(function (c) {
        return (
          <span key={c} className="w-[6ch] shrink-0 text-right">
            {c}
          </span>
        );
      })}
    </div>
  );
}

/**
 * A line: its name, then its figures each in a column of its own, as wide
 * as any of them, lined up with the line above - dimmed while there is
 * nothing on it, and set in a little under what it is part of.
 */
function Line({ name, values, tones, text, dim, part }) {
  return (
    <div
      className={cx(
        "flex gap-2 pr-3 leading-[1.5]",
        part ? "pl-5" : "pl-3",
        dim && "text-muted",
      )}
    >
      <span className="min-w-0 flex-1 truncate">{name}</span>
      {(values || []).map(function (v, i) {
        return (
          <span
            key={i}
            className={cx(
              "w-[6ch] shrink-0 text-right tabular-nums",
              !dim && tones && tones[i] === "good" && "text-good",
              !dim && tones && tones[i] === "bad" && "text-bad",
            )}
          >
            {v}
          </span>
        );
      })}
      {text !== undefined && (
        <span className="shrink-0 text-right">{text}</span>
      )}
    </div>
  );
}

function Switch({ label, on, onClick, title }) {
  return (
    <button
      type="button"
      role="menuitemcheckbox"
      aria-checked={on}
      onClick={onClick}
      title={title}
      className="row py-1.5 text-xs"
    >
      <span className="whitespace-nowrap">{label}</span>
      <span className={cx("switch scale-75", on && "on")} />
    </button>
  );
}

export default function DebugPanel() {
  var client = getClient(),
    [snap, setSnap] = useState(null),
    [cache, setCache] = useState(null),
    //the tickers timed one by one, which costs a little itself
    [tickers, setTickers] = useState(true),
    //the engine's switches for the next start (isometrica client/engineflags)
    [kept, setKept] = useState(EngineFlags.kept),
    //what is drawn, and how often (Lighting passes, Game uncapped, Pace)
    [passes, setPasses] = useState({
      shadows: true,
      lamps: true,
      overlay: true,
      haze: true,
      uncapped: false,
      saving: true,
    });

  useEffect(
    function () {
      Stats.enable(true, tickers);

      var reading = setInterval(function () {
        setSnap(Stats.snapshot());
        if (client && client.sprites) setCache(client.sprites.cache.stats());
      }, EVERY);

      return function () {
        clearInterval(reading);
      };
    },
    [tickers],
  );

  //put away, nothing is kept any more, and everything is drawn as it was
  useEffect(function () {
    return function () {
      Stats.enable(false);
      apply(client, {
        shadows: true,
        lamps: true,
        overlay: true,
        haze: true,
        uncapped: false,
        saving: true,
      });
    };
  }, []);

  function flip(name) {
    var next = Object.assign({}, passes);

    next[name] = !next[name];
    setPasses(next);
    apply(client, next);
  }

  var timer = client && client.lighting ? client.lighting.view.timer : null,
    shown = snap === null ? null : order(snap.sections),
    //how many frames a second it may draw at most, and how well it keeps up
    //with that
    pace = client ? client.pace : null,
    cap = passes.uncapped ? 0 : client && client.game ? client.game.fps : 30,
    keepUp = cap
      ? { higher: true, good: cap - 2, bad: (cap * 2) / 3 }
      : { higher: true, good: 28, bad: 20 },
    //how long of every second the script, and the GPU, are at it
    frame = shown && shown.frame[0].s,
    scriptSecond = frame ? frame.avg * snap.fps : 0,
    gpuSecond = 0;

  if (snap !== null)
    snap.counters.forEach(function (c) {
      if (/^gpu: /.test(c.name)) gpuSecond += c.avg * snap.fps;
    });

  return (
    <div className="card pointer-events-auto fixed top-32 left-2.5 z-40 max-h-[calc(100svh-14rem)] w-72 overflow-y-auto overscroll-contain font-mono text-[11px] sm:left-4">
      <div className="flex items-center justify-between px-3 pt-2.5 pb-1.5">
        <span className="label">Debug</span>
        <button
          type="button"
          onClick={function () {
            setDebug(false);
          }}
          className="cursor-pointer text-muted hover:text-ink"
          aria-label="Put the debug panel away"
        >
          ×
        </button>
      </div>
      {snap === null ? (
        <div className="px-3 pb-3 text-muted">…</div>
      ) : (
        <>
          <div className="px-3 pb-1.5 text-muted">
            <span className="text-good">green</span> easy on a phone ·{" "}
            <span className="text-bad">red</span> too much
          </div>
          <Line
            name="frames a second"
            values={[
              <b key="fps">{snap.fps.toFixed(1)}</b>,
              cap ? String(cap) : NONE,
            ]}
            tones={[tone(snap.fps, keepUp)]}
          />
          <Line
            name="fewer frames"
            dim={pace === null || (passes.saving && pace.why === null)}
            text={
              pace === null
                ? "never"
                : passes.uncapped
                  ? "as often as the screen"
                  : !passes.saving
                    ? "not saving"
                    : pace.why !== null
                      ? WHY[pace.why] || pace.why
                      : "not now"
            }
          />
          <Line
            name="between frames, ms"
            values={[ms(snap.interval.avg), ms(snap.interval.max)]}
            tones={tones(
              [snap.interval.avg, snap.interval.max],
              LIMITS["between frames"],
            )}
          />
          <Line
            name="script, ms a second"
            values={[Math.round(scriptSecond)]}
            tones={tones([scriptSecond], LIMITS["script a second"])}
          />
          <Line
            name="GPU, ms a second"
            dim={!timer}
            values={[timer ? Math.round(gpuSecond) : NONE]}
            tones={tones([gpuSecond], LIMITS["gpu a second"])}
          />
          <Head cols={["avg", "worst"]}>CPU a frame, ms</Head>
          {shown.frame.map(function (row) {
            var s = row.s,
              on = ran(s);

            return (
              <Line
                key={row.name}
                name={row.part ? row.name.replace(/^render: /, "") : row.name}
                part={row.part}
                dim={!on || (row.part && s.avg < 0.05)}
                values={on ? [ms(s.avg), ms(s.max)] : [NONE, NONE]}
                tones={
                  on &&
                  tones([s.avg, s.max], LIMITS[row.name] || (row.part && PART))
                }
              />
            );
          })}
          <Head cols={["draw", "submit"]}>Layers, ms a frame</Head>
          {shown.layers.map(function (row) {
            var on = ran(row.draw) || ran(row.submit),
              //what is next to nothing
              little =
                (!row.draw || row.draw.avg < 0.05) &&
                (!row.submit || row.submit.avg < 0.05);

            return (
              <Line
                key={row.name}
                name={row.name}
                part
                dim={!on || little}
                tones={
                  on &&
                  tones(
                    [
                      row.draw ? row.draw.avg : NaN,
                      row.submit ? row.submit.avg : NaN,
                    ],
                    LAYER,
                  )
                }
                values={
                  on
                    ? [
                        row.draw ? ms(row.draw.avg) : NONE,
                        row.submit ? ms(row.submit.avg) : NONE,
                      ]
                    : [NONE, NONE]
                }
              />
            );
          })}
          <Head cols={["last", "worst"]}>Now and then, ms</Head>
          {shown.between.map(function (row) {
            var s = row.s,
              //once it has run - though it may have taken next to no time
              on = s !== null && (s.last > 0 || s.max > 0 || s.calls > 0);

            return (
              <Line
                key={row.name}
                name={row.name}
                dim={!on}
                values={on ? [ms(s.last), ms(s.max)] : [NONE, NONE]}
                tones={
                  on && tones([s.last, s.max], LIMITS[row.name] || BETWEEN)
                }
              />
            );
          })}
          <Head cols={["ms", "many"]}>Tickers, a frame</Head>
          {snap.tickers.length === 0 && (
            <Line name={tickers ? "none yet" : "not timed"} dim />
          )}
          {snap.tickers.map(function (t) {
            var on = t.calls > 0;

            return (
              <Line
                key={t.name}
                name={t.name}
                dim={!on}
                values={on ? [ms(t.avg), n(t.calls)] : [NONE, NONE]}
                tones={on && tones([t.avg], TICKER)}
              />
            );
          })}
          <Head cols={["avg", "last"]}>A frame</Head>
          {snap.counters.map(function (c) {
            if (/^gpu: /.test(c.name)) return null;

            return (
              <Line
                key={c.name}
                name={c.name}
                values={[n(c.avg), n(c.last)]}
                tones={tones([c.avg, c.last], LIMITS[c.name])}
              />
            );
          })}
          <Head cols={["avg", "worst"]}>GPU, ms</Head>
          {timer ? (
            snap.counters.map(function (c) {
              if (!/^gpu: /.test(c.name)) return null;

              return (
                <Line
                  key={c.name}
                  name={c.name.replace(/^gpu: /, "").replace(/ ms$/, "")}
                  values={[ms(c.avg), ms(c.max)]}
                  tones={tones([c.avg, c.max], GPU)}
                />
              );
            })
          ) : (
            <Line name="not timed by this browser" dim />
          )}
          <Head>Memory</Head>
          {snap.heap ? (
            <>
              <Line name="heap, MB" values={[mb(snap.heap.used)]} />
              <Line
                name="allocated, MB a second"
                values={[mb(snap.heap.alloc)]}
                tones={tones([snap.heap.alloc / 1048576], LIMITS.allocated)}
              />
              <Line name="collections seen" values={[snap.heap.drops]} />
            </>
          ) : (
            <Line name="not told by this browser" dim />
          )}
          {cache && (
            <Line
              name="sprite pages, used"
              values={[
                cache.pages + "/" + cache.maxPages,
                Math.round(cache.used * 100) + "%",
              ]}
              tones={tones(
                [NaN, Math.round(cache.used * 100)],
                LIMITS["sprite pages"],
              )}
            />
          )}
          <Head>Draw</Head>
          <Switch
            label="Shadows"
            on={passes.shadows}
            onClick={function () {
              flip("shadows");
            }}
          />
          <Switch
            label="Lamps"
            on={passes.lamps}
            onClick={function () {
              flip("lamps");
            }}
          />
          <Switch
            label="Lines and words"
            on={passes.overlay}
            onClick={function () {
              flip("overlay");
            }}
          />
          <Switch
            label="Haze by height"
            on={passes.haze}
            onClick={function () {
              flip("haze");
            }}
          />
          <Switch
            label="As often as the screen"
            on={passes.uncapped}
            onClick={function () {
              flip("uncapped");
            }}
          />
          <Switch
            label="Save the battery"
            on={passes.saving}
            onClick={function () {
              flip("saving");
            }}
          />
          <Switch
            label="Time every ticker"
            on={tickers}
            onClick={function () {
              setTickers(!tickers);
            }}
          />
          <Engine kept={kept} setKept={setKept} />
        </>
      )}
    </div>
  );
}

/**
 * The engine's switches (engine/engine/flags.js - what engine/perf is
 * trying), kept in the browser for the next start: some only take hold as
 * the world is first set up, so a restart applies them. The address's
 * ?engine= wins while it is there; the restart drops it.
 */
function Engine({ kept, setKept }) {
  var names = Object.keys(engine.Flags.about),
    running = names.filter(function (name) {
      return engine.Flags.on[name];
    }),
    asked = EngineFlags.asked(),
    changed =
      asked !== null ||
      running.length !== kept.length ||
      running.some(function (name) {
        return kept.indexOf(name) < 0;
      });

  function flip(name) {
    var next =
      kept.indexOf(name) < 0
        ? kept.concat([name])
        : kept.filter(function (k) {
            return k !== name;
          });

    EngineFlags.keep(next);
    setKept(next);
  }

  function restart() {
    var url = new URL(location.href);

    url.searchParams.delete("engine");
    if (url.href === location.href) location.reload();
    else location.replace(url.href);
  }

  return (
    <>
      <Head>Engine (on the next start)</Head>
      {names.map(function (name) {
        return (
          <Switch
            key={name}
            label={name}
            title={engine.Flags.about[name]}
            on={kept.indexOf(name) >= 0}
            onClick={function () {
              flip(name);
            }}
          />
        );
      })}
      {changed && (
        <button
          type="button"
          onClick={restart}
          className="row py-1.5 text-xs font-semibold"
        >
          {asked !== null
            ? "Restart without ?engine= in the address"
            : "Restart to apply"}
        </button>
      )}
    </>
  );
}

//what is drawn, as the switches say
function apply(client, passes) {
  if (!client) return;

  if (client.lighting) {
    client.lighting.passes.shadows = passes.shadows;
    client.lighting.passes.lamps = passes.lamps;
    client.lighting.passes.overlay = passes.overlay;
    client.lighting.passes.haze = passes.haze;
  }

  if (client.game) client.game.uncapped = passes.uncapped;
  if (client.pace) client.pace.keep(passes.saving);
}
