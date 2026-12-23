import { z } from "zod";
import { listingStatusSchema } from "@/lib/backend/schemas";

export const reportOutcomeSchema = z.enum(["taken down", "no action"]);

const storedCaseSchema = z.object({
  /** Names the case in a decision, and marks the newest report that the administrator saw. */
  newest_report_id: z.string().uuid(),
  reported_at: z.string(),
  report_count: z.number().int().positive(),
  /** How many separate people sent those reports. */
  people: z.number().int().positive(),
  listing_id: z.string().uuid(),
  title: z.string(),
  description: z.string(),
  photo_uris: z.array(z.string()),
  status: listingStatusSchema,
  removed: z.boolean(),
  seller_id: z.string().uuid(),
  seller_name: z.string().nullable(),
  outcome: reportOutcomeSchema.nullable(),
  decided_at: z.string().nullable(),
  decided_by: z.string().nullable(),
  /** The newest ten. */
  reports: z.array(z.object({ id: z.string().uuid(), reason: z.string(), created_at: z.string() }))
});

export const storedCasesSchema = z.object({
  total: z.number().int().nonnegative(),
  cases: z.array(storedCaseSchema)
});

export type ReportOutcome = z.infer<typeof reportOutcomeSchema>;
export type ReportCase = Omit<z.infer<typeof storedCaseSchema>, "photo_uris"> & { photo_urls: (string | null)[] };
