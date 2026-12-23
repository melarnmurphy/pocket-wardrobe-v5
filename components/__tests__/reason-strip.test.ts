import { describe, expect, it } from "vitest";
import { chipsFromOutfit } from "@/components/reason-strip";

describe("chipsFromOutfit", () => {
  it("returns at most three chips and prefers weather then a fired rule", () => {
    const chips = chipsFromOutfit(
      {
        garments: [],
        firedRules: [{ description: "Navy pairs with beige", garment_ids: [] }],
        insights: [{ key: "weather", title: "Weather Fit", body: "", tags: ["Loafers work best in dry mild weather"] }],
        explanation: null
      },
      ["Unworn blazer"]
    );
    expect(chips.map((c) => c.label)).toEqual([
      "Loafers work best in dry mild weather",
      "Navy pairs with beige",
      "Unworn blazer"
    ]);
  });

  it("does not give the weather as a reason when no weather rule fired", () => {
    const chips = chipsFromOutfit({
      garments: [],
      firedRules: [],
      insights: [{ key: "weather", title: "Weather Fit", body: "Shaped for the weather.", tags: [] }],
      explanation: null
    });
    expect(chips).toEqual([]);
  });
});
