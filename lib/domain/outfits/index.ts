import { z } from "zod";

export const outfitSchema = z.object({
  id: z.string().uuid().optional(),
  user_id: z.string().uuid(),
  title: z.string().trim().min(1).max(200).nullable().optional(),
  occasion: z.string().trim().max(120).nullable().optional(),
  dress_code: z.string().trim().max(120).nullable().optional(),
  weather_context_json: z.record(z.string(), z.unknown()).default({}),
  explanation: z.string().trim().max(4000).nullable().optional(),
  explanation_json: z.record(z.string(), z.unknown()).default({}),
  source_type: z
    .enum(["generated", "manual", "imported", "planner"])
    .default("generated")
});

export const outfitItemSchema = z.object({
  id: z.string().uuid().optional(),
  outfit_id: z.string().uuid(),
  garment_id: z.string().uuid(),
  role: z.enum([
    "top",
    "bottom",
    "dress",
    "outerwear",
    "shoes",
    "accessory",
    "bag",
    "jewellery",
    "other"
  ]),
  // The look canvas (6d, w1b) — null until a piece has been placed.
  placement_x: z.coerce.number().min(0).max(1).nullable().optional(),
  placement_y: z.coerce.number().min(0).max(1).nullable().optional(),
  placement_z: z.coerce.number().int().nullable().optional(),
  placement_scale: z.coerce.number().positive().nullable().optional(),
  placement_rotation: z.coerce.number().nullable().optional()
});

export const placementInputSchema = z.object({
  garment_id: z.string().uuid(),
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(1),
  z: z.number().int(),
  scale: z.number().positive(),
  rotation: z.number()
});
export type PlacementInput = z.infer<typeof placementInputSchema>;

export type Outfit = z.infer<typeof outfitSchema>;
export type OutfitItem = z.infer<typeof outfitItemSchema>;

// Role enum re-export for use in generator
export const OUTFIT_ITEM_ROLES = [
  "top", "bottom", "dress", "outerwear",
  "shoes", "accessory", "bag", "jewellery", "other"
] as const;
export type OutfitItemRole = typeof OUTFIT_ITEM_ROLES[number];

// Garment as it appears in a result chip
export const outfitGarmentPreviewSchema = z.object({
  id: z.string().uuid(),
  title: z.string().nullable().optional(),
  category: z.string(),
  role: z.enum(OUTFIT_ITEM_ROLES),
  preview_url: z.string().nullable().optional()
});
export type OutfitGarmentPreview = z.infer<typeof outfitGarmentPreviewSchema>;

// A fired rule — drives "Why this works" tags
export const firedRuleSchema = z.object({
  description: z.string(), // human-readable, e.g. "Navy and beige are analogous colours"
  garment_ids: z.array(z.string().uuid())
});
export type FiredRule = z.infer<typeof firedRuleSchema>;

export const outfitInsightSchema = z.object({
  key: z.enum(["palette", "layering", "weather", "occasion"]),
  title: z.string(),
  body: z.string(),
  tags: z.array(z.string()).default([])
});
export type OutfitInsight = z.infer<typeof outfitInsightSchema>;

/** A piece the person asked for that the look does not use, with a sentence that says why. */
export const leftOutPieceSchema = z.object({
  garment_id: z.string().uuid(),
  reason: z.enum(["not_found", "unavailable", "dress_code", "conflict"]),
  message: z.string()
});
export type LeftOutPiece = z.infer<typeof leftOutPieceSchema>;

// What the generator returns before saving
export const generatedOutfitSchema = z.object({
  garments: z.array(outfitGarmentPreviewSchema),
  firedRules: z.array(firedRuleSchema),
  insights: z.array(outfitInsightSchema).default([]),
  explanation: z.string().nullable(), // null on free tier; Claude prose on Pro
  // Set by the generator, and absent on a look put together by hand or saved earlier.
  missing: z.array(z.enum(OUTFIT_ITEM_ROLES)).optional(),
  built_around: z.array(z.string().uuid()).optional(),
  left_out: z.array(leftOutPieceSchema).optional()
});
export type GeneratedOutfit = z.infer<typeof generatedOutfitSchema>;

const mustIncludeGarmentIdsSchema = z.array(z.string().uuid()).max(20).optional();

// Input to generateOutfitAction
export const generateOutfitInputSchema = z.discriminatedUnion("mode", [
  z.object({
    mode: z.literal("plan"),
    occasion: z.string().trim().max(120).nullable().optional(),
    dress_code: z.string().trim().max(120).nullable().optional(),
    weather: z.string().trim().max(80).nullable().optional(),
    must_include_garment_ids: mustIncludeGarmentIdsSchema
  }),
  z.object({ mode: z.literal("surprise") }),
  z.object({
    mode: z.literal("trend"),
    trend_signal_id: z.string().uuid(),
    must_include_garment_ids: mustIncludeGarmentIdsSchema
  })
]);
export type GenerateOutfitInput = z.infer<typeof generateOutfitInputSchema>;

// Input to saveOutfitAction
export const saveOutfitInputSchema = z.object({
  title: z.string().trim().max(200).nullable().optional(),
  occasion: z.string().trim().max(120).nullable().optional(),
  dress_code: z.string().trim().max(120).nullable().optional(),
  planned_for: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  weather_context_json: z.record(z.string(), z.unknown()).default({}),
  explanation: z.string().trim().max(4000).nullable().optional(),
  explanation_json: z.record(z.string(), z.unknown()).default({}),
  source_type: z.enum(["generated", "manual", "imported", "planner"]).default("generated"),
  garments: z.array(z.object({
    garment_id: z.string().uuid(),
    role: z.enum(OUTFIT_ITEM_ROLES)
  }))
});
export type SaveOutfitInput = z.infer<typeof saveOutfitInputSchema>;

// A saved outfit with its items joined for the gallery
export const outfitWithItemsSchema = outfitSchema.extend({
  id: z.string().uuid(),
  created_at: z.string().optional(),
  planned_for: z.string().nullable().optional(),
  items: z.array(outfitItemSchema.extend({
    id: z.string().uuid(),
    garment: z.object({
      id: z.string().uuid(),
      title: z.string().nullable().optional(),
      category: z.string(),
      preview_url: z.string().nullable().optional()
    })
  }))
});
export type OutfitWithItems = z.infer<typeof outfitWithItemsSchema>;
