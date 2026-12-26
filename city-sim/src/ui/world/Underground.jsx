/**
 * The world cut open at a height, to look inside (isometrica view3d
 * setCut): how far down, by a slider.
 */
import { useState } from "react";
import { getView } from "../session";
import { cx } from "../kit";

// how far the cut goes down from the ground looked at, tiles
var DEEP = 24;

export default function Underground() {
  var [cut, setCut] = useState(0),
    [top, setTop] = useState(0);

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

  return (
    <div className="card pointer-events-auto absolute top-1/2 left-2 flex w-12 -translate-y-1/2 flex-col items-center gap-1 p-2 text-xs">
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
