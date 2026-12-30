/**
 * The debug panel (menu, or ?debug=on): frames a second, what the view drew
 * last (draw calls, triangles), the ground's chunks, the cars, the GPU's
 * buffers and the heap - green easy on a phone, red too much.
 * See apps/city-sim/.claude/skills/ui/screens.md (Other screens).
 */
import { useEffect, useState } from "react";
import { cx } from "../kit";
import { setDebug } from "../store";
import { getView } from "../session";

//how often it is read again, ms
var EVERY = 250;

//at most good is green, past bad red (at least good and under bad, higher)
var LIMITS = {
  fps: { higher: true, good: 50, bad: 30 },
  calls: { good: 60, bad: 150 },
  triangles: { good: 300000, bad: 1000000 },
};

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

function n(v) {
  return v >= 100 ? Math.round(v).toLocaleString() : String(+v.toFixed(1));
}

function mb(bytes) {
  return (bytes / 1048576).toFixed(1);
}

//the frames the page drew a second, counted over each reading
function useFps() {
  var [fps, setFps] = useState(0);

  useEffect(function () {
    var frames = 0,
      since = performance.now(),
      raf = requestAnimationFrame(count),
      reading = setInterval(function () {
        var now = performance.now();

        setFps((frames * 1000) / Math.max(1, now - since));
        frames = 0;
        since = now;
      }, EVERY * 4);

    function count() {
      frames++;
      raf = requestAnimationFrame(count);
    }

    return function () {
      cancelAnimationFrame(raf);
      clearInterval(reading);
    };
  }, []);

  return fps;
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

export default function DebugPanel() {
  var fps = useFps(),
    [stats, setStats] = useState(null);

  useEffect(function () {
    var reading = setInterval(function () {
      var view = getView();

      setStats(view === null ? null : view.stats());
    }, EVERY);

    return function () {
      clearInterval(reading);
    };
  }, []);

  var heap = performance.memory || null;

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
      <div className="px-3 pb-1.5 text-muted">
        <span className="text-good">green</span> easy on a phone ·{" "}
        <span className="text-bad">red</span> too much
      </div>
      <Line
        name="frames a second"
        values={[<b key="fps">{fps.toFixed(1)}</b>]}
        tones={[tone(fps, LIMITS.fps)]}
      />
      <Head cols={["last"]}>Drawn</Head>
      {stats === null ? (
        <Line name="no view yet" dim />
      ) : (
        <>
          <Line
            name="draw calls"
            values={[n(stats.calls)]}
            tones={[tone(stats.calls, LIMITS.calls)]}
          />
          <Line
            name="triangles"
            values={[n(stats.triangles)]}
            tones={[tone(stats.triangles, LIMITS.triangles)]}
          />
          <Line
            name="ground chunks, meshed"
            values={[stats.meshed + "/" + stats.wanted]}
          />
          <Line name="cars" values={[n(stats.cars)]} />
          <Line name="GPU buffers, MB" values={[mb(stats.bytes)]} />
        </>
      )}
      <Head>Memory</Head>
      {heap ? (
        <Line name="heap, MB" values={[mb(heap.usedJSHeapSize)]} />
      ) : (
        <Line name="not told by this browser" dim />
      )}
    </div>
  );
}
