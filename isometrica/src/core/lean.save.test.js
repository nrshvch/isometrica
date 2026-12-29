import { describe, expect, it } from "vitest";
import { decode, encode, empty } from "./persistence/regions";

describe("a region's leaning tiles", () => {
  it("are read back as they were written, with none else in it", () => {
    var p = empty(),
      back;

    p.lean.push([3, 0, -2, 1, 0], [70000, 2, 2, 0, -1]);
    p.own.push([5, 30, 30, 31, -4]);
    back = empty();
    decode(Uint8Array.from(encode(p)), back);
    expect(back.lean).toEqual(p.lean);
    expect(back.own).toEqual(p.own);
    p = empty();
    p.lean.push([3, 0, -2, 1, 0]);
    expect(encode(p)).not.toBe(null);
  });
});
