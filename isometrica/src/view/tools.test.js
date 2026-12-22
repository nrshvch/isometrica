import { describe, it, expect } from "vitest";
import Selection from "./selection";
import { handling } from "./tools";

function tile(x, y) {
  return (y << 16) ^ x;
}

// a run of four tiles along y from (10, 10), as a road tool leaves it
function run() {
  var sel = new Selection();

  sel.selectTiles([tile(10, 10), tile(10, 11), tile(10, 12), tile(10, 13)]);

  return sel;
}

describe("a tool's pointer over its selection", function () {
  it("shown: a tap on it leaves it, a drag on it or on a handle is its own", function () {
    var sel = run(),
      updates = 0,
      h = handling(sel, function () {
        updates++;
      }),
      handle = Number(Object.keys(sel.handles)[0]);

    h.click(tile(10, 12));
    expect(updates).toBe(0);
    expect(sel.tiles().length).toBe(4);
    expect(h.dragStart(tile(10, 11))).toBe(true);
    h.dragEnd();
    expect(h.dragStart(handle)).toBe(true);
    h.dragEnd();
    expect(h.dragStart(tile(30, 30))).toBe(false);
  });

  it("out of sight: a tap anywhere puts it there, its own tiles too; no drag is its own", function () {
    var sel = run(),
      updates = 0,
      out = true,
      h = handling(
        sel,
        function () {
          updates++;
          out = false;
        },
        function () {
          return out;
        },
      ),
      handle = Number(Object.keys(sel.handles)[0]);

    // a drag from its body or an unseen handle pans the camera instead
    expect(h.dragStart(tile(10, 11))).toBe(false);
    expect(h.dragStart(handle)).toBe(false);
    expect(updates).toBe(0);
    // a tap on the hidden run's own tile: the selection there, shown again
    h.click(tile(10, 13));
    expect(updates).toBe(1);
    expect(sel.tiles()).toEqual([tile(10, 13)]);
    // and from then on it is held as ever
    expect(h.dragStart(tile(10, 13))).toBe(true);
  });
});
