import type { LookbookListItem, WardrobeLookupItem } from "@/lib/domain/lookbook/service";
import type { SelectOption } from "@/components/garderobe/field";

export type LookbookLinkedItem = LookbookListItem["items"][number];

const SOURCE_LABELS: Record<string, string> = {
  manual: "your own note",
  uploaded_image: "a photo you added",
  editorial_reference: "a magazine or article",
  wishlist: "something you want",
  ai_generated: "generated",
  outfit_reference: "an outfit"
};

export const SOURCE_OPTIONS: SelectOption[] = Object.entries(SOURCE_LABELS).map(([value, label]) => ({
  value,
  label
}));

export function sourceLabel(sourceType: string) {
  return SOURCE_LABELS[sourceType] ?? sourceType.replaceAll("_", " ");
}

export function garmentLabel(garment: WardrobeLookupItem) {
  return [garment.title || garment.category, garment.brand].filter(Boolean).join(" · ");
}

export function desiredItemText(item: LookbookLinkedItem, key: "title" | "category" | "notes") {
  const value = (item.desired_item_json as Record<string, unknown> | null | undefined)?.[key];
  return typeof value === "string" ? value : "";
}

/** Names a linked piece, whether it is owned or still missing. */
export function linkedItemLabel(item: LookbookLinkedItem, garments: WardrobeLookupItem[]) {
  if (item.garment_id) {
    const garment = garments.find((candidate) => candidate.id === item.garment_id);
    return garment ? garmentLabel(garment) : "a piece no longer in your wardrobe";
  }
  const parts = [desiredItemText(item, "title"), desiredItemText(item, "category"), desiredItemText(item, "notes")];
  return parts.filter(Boolean).join(" · ") || "missing piece";
}
