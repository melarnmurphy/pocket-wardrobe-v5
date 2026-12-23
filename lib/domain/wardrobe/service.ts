import { cache } from "react";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getRequiredUser } from "@/lib/auth";
import type { ServiceContext } from "@/lib/domain/service-context";
import {
  availabilitySchema,
  createGarmentSchema,
  garmentSchema,
  letGoReasonSchema,
  type Availability,
  type LetGoReason
} from "@/lib/domain/wardrobe";
import {
  getCanonicalWardrobeColour,
  type WardrobeColourFamily
} from "@/lib/domain/wardrobe/colours";
import { garment3dAssetSchema } from "@/lib/domain/avatar";
import { assertSafeRemoteUrl } from "@/lib/security/safe-remote-url";
import {
  analyseImageColours,
  buildFeatureDerivative
} from "@/lib/domain/wardrobe/image-analysis";
import { logger } from "@/lib/observability/logger";
import { signGarmentImagePaths } from "@/lib/domain/wardrobe/signed-urls";
import type { Database, TablesInsert, TablesUpdate } from "@/types/database";

type Json = Database["public"]["Tables"]["garments"]["Row"]["extraction_metadata_json"];
type GarmentRow = Database["public"]["Tables"]["garments"]["Row"];
type GarmentListRow = Pick<
  GarmentRow,
  | "id"
  | "user_id"
  | "title"
  | "description"
  | "brand"
  | "category"
  | "subcategory"
  | "pattern"
  | "material"
  | "size"
  | "fit"
  | "formality_level"
  | "seasonality"
  | "wardrobe_status"
  | "availability"
  | "archived_at"
  | "archive_reason"
  | "seasonally_stored_at"
  | "let_go_reason"
  | "let_go_added_at"
  | "let_go_estimate_cents"
  | "price_source"
  | "purchase_price"
  | "purchase_currency"
  | "purchase_date"
  | "retailer"
  | "favourite_score"
  | "wear_count"
  | "last_worn_at"
  | "cost_per_wear"
  | "extraction_metadata_json"
  | "created_at"
  | "updated_at"
>;
type GarmentInsert = TablesInsert<"garments">;
type ColourRow = Database["public"]["Tables"]["colours"]["Row"];
type GarmentColourRow = Database["public"]["Tables"]["garment_colours"]["Row"];
type GarmentColourInsert = TablesInsert<"garment_colours">;
type GarmentImageRow = Database["public"]["Tables"]["garment_images"]["Row"];
type GarmentImageInsert = TablesInsert<"garment_images">;
type Garment3dAssetRow = Database["public"]["Tables"]["garment_3d_assets"]["Row"];
type Garment3dAssetInsert = TablesInsert<"garment_3d_assets">;
type GarmentSourceInsert = TablesInsert<"garment_sources">;
type WearEventRow = Database["public"]["Tables"]["wear_events"]["Row"];
type WearEventUpdate = TablesUpdate<"wear_events">;
type GarmentFavouriteLookupRow = Pick<GarmentRow, "id" | "favourite_score">;

const PRODUCT_IMAGE_FETCH_TIMEOUT_MS = 2500;

const timestampSchema = z.string().min(1);

const garmentRowSchema = garmentSchema.extend({
  wear_count: z.number().int().nonnegative().default(0),
  favourite_score: z.coerce.number().nullable().optional(),
  cost_per_wear: z.coerce.number().nullable().optional(),
  last_worn_at: timestampSchema.nullable().optional(),
  primary_colour_family: z.string().nullable().optional(),
  primary_colour_hex: z.string().nullable().optional(),
  availability: availabilitySchema.default("wearable"),
  archived_at: timestampSchema.nullable().optional(),
  archive_reason: z.string().nullable().optional(),
  seasonally_stored_at: timestampSchema.nullable().optional(),
  let_go_reason: letGoReasonSchema.nullable().optional(),
  let_go_added_at: timestampSchema.nullable().optional(),
  let_go_estimate_cents: z.coerce.number().int().nonnegative().nullable().optional(),
  price_source: z.enum(["store", "receipt", "manual"]).nullable().optional(),
  created_at: timestampSchema,
  updated_at: timestampSchema
});

const garmentListItemSchema = garmentRowSchema.omit({ extraction_metadata_json: true });

const garmentImageSchema = z.object({
  id: z.string().uuid(),
  garment_id: z.string().uuid(),
  image_type: z.enum(["original", "cutout", "cropped", "thumbnail"]),
  storage_path: z.string().min(1),
  width: z.coerce.number().int().nullable().optional(),
  height: z.coerce.number().int().nullable().optional(),
  created_at: timestampSchema,
  preview_url: z.string().nullable().optional()
});

const garmentSourceSchema = z.object({
  id: z.string().uuid()
});

const garment3dAssetRowSchema = garment3dAssetSchema.extend({
  id: z.string().uuid(),
  garment_id: z.string().uuid(),
  created_at: timestampSchema,
  updated_at: timestampSchema
});

const garmentFavouriteLookupSchema = z.object({
  id: z.string().uuid(),
  favourite_score: z.coerce.number().nullable().optional()
});

const colourSchema = z.object({
  id: z.string().uuid(),
  family: z.string().min(1),
  hex: z.string().min(1)
});

const garmentColourSchema = z.object({
  id: z.string().uuid(),
  garment_id: z.string().uuid(),
  colour_id: z.string().uuid(),
  dominance: z.coerce.number(),
  is_primary: z.boolean(),
  created_at: timestampSchema
});

const garmentRecentWearSchema = z.object({
  id: z.string().uuid(),
  garment_id: z.string().uuid(),
  worn_at: timestampSchema,
  occasion: z.string().nullable().optional(),
  notes: z.string().nullable().optional()
});

/** A piece as the grid, planner and generator use it. */
export type GarmentListItem = z.infer<typeof garmentListItemSchema> & {
  preview_url: string | null;
};

/** One piece with everything its detail view shows. This is loaded one piece at a time. */
export type GarmentDetail = z.infer<typeof garmentRowSchema> & {
  images: z.infer<typeof garmentImageSchema>[];
  three_d_assets: z.infer<typeof garment3dAssetRowSchema>[];
  preview_url: string | null;
  recent_wear_events: z.infer<typeof garmentRecentWearSchema>[];
};

/** The little that a picker or a restore list needs to name a piece. */
export type GarmentSummary = { id: string; title: string | null; category: string };

type FeatureImageCandidate = Pick<
  z.infer<typeof garmentImageSchema>,
  "id" | "image_type" | "storage_path" | "created_at"
>;

function featureImageTypeRank(imageType: z.infer<typeof garmentImageSchema>["image_type"]) {
  switch (imageType) {
    case "cutout":
      return 0;
    case "cropped":
      return 1;
    case "thumbnail":
      return 2;
    case "original":
    default:
      return 3;
  }
}

function getPreferredFeatureImageId(extractionMetadata: Json | null | undefined) {
  const value =
    extractionMetadata &&
    typeof extractionMetadata === "object" &&
    "preferred_feature_image_id" in extractionMetadata
      ? extractionMetadata["preferred_feature_image_id"]
      : null;

  return typeof value === "string" && value.length > 0 ? value : null;
}

export function getFeatureImagePath(
  images: FeatureImageCandidate[],
  preferredImageId?: string | null
) {
  if (preferredImageId) {
    const preferredImage = images.find((image) => image.id === preferredImageId);
    if (preferredImage) {
      return preferredImage.storage_path;
    }
  }

  const featureImage = [...images].sort((left, right) => {
    const rankDiff = featureImageTypeRank(left.image_type) - featureImageTypeRank(right.image_type);
    if (rankDiff !== 0) {
      return rankDiff;
    }

    return new Date(right.created_at).getTime() - new Date(left.created_at).getTime();
  })[0];

  return featureImage?.storage_path ?? null;
}

async function syncGarmentPrimaryColour(params: {
  supabase: Awaited<ReturnType<typeof createClient>>;
  garmentId: string;
  primaryColourFamily?: WardrobeColourFamily | null;
}) {
  const { supabase, garmentId, primaryColourFamily } = params;

  const canonicalColour = primaryColourFamily
    ? getCanonicalWardrobeColour(primaryColourFamily)
    : null;

  const { data: existingLinks, error: existingLinksError } = await supabase
    .from("garment_colours")
    .select("id,garment_id,colour_id,dominance,is_primary,created_at")
    .eq("garment_id", garmentId);

  if (existingLinksError) {
    throw new Error(existingLinksError.message);
  }

  const parsedExistingLinks = z
    .array(garmentColourSchema)
    .parse((existingLinks ?? []) satisfies GarmentColourRow[]);

  if (!canonicalColour) {
    const primaryLinkIds = parsedExistingLinks
      .filter((entry) => entry.is_primary)
      .map((entry) => entry.id);

    if (primaryLinkIds.length) {
      const { error: deletePrimaryLinksError } = await supabase
        .from("garment_colours")
        .delete()
        .in("id", primaryLinkIds);

      if (deletePrimaryLinksError) {
        throw new Error(deletePrimaryLinksError.message);
      }
    }

    return {
      primary_colour_family: null,
      primary_colour_hex: null
    };
  }

  const { data: existingColour, error: existingColourError } = await supabase
    .from("colours")
    .select("id,family,hex")
    .eq("family", canonicalColour.family)
    .limit(1)
    .maybeSingle();

  if (existingColourError) {
    throw new Error(existingColourError.message);
  }

  const parsedExistingColour = existingColour
    ? colourSchema.parse(existingColour satisfies ColourRow)
    : null;
  const colourId = parsedExistingColour?.id ?? null;

  // Global colour taxonomy must be seeded via migration, not lazily inserted
  // during a user-owned request path that is protected by read-only RLS.
  if (!colourId) {
    return {
      primary_colour_family: null,
      primary_colour_hex: null
    };
  }

  const linkForColour = parsedExistingLinks.find((entry) => entry.colour_id === colourId);
  const linksToRemove = parsedExistingLinks
    .filter((entry) => entry.is_primary && entry.colour_id !== colourId)
    .map((entry) => entry.id);

  if (linksToRemove.length) {
    const { error: deleteLinksError } = await supabase
      .from("garment_colours")
      .delete()
      .in("id", linksToRemove);

    if (deleteLinksError) {
      throw new Error(deleteLinksError.message);
    }
  }

  if (!linkForColour) {
    const garmentColourPayload: GarmentColourInsert = {
      garment_id: garmentId,
      colour_id: colourId,
      dominance: 1,
      is_primary: true
    };

    const { error: insertLinkError } = await supabase
      .from("garment_colours")
      .insert(garmentColourPayload as never);

    if (insertLinkError) {
      throw new Error(insertLinkError.message);
    }
  } else if (!linkForColour.is_primary || linkForColour.dominance !== 1) {
    const { error: updateLinkError } = await supabase
      .from("garment_colours")
      .update(({ is_primary: true, dominance: 1 } satisfies Partial<GarmentColourInsert>) as never)
      .eq("id", linkForColour.id);

    if (updateLinkError) {
      throw new Error(updateLinkError.message);
    }
  }

  return {
    primary_colour_family: canonicalColour.family,
    primary_colour_hex: canonicalColour.hex
  };
}

export async function setGarmentPrimaryColourFamily(params: {
  garmentId: string;
  primaryColourFamily?: WardrobeColourFamily | null;
}) {
  const supabase = await createClient();
  return syncGarmentPrimaryColour({
    supabase,
    garmentId: z.string().uuid().parse(params.garmentId),
    primaryColourFamily: params.primaryColourFamily ?? null
  });
}

export async function setGarmentFeatureImage(params: {
  garmentId: string;
  imageId: string;
}) {
  const user = await getRequiredUser();
  const supabase = await createClient();
  const garmentId = z.string().uuid().parse(params.garmentId);
  const imageId = z.string().uuid().parse(params.imageId);

  const { data: garment, error: garmentError } = await supabase
    .from("garments")
    .select("id,extraction_metadata_json")
    .eq("id", garmentId)
    .eq("user_id", user.id)
    .single();

  if (garmentError || !garment) {
    throw new Error("Garment not found.");
  }

  const currentGarment = garment as {
    id: string;
    extraction_metadata_json: Json | null;
  };

  const { data: image, error: imageError } = await supabase
    .from("garment_images")
    .select("id,garment_id")
    .eq("id", imageId)
    .eq("garment_id", garmentId)
    .single();

  if (imageError || !image) {
    throw new Error("Garment image not found.");
  }

  const currentMetadata =
    currentGarment.extraction_metadata_json &&
    typeof currentGarment.extraction_metadata_json === "object"
      ? (currentGarment.extraction_metadata_json as Record<string, Json | undefined>)
      : {};

  const nextMetadata = {
    ...currentMetadata,
    preferred_feature_image_id: imageId
  } as Json;

  const { error: updateError } = await supabase
    .from("garments")
    .update(({ extraction_metadata_json: nextMetadata } satisfies Partial<GarmentInsert>) as never)
    .eq("id", garmentId)
    .eq("user_id", user.id);

  if (updateError) {
    throw new Error(updateError.message);
  }
}

const GARMENT_SCALAR_COLUMNS =
  "id,user_id,title,description,brand,category,subcategory,pattern,material,size,fit,formality_level,seasonality,wardrobe_status,availability,archived_at,archive_reason,seasonally_stored_at,let_go_reason,let_go_added_at,let_go_estimate_cents,price_source,purchase_price,purchase_currency,purchase_date,retailer,favourite_score,wear_count,last_worn_at,cost_per_wear,created_at,updated_at";

// Only the chosen cover photo is read out of the metadata, because the whole object can hold
// a full import record for every piece.
const GARMENT_LIST_SELECT =
  `${GARMENT_SCALAR_COLUMNS},` +
  "preferred_feature_image_id:extraction_metadata_json->>preferred_feature_image_id," +
  "garment_images(id,image_type,storage_path,created_at)," +
  "garment_colours(is_primary,dominance,colours(family,hex))";

const GARMENT_DETAIL_SELECT =
  `${GARMENT_SCALAR_COLUMNS},extraction_metadata_json,` +
  "garment_images(id,garment_id,image_type,storage_path,width,height,created_at)," +
  "garment_colours(is_primary,dominance,colours(family,hex))," +
  "garment_3d_assets(id,garment_id,asset_type,storage_path,file_format,material_profile_json,physics_profile_json,renderer_metadata_json,source_type,confidence,status,created_at,updated_at)," +
  "wear_events(id,garment_id,worn_at,occasion,notes)";

const RECENT_WEAR_LIMIT = 3;

const garmentListRelationsSchema = z.object({
  preferred_feature_image_id: z.string().nullable().optional(),
  garment_images: z
    .array(garmentImageSchema.pick({ id: true, image_type: true, storage_path: true, created_at: true }))
    .nullish()
});

const primaryColourRelationSchema = z.object({
  garment_colours: z
    .array(
      z.object({
        is_primary: z.boolean(),
        colours: colourSchema.pick({ family: true, hex: true }).nullable().optional()
      })
    )
    .nullish()
});

/** Links arrive ordered by dominance, so the first primary link is the dominant colour. */
function readPrimaryColour(row: Record<string, unknown>) {
  const links = primaryColourRelationSchema.parse(row).garment_colours ?? [];
  const colour = links.find((link) => link.is_primary)?.colours;
  return {
    primary_colour_family: colour?.family ?? null,
    primary_colour_hex: colour?.hex ?? null
  };
}

async function hydrateGarmentListRows(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
  rawRows: Array<Record<string, unknown>>
): Promise<GarmentListItem[]> {
  const garments = rawRows.map((row) => {
    const relations = garmentListRelationsSchema.parse(row);
    return {
      garment: { ...garmentListItemSchema.parse(row), ...readPrimaryColour(row) },
      featurePath: getFeatureImagePath(
        relations.garment_images ?? [],
        relations.preferred_feature_image_id
      )
    };
  });

  const previewUrls = await signGarmentImagePaths(
    supabase,
    userId,
    garments.flatMap(({ featurePath }) => (featurePath ? [featurePath] : []))
  );

  return garments.map(({ garment, featurePath }) => ({
    ...garment,
    preview_url: featurePath ? previewUrls.get(featurePath) ?? null : null
  }));
}

export const listWardrobeGarments = cache(async (ctx?: ServiceContext): Promise<GarmentListItem[]> => {
  const user = ctx ? { id: ctx.userId } : await getRequiredUser();
  const supabase = ctx ? ctx.supabase : await createClient();

  // Images and colours are embedded in one request, because a query per child table would add
  // a sequential round trip each. Wear events, 3D assets and full metadata are left to
  // getGarmentById, since no list view shows them.
  const { data: garments, error } = await supabase
    .from("garments")
    .select(GARMENT_LIST_SELECT)
    .eq("user_id", user.id)
    .is("archived_at", null)
    .is("deleted_at", null)
    .order("created_at", { ascending: false })
    .order("created_at", { ascending: false, referencedTable: "garment_images" })
    .order("is_primary", { ascending: false, referencedTable: "garment_colours" })
    .order("dominance", { ascending: false, referencedTable: "garment_colours" });

  if (error) {
    throw new Error(error.message);
  }

  return hydrateGarmentListRows(supabase, user.id, (garments ?? []) as Array<Record<string, unknown>>);
});

/** Pieces that were let go, newest first. Their wear history and photos are kept. */
export async function listArchivedGarments(): Promise<GarmentListItem[]> {
  const user = await getRequiredUser();
  const supabase = await createClient();

  const { data: garments, error } = await supabase
    .from("garments")
    .select(GARMENT_LIST_SELECT)
    .eq("user_id", user.id)
    .not("archived_at", "is", null)
    .is("deleted_at", null)
    .order("archived_at", { ascending: false })
    .order("created_at", { ascending: false, referencedTable: "garment_images" })
    .order("is_primary", { ascending: false, referencedTable: "garment_colours" })
    .order("dominance", { ascending: false, referencedTable: "garment_colours" });

  if (error) {
    throw new Error(error.message);
  }

  return hydrateGarmentListRows(supabase, user.id, (garments ?? []) as Array<Record<string, unknown>>);
}

/**
 * A count-only equivalent of listWardrobeGarments, for callers that only need
 * how many active garments a user has (e.g. wording the delete-photos
 * dialog) and would otherwise pay the cost of fetching and hydrating every
 * garment row just to read `.length`.
 */
export async function countWardrobeGarments(): Promise<number> {
  const user = await getRequiredUser();
  const supabase = await createClient();

  const { count, error } = await supabase
    .from("garments")
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id)
    .is("archived_at", null)
    .is("deleted_at", null);

  if (error) {
    throw new Error(error.message);
  }

  return count ?? 0;
}

export async function createGarment(
  input: z.input<typeof createGarmentSchema>,
  options?: { primaryColourFamily?: WardrobeColourFamily | null },
  ctx?: ServiceContext
) {
  const user = ctx ? { id: ctx.userId } : await getRequiredUser();
  const supabase = ctx ? ctx.supabase : await createClient();
  const parsedPayload = garmentSchema.parse({
    ...input,
    user_id: user.id
  });
  const payload: GarmentInsert = {
    ...parsedPayload,
    cost_per_wear:
      parsedPayload.purchase_price != null ? parsedPayload.purchase_price : null,
    extraction_metadata_json: parsedPayload.extraction_metadata_json as Json
  };

  const { data, error } = await supabase
    .from("garments")
    .insert(payload as never)
    .select(
      "id,user_id,title,description,brand,category,subcategory,pattern,material,size,fit,formality_level,seasonality,wardrobe_status,availability,archived_at,archive_reason,let_go_reason,let_go_added_at,let_go_estimate_cents,price_source,purchase_price,purchase_currency,purchase_date,retailer,wear_count,last_worn_at,cost_per_wear,extraction_metadata_json,created_at,updated_at"
      .replace("retailer,", "retailer,favourite_score,")
    )
    .single();

  if (error) {
    throw new Error(error.message);
  }

  const createdGarmentRow: GarmentListRow | null = data ?? null;

  if (!createdGarmentRow) {
    throw new Error("Garment insert returned no data.");
  }

  const garment = garmentRowSchema.parse({
    ...(createdGarmentRow as GarmentListRow),
    primary_colour_family: null,
    primary_colour_hex: null
  });

  const colourState = await syncGarmentPrimaryColour({
    supabase,
    garmentId: garment.id as string,
    primaryColourFamily: options?.primaryColourFamily
  });

  return {
    ...garment,
    ...colourState,
    images: [],
    three_d_assets: [],
    recent_wear_events: [],
    preview_url: null
  };
}

export type AcceptGarmentDraftParams = {
  userId: string;
  draftId: string;
  title: string;
  category: string;
  brand?: string | null;
  material?: string | null;
  description?: string | null;
  retailer?: string | null;
  purchasePrice?: number | null;
  purchaseCurrency?: string | null;
  priceSource?: string | null;
  colourFamily?: string | null;
  embedding?: number[] | null;
  extractionMetadata: Json;
  sourceId: string;
  imageType?: "original" | "cutout" | "cropped" | "thumbnail" | null;
  imagePath?: string | null;
  imageWidth?: number | null;
  imageHeight?: number | null;
  draftPayload: Json;
};

/** The database raises this when another request accepted or dismissed the draft first. */
const DRAFT_ALREADY_REVIEWED = "draft not found or already reviewed";

export class DraftAlreadyReviewedError extends Error {
  constructor() {
    super("This draft was already actioned.");
    this.name = "DraftAlreadyReviewedError";
  }
}

export async function acceptGarmentDraftTransaction(
  params: AcceptGarmentDraftParams,
  ctx?: ServiceContext
): Promise<string> {
  const supabase = ctx ? ctx.supabase : await createClient();
  const { data, error } = await supabase.rpc("accept_garment_draft" as never, {
    p_user_id: params.userId,
    p_draft_id: params.draftId,
    p_title: params.title,
    p_category: params.category,
    p_brand: params.brand ?? null,
    p_material: params.material ?? null,
    p_description: params.description ?? null,
    p_retailer: params.retailer ?? null,
    p_purchase_price: params.purchasePrice ?? null,
    p_purchase_currency: params.purchaseCurrency ?? null,
    p_price_source: params.priceSource ?? null,
    p_colour_family: params.colourFamily ?? null,
    p_embedding: params.embedding ?? null,
    p_extraction_metadata: params.extractionMetadata,
    p_source_id: params.sourceId,
    p_image_type: params.imageType ?? null,
    p_image_path: params.imagePath ?? null,
    p_image_width: params.imageWidth ?? null,
    p_image_height: params.imageHeight ?? null,
    p_draft_payload: params.draftPayload
  } as never);

  if (error?.message.includes(DRAFT_ALREADY_REVIEWED)) throw new DraftAlreadyReviewedError();
  if (error || typeof data !== "string") {
    throw new Error(error?.message ?? "Garment could not be saved.");
  }

  return data;
}

const updateGarmentSchema = createGarmentSchema.partial();

/**
 * Changes only the fields supplied. A field left out, or passed as undefined, keeps its stored
 * value, while null clears it. Supplied metadata is added to the stored metadata, because that
 * object also holds the chosen cover photo and import provenance.
 */
export async function updateGarment(
  garmentId: string,
  input: z.input<typeof updateGarmentSchema>,
  options?: { primaryColourFamily?: WardrobeColourFamily | null }
): Promise<void> {
  const user = await getRequiredUser();
  const supabase = await createClient();
  const parsedGarmentId = z.string().uuid().parse(garmentId);
  const { extraction_metadata_json: metadata, ...fields } = updateGarmentSchema.parse(input);
  const payload: Partial<GarmentInsert> = Object.fromEntries(
    Object.entries(fields).filter(([, value]) => value !== undefined)
  );

  const { data: current, error: currentError } = await supabase
    .from("garments")
    .select("id,extraction_metadata_json")
    .eq("id", parsedGarmentId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (currentError) {
    throw new Error(currentError.message);
  }

  if (!current) {
    throw new Error("Garment not found.");
  }

  if (metadata) {
    const stored = (current as { extraction_metadata_json: Json | null }).extraction_metadata_json;
    payload.extraction_metadata_json = {
      ...(stored && typeof stored === "object" && !Array.isArray(stored) ? stored : {}),
      ...(metadata as Record<string, Json>)
    };
  }

  if (Object.keys(payload).length) {
    const { error } = await supabase
      .from("garments")
      .update(payload as never)
      .eq("id", parsedGarmentId)
      .eq("user_id", user.id);

    if (error) {
      throw new Error(error.message);
    }
  }

  if (options?.primaryColourFamily !== undefined) {
    await syncGarmentPrimaryColour({
      supabase,
      garmentId: parsedGarmentId,
      primaryColourFamily: options.primaryColourFamily
    });
  }
}

/** 18b / w6c — soft delete: sets deleted_at so "recently deleted" can restore it. */
export async function deleteGarment(garmentId: string) {
  const user = await getRequiredUser();
  const supabase = await createClient();
  const parsedId = z.string().uuid().parse(garmentId);

  const { error } = await supabase
    .from("garments")
    .update(({ deleted_at: new Date().toISOString() } satisfies Partial<GarmentInsert>) as never)
    .eq("id", parsedId)
    .eq("user_id", user.id);

  if (error) {
    throw new Error(error.message);
  }
}

/** 18b / w6c — undoes deleteGarment from the "recently deleted" sheet. */
export async function restoreGarment(garmentId: string) {
  const user = await getRequiredUser();
  const supabase = await createClient();
  const parsedId = z.string().uuid().parse(garmentId);

  const { error } = await supabase
    .from("garments")
    .update(({ deleted_at: null } satisfies Partial<GarmentInsert>) as never)
    .eq("id", parsedId)
    .eq("user_id", user.id);

  if (error) {
    throw new Error(error.message);
  }
}

const RECENTLY_DELETED_RETENTION_DAYS = 30;

/**
 * 18b / w6c — the "recently deleted" sheet's list.
 *
 * Excludes merged-away pieces: mergeGarments soft-deletes the merge source
 * (setting deleted_at) but also sets merged_into_id, and restoring one of
 * those from here would clear deleted_at while leaving merged_into_id set
 * and wear history/wear_count stale on a piece that no longer exists as a
 * standalone entity, so those never appear as restorable.
 *
 * Also windowed to the last 30 days: nothing currently purges rows older
 * than this cutoff, so that is tracked as separate follow-on infrastructure
 * work, not implemented here.
 */
export async function listRecentlyDeletedGarments(): Promise<GarmentSummary[]> {
  const user = await getRequiredUser();
  const supabase = await createClient();
  const retentionCutoff = new Date(
    Date.now() - RECENTLY_DELETED_RETENTION_DAYS * 24 * 60 * 60 * 1000
  ).toISOString();

  const { data, error } = await supabase
    .from("garments")
    .select("id,title,category")
    .eq("user_id", user.id)
    .not("deleted_at", "is", null)
    .is("merged_into_id", null)
    .gte("deleted_at", retentionCutoff)
    .order("deleted_at", { ascending: false });

  if (error) {
    throw new Error(error.message);
  }

  return (data ?? []) as GarmentSummary[];
}

/** The user's other pieces that this one could be merged into. */
export async function listMergeTargets(garmentId: string): Promise<GarmentSummary[]> {
  const user = await getRequiredUser();
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("garments")
    .select("id,title,category")
    .eq("user_id", user.id)
    .neq("id", z.string().uuid().parse(garmentId))
    .is("archived_at", null)
    .is("deleted_at", null)
    .order("created_at", { ascending: false });

  if (error) {
    throw new Error(error.message);
  }

  return (data ?? []) as GarmentSummary[];
}

export const ACTIVE_LISTING_MESSAGE =
  "This piece is listed for sale nearby. Withdraw the listing first, then try again.";

/** More than one listing can match, so this never asks for a single row. */
async function findActiveListingId(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
  garmentId: string
): Promise<string | null> {
  const { data, error } = await supabase
    .from("local_listings")
    .select("id")
    .eq("piece_id", garmentId)
    .eq("seller_id", userId)
    .in("status", ["live", "reserved", "handover arranged"])
    .limit(1);

  if (error) {
    throw new Error(error.message);
  }

  return (data as Array<{ id: string }> | null)?.[0]?.id ?? null;
}

/**
 * 18b / w6c — "piece is used elsewhere, refuse and offer archive" reads
 * this before delete/merge. An active outfit reference or a live local
 * listing means delete should refuse and offer archive instead.
 *
 * local_listings' "still in progress" states are 'live', 'reserved', and
 * 'handover arranged' — 'draft' has not been published yet, and 'sold',
 * 'expired', 'withdrawn' are all terminal (see migration 029's check
 * constraint on local_listings.status).
 */
export async function getGarmentUsageBlockers(
  garmentId: string
): Promise<{ activeOutfitCount: number; activeListingId: string | null }> {
  const user = await getRequiredUser();
  const supabase = await createClient();
  const parsedId = z.string().uuid().parse(garmentId);

  const { count: outfitCount, error: outfitError } = await supabase
    .from("outfit_items")
    .select("id", { count: "exact", head: true })
    .eq("garment_id", parsedId);

  if (outfitError) {
    throw new Error(outfitError.message);
  }

  return {
    activeOutfitCount: outfitCount ?? 0,
    activeListingId: await findActiveListingId(supabase, user.id, parsedId)
  };
}

/**
 * 18a / w6c: moves the source's wear history to the target, then hides the source.
 *
 * The history moves first, so the source is never hidden while it still holds wears. When the
 * source cannot be hidden, the same wears move back and both pieces are as they were.
 */
export async function mergeGarments(sourceGarmentId: string, targetGarmentId: string) {
  const user = await getRequiredUser();
  const supabase = await createClient();
  const parsedSource = z.string().uuid().parse(sourceGarmentId);
  const parsedTarget = z.string().uuid().parse(targetGarmentId);

  if (parsedSource === parsedTarget) {
    throw new Error("Choose a different piece to merge into.");
  }

  const { data: owned, error: ownedError } = await supabase
    .from("garments")
    .select("id")
    .eq("user_id", user.id)
    .in("id", [parsedSource, parsedTarget])
    .is("deleted_at", null);

  if (ownedError) {
    throw new Error(ownedError.message);
  }

  if ((owned ?? []).length !== 2) {
    throw new Error("One of those pieces is no longer in your wardrobe.");
  }

  if (await findActiveListingId(supabase, user.id, parsedSource)) {
    throw new Error(ACTIVE_LISTING_MESSAGE);
  }

  const { data: moved, error: reassignError } = await supabase
    .from("wear_events")
    .update(({ garment_id: parsedTarget } satisfies Partial<WearEventUpdate>) as never)
    .eq("garment_id", parsedSource)
    .eq("user_id", user.id)
    .select("id");

  if (reassignError) {
    throw new Error(reassignError.message);
  }

  const { error: hideError } = await supabase
    .from("garments")
    .update(({
      deleted_at: new Date().toISOString(),
      merged_into_id: parsedTarget
    } satisfies Partial<GarmentInsert>) as never)
    .eq("id", parsedSource)
    .eq("user_id", user.id);

  if (!hideError) return;

  const movedIds = ((moved ?? []) as Array<{ id: string }>).map((event) => event.id);
  if (movedIds.length) {
    const { error: revertError } = await supabase
      .from("wear_events")
      .update(({ garment_id: parsedSource } satisfies Partial<WearEventUpdate>) as never)
      .in("id", movedIds)
      .eq("user_id", user.id);

    if (revertError) {
      logger.error("garment_merge_revert_failed", revertError, {
        sourceGarmentId: parsedSource,
        targetGarmentId: parsedTarget
      });
      throw new Error(
        "The wear history moved, but the merge didn't finish. Both pieces are still here, so try again."
      );
    }
  }

  throw new Error(hideError.message);
}

/** 18c / w6a — "new collection" sheet on the grid's select mode. */
export async function createCollection(params: {
  name: string;
  kind?: "user" | "batch" | "packing";
  garmentIds?: string[];
}): Promise<{ id: string }> {
  const user = await getRequiredUser();
  const supabase = await createClient();
  const name = z.string().trim().min(1).max(120).parse(params.name);
  const kind = z.enum(["user", "batch", "packing"]).default("user").parse(params.kind ?? "user");
  const garmentIds = z.array(z.string().uuid()).default([]).parse(params.garmentIds ?? []);

  const { data, error } = await supabase
    .from("collections")
    .insert(({ user_id: user.id, name, kind } satisfies Record<string, unknown>) as never)
    .select("id")
    .single();

  if (error || !data) {
    throw new Error(error?.message ?? "Could not create collection.");
  }

  const collectionId = (data as { id: string }).id;

  if (garmentIds.length) {
    const rows = garmentIds.map((garmentId) => ({ collection_id: collectionId, garment_id: garmentId }));
    const { error: linkError } = await supabase.from("garment_collections").insert(rows as never);
    if (linkError) {
      throw new Error(linkError.message);
    }
  }

  return { id: collectionId };
}

/** 18c / w6a — collections list for the grid's collection picker/filter. */
export async function listCollections(): Promise<
  Array<{ id: string; name: string; kind: string; garmentIds: string[] }>
> {
  const user = await getRequiredUser();
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("collections")
    .select("id,name,kind,garment_collections(garment_id)")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  if (error) {
    throw new Error(error.message);
  }

  return (data ?? []).map((row) => {
    const typed = row as { id: string; name: string; kind: string; garment_collections: Array<{ garment_id: string }> | null };
    return {
      id: typed.id,
      name: typed.name,
      kind: typed.kind,
      garmentIds: (typed.garment_collections ?? []).map((link) => link.garment_id)
    };
  });
}

/**
 * Rename a collection (missing from MODALS.md §2 — "new collection" is
 * drawn at 18c, rename/delete are not). A single text edit, so its UI is a
 * sheet like NewCollectionSheet, not a dialog.
 */
export async function renameCollection(params: { collectionId: string; name: string }): Promise<void> {
  const user = await getRequiredUser();
  const supabase = await createClient();
  const collectionId = z.string().uuid().parse(params.collectionId);
  const name = z.string().trim().min(1).max(120).parse(params.name);

  const { error } = await supabase
    .from("collections")
    .update(({ name } satisfies Record<string, unknown>) as never)
    .eq("id", collectionId)
    .eq("user_id", user.id);

  if (error) {
    throw new Error(error.message);
  }
}

/**
 * Delete a collection (missing from MODALS.md §2). Only removes the
 * collections row — garment_collections links cascade (migration 035) but
 * garments themselves are never touched, so this never removes a piece from
 * the wardrobe. Destructive but cheap: names that consequence plainly in
 * the confirming dialog rather than treating it as a warning.
 */
export async function deleteCollection(collectionId: string): Promise<void> {
  const user = await getRequiredUser();
  const supabase = await createClient();
  const parsedId = z.string().uuid().parse(collectionId);

  const { error } = await supabase
    .from("collections")
    .delete()
    .eq("id", parsedId)
    .eq("user_id", user.id);

  if (error) {
    throw new Error(error.message);
  }
}

/** 11a: a single piece, including archived ones, with every image signed. */
export async function getGarmentById(garmentId: string): Promise<GarmentDetail | null> {
  const user = await getRequiredUser();
  const supabase = await createClient();
  const parsedId = z.string().uuid().parse(garmentId);

  const { data: row, error } = await supabase
    .from("garments")
    .select(GARMENT_DETAIL_SELECT)
    .eq("id", parsedId)
    .eq("user_id", user.id)
    .is("deleted_at", null)
    .order("created_at", { ascending: false, referencedTable: "garment_images" })
    .order("is_primary", { ascending: false, referencedTable: "garment_colours" })
    .order("dominance", { ascending: false, referencedTable: "garment_colours" })
    .order("created_at", { ascending: false, referencedTable: "garment_3d_assets" })
    .order("worn_at", { ascending: false, referencedTable: "wear_events" })
    .limit(RECENT_WEAR_LIMIT, { referencedTable: "wear_events" })
    .maybeSingle();

  if (error) {
    throw new Error(error.message);
  }

  if (!row) {
    return null;
  }

  const rawRow = row as Record<string, unknown>;
  const garment = garmentRowSchema.parse(rawRow);
  const images = z.array(garmentImageSchema).parse(rawRow.garment_images ?? []);
  const featurePath = getFeatureImagePath(
    images,
    getPreferredFeatureImageId(garment.extraction_metadata_json as Json)
  );
  const previewUrls = await signGarmentImagePaths(
    supabase,
    user.id,
    images.map((image) => image.storage_path)
  );

  return {
    ...garment,
    ...readPrimaryColour(rawRow),
    images: images.map((image) => ({
      ...image,
      preview_url: previewUrls.get(image.storage_path) ?? null
    })),
    three_d_assets: z.array(garment3dAssetRowSchema).parse(rawRow.garment_3d_assets ?? []),
    recent_wear_events: z.array(garmentRecentWearSchema).parse(rawRow.wear_events ?? []),
    preview_url: featurePath ? previewUrls.get(featurePath) ?? null : null
  };
}

/** 9a — availability never removes a piece from the wardrobe or its counts. */
/**
 * 13b / 15b's "type it" — a price with nowhere better to come from.
 * DATA_MODEL.md Piece.priceSource: 'manual' distinguishes this from a price
 * that arrived via a receipt or a store link.
 */
export async function setGarmentPriceManually(params: {
  garmentId: string;
  priceCents: number;
  currency?: string;
  priceSource?: "store" | "receipt" | "manual";
}) {
  const user = await getRequiredUser();
  const supabase = await createClient();
  const parsedId = z.string().uuid().parse(params.garmentId);
  const parsedPrice = z.number().nonnegative().parse(params.priceCents / 100);
  const parsedCurrency = params.currency ? z.string().length(3).parse(params.currency) : "AUD";
  const priceSource = params.priceSource ?? "manual";

  const { error } = await supabase
    .from("garments")
    .update(({
      purchase_price: parsedPrice,
      purchase_currency: parsedCurrency,
      price_source: priceSource
    } satisfies Partial<GarmentInsert>) as never)
    .eq("id", parsedId)
    .eq("user_id", user.id);

  if (error) {
    throw new Error(error.message);
  }
}

export type PriceMatchCandidate = { garment_id: string; title: string | null; category: string };

/**
 * "This receipt matches three pieces" (MODALS.md §3) — a fuzzy title match
 * against the wardrobe's existing pieces, scoped to the same category where
 * one is known, so a "blazer" receipt line doesn't surface boots. This never
 * chooses on its own (standing rule 5): the caller only uses the result to
 * decide whether the resolver sheet needs to ask.
 */
export async function findGarmentPriceMatchCandidates(params: {
  title: string;
  brand?: string | null;
  category?: string | null;
}): Promise<PriceMatchCandidate[]> {
  const title = params.title.trim();
  const words = title
    .split(/\s+/)
    .map((word) => word.replace(/[%,()]/g, ""))
    .filter((word) => word.length > 2)
    .slice(0, 3);

  if (words.length === 0) {
    return [];
  }

  const user = await getRequiredUser();
  const supabase = await createClient();

  const query = supabase
    .from("garments")
    .select("id,title,category")
    .eq("user_id", user.id)
    .is("deleted_at", null);

  const scopedQuery = params.category ? query.eq("category", params.category) : query;

  const { data, error } = await scopedQuery
    .or(words.map((word) => `title.ilike.%${word}%`).join(","))
    .limit(5);

  if (error) {
    throw new Error(error.message);
  }

  return (data ?? []).map((row) => {
    const typed = row as { id: string; title: string | null; category: string };
    return { garment_id: typed.id, title: typed.title, category: typed.category };
  });
}

export async function setGarmentAvailability(garmentId: string, availability: Availability) {
  const user = await getRequiredUser();
  const supabase = await createClient();
  const parsedId = z.string().uuid().parse(garmentId);
  const parsedAvailability = availabilitySchema.parse(availability);

  const { error } = await supabase
    .from("garments")
    .update(({ availability: parsedAvailability } satisfies Partial<GarmentInsert>) as never)
    .eq("id", parsedId)
    .eq("user_id", user.id);

  if (error) {
    throw new Error(error.message);
  }
}

/** 9b — adds a piece to the let-go list. The piece stays in the wardrobe. */
export async function addGarmentToLetGo(params: {
  garmentId: string;
  reason: LetGoReason;
  estimateCents?: number | null;
}) {
  const user = await getRequiredUser();
  const supabase = await createClient();
  const parsedId = z.string().uuid().parse(params.garmentId);
  const parsedReason = letGoReasonSchema.parse(params.reason);
  const parsedEstimate =
    params.estimateCents === undefined || params.estimateCents === null
      ? null
      : z.number().int().nonnegative().parse(params.estimateCents);

  const { error } = await supabase
    .from("garments")
    .update(({
      let_go_reason: parsedReason,
      let_go_added_at: new Date().toISOString(),
      let_go_estimate_cents: parsedEstimate
    } satisfies Partial<GarmentInsert>) as never)
    .eq("id", parsedId)
    .eq("user_id", user.id);

  if (error) {
    throw new Error(error.message);
  }
}

export async function removeGarmentFromLetGo(garmentId: string) {
  const user = await getRequiredUser();
  const supabase = await createClient();
  const parsedId = z.string().uuid().parse(garmentId);

  const { error } = await supabase
    .from("garments")
    .update(({
      let_go_reason: null,
      let_go_added_at: null,
      let_go_estimate_cents: null
    } satisfies Partial<GarmentInsert>) as never)
    .eq("id", parsedId)
    .eq("user_id", user.id);

  if (error) {
    throw new Error(error.message);
  }
}

/**
 * Retire / store for the season (missing from MODALS.md §1 — designed here).
 * Reversible with one tap, like archived_at/let_go_added_at. Deliberately
 * does NOT touch getDashboardStats or listWardrobeGarments's row set: per
 * MODALS.md's own note on this row and the AVAILABILITY_VALUES invariant in
 * lib/domain/wardrobe/index.ts, a stored piece stays fully counted.
 */
export async function setGarmentSeasonalStorage(garmentId: string, stored: boolean) {
  const user = await getRequiredUser();
  const supabase = await createClient();
  const parsedId = z.string().uuid().parse(garmentId);

  const { error } = await supabase
    .from("garments")
    .update(({
      seasonally_stored_at: stored ? new Date().toISOString() : null
    } satisfies Partial<GarmentInsert>) as never)
    .eq("id", parsedId)
    .eq("user_id", user.id);

  if (error) {
    throw new Error(error.message);
  }
}

/**
 * Soft archive: keeps wear history, unlike deleteGarment. This is the
 * "let go, confirmed" and "sold" endpoint — standing rule: deletion is
 * always undoable, so this only ever sets archived_at, never removes a row.
 */
export async function archiveGarment(garmentId: string, reason?: string | null) {
  const user = await getRequiredUser();
  const supabase = await createClient();
  const parsedId = z.string().uuid().parse(garmentId);
  const parsedReason = reason ? z.string().trim().max(200).parse(reason) : null;

  if (await findActiveListingId(supabase, user.id, parsedId)) {
    throw new Error(ACTIVE_LISTING_MESSAGE);
  }

  const { error } = await supabase
    .from("garments")
    .update(({
      archived_at: new Date().toISOString(),
      archive_reason: parsedReason
    } satisfies Partial<GarmentInsert>) as never)
    .eq("id", parsedId)
    .eq("user_id", user.id);

  if (error) {
    throw new Error(error.message);
  }
}

export async function unarchiveGarment(garmentId: string) {
  const user = await getRequiredUser();
  const supabase = await createClient();
  const parsedId = z.string().uuid().parse(garmentId);

  const { error } = await supabase
    .from("garments")
    .update(({ archived_at: null, archive_reason: null } satisfies Partial<GarmentInsert>) as never)
    .eq("id", parsedId)
    .eq("user_id", user.id);

  if (error) {
    throw new Error(error.message);
  }
}

/** 9b — pieces on the let-go list, still fully part of the wardrobe. */
export async function listLetGoGarments(): Promise<GarmentListItem[]> {
  const all = await listWardrobeGarments();
  return all
    .filter((garment) => garment.let_go_reason)
    .sort((a, b) => {
      const aTime = a.let_go_added_at ? new Date(a.let_go_added_at).getTime() : 0;
      const bTime = b.let_go_added_at ? new Date(b.let_go_added_at).getTime() : 0;
      return bTime - aTime;
    });
}

export async function toggleGarmentFavourite(garmentId: string) {
  const user = await getRequiredUser();
  const supabase = await createClient();
  const parsedId = z.string().uuid().parse(garmentId);

  const { data: garment, error: garmentError } = await supabase
    .from("garments")
    .select("id,favourite_score")
    .eq("id", parsedId)
    .eq("user_id", user.id)
    .single();

  if (garmentError || !garment) {
    throw new Error("Garment not found.");
  }

  const parsedGarment = garmentFavouriteLookupSchema.parse(
    garment satisfies GarmentFavouriteLookupRow
  );
  const nextFavouriteScore =
    parsedGarment.favourite_score && parsedGarment.favourite_score > 0 ? null : 1;

  const { error } = await supabase
    .from("garments")
    .update(({ favourite_score: nextFavouriteScore } satisfies Partial<GarmentInsert>) as never)
    .eq("id", parsedId)
    .eq("user_id", user.id);

  if (error) {
    throw new Error(error.message);
  }
}

export async function addGarmentImage(params: {
  garmentId: string;
  file: File;
  width?: number;
  height?: number;
}) {
  const user = await getRequiredUser();
  const supabase = await createClient();
  const garmentId = z.string().uuid().parse(params.garmentId);

  const { data: garment, error: garmentError } = await supabase
    .from("garments")
    .select("id")
    .eq("id", garmentId)
    .eq("user_id", user.id)
    .single();

  if (garmentError || !garment) {
    throw new Error("Garment not found.");
  }

  const safeFileName = params.file.name.replace(/[^a-zA-Z0-9._-]/g, "-");
  const storagePath = `${user.id}/${garmentId}/${Date.now()}-${safeFileName}`;

  const { error: uploadError } = await supabase.storage
    .from("garment-originals")
    .upload(storagePath, params.file, {
      cacheControl: "3600",
      upsert: false,
      contentType: params.file.type || undefined
    });

  if (uploadError) {
    throw new Error(uploadError.message);
  }

  const { data: source, error: sourceError } = await supabase
    .from("garment_sources")
    .insert(({
      garment_id: garmentId,
      user_id: user.id,
      source_type: "direct_upload",
      storage_path: storagePath,
      parse_status: "completed",
      confidence: 1,
      source_metadata_json: {
        filename: params.file.name,
        mime_type: params.file.type || null
      }
    } satisfies GarmentSourceInsert) as never)
    .select("id")
    .single();

  if (sourceError) {
    await supabase.storage.from("garment-originals").remove([storagePath]);
    throw new Error(sourceError.message);
  }

  const parsedSource = garmentSourceSchema.parse(source);

  const { data: image, error: imageError } = await supabase
    .from("garment_images")
    .insert(({
      garment_id: garmentId,
      image_type: "original",
      storage_path: storagePath,
      width: params.width,
      height: params.height
    } satisfies GarmentImageInsert) as never)
    .select("id,garment_id,image_type,storage_path,width,height,created_at")
    .single();

  if (imageError) {
    await supabase
      .from("garment_sources")
      .delete()
      .eq("id", parsedSource.id)
      .eq("user_id", user.id);
    await supabase.storage.from("garment-originals").remove([storagePath]);
    throw new Error(imageError.message);
  }

  return {
    image: garmentImageSchema.parse(image),
    sourceId: parsedSource.id
  };
}

export async function addGarment3dAsset(params: {
  garmentId: string;
  file?: File | null;
  assetType: z.input<typeof garment3dAssetSchema>["asset_type"];
  fileFormat?: string | null;
  materialProfile?: Record<string, unknown>;
  physicsProfile?: Record<string, unknown>;
  rendererMetadata?: Record<string, unknown>;
  sourceType?: z.input<typeof garment3dAssetSchema>["source_type"];
  confidence?: number | null;
  status?: z.input<typeof garment3dAssetSchema>["status"];
}) {
  const user = await getRequiredUser();
  const supabase = await createClient();
  const garmentId = z.string().uuid().parse(params.garmentId);

  const { data: garment, error: garmentError } = await supabase
    .from("garments")
    .select("id")
    .eq("id", garmentId)
    .eq("user_id", user.id)
    .single();

  if (garmentError || !garment) {
    throw new Error("Garment not found.");
  }

  let storagePath: string | null = null;
  const inferredFormat = params.file
    ? inferAssetFormat(params.file.name, params.file.type)
    : params.fileFormat;

  if (params.file && params.file.size > 0) {
    const safeName = safeStorageFileName(params.file.name || `garment-asset.${inferredFormat || "bin"}`);
    storagePath = `${user.id}/${garmentId}/${Date.now()}-${safeName}`;

    const { error: uploadError } = await supabase.storage
      .from("garment-3d-assets")
      .upload(storagePath, params.file, {
        cacheControl: "3600",
        contentType: params.file.type || undefined,
        upsert: false
      });

    if (uploadError) {
      throw new Error(uploadError.message);
    }
  }

  const parsedAsset = garment3dAssetSchema.parse({
    asset_type: params.assetType,
    storage_path: storagePath,
    file_format: inferredFormat,
    material_profile_json: params.materialProfile ?? {},
    physics_profile_json: params.physicsProfile ?? {},
    renderer_metadata_json: {
      ...(params.rendererMetadata ?? {}),
      original_filename: params.file?.name ?? null,
      mime_type: params.file?.type ?? null
    },
    source_type: params.sourceType ?? "manual",
    confidence: params.confidence ?? (params.file ? 0.75 : null),
    status: params.status ?? (params.file ? "ready" : "draft")
  });

  const payload: Garment3dAssetInsert = {
    garment_id: garmentId,
    asset_type: parsedAsset.asset_type,
    storage_path: parsedAsset.storage_path ?? null,
    file_format: parsedAsset.file_format ?? null,
    material_profile_json: parsedAsset.material_profile_json as Json,
    physics_profile_json: parsedAsset.physics_profile_json as Json,
    renderer_metadata_json: parsedAsset.renderer_metadata_json as Json,
    source_type: parsedAsset.source_type,
    confidence: parsedAsset.confidence ?? null,
    status: parsedAsset.status
  };

  const { data, error } = await supabase
    .from("garment_3d_assets")
    .insert(payload as never)
    .select(
      "id,garment_id,asset_type,storage_path,file_format,material_profile_json,physics_profile_json,renderer_metadata_json,source_type,confidence,status,created_at,updated_at"
    )
    .single();

  if (error) {
    if (storagePath) {
      await supabase.storage.from("garment-3d-assets").remove([storagePath]);
    }
    throw new Error(error.message);
  }

  return garment3dAssetRowSchema.parse(data as Garment3dAssetRow);
}

export async function addGarmentImageFromUrl(params: {
  garmentId: string;
  imageUrl: string;
  fileNameHint?: string | null;
  cropBox?: [number, number, number, number] | null;
}) {
  const user = await getRequiredUser();
  const supabase = await createClient();
  const garmentId = z.string().uuid().parse(params.garmentId);

  const { data: garment, error: garmentError } = await supabase
    .from("garments")
    .select("id")
    .eq("id", garmentId)
    .eq("user_id", user.id)
    .single();

  if (garmentError || !garment) {
    throw new Error("Garment not found.");
  }

  await assertSafeRemoteUrl(params.imageUrl);

  const imageResponse = await fetch(params.imageUrl, {
    headers: {
      "user-agent":
        "Mozilla/5.0 (compatible; PocketWardrobeBot/0.1; +https://example.com/bot)"
    },
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(PRODUCT_IMAGE_FETCH_TIMEOUT_MS)
  });

  if (!imageResponse.ok) {
    throw new Error(`Image fetch failed with status ${imageResponse.status}.`);
  }

  const imageBlob = await imageResponse.blob();
  const imageBuffer = Buffer.from(await imageBlob.arrayBuffer());
  const parsedImageUrl = new URL(params.imageUrl);
  const inferredExtension =
    parsedImageUrl.pathname.split(".").pop()?.replace(/[^a-z0-9]/gi, "").toLowerCase() || "jpg";
  const baseName =
    params.fileNameHint?.trim().replace(/[^a-zA-Z0-9._-]/g, "-") ||
    `product-image.${inferredExtension}`;
  const safeFileName = baseName.includes(".") ? baseName : `${baseName}.${inferredExtension}`;
  const storagePath = `${user.id}/${garmentId}/${Date.now()}-${safeFileName}`;
  const featureDerivative = await buildFeatureDerivative({
    sourceBuffer: imageBuffer,
    contentType: imageBlob.type || null,
    cropBox: params.cropBox ?? null
  });
  const derivativePath = `${user.id}/${garmentId}/${Date.now()}-feature-${safeFileName.replace(/\.[^.]+$/, "")}.jpg`;
  const colourAnalysis = await analyseImageColours(featureDerivative.buffer);

  const { error: uploadError } = await supabase.storage
    .from("garment-originals")
    .upload(storagePath, imageBuffer, {
      cacheControl: "3600",
      upsert: false,
      contentType: imageBlob.type || undefined
    });

  if (uploadError) {
    throw new Error(uploadError.message);
  }

  const { error: derivativeUploadError } = await supabase.storage
    .from("garment-originals")
    .upload(derivativePath, featureDerivative.buffer, {
      cacheControl: "3600",
      upsert: false,
      contentType: featureDerivative.contentType
    });

  if (derivativeUploadError) {
    await supabase.storage.from("garment-originals").remove([storagePath]);
    throw new Error(derivativeUploadError.message);
  }

  const { data: images, error: imageError } = await supabase
    .from("garment_images")
    .insert(([
      {
        garment_id: garmentId,
        image_type: "original",
        storage_path: storagePath,
        width: null,
        height: null
      },
      {
        garment_id: garmentId,
        image_type: params.cropBox ? "cutout" : "cropped",
        storage_path: derivativePath,
        width: featureDerivative.width,
        height: featureDerivative.height
      }
    ] satisfies GarmentImageInsert[]) as never)
    .select("id,garment_id,image_type,storage_path,width,height,created_at")
    ;

  if (imageError) {
    await supabase.storage.from("garment-originals").remove([storagePath, derivativePath]);
    throw new Error(imageError.message);
  }

  return {
    images: z.array(garmentImageSchema).parse((images ?? []) satisfies GarmentImageRow[]),
    storagePath,
    featureStoragePath: derivativePath,
    colourAnalysis
  };
}

export async function getDashboardStats(): Promise<{
  garmentCount: number;
  favouritesCount: number;
  pendingDraftsCount: number;
}> {
  const user = await getRequiredUser();
  const supabase = await createClient();

  const [garments, favourites, drafts] = await Promise.all([
    supabase
      .from("garments")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id)
      .is("deleted_at", null),
    supabase
      .from("garments")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id)
      .is("deleted_at", null)
      .gt("favourite_score", 0),
    supabase
      .from("garment_drafts")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id)
      .eq("status", "pending"),
  ]);

  if (garments.error) throw new Error(garments.error.message);
  if (favourites.error) throw new Error(favourites.error.message);
  if (drafts.error) throw new Error(drafts.error.message);

  return {
    garmentCount: garments.count ?? 0,
    favouritesCount: favourites.count ?? 0,
    pendingDraftsCount: drafts.count ?? 0,
  };
}

export async function getRecentGarments(n: number): Promise<
  Array<{
    id: string;
    title: string | null;
    category: string;
    storagePath: string | null;
  }>
> {
  const user = await getRequiredUser();
  const supabase = await createClient();

  const { data: rawData, error } = await supabase
    .from("garments")
    .select("id, title, category, garment_images(storage_path,image_type,width,height,created_at,id,garment_id)")
    .eq("user_id", user.id)
    .is("deleted_at", null)
    .order("created_at", { ascending: false })
    .limit(n);

  if (error) throw new Error(error.message);

  type RawRow = {
    id: string;
    title: string | null;
    category: string;
    garment_images: Array<z.infer<typeof garmentImageSchema>> | null;
  };
  const data = (rawData ?? []) as unknown as RawRow[];

  return data.map((g) => ({
    id: g.id,
    title: g.title ?? null,
    category: g.category,
    storagePath: g.garment_images && g.garment_images.length > 0
      ? getFeatureImagePath(g.garment_images)
      : null,
  }));
}

function inferAssetFormat(fileName: string, contentType?: string | null) {
  const extension = fileName.split(".").pop()?.toLowerCase().replace(/[^a-z0-9]/g, "");

  if (extension) {
    return extension;
  }

  if (contentType?.includes("gltf")) {
    return "gltf";
  }

  if (contentType?.includes("glb")) {
    return "glb";
  }

  if (contentType?.includes("json")) {
    return "json";
  }

  return null;
}

function safeStorageFileName(fileName: string) {
  return fileName
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 120) || "garment-asset.bin";
}
