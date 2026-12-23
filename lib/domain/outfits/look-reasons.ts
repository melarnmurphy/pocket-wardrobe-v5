import type { FiredRule, OutfitInsight } from "@/lib/domain/outfits";
import { readDay, type DayInput } from "@/lib/domain/outfits/day-context";
import { garmentMatchesCategoryValue } from "@/lib/domain/outfits/garment-signals";
import { valueNeglect } from "@/lib/domain/outfits/neglect";
import { inferColourFamilyFromText } from "@/lib/domain/style-rules/knowledge/colours";
import type { StyleRuleListItem } from "@/lib/domain/style-rules/service";
import type { GarmentListItem } from "@/lib/domain/wardrobe/service";

/*
 * Why a look works. Every reason comes from a rule that matched the pieces and the day, so
 * nothing here may describe a rule that did not fire.
 */

// constraint_type arrived in migration 005, and the generated types do not list it yet.
type RuleWithConstraint = StyleRuleListItem & { constraint_type?: string };

function describeLayeringSubject(
  garment: Pick<GarmentListItem, "fit" | "category" | "subcategory" | "title">,
  fallback: string
) {
  const normalizedFallback = fallback.toLowerCase();
  const fit = garment.fit?.toLowerCase() ?? null;

  if (fit === "fitted" && normalizedFallback === "t-shirt") {
    return "fitted t-shirt";
  }

  if (fit === "fitted" && normalizedFallback === "shirt") {
    return "fitted shirt";
  }

  return fallback;
}

function customizeLayeringExplanation(
  rule: Pick<RuleWithConstraint, "subject_value" | "object_value" | "explanation" | "predicate">,
  subjectGarment: Pick<GarmentListItem, "fit" | "category" | "subcategory" | "title">
) {
  const base = rule.explanation || rule.predicate;
  const subjectLabel = describeLayeringSubject(subjectGarment, rule.subject_value);
  const replacement = `A ${subjectLabel} under a ${rule.object_value}`;

  return base.replace(
    new RegExp(`^A\\s+${rule.subject_value}\\s+under\\s+a\\s+${rule.object_value}`, "i"),
    replacement
  );
}

function getGarmentColourFamily(
  garment: Pick<GarmentListItem, "primary_colour_family" | "title" | "category" | "subcategory">
) {
  if (garment.primary_colour_family) {
    return garment.primary_colour_family.toLowerCase();
  }

  return inferColourFamilyFromText(
    [garment.title, garment.subcategory, garment.category].filter(Boolean).join(" ")
  );
}

function getGarmentColourDescriptor(
  garment: Pick<GarmentListItem, "title" | "category" | "subcategory">
) {
  return [garment.title, garment.subcategory, garment.category].filter(Boolean).join(" ").toLowerCase();
}

function isNavyLikeGarment(
  garment: Pick<
    GarmentListItem,
    "primary_colour_family" | "primary_colour_hex" | "title" | "category" | "subcategory"
  >
) {
  if (getGarmentColourFamily(garment) !== "blue") {
    return false;
  }

  const descriptor = getGarmentColourDescriptor(garment);
  if (/\b(navy|midnight|marine|ink|deep blue)\b/i.test(descriptor)) {
    return true;
  }

  const luminance = getHexRelativeLuminance(garment.primary_colour_hex);
  return luminance !== null && luminance < 0.16;
}

function getHexRelativeLuminance(hex: string | null | undefined) {
  const normalized = (hex ?? "").trim();
  const match = normalized.match(/^#?([0-9a-f]{6})$/i);

  if (!match) {
    return null;
  }

  const value = match[1];
  const channels = [0, 2, 4].map((index) => Number.parseInt(value.slice(index, index + 2), 16) / 255);
  const linear = channels.map((channel) =>
    channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
  );

  const [r, g, b] = linear;
  return (0.2126 * r) + (0.7152 * g) + (0.0722 * b);
}

function getDarkPairContrast(
  left: Pick<GarmentListItem, "primary_colour_hex">,
  right: Pick<GarmentListItem, "primary_colour_hex">
) {
  const leftLum = getHexRelativeLuminance(left.primary_colour_hex);
  const rightLum = getHexRelativeLuminance(right.primary_colour_hex);

  if (leftLum === null || rightLum === null) {
    return null;
  }

  return Math.abs(leftLum - rightLum);
}

function collectDarkTonalColourRules(garments: GarmentListItem[]): FiredRule[] {
  const firedRules: FiredRule[] = [];
  const firedRuleKeys = new Set<string>();
  const blackGarments = garments.filter((garment) => getGarmentColourFamily(garment) === "black");
  const navyGarments = garments.filter((garment) => isNavyLikeGarment(garment));

  for (const blackGarment of blackGarments) {
    for (const navyGarment of navyGarments) {
      if (blackGarment.id === navyGarment.id) {
        continue;
      }

      const garmentIds = [blackGarment.id as string, navyGarment.id as string].sort();
      const contrast = getDarkPairContrast(blackGarment, navyGarment);
      const description =
        contrast !== null && contrast < 0.03
          ? "Navy and black are both very dark here, so the pairing needs texture or a clearer shade break to avoid reading accidental."
          : "Navy and black read as an intentional dark-neutral pairing when the contrast is visible.";
      const key = `${description}:${garmentIds.join(":")}`;

      if (firedRuleKeys.has(key)) {
        continue;
      }

      firedRuleKeys.add(key);
      firedRules.push({
        description,
        garment_ids: garmentIds
      });
    }
  }

  return firedRules;
}

export function collectColourFiredRules(
  garments: GarmentListItem[],
  rules: StyleRuleListItem[]
): FiredRule[] {
  const firedRules: FiredRule[] = [];
  const firedRuleKeys = new Set<string>();

  for (const rule of rules as RuleWithConstraint[]) {
    if (rule.constraint_type !== "soft" || rule.active === false) continue;
    if (
      !(
        (rule.subject_type === "colour" || rule.subject_type === "colour_family") &&
        (rule.object_type === "colour" || rule.object_type === "colour_family") &&
        ["pairs_with", "grounds", "grounded_by"].includes(rule.predicate)
      )
    ) {
      continue;
    }

    for (let leftIndex = 0; leftIndex < garments.length; leftIndex += 1) {
      const leftGarment = garments[leftIndex];
      const leftColour = getGarmentColourFamily(leftGarment);
      if (!leftColour || leftColour !== rule.subject_value.toLowerCase()) continue;

      for (let rightIndex = 0; rightIndex < garments.length; rightIndex += 1) {
        if (leftIndex === rightIndex) continue;

        const rightGarment = garments[rightIndex];
        const rightColour = getGarmentColourFamily(rightGarment);
        if (!rightColour || rightColour !== rule.object_value.toLowerCase()) continue;

        const garmentIds = [leftGarment.id as string, rightGarment.id as string].sort();
        const key = `${rule.explanation || rule.predicate}:${garmentIds.join(":")}`;
        if (firedRuleKeys.has(key)) continue;

        firedRuleKeys.add(key);
        firedRules.push({
          description: rule.explanation || rule.predicate,
          garment_ids: garmentIds
        });
      }
    }
  }

  return firedRules;
}

export function collectCategoryPairFiredRules(
  garments: GarmentListItem[],
  rules: StyleRuleListItem[]
): FiredRule[] {
  const firedRules: FiredRule[] = [];
  const firedRuleKeys = new Set<string>();

  for (const rule of rules as RuleWithConstraint[]) {
    if (rule.constraint_type !== "soft" || rule.active === false) continue;
    if (rule.subject_type !== "category" || rule.object_type !== "category" || rule.predicate !== "pairs_with") continue;

    for (const subject of garments) {
      if (!garmentMatchesCategoryValue(subject, rule.subject_value)) continue;
      for (const object of garments) {
        if (subject.id === object.id || !garmentMatchesCategoryValue(object, rule.object_value)) continue;
        const garmentIds = [subject.id as string, object.id as string].sort();
        const key = `${rule.explanation || rule.predicate}:${garmentIds.join(":")}`;
        if (firedRuleKeys.has(key)) continue;
        firedRuleKeys.add(key);
        firedRules.push({
          description: rule.explanation || rule.predicate,
          garment_ids: garmentIds
        });
      }
    }
  }

  return firedRules;
}

type ReasonKind = "layering" | "occasion" | "weather" | "palette" | "pairing";
type Reason = FiredRule & { kind: ReasonKind };

/** Matches every rule against the pieces and the day, and turns the matches into reasons. */
export function explainLook(
  garments: GarmentListItem[],
  rules: StyleRuleListItem[],
  day: DayInput
): { firedRules: FiredRule[]; insights: OutfitInsight[] } {
  const reasons: Reason[] = [];
  const seen = new Set<string>();
  const add = (kind: ReasonKind, rule: FiredRule) => {
    const key = `${rule.description}:${rule.garment_ids.join(":")}`;
    if (seen.has(key)) return;
    seen.add(key);
    reasons.push({ ...rule, kind });
  };

  for (const rule of collectCategoryReasons(garments, rules, day)) add(rule.kind, rule);
  for (const rule of collectColourFiredRules(garments, rules)) add("palette", rule);
  for (const rule of collectCategoryPairFiredRules(garments, rules)) add("pairing", rule);
  for (const rule of collectDarkTonalColourRules(garments)) add("palette", rule);

  return {
    firedRules: reasons.map(({ description, garment_ids }) => ({ description, garment_ids })),
    insights: buildInsights(reasons, garments)
  };
}

function collectCategoryReasons(
  garments: GarmentListItem[],
  rules: StyleRuleListItem[],
  dayInput: DayInput
): Reason[] {
  const day = readDay(dayInput);
  const reasons: Reason[] = [];

  for (const rule of rules as RuleWithConstraint[]) {
    if (rule.constraint_type !== "soft" || rule.active === false) continue;
    if (rule.subject_type !== "category" || rule.id?.startsWith("inferred:")) continue;

    const subjects = () => garments.filter((garment) => garmentMatchesCategoryValue(garment, rule.subject_value));

    if (rule.predicate === "layerable_with") {
      const layers = garments.filter((garment) => garmentMatchesCategoryValue(garment, rule.object_value));
      for (const subject of subjects()) {
        for (const layer of layers) {
          if (subject.id === layer.id) continue;
          reasons.push({
            kind: "layering",
            description: customizeLayeringExplanation(rule, subject),
            garment_ids: [subject.id as string, layer.id as string].sort()
          });
        }
      }
      continue;
    }

    const kind: ReasonKind | null =
      (rule.predicate === "appropriate_for" || rule.predicate === "occasion_fit") &&
      day.occasions.has(rule.object_value)
        ? "occasion"
        : rule.predicate === "works_in_weather" && rule.object_value === day.weather
          ? "weather"
          : null;
    if (!kind) continue;

    for (const subject of subjects()) {
      reasons.push({
        kind,
        description: rule.explanation || rule.predicate,
        garment_ids: [subject.id as string]
      });
    }
  }

  return reasons;
}

function buildInsights(reasons: Reason[], garments: GarmentListItem[]): OutfitInsight[] {
  const descriptionsOf = (kind: ReasonKind) =>
    reasons.filter((reason) => reason.kind === kind).map((reason) => reason.description);
  const insights: OutfitInsight[] = [];

  const palette = descriptionsOf("palette");
  if (palette.length) {
    insights.push({ key: "palette", title: "Palette Balance", body: describePalette(palette), tags: palette });
  }

  for (const [key, title] of [
    ["layering", "Layering"],
    ["weather", "Weather Fit"],
    ["occasion", "Occasion Fit"]
  ] as const) {
    const tags = descriptionsOf(key);
    if (tags.length) insights.push({ key, title, body: tags[0], tags });
  }

  for (const garment of garments) {
    const neglect = valueNeglect(garment);
    if (neglect == null || neglect < 100) continue;
    const amount = Math.round(neglect);
    const currency = garment.purchase_currency?.trim();
    insights.push({
      key: "occasion",
      title: "Neglected value",
      body: `${garment.title ?? garment.category} is costing ${currency ? `${currency} ${amount}` : `$${amount}`} per wear.`,
      tags: ["cost-per-wear"]
    });
  }

  return insights;
}

function describePalette(rules: string[]): string {
  const mentions = (pattern: RegExp) => rules.some((rule) => pattern.test(rule));
  const hasNeutralAnchor = mentions(/neutral anchor|grounds/i);

  if (mentions(/too close|clearer shade break|accidental/i)) {
    return "This dark pairing is viable, but the navy and black are sitting very close together. It will look better when texture, sheen, or a clearer shade break makes the contrast feel intentional.";
  }
  if (mentions(/dark-neutral pairing|contrast is visible/i)) {
    return "Navy and black are working here because the dark tones are still visibly distinct, so the combination reads polished instead of accidental.";
  }
  if (hasNeutralAnchor && mentions(/triadic/i)) {
    return "The stronger colours are not carrying equal weight: the dark neutral is grounding the outfit, while the brighter colour pairing stays deliberate instead of loud.";
  }
  if (hasNeutralAnchor) {
    return "A dark neutral is stabilising the stronger tones, which keeps the palette clean and intentional.";
  }
  return "The colour relationships are supporting each other rather than competing for equal attention.";
}
