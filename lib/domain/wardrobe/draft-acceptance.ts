import { getCanonicalWardrobeColour } from "@/lib/domain/wardrobe/colours";
import type { AcceptGarmentDraftParams } from "@/lib/domain/wardrobe/service";
import type { Json } from "@/types/database";

/** The columns that `AcceptableDraft` describes. */
export const ACCEPTABLE_DRAFT_COLUMNS =
  "id, source_id, draft_payload_json, status, garment_sources(storage_path, source_type, source_metadata_json)";

export type AcceptableDraft = {
  id: string;
  source_id: string | null;
  status: string;
  draft_payload_json: Record<string, unknown>;
  garment_sources?: {
    storage_path: string | null;
    source_type: string;
    source_metadata_json: Record<string, unknown> | null;
  } | null;
};

/** What the person confirmed. A field that is left out or blank keeps the value on the draft. */
export type DraftOverrides = {
  title: string;
  category: string;
  colour?: string;
  brand?: string;
  material?: string;
  style?: string;
  notes?: string;
  retailer?: string;
  purchase_price?: number;
  purchase_currency?: string;
};

const RECEIPT_LIKE_SOURCE_TYPES = new Set([
  "receipt",
  "forwarded_email",
  "read_email",
  "docket_photo",
  "pdf",
  "screenshot"
]);

function readText(value: unknown): string | null {
  return value ? String(value).trim() || null : null;
}

/** A blank price is unknown. Number("") would make it 0. */
function readPrice(value: unknown): number | null {
  if (typeof value !== "number" && !readText(value)) return null;
  const price = Number(value);
  return Number.isFinite(price) ? price : null;
}

function readNumber(value: unknown): number | null {
  return typeof value === "number" ? value : null;
}

function priceSourceFor(sourceType: string | null) {
  if (sourceType && RECEIPT_LIKE_SOURCE_TYPES.has(sourceType)) return "receipt";
  return sourceType === "product_url" || sourceType === "website_image" ? "store" : "manual";
}

export function draftMetadata(payload: Record<string, unknown>): Record<string, unknown> {
  const { metadata } = payload;
  return metadata && typeof metadata === "object" && !Array.isArray(metadata)
    ? (metadata as Record<string, unknown>)
    : {};
}

/** Combines a draft with the person's corrections, ready for `acceptGarmentDraftTransaction`. */
export function buildDraftAcceptance(
  userId: string,
  draft: AcceptableDraft,
  overrides: DraftOverrides
): AcceptGarmentDraftParams {
  if (!draft.source_id) throw new Error("Draft provenance is missing. Try uploading it again.");

  const payload = draft.draft_payload_json;
  const source = draft.garment_sources;
  const sourceType = readText(payload.source_type);
  const colour = readText(overrides.colour) ?? readText(payload.colour);
  const brand = readText(overrides.brand) ?? readText(payload.brand);
  const material = readText(overrides.material) ?? readText(payload.material);
  const style = readText(overrides.style) ?? readText(payload.style);
  const notes = readText(overrides.notes);
  const retailer = readText(overrides.retailer) ?? readText(payload.retailer);
  const purchasePrice = overrides.purchase_price ?? readPrice(payload.purchase_price);
  const purchaseCurrency = readText(overrides.purchase_currency) ?? readText(payload.purchase_currency);
  const cropPath = readText(payload.crop_path);
  const imagePath = cropPath ?? (source?.source_type === "direct_upload" ? source.storage_path : null);
  const imageSize = cropPath
    ? { width: payload.crop_width, height: payload.crop_height }
    : source?.source_metadata_json;

  return {
    userId,
    draftId: draft.id,
    title: overrides.title,
    category: overrides.category,
    brand,
    material,
    description: notes,
    retailer,
    purchasePrice,
    purchaseCurrency,
    priceSource: purchasePrice === null ? null : priceSourceFor(sourceType),
    colourFamily: getCanonicalWardrobeColour(colour)?.family ?? null,
    embedding: Array.isArray(payload.embedding)
      ? payload.embedding.filter((value): value is number => typeof value === "number")
      : null,
    extractionMetadata: {
      draft_source: sourceType ?? "direct_upload",
      draft_style: style,
      draft_colour: colour,
      draft_brand: brand,
      draft_retailer: retailer,
      source_id: draft.source_id,
      ...draftMetadata(payload)
    } as Json,
    sourceId: draft.source_id,
    imageType: cropPath ? "cropped" : imagePath ? "original" : null,
    imagePath,
    imageWidth: readNumber(imageSize?.width),
    imageHeight: readNumber(imageSize?.height),
    draftPayload: {
      ...payload,
      title: overrides.title,
      tag: overrides.title,
      category: overrides.category,
      colour,
      brand,
      material,
      style,
      notes,
      retailer,
      purchase_price: purchasePrice,
      purchase_currency: purchaseCurrency
    } as Json
  };
}
