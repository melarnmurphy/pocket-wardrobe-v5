import type { PendingDraft } from "@/lib/domain/ingestion/service";

/** The parts of a draft that a person can correct, as the text in their fields. */
export type DraftEdit = {
  title: string;
  category: string;
  colour: string;
  brand: string;
  material: string;
  style: string;
  notes: string;
  retailer: string;
  purchase_price: string;
  purchase_currency: string;
};

export type DraftField = keyof DraftEdit;

/** What each field is called on screen, in the order the fields are shown. */
export const DRAFT_FIELD_LABELS: Record<DraftField, string> = {
  title: "name",
  category: "category",
  colour: "colour",
  brand: "brand",
  material: "fabric",
  style: "style",
  retailer: "shop",
  purchase_price: "price",
  purchase_currency: "currency",
  notes: "notes"
};

/** Below this, a reading is worth a second look. */
const SURE = 0.8;
/** Below this, a reading is more likely wrong than right. */
const DOUBTFUL = 0.5;
/** Below this, a whole draft is worth a second look. */
export const LOW_CONFIDENCE = 0.6;

export function draftEditFrom({ payload }: Pick<PendingDraft, "payload">): DraftEdit {
  return {
    title: payload.title || payload.tag || "",
    category: payload.category || "",
    colour: payload.colour || "",
    brand: payload.brand ?? "",
    material: payload.material ?? "",
    style: payload.style || "",
    notes: payload.notes ?? "",
    retailer: payload.retailer ?? "",
    purchase_price: typeof payload.purchase_price === "number" ? String(payload.purchase_price) : "",
    purchase_currency: payload.purchase_currency ?? ""
  };
}

/** What the wardrobe needs in order to turn a corrected draft into a piece. */
export function toAcceptedDraft(draftId: string, edit: DraftEdit) {
  const price = edit.purchase_price.trim();
  const currency = edit.purchase_currency.trim().toUpperCase();
  return {
    draftId,
    ...edit,
    purchase_price: price ? Number(price) : undefined,
    purchase_currency: currency || undefined
  };
}

export function needsChecking({ payload }: Pick<PendingDraft, "payload">): boolean {
  return (
    payload.confidence < LOW_CONFIDENCE ||
    Object.values(payload.field_confidence ?? {}).some((confidence) => confidence < SURE)
  );
}

/**
 * The fields to ask about, least certain readings only. A field with no score of its own
 * takes the score of the whole draft. Notes and currency are never asked about, because
 * they are not read from a photo.
 */
export function fieldsToCheck({ payload }: Pick<PendingDraft, "payload">): DraftField[] {
  const uncertain = PHOTO_FIELDS.filter(
    (field) => (payload.field_confidence?.[field] ?? payload.confidence) < SURE
  );
  return uncertain.length ? uncertain : ["category"];
}

export const PHOTO_FIELDS: DraftField[] = [
  "title",
  "category",
  "colour",
  "brand",
  "material",
  "style",
  "retailer",
  "purchase_price"
];

const PROVENANCE_LABELS: Record<string, string> = {
  ai_vision: "read from the photo",
  ai_text: "read from the text",
  url_parse: "read from the link",
  filename_text: "taken from the file name",
  rule_based: "worked out from other details",
  user_manual: "typed by you"
};

export type ConfidenceCue = { level: "unsure" | "doubtful"; note: string };

/** How to mark a guessed field, with where it came from. A sure reading has no mark. */
export function confidenceCue(confidence: number | undefined, provenance?: string): ConfidenceCue | null {
  if (confidence === undefined || confidence >= SURE) return null;
  const origin = provenance ? (PROVENANCE_LABELS[provenance] ?? provenance.replaceAll("_", " ")) : "a guess";
  return {
    level: confidence >= DOUBTFUL ? "unsure" : "doubtful",
    note: `${origin}, ${Math.round(confidence * 100)}% sure`
  };
}

export type DraftGroup = { key: "latest" | "earlier"; drafts: PendingDraft[] };

/** Splits the drafts of the newest import from the older ones that are still waiting. */
export function groupDraftsByImport(drafts: PendingDraft[]): DraftGroup[] {
  const importedAt = (draft: PendingDraft) => new Date(draft.source_created_at ?? draft.created_at).getTime();
  const newest = drafts.reduce<PendingDraft | null>(
    (latest, draft) => (!latest || importedAt(draft) > importedAt(latest) ? draft : latest),
    null
  );
  if (!newest) return [];

  const latest = drafts.filter((draft) => draft.sourceId === newest.sourceId);
  const earlier = drafts.filter((draft) => draft.sourceId !== newest.sourceId);
  return [
    { key: "latest" as const, drafts: latest },
    { key: "earlier" as const, drafts: earlier }
  ].filter((group) => group.drafts.length > 0);
}

export type CropBox = [number, number, number, number];
export type Size = { width: number; height: number };

/** Places a photo so that one garment in it fills a frame. */
export function cropToFrame(box: CropBox, photo: Size, frame: Size) {
  const [left, top, right, bottom] = box;
  const cropWidth = Math.max(right - left, 1);
  const cropHeight = Math.max(bottom - top, 1);
  const scale = Math.max(frame.width / cropWidth, frame.height / cropHeight);
  const width = photo.width * scale;
  const height = photo.height * scale;
  const clamp = (offset: number, overflow: number) => Math.min(Math.max(offset, 0), Math.max(overflow, 0));

  return {
    width,
    height,
    offsetX: clamp(left * scale - (frame.width - cropWidth * scale) / 2, width - frame.width),
    offsetY: clamp(top * scale - (frame.height - cropHeight * scale) / 2, height - frame.height)
  };
}
