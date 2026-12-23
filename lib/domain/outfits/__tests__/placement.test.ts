import { describe, expect, it } from "vitest";
import { startingPlacement } from "@/lib/domain/outfits/placement";

const places = (count: number) => Array.from({ length: count }, (_, index) => startingPlacement(index, count));

describe("startingPlacement", () => {
  it("centres one piece", () => {
    expect(places(1)).toEqual([{ x: 0.5, y: 0.5 }]);
  });

  it("lays a few pieces two to a row, and more of them three to a row", () => {
    expect(places(4).map(({ x }) => x)).toEqual([0.25, 0.75, 0.25, 0.75]);
    expect(places(6).filter(({ y }) => y === 0.25)).toHaveLength(3);
  });

  it("centres a short last row, and never puts two pieces in one place", () => {
    expect(places(3)[2]).toEqual({ x: 0.5, y: 0.75 });
    for (const count of [2, 5, 9]) {
      expect(new Set(places(count).map(({ x, y }) => `${x},${y}`)).size).toBe(count);
      expect(places(count).every(({ x, y }) => x > 0 && x < 1 && y > 0 && y < 1)).toBe(true);
    }
  });
});
