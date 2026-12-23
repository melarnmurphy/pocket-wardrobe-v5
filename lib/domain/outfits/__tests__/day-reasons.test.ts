import { describe, expect, it } from "vitest";
import { isFormalwear, readDay } from "../day-context";
import { generateOutfit, scoreGarment, type GeneratorInput } from "../generator";
import { suggestTodayOutfit } from "../today";
import { blouse, gown, heels, NOW, piece, seedRules, shirtDress, skirt } from "./fixtures";

const blazer = piece("blazer", "outerwear", "Navy blazer");
const formalJumpsuit = piece("formal", "jumpsuits", "Black jumpsuit", { formality_level: "Formal", purchase_price: 900 });
const wardrobe = [blouse, skirt, heels, gown, formalJumpsuit];

function look(day: Partial<GeneratorInput>, garments = wardrobe) {
  return generateOutfit({ mode: "plan", garments, styleRules: seedRules, trendSignal: null, nowMs: NOW, ...day });
}
const idsOf = (outfit: { garments: { id: string }[] }) => outfit.garments.map((garment) => garment.id);

describe("formalwear", () => {
  // 22 degrees is the "mild_clear" kind of weather.
  it.each([
    { weather: "mild_clear" },
    { weather: "mild_clear", occasion: "Work Day" },
    { weather: "mild_clear", occasion: "Casual Day + Dinner" },
    { weather: "mild_clear", occasion: "Weekend" },
    { weather: "mild_clear", occasion: "Event", dress_code: "smart_casual" }
  ])("is not suggested for an ordinary day: %j", (day) => {
    expect(idsOf(look(day))).toEqual(["blouse", "skirt", "heels"]);
  });

  it("is not today's suggestion, even when nothing else covers the look", () => {
    const today = suggestTodayOutfit({ garments: [gown, heels], styleRules: seedRules, weather: "mild_clear", nowMs: NOW });
    expect(idsOf(today)).toEqual(["heels"]);
    expect(today.missing).toEqual(["top", "bottom"]);
  });

  it.each([{ dress_code: "black_tie" }, { dress_code: "formal" }, { occasion: "Event" }])(
    "is suggested, with the rule behind it, for %j",
    (day) => {
      const outfit = look(day, [blouse, skirt, heels, gown]);
      expect(idsOf(outfit)[0]).toBe("gown");
      expect(outfit.firedRules.some((rule) => /^An evening dress/.test(rule.description))).toBe(true);
    }
  );

  it("does not include a shirt dress or formal trousers", () => {
    expect(isFormalwear(shirtDress)).toBe(false);
    expect(isFormalwear(piece("t", "bottoms", "Wool trousers", { formality_level: "formal" }))).toBe(false);
  });
});

describe("the day", () => {
  it("reads planner labels as the values that rules use", () => {
    const day = readDay({ occasion: "Work Day + Dinner", dress_code: "Smart casual", weather: "Mild clear" });
    expect([...day.occasions]).toEqual(expect.arrayContaining(["smart_casual", "workwear", "evening"]));
    expect(day.weather).toBe("mild_clear");
    expect(readDay({ dress_code: "any" }).occasions.size).toBe(0);
  });

  it("counts an avoid rule against a piece, and only in the conditions it names", () => {
    const sandals = piece("sandals", "sandals", "Black sandals");
    const rules = seedRules.filter((rule) => rule.subject_value === "sandals" && rule.predicate === "avoid_with");
    expect(rules).toHaveLength(1);
    expect(scoreGarment(sandals, rules, { weather: "cold_rain" })).toBeLessThan(0);
    expect(scoreGarment(sandals, rules, { weather: "warm_sun" })).toBe(0);
  });
});

describe("the reasons shown", () => {
  const keysOf = (outfit: ReturnType<typeof look>) =>
    outfit.insights.filter((insight) => insight.title !== "Neglected value").map((insight) => insight.key);

  it("claims no fit with the weather or the occasion unless a rule fired", () => {
    const outfit = look({ weather: "cold_rain", occasion: "Travel Day" }, [blouse, skirt, heels]);
    expect(outfit.firedRules).toEqual([]);
    expect(keysOf(outfit)).toEqual([]);
  });

  it("gives the rule itself as the reason, once it has fired", () => {
    const outfit = look({ weather: "mild_clear", occasion: "Work Day" }, [blouse, skirt, heels, blazer]);
    const fired = outfit.firedRules.map((rule) => rule.description);
    expect(outfit.insights.find((insight) => insight.key === "weather")?.body).toMatch(/^A blazer is often most comfortable in mild/);
    expect(outfit.insights.find((insight) => insight.key === "occasion")?.body).toMatch(/^A blazer .*workwear/);
    for (const insight of outfit.insights) {
      if (insight.title !== "Neglected value") expect(fired).toEqual(expect.arrayContaining(insight.tags));
    }
  });

  it("points every reason at pieces that are in the look", () => {
    const outfit = look({ weather: "mild_clear", occasion: "Dinner" }, [...wardrobe, blazer, shirtDress]);
    const inLook = idsOf(outfit);
    expect(outfit.firedRules.length).toBeGreaterThan(0);
    for (const rule of outfit.firedRules) {
      for (const id of rule.garment_ids) expect(inLook).toContain(id);
    }
  });

  it("does not describe a shirt dress as a shirt", () => {
    const outfit = look({}, [shirtDress, heels, blazer]);
    expect(idsOf(outfit)).toContain("shirt-dress");
    expect(outfit.firedRules.map((rule) => rule.description).join(" ")).not.toMatch(/shirt under/);
  });
});
