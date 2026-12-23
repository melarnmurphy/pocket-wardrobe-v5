import { describe, expect, it } from "vitest";
import { buildOutfitExplanation, readOutfitExplanation } from "@/lib/domain/outfits/explanation";

const firedRules = [
  { description: "Navy pairs with beige", garment_ids: ["aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"] }
];

describe("outfit explanations", () => {
  it("saves rules under one key, which extra fields cannot replace", () => {
    expect(
      buildOutfitExplanation({ firedRules, insights: [] }, { planner_day: "mon", fired_rules: [] })
    ).toEqual({ planner_day: "mon", fired_rules: firedRules, insights: [] });
  });

  it.each(["fired_rules", "rules", "firedRules"])("reads rules saved as %s", (key) => {
    expect(readOutfitExplanation({ [key]: firedRules }).firedRules).toEqual(firedRules);
  });

  it.each([null, undefined, {}, { fired_rules: "not a list" }])("reads %j as no reasons", (saved) => {
    expect(readOutfitExplanation(saved)).toEqual({ firedRules: [], insights: [] });
  });
});
