import { describe, expect, it } from "vitest";
import type { GarmentListItem } from "@/lib/domain/wardrobe/service";
import { describeMissing, describeOutfitProblem, hasBase, missingRoles, placeChosenPieces } from "../composition";
import { generateOutfit, type GeneratorInput } from "../generator";
import { garmentRole } from "../roles";
import { suggestTodayOutfit } from "../today";
import { blouse, cardigan, coat, gown, heels, jumper, NOW, piece, seedRules, shirtDress, skirt } from "./fixtures";

function look(garments: GarmentListItem[], options: Partial<GeneratorInput> = {}) {
  return generateOutfit({
    mode: "plan",
    garments,
    styleRules: seedRules,
    trendSignal: null,
    nowMs: NOW,
    ...options
  });
}
const idsOf = (outfit: { garments: { id: string }[] }) => outfit.garments.map((garment) => garment.id);

describe("what a look is made of", () => {
  it("does not add a dress to a top and a bottom", () => {
    const today = suggestTodayOutfit({ garments: [blouse, skirt, heels, gown, shirtDress], styleRules: seedRules, nowMs: NOW });
    expect(hasBase(today.garments)).toBe(true);
    expect(today.missing).toEqual([]);
  });

  it("holds for any wardrobe, in every mode and with any exclusions", () => {
    const wardrobe = [
      blouse, skirt, heels, shirtDress, jumper, cardigan, coat,
      piece("jumpsuit", "jumpsuits", "Linen jumpsuit"),
      piece("tee", "tops", "White tee"),
      piece("jeans", "bottoms", "Blue jeans"),
      piece("loafers", "shoes", "Dress loafers"),
      piece("mystery", "unknown", "Mystery piece")
    ];
    // Every subset of twelve pieces, which is 4,096 wardrobes.
    for (let subset = 0; subset < 2 ** wardrobe.length; subset += 1) {
      const garments = wardrobe.filter((_, index) => subset & (1 << index));
      const outfit = look(garments, {
        mode: subset % 2 ? "plan" : "surprise",
        // The rules only change the scores, so a sample of the wardrobes uses them.
        styleRules: subset % 16 === 0 ? seedRules : [],
        excludeGarmentIds: garments.filter((_, index) => index % 3 === subset % 3).map((garment) => garment.id as string)
      });
      const roles = outfit.garments.map((garment) => garment.role);
      if (roles.includes("dress")) {
        expect(roles).not.toContain("top");
        expect(roles).not.toContain("bottom");
      }
      expect(roles).not.toContain("other");
      expect(new Set(roles).size).toBe(roles.length);
      expect(outfit.missing).toEqual(missingRoles(outfit.garments));

      const owned = new Set(garments.map(garmentRole));
      const canCover = owned.has("dress") || (owned.has("top") && owned.has("bottom"));
      expect(hasBase(outfit.garments)).toBe(canCover);
    }
  });

  it("allows a knit or a jacket over a dress", () => {
    const roles = look([shirtDress, heels, cardigan]).garments.map((garment) => garment.role);
    expect(roles).toEqual(["dress", "outerwear", "shoes"]);
  });

  it("says what is missing and does not fill the gap", () => {
    const outfit = look([blouse, heels, gown]);
    expect(idsOf(outfit)).toEqual(["blouse", "heels"]);
    expect(outfit.missing).toEqual(["bottom"]);
    expect(describeOutfitProblem(outfit)).toBe(
      "Your wardrobe has no full look for this day yet. It still needs a bottom."
    );
    expect(describeOutfitProblem(look([blouse, skirt]))).toBeNull();
    expect(look([blouse, skirt]).missing).toEqual(["shoes"]);
  });

  it.each([
    [["top", "bottom", "shoes"], "a dress, or a top and a bottom, with a pair of shoes"],
    [["top", "bottom"], "a dress, or a top and a bottom"],
    [["bottom", "shoes"], "a bottom and a pair of shoes"],
    [["shoes"], "a pair of shoes"]
  ] as const)("words %j", (missing, words) => {
    expect(describeMissing([...missing])).toBe(words);
  });

  it("leaves out a piece that is in the wash or stored", () => {
    const outfit = look([
      blouse,
      skirt,
      { ...heels, availability: "in the wash" },
      { ...coat, seasonally_stored_at: "2026-10-01T00:00:00Z" }
    ]);
    expect(idsOf(outfit)).toEqual(["blouse", "skirt"]);
  });

  it("prefers fresh separates to a dress already used that week", () => {
    const outfit = look([blouse, skirt, heels, { ...shirtDress, purchase_price: 900 }], {
      excludeGarmentIds: ["shirt-dress"]
    });
    expect(idsOf(outfit)).toEqual(["blouse", "skirt", "heels"]);
  });
});

describe("building around chosen pieces", () => {
  const all = [blouse, skirt, heels, shirtDress, jumper, cardigan, coat];

  it("uses the chosen piece and completes the look to fit it", () => {
    const withSkirt = look(all, { mustIncludeGarmentIds: ["skirt"] });
    expect(idsOf(withSkirt)).toContain("skirt");
    expect(idsOf(withSkirt)).not.toContain("shirt-dress");
    expect(withSkirt.built_around).toEqual(["skirt"]);

    const withDress = look(all, { mustIncludeGarmentIds: ["shirt-dress"] });
    expect(withDress.garments[0]).toMatchObject({ id: "shirt-dress", role: "dress" });
    expect(hasBase(withDress.garments)).toBe(true);
  });

  it("keeps the first of two pieces that clash, and names both", () => {
    const outfit = look(all, { mustIncludeGarmentIds: ["shirt-dress", "skirt"] });
    expect(outfit.built_around).toEqual(["shirt-dress"]);
    expect(outfit.left_out).toEqual([
      {
        garment_id: "skirt",
        reason: "conflict",
        message: "Your bias skirt cannot be worn with your shirt dress, so it is left out."
      }
    ]);
    expect(hasBase(outfit.garments)).toBe(true);
  });

  it.each([["jumper", "shirt-dress"], ["shirt-dress", "jumper"]])("layers a jumper over a dress: %s, %s", (...ids) => {
    const { placed, leftOut } = placeChosenPieces(ids, all);
    expect(leftOut).toEqual([]);
    expect(Object.fromEntries(placed.map(({ garment, role }) => [garment.id, role]))).toEqual({
      jumper: "outerwear",
      "shirt-dress": "dress"
    });
  });

  it("allows a cardigan under a coat, and refuses two coats", () => {
    const second = piece("mac", "outerwear", "Grey mac");
    expect(placeChosenPieces(["cardigan", "coat"], all).leftOut).toEqual([]);
    expect(placeChosenPieces(["coat", "mac"], [...all, second]).leftOut).toHaveLength(1);
  });

  it("says when the only chosen piece cannot be worn", () => {
    const outfit = look([blouse, heels, { ...skirt, availability: "in the wash" }, shirtDress], {
      mustIncludeGarmentIds: ["skirt"]
    });
    expect(outfit.left_out?.[0].reason).toBe("unavailable");
    expect(describeOutfitProblem(outfit)).toBe(
      "Your bias skirt is in the wash, so it is left out. Choose another piece, or start without one."
    );
  });

  it("says when a chosen piece breaks the dress code or is gone", () => {
    const jeans = piece("jeans", "bottoms", "Blue jeans");
    const outfit = look([...all, jeans], { dress_code: "formal", mustIncludeGarmentIds: ["jeans", "gone"] });
    expect(outfit.left_out?.map((left) => left.reason)).toEqual(["dress_code", "not_found"]);
    expect(idsOf(outfit)).not.toContain("jeans");
  });

  it("uses a gown on an ordinary day when the person chose it", () => {
    expect(idsOf(look([...all, gown], { mustIncludeGarmentIds: ["gown"] }))).toContain("gown");
  });
});

describe("the role of a piece", () => {
  it.each([
    ["dresses", "Black evening gown", "dress"],
    ["gown", "Silk gown", "dress"],
    ["shoes", "Dress shoes", "shoes"],
    ["dress shirt", null, "top"],
    ["dress", "Shirt dress", "dress"],
    ["bottoms", "Wide leg black", "bottom"],
    ["bottoms", "Skirt with top stitching", "bottom"],
    ["outerwear", "Shirt jacket", "outerwear"],
    ["knitwear", "Wool jumper", "top"],
    ["knitwear", "Navy cardigan", "outerwear"],
    ["sleepwear", "Silk dressing gown", "other"]
  ])("files %s, %s as %s", (category, title, role) => {
    expect(garmentRole({ category, title, subcategory: null })).toBe(role);
  });
});
