/**
 * The trial of digging: its tools (ui/dig.js), how wide they dig, and the
 * world cut open at a height to look inside (isometrica view3d setCut); and
 * of how the cliffs look (setCliffs).
 */
import { useState } from "react";
import { cliffs } from "isometrica/terragen/cliffs";
import { getView } from "../session";
import { digging } from "../dig";
import { cx } from "../kit";

// how far the cut goes down from the ground looked at, tiles; the tools;
// how wide they dig, tiles
var DEEP = 24,
  TOOLS = [
    ["dig", "Dig"],
    ["heap", "Heap"],
    ["tunnel", "Tunnel"],
    ["river", "River"],
  ],
  WIDE = [1, 1.5, 2.5, 4],
  // how far the ground leans to a cliff, steps (view3d setCliffs), each as
  // the angle it makes
  LEANS = [0, 1, 2, 3, 4, 6, 8, 12],
  angle = (steps) => Math.round((Math.atan(steps / 4) * 180) / Math.PI);

export default function Underground() {
  var [cut, setCut] = useState(0),
    [top, setTop] = useState(0),
    [tool, setTool] = useState(digging.tool),
    [r, setR] = useState(digging.r),
    [how, setHow] = useState(Object.assign({}, cliffs));

  // the cliffs' looks
  function look(next) {
    var view = getView();

    if (!view) return;
    view.setCliffs(next);
    setHow(Object.assign({}, cliffs));
  }

  // down from the ground looked at when it was first cut
  function open(down) {
    var view = getView(),
      from = top;

    if (!view) return;
    if (cut === 0) {
      from = view.getCamera({}).h * 0.25 + 2;
      setTop(from);
    }
    view.setCut(down === 0 ? null : from - down);
    setCut(down);
  }

  function pick(name) {
    digging.tool = digging.tool === name ? null : name;
    digging.from = null;
    setTool(digging.tool);
  }

  return (
    <div className="card pointer-events-auto absolute top-1/2 left-2 flex w-16 -translate-y-1/2 flex-col items-center gap-1 p-2 text-xs">
      {TOOLS.map(function (t) {
        return (
          <button
            key={t[0]}
            type="button"
            aria-pressed={tool === t[0]}
            className={cx(
              "w-full rounded py-1.5",
              tool === t[0] && "bg-gold font-bold",
            )}
            onClick={function () {
              pick(t[0]);
            }}
          >
            {t[1]}
          </button>
        );
      })}
      <button
        type="button"
        title="How wide it digs"
        className="w-full py-1.5"
        onClick={function () {
          digging.r = WIDE[(WIDE.indexOf(r) + 1) % WIDE.length];
          setR(digging.r);
        }}
      >
        {"⌀ " + r * 2}
      </button>
      <button
        type="button"
        title="The cliffs' walls cut into the rock"
        aria-pressed={how.carved}
        className={cx(
          "w-full rounded py-1.5",
          how.carved && "bg-gold font-bold",
        )}
        onClick={() => look({ carved: !how.carved })}
      >
        Carved
      </button>
      <button
        type="button"
        title="How steep the ground goes up to a cliff's foot and down from its brow"
        className={cx(
          "w-full rounded py-1.5",
          how.lean > 0 && "bg-gold font-bold",
        )}
        onClick={() =>
          look({ lean: LEANS[(LEANS.indexOf(how.lean) + 1) % LEANS.length] })
        }
      >
        Lean {angle(how.lean)}°
      </button>
      <input
        type="range"
        aria-label="Cut the ground open"
        min={0}
        max={DEEP * 2}
        value={cut * 2}
        className="h-32 [writing-mode:vertical-lr]"
        onChange={function (e) {
          open(e.target.value / 2);
        }}
      />
      <span className={cx(cut === 0 && "opacity-50")}>
        {cut === 0 ? "Cut" : "-" + cut}
      </span>
    </div>
  );
}
