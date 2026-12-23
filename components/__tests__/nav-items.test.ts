import { describe, expect, it } from "vitest";
import { HANDOVERS, isActiveItem, LOOKS, RESALE, showsTabBar, WARDROBE } from "@/components/nav-items";

describe("isActiveItem", () => {
  it("marks one place for each page", () => {
    expect(isActiveItem("/wardrobe/abc", WARDROBE)).toBe(true);
    expect(isActiveItem("/wardrobe/let-go", WARDROBE)).toBe(false);
    expect(isActiveItem("/wardrobe-sale", WARDROBE)).toBe(false);
    expect(isActiveItem("/lookbook", LOOKS)).toBe(true);
    expect(isActiveItem("/local/mine", RESALE)).toBe(true);
    expect(isActiveItem("/local/threads/1", RESALE)).toBe(false);
    expect(isActiveItem("/local/threads/1", HANDOVERS)).toBe(true);
  });
});

describe("showsTabBar", () => {
  it("shows on the main pages, and leaves the pages that open from them their own way back", () => {
    for (const path of ["/today", "/wardrobe", "/outfits", "/local/nearby", "/local/threads", "/account"]) {
      expect(showsTabBar(path)).toBe(true);
    }
    for (const path of ["/wardrobe/abc", "/wardrobe/batch/new", "/outfits/abc", "/local/abc", "/local/threads/1"]) {
      expect(showsTabBar(path)).toBe(false);
    }
  });
});
