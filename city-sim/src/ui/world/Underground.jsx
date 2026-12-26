/**
 * The trial of digging: its tools (ui/dig.js), how wide they dig, and the
 * world cut open at a height to look inside (isometrica view3d setCut); and
 * of how steep the ground may be before it breaks into a cliff (setSlope),
 * and of the map's low cliffs smoothed into slopes (setSmooth).
 */
import { useState } from "react";
import Terrain from "isometrica/core/terrain";
import { smoothing } from "isometrica/terragen/ground";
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
  WIDE = [1, 1.5, 2.5, 4];

export default function Underground() {
  var [cut, setCut] = useState(0),
    [top, setTop] = useState(0),
    [tool, setTool] = useState(digging.tool),
    [r, setR] = useState(digging.r),
    [slope, setSlope] = useState(Terrain.MAX_SLOPE),
    [smooth, setSmooth] = useState(smoothing.on);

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
        title="How many steps a tile may rise before it is a cliff"
        className="w-full py-1.5"
        onClick={function () {
          var steps = slope === 1 ? 4 : slope - 1,
            view = getView();

          if (!view) return;
          view.setSlope(steps);
          setSlope(steps);
        }}
      >
        {"Slope " + slope}
      </button>
      <button
        type="button"
        title="Low cliffs of the map smoothed into slopes"
        aria-pressed={smooth}
        className={cx("w-full rounded py-1.5", smooth && "bg-gold font-bold")}
        onClick={function () {
          var view = getView();

          if (!view) return;
          view.setSmooth(!smooth);
          setSmooth(!smooth);
        }}
      >
        Smooth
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
