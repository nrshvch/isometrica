// view/selection: footprints, handles, moving and pulling - the same for
// every view (docs/view.md, Marks; go3d step 07).
import { describe, expect, it } from "vitest";
import Selection, { MOVE, RESIZE } from "./selection";
import Terrain from "isometrica/core/terrain";

var T = Terrain.convertToIndex;

function xy(tiles) {
  return tiles
    .map((t) => [Terrain.extractX(t), Terrain.extractY(t)])
    .sort((a, b) => a[1] - b[1] || a[0] - b[0]);
}

function grabAndPull(sel, handleTile, x, y) {
  var drag = sel.grab(
    Terrain.extractX(handleTile),
    Terrain.extractY(handleTile),
    sel.handles[handleTile],
  );

  return { drag: drag, changed: sel.dragTo(drag, x, y) };
}

describe("Selection", () => {
  it("places a footprint about a tile, as near its middle as it can", () => {
    var sel = new Selection({ stepX: 3, stepY: 2 });

    expect(sel.placeAt(T(10, 20))).toBe(true);
    expect(sel.bounds()).toEqual({ x0: 9, y0: 20, x1: 11, y1: 21 });
    expect(sel.anchors()).toEqual([T(9, 20)]);
    expect(sel.tiles().length).toBe(6);
    expect(sel.contains(11, 21)).toBe(true);
    expect(sel.contains(12, 21)).toBe(false);
    // the same again is nothing new; forced, it is
    expect(sel.placeAt(T(10, 20))).toBe(false);
    expect(sel.placeAt(T(10, 20), true)).toBe(true);
  });

  it("selects given tiles, in one piece", () => {
    var sel = new Selection(),
      tiles = [T(5, 5), T(6, 5), T(6, 6)];

    sel.selectTiles(tiles);
    expect(xy(sel.tiles())).toEqual([
      [5, 5],
      [6, 5],
      [6, 6],
    ]);
    expect(sel.selectTiles([])).toBe(false);
  });

  it("has a handle off each side, and off a rectangle's corners", () => {
    var sel = new Selection();

    sel.placeAt(T(10, 10));

    var handles = sel.handleList();

    // four sides and four corners round one tile
    expect(handles.length).toBe(8);
    expect(sel.handles[T(11, 10)].options).toEqual([
      { i: 0, j: 0, dx: 1, dy: 0 },
    ]);
    expect(sel.handles[T(11, 11)].options[0]).toMatchObject({ dx: 1, dy: 1 });

    var noCorners = new Selection({ corners: false });

    noCorners.placeAt(T(10, 10));
    expect(noCorners.handleList().length).toBe(4);

    var fixed = new Selection({ resizable: false });

    fixed.placeAt(T(10, 10));
    expect(fixed.handleList().length).toBe(0);
  });

  it("moves with a drag taken off the selection", () => {
    var sel = new Selection({ stepX: 2, stepY: 2 });

    sel.placeAt(T(10, 10));

    var drag = sel.grab(10, 10, null);

    expect(drag.mode).toBe(MOVE);
    expect(sel.dragTo(drag, 13, 8)).toBe(true);
    expect(sel.bounds()).toEqual({ x0: 13, y0: 8, x1: 14, y1: 9 });
  });

  it("pulls out a row by its handle, a footprint at a time", () => {
    var sel = new Selection({ stepX: 2, stepY: 1 });

    sel.placeAt(T(10, 10));

    var east = T(11, 10) + 1,
      r = grabAndPull(sel, east, 15, 10);

    expect(r.drag.mode).toBe(RESIZE);
    expect(r.changed).toBe(true);
    // pulled 4 tiles on: two footprints more
    expect(sel.anchors()).toEqual([T(10, 10), T(12, 10), T(14, 10)]);
  });

  it("pulled back in, it shrinks to one, then grows the other way", () => {
    var sel = new Selection();

    sel.selectTiles([T(10, 10), T(11, 10), T(12, 10)]);

    var drag = sel.grab(13, 10, sel.handles[T(13, 10)]);

    sel.dragTo(drag, 11, 10);
    expect(xy(sel.tiles())).toEqual([[10, 10]]);
    sel.dragTo(drag, 7, 10);
    expect(xy(sel.tiles())).toEqual([
      [8, 10],
      [9, 10],
      [10, 10],
    ]);
  });

  it("a corner pulls both sides and stays a rectangle", () => {
    var sel = new Selection();

    sel.placeAt(T(10, 10));
    // the handle stays one past the corner, under the finger
    grabAndPull(sel, T(11, 11), 12, 13);
    expect(sel.bounds()).toEqual({ x0: 10, y0: 10, x1: 11, y1: 12 });
    expect(sel.tiles().length).toBe(6);
  });

  it("a road's run pulled off to the side turns the corner", () => {
    var sel = new Selection({ turns: true, corners: false });

    sel.placeAt(T(10, 10));

    var drag = sel.grab(11, 10, sel.handles[T(11, 10)]);

    sel.dragTo(drag, 13, 12);
    expect(xy(sel.tiles())).toEqual([
      [10, 10],
      [11, 10],
      [12, 10],
      [13, 10],
      [13, 11],
    ]);
  });

  it("chooses the way a handle pulls by the finger's way", () => {
    var sel = new Selection(),
      options = [
        { i: 0, j: 0, dx: 1, dy: 0 },
        { i: 0, j: 0, dx: 0, dy: 1 },
      ];

    expect(sel.choose(options, 0.1, 0.1)).toBe(null);
    expect(sel.choose(options, 1, 0.2)).toBe(options[0]);
    expect(sel.choose(options, 0.2, 1)).toBe(options[1]);
    // away from both: the one in along the way it went further
    expect(sel.choose(options, -1, 0.2)).toBe(options[0]);
  });

  it("turned round twice is where it was", () => {
    var sel = new Selection({ stepX: 3, stepY: 1 });

    sel.placeAt(T(20, 20));

    var before = sel.bounds();

    sel.rotate();
    expect([sel.stepX, sel.stepY]).toEqual([1, 3]);
    sel.rotate();
    expect(sel.bounds()).toEqual(before);
  });
});
