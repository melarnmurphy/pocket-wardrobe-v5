import type { GeneratedOutfit, OutfitGarmentPreview, OutfitItemRole } from "@/lib/domain/outfits";
import { missingRoles, placeChosenPieces, type PlacedPiece } from "@/lib/domain/outfits/composition";
import { isFormalwear, readDay, type DayInput } from "@/lib/domain/outfits/day-context";
import { containsCategoryPattern, garmentMatchesCategoryValue } from "@/lib/domain/outfits/garment-signals";
import { explainLook } from "@/lib/domain/outfits/look-reasons";
import { rankingDelta, recencyPenalty } from "@/lib/domain/outfits/ranking";
import { describeGarmentText, garmentRole, isLayeringGarment } from "@/lib/domain/outfits/roles";
import { expandRulesWithAttributeInference } from "@/lib/domain/style-rules/inference";
import type { StyleRuleListItem } from "@/lib/domain/style-rules/service";
import type { UserTrendMatchWithSignal } from "@/lib/domain/trends";
import { isWearableNow } from "@/lib/domain/wardrobe/browse";
import type { GarmentListItem } from "@/lib/domain/wardrobe/service";

export { collectCategoryPairFiredRules, collectColourFiredRules } from "@/lib/domain/outfits/look-reasons";
export { categoryToRole, formatOutfitRoleLabel } from "@/lib/domain/outfits/roles";

// constraint_type arrived in migration 005, and the generated types do not list it yet.
type RuleWithConstraint = StyleRuleListItem & { constraint_type?: string };

const OPTIONAL_ROLES: OutfitItemRole[] = ["outerwear", "bag", "accessory", "jewellery"];
const OPTIONAL_ROLE_THRESHOLD = 0.2;

export type GeneratorInput = {
  mode: "plan" | "surprise" | "trend";
  garments: GarmentListItem[];
  styleRules: StyleRuleListItem[];
  trendSignal: UserTrendMatchWithSignal | null;
  dress_code?: string;
  weather?: string;
  occasion?: string;
  mustIncludeGarmentIds?: string[];
  // Week generation feeds forward garments already picked for an earlier day
  // so the week doesn't repeat outfits. A role whose candidates are ALL
  // excluded falls back to the unfiltered pool rather than going empty —
  // e.g. a wardrobe with one pair of shoes still gets shoes every day.
  excludeGarmentIds?: string[];
  // Toggled from the iOS week-planner's "Lift underworn pieces" preference.
  // rankingDelta always ran unconditionally before this existed — default
  // true keeps every other caller's behaviour unchanged.
  liftUnderworn?: boolean;
  // 0-1, applies a trend boost scaled by this weight whenever trendSignal is
  // set, independent of mode — "trend" mode itself always passes 1 (service.ts).
  trendWeight?: number;
  nowMs?: number;
};

/**
 * Explains a look that is already put together, such as one imported from a photo. The pieces
 * are fixed, so only the rules that match them are worked out.
 */
export function evaluateOutfitComposition(input: {
  garments: GarmentListItem[];
  styleRules: StyleRuleListItem[];
  dress_code?: string;
  weather?: string;
  occasion?: string;
}): GeneratedOutfit {
  return {
    garments: input.garments.map((garment) => toGarmentPreview(garment, garmentRole(garment))),
    ...explainLook(input.garments, input.styleRules, input),
    explanation: null
  };
}

/** Remove garments blocked by hard constraint rules for the given dress code. */
export function applyHardFilters(
  garments: GarmentListItem[],
  rules: StyleRuleListItem[],
  dress_code: string | undefined
): GarmentListItem[] {
  if (!dress_code) return garments;
  const hardAvoid = (rules as RuleWithConstraint[]).filter(
    r => r.constraint_type === "hard" && r.predicate === "avoid_with" && r.object_value === dress_code
  );
  if (hardAvoid.length === 0) return garments;
  // A wardrobe files jeans under "bottoms", so the title has to be read as well as the category.
  return garments.filter(g => !hardAvoid.some(r =>
    g.category.toLowerCase().includes(r.subject_value.toLowerCase()) ||
    containsCategoryPattern(describeGarmentText(g), r.subject_value)
  ));
}

/** Score a single garment against soft rules for the given context. */
export function scoreGarment(
  garment: GarmentListItem,
  rules: StyleRuleListItem[],
  ctx: DayInput
): number {
  const day = readDay(ctx);
  let score = 0;
  for (const rule of rules as RuleWithConstraint[]) {
    if (rule.constraint_type !== "soft" || !rule.active) continue;
    const subjectMatch =
      rule.subject_type === "category" &&
      garmentMatchesCategoryValue(garment, rule.subject_value);
    const isLayeringObj =
      rule.predicate === "layerable_with" &&
      garmentMatchesCategoryValue(garment, rule.object_value);
    if (!subjectMatch && !isLayeringObj) continue;
    const suitsDay = day.occasions.has(rule.object_value) || rule.object_value === day.weather;
    if (["appropriate_for", "occasion_fit", "works_in_weather"].includes(rule.predicate)) {
      if (subjectMatch && suitsDay) score += rule.weight;
    } else if (rule.predicate === "avoid_with") {
      if (subjectMatch && suitsDay) score -= rule.weight;
    } else if (rule.predicate === "works_in_season") {
      if (subjectMatch) score += rule.weight * 0.5;
    } else {
      if (subjectMatch) score += rule.weight * 0.3;
      else if (isLayeringObj) score += rule.weight * 0.15;
    }
  }
  return score;
}

/** Apply trend boost: garments matching the trend signal's normalized_attributes get a multiplier. */
export function applyTrendBoost(
  score: number,
  garment: GarmentListItem,
  signal: UserTrendMatchWithSignal,
  weight = 1
): number {
  const attrs = signal.trend_signal.normalized_attributes_json as Record<string, unknown>;
  const cat = garment.category.toLowerCase();
  const category = typeof attrs["category"] === "string" ? attrs["category"].toLowerCase() : null;
  const requiredCats = Array.isArray(attrs["required_categories"])
    ? (attrs["required_categories"] as string[]).map(c => c.toLowerCase())
    : null;
  if (category && cat.includes(category)) return score * (1 + signal.score * weight);
  if (requiredCats && requiredCats.some(c => cat.includes(c))) return score * (1 + signal.score * 0.5 * weight);
  return score;
}

function toGarmentPreview(garment: GarmentListItem, role: OutfitItemRole): OutfitGarmentPreview {
  return {
    id: garment.id as string,
    title: garment.title ?? null,
    category: garment.category,
    role,
    preview_url: garment.preview_url ?? null
  };
}

type RankedPiece = { garment: GarmentListItem; score: number; isRepeat: boolean };

/**
 * Puts a look together from the wardrobe, the rules and the day. It is one one-piece, or one top
 * with one bottom, plus shoes and any optional pieces that earn their place. A role that nothing
 * suitable can fill is reported in `missing` and never filled with another kind of piece.
 */
export function generateOutfit(input: GeneratorInput): GeneratedOutfit {
  const day: DayInput = input;
  const { isFormal } = readDay(day);
  const rules = expandRulesWithAttributeInference(input.styleRules);
  // Hard filters use the original rules, because inference only adds soft ones.
  const allowed = applyHardFilters(input.garments, input.styleRules, input.dress_code);
  const allowedIds = new Set(allowed.map((garment) => garment.id));

  const chosenIds = input.mustIncludeGarmentIds ?? [];
  const { placed, leftOut } = placeChosenPieces(
    chosenIds,
    input.garments,
    (garment) => !allowedIds.has(garment.id)
  );
  const builtAround = placed.map(({ garment }) => garment.id as string);

  const candidates = allowed.filter(
    (garment) =>
      isWearableNow(garment) && (isFormal || !isFormalwear(garment)) && !chosenIds.includes(garment.id as string)
  );
  const pick = (role: OutfitItemRole) => pickPiece(role, candidates, rules, input);

  const look: PlacedPiece<GarmentListItem>[] = [...placed];
  const has = (role: OutfitItemRole) => look.some((piece) => piece.role === role);
  const fill = (role: OutfitItemRole, picked: RankedPiece | null) => {
    if (picked && !has(role)) look.push({ garment: picked.garment, role });
  };

  if (!has("dress")) {
    const top = has("top") ? null : pick("top");
    const bottom = has("bottom") ? null : pick("bottom");
    const onePiece = has("top") || has("bottom") ? null : pick("dress");

    if (onePiece && prefersOnePiece(onePiece, top, bottom)) {
      fill("dress", onePiece);
    } else {
      fill("top", top);
      fill("bottom", bottom);
    }
  }
  fill("shoes", pick("shoes"));
  for (const role of OPTIONAL_ROLES) fill(role, pick(role));

  return {
    garments: sortForWearing(look).map(({ garment, role }) => toGarmentPreview(garment, role)),
    ...explainLook(look.map((piece) => piece.garment), rules, day),
    explanation: null,
    missing: missingRoles(look),
    ...(chosenIds.length ? { built_around: builtAround, left_out: leftOut } : {})
  };
}

/** A one-piece wins when separates are incomplete, when they would repeat, or when it scores higher. */
function prefersOnePiece(onePiece: RankedPiece, top: RankedPiece | null, bottom: RankedPiece | null): boolean {
  if (!top || !bottom) return true;
  const separatesRepeat = top.isRepeat || bottom.isRepeat;
  if (onePiece.isRepeat !== separatesRepeat) return separatesRepeat;
  return onePiece.score > (top.score + bottom.score) / 2;
}

/** The best piece for one role, or null when nothing suits. */
function pickPiece(
  role: OutfitItemRole,
  candidates: GarmentListItem[],
  rules: StyleRuleListItem[],
  input: GeneratorInput
): RankedPiece | null {
  const now = input.nowMs ?? Date.now();
  const inRole = candidates.filter((garment) => garmentRole(garment) === role);
  const excluded = new Set(input.excludeGarmentIds ?? []);
  const fresh = inRole.filter((garment) => !excluded.has(garment.id as string));
  const isRepeat = fresh.length === 0;

  const ranked = (isRepeat ? inRole : fresh).flatMap((garment): RankedPiece[] => {
    const rulesScore = scoreGarment(garment, rules, input);
    // An optional piece has to earn its place on the rules alone, before price and wear are counted.
    if (
      OPTIONAL_ROLES.includes(role) &&
      rulesScore < OPTIONAL_ROLE_THRESHOLD &&
      !(role === "outerwear" && isLayeringGarment(garment))
    ) {
      return [];
    }
    const lift = (input.liftUnderworn ?? true) ? rankingDelta(garment) : 0;
    const score = rulesScore + lift - recencyPenalty(garment.last_worn_at, now);
    return [
      {
        garment,
        isRepeat,
        score: input.trendSignal
          ? applyTrendBoost(score, garment, input.trendSignal, input.trendWeight ?? 1)
          : score
      }
    ];
  });

  return ranked.sort((a, b) => b.score - a.score)[0] ?? null;
}

const WEARING_ORDER: OutfitItemRole[] = ["dress", "top", "bottom", "outerwear", "shoes", ...OPTIONAL_ROLES.slice(1), "other"];

function sortForWearing(look: PlacedPiece<GarmentListItem>[]) {
  return [...look].sort((a, b) => WEARING_ORDER.indexOf(a.role) - WEARING_ORDER.indexOf(b.role));
}
