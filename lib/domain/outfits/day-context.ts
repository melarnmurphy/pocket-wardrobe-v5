import type { GarmentListItem } from "@/lib/domain/wardrobe/service";
import { describeGarmentText, garmentRole } from "@/lib/domain/outfits/roles";

/** What is known about the day, in the words the person or the planner used. */
export type DayInput = {
  dress_code?: string | null;
  weather?: string | null;
  occasion?: string | null;
};

/** The same day, in the values that style rules are written against. */
export type DayContext = {
  /** The dress code and every occasion that applies, such as "smart_casual" or "workwear". */
  occasions: Set<string>;
  weather: string | null;
  /** Whether evening or black tie clothes suit the day. */
  isFormal: boolean;
};

/** Planner occasions are written for people, so each one names the rule occasions it covers. */
const RULE_OCCASIONS: Record<string, string[]> = {
  work_day: ["workwear"],
  office_day: ["workwear"],
  casual_day: ["casual"],
  travel_day: ["casual"],
  weekend: ["casual"],
  dinner: ["evening"],
  event: ["evening", "formal_evening"]
};

const FORMAL_CODES = new Set(["formal", "black_tie", "white_tie"]);
const FORMAL_OCCASION = /\b(formal|black tie|gala|ball|wedding|evening|event|opera|prom)\b/;

function toRuleValue(text: string | null | undefined): string {
  return (text ?? "").trim().toLowerCase().replace(/[\s-]+/g, "_");
}

export function readDay({ dress_code, weather, occasion }: DayInput): DayContext {
  const dressCode = toRuleValue(dress_code);
  const hasDressCode = Boolean(dressCode) && dressCode !== "any";
  const parts = (occasion ?? "").split(" + ").map(toRuleValue).filter(Boolean);

  return {
    occasions: new Set([
      ...(hasDressCode ? [dressCode] : []),
      ...parts.flatMap((part) => [part, ...(RULE_OCCASIONS[part] ?? [])])
    ]),
    weather: toRuleValue(weather) || null,
    // The dress code decides when there is one. Otherwise the main occasion does.
    isFormal: hasDressCode
      ? FORMAL_CODES.has(dressCode)
      : FORMAL_OCCASION.test((parts[0] ?? "").replaceAll("_", " "))
  };
}

const FORMALWEAR = /\b(ball ?gown|gown|evening ?(dress|wear)|tuxedo|dinner jacket|black tie)\b/;
const FORMAL_LEVEL = /^(formal|black[ _-]tie|evening|formal[ _-]evening)$/;

/** A gown, a dinner jacket or a one-piece marked as formal. None of these suits an ordinary day. */
export function isFormalwear(
  garment: Pick<GarmentListItem, "category" | "subcategory" | "title"> &
    Partial<Pick<GarmentListItem, "formality_level">>
): boolean {
  if (FORMALWEAR.test(describeGarmentText(garment))) return true;
  return garmentRole(garment) === "dress" && FORMAL_LEVEL.test(garment.formality_level?.trim().toLowerCase() ?? "");
}
