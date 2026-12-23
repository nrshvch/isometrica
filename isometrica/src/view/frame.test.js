import { describe, expect, it } from "vitest";
import {
  FRAME_TILE,
  FRAME_EDGE,
  wide,
  along,
  zoom,
  pixels,
  wordZoom,
} from "./frame";

describe("2D's frame pixels (view/frame)", () => {
  it("a tile's edge: 45.25 face on, 35.78 as 2D saw it lie", () => {
    expect(FRAME_TILE).toBeCloseTo(45.2548, 4);
    expect(FRAME_EDGE).toBeCloseTo(35.7771, 4);
  });

  it("a width is 2D's pixels where a tile is 2D's size, and scales with it", () => {
    // the city's border, 3 wide: 1.5 px at 2D's furthest zoom, 3 at the one
    // it opened at, 6 at its nearest
    expect(pixels(3, FRAME_TILE * 0.5)).toBeCloseTo(1.5, 9);
    expect(pixels(3, FRAME_TILE)).toBeCloseTo(3, 9);
    expect(pixels(3, FRAME_TILE * 2)).toBeCloseTo(6, 9);
    // the same share of a tile at any zoom
    expect(pixels(3, 100) / 100).toBeCloseTo(wide(3), 12);
    expect(wide(3)).toBeCloseTo(0.0663, 4);
    // wider than a tile's line (2) and a ring's (1), as 2D's was
    expect(wide(3)).toBeGreaterThan(wide(2));
  });

  it("a dash is its share of a tile's edge as it lay: about nine a tile", () => {
    // [4]: 4 on, 4 off - 35.78 / 4 stretches along an edge
    expect(1 / along(4)).toBeCloseTo(8.944, 3);
    expect(along(6) + along(4)).toBeCloseTo(10 / FRAME_EDGE, 12);
  });

  it("zoom is 2D's: 1 where a tile's edge is 45.25 px face on", () => {
    expect(zoom(FRAME_TILE)).toBe(1);
    expect(zoom(FRAME_TILE * 1.5)).toBeCloseTo(1.5, 12);
  });

  it("words keep to 2D's sizes: never under its furthest zoom's, nor over its nearest's", () => {
    expect(wordZoom(FRAME_TILE)).toBe(1);
    expect(wordZoom(5)).toBe(0.5);
    expect(wordZoom(500)).toBe(2);
  });
});
