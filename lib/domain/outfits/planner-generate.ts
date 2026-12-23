import type { GenerateOutfitInput } from "@/lib/domain/outfits";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The most pieces one look can be built around, which is also the limit on the request. */
const MAX_CHOSEN_PIECES = 20;

/** Reads a comma-separated list of piece ids, such as the `pieces` value in the planner's address. */
export function parseMustIncludeGarmentIds(raw: string | null | undefined): string[] {
  if (!raw?.trim()) return [];
  const seen = new Set<string>();
  const ids: string[] = [];
  for (const part of raw.split(",")) {
    const id = part.trim();
    if (!UUID_RE.test(id) || seen.has(id)) continue;
    seen.add(id);
    ids.push(id);
  }
  return ids.slice(0, MAX_CHOSEN_PIECES);
}

export function buildPlannerGenerateInput(input: {
  pendingTrendSignalId?: string | null;
  mustIncludeGarmentIds?: string[] | null;
  occasion: string;
  dressCode: string;
  weather: string;
}): GenerateOutfitInput {
  const ids = parseMustIncludeGarmentIds((input.mustIncludeGarmentIds ?? []).join(","));
  const mustInclude = ids.length ? { must_include_garment_ids: ids } : {};
  const pending = input.pendingTrendSignalId?.trim();
  if (pending) {
    return { mode: "trend", trend_signal_id: pending, ...mustInclude };
  }

  return {
    mode: "plan",
    occasion: input.occasion.trim() || null,
    dress_code: input.dressCode === "any" ? null : input.dressCode,
    weather: input.weather,
    ...mustInclude
  };
}
