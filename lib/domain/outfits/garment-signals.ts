import { isFormalwear } from "@/lib/domain/outfits/day-context";
import { describeGarmentText, garmentRole } from "@/lib/domain/outfits/roles";
import type { GarmentListItem } from "@/lib/domain/wardrobe/service";

const CATEGORY_SIGNAL_PATTERNS: Array<[string, string[]]> = [
  ["t-shirt", ["t-shirt", "tee", "longsleeve tee", "long sleeve tee"]],
  ["shirt", ["shirt", "button-down", "button down", "oxford"]],
  ["cardigan", ["cardigan", "cardi"]],
  ["knitwear", ["knitwear", "knit", "jumper", "sweater", "cardigan", "cardi"]],
  ["blazer", ["blazer"]],
  ["waistcoat", ["waistcoat"]],
  ["jacket", ["jacket"]],
  ["coat", ["coat"]],
  ["turtleneck", ["turtleneck"]],
  ["tank", ["tank", "cami"]],
  ["vest", ["vest"]],
  ["bodysuit", ["bodysuit"]],
  ["dress", ["dress"]],
  ["denim jacket", ["denim jacket"]],
  ["base-layer", ["base layer", "baselayer"]]
];

type NamedGarment = Pick<GarmentListItem, "category" | "subcategory" | "title"> &
  Partial<Pick<GarmentListItem, "formality_level">>;

export function containsCategoryPattern(text: string, pattern: string) {
  // People write their own rules, so the value can hold any character.
  const escaped = pattern.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const regex = new RegExp(`\\b${escaped.replace(/[-/ ]+/g, "[-/ ]")}\\b`, "i");
  return regex.test(text);
}

// Every rule asks about every piece, so the answer for a piece is worked out once.
const signalsByGarment = new WeakMap<NamedGarment, Set<string>>();

function getGarmentCategorySignals(garment: NamedGarment): Set<string> {
  const known = signalsByGarment.get(garment);
  if (known) return known;
  const signals = readCategorySignals(garment);
  signalsByGarment.set(garment, signals);
  return signals;
}

function readCategorySignals(garment: NamedGarment): Set<string> {
  const haystack = describeGarmentText(garment);
  const signals = new Set<string>();

  if (garment.category) {
    signals.add(garment.category.toLowerCase());
  }

  // A shirt dress is a dress, so rules about shirts and blazers do not describe it.
  if (garmentRole(garment) === "dress") {
    signals.add("dress");
    if (isFormalwear(garment)) signals.add("evening dress");
    return signals;
  }

  for (const [signal, patterns] of CATEGORY_SIGNAL_PATTERNS) {
    if (patterns.some((pattern) => containsCategoryPattern(haystack, pattern))) {
      signals.add(signal);
    }
  }

  return signals;
}

export function garmentMatchesCategoryValue(
  garment: NamedGarment,
  value: string
) {
  const normalizedValue = value.toLowerCase();
  const signals = getGarmentCategorySignals(garment);

  if (normalizedValue === "shirt" && signals.has("t-shirt")) {
    return false;
  }

  return signals.has(normalizedValue);
}

