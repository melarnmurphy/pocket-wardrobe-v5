import { signGarmentImagePaths } from "@/lib/domain/wardrobe/signed-urls";
import { createServiceClient } from "@/lib/supabase/service";
import { reportOutcomeSchema, storedCasesSchema, type ReportCase, type ReportOutcome } from "./schemas";

export const CASES_PER_PAGE = 20;

/**
 * Reports about listings, for administrators only. These functions use the
 * service role, so every caller must run getRequiredAdminUser() first.
 */
export async function listReportCases({
  closed,
  page
}: {
  closed: boolean;
  page: number;
}): Promise<{ total: number; cases: ReportCase[] }> {
  const supabase = createServiceClient();
  const { data, error } = await supabase.rpc("list_listing_reports", {
    p_closed: closed,
    p_limit: CASES_PER_PAGE,
    p_offset: (page - 1) * CASES_PER_PAGE
  });
  if (error) throw new Error(`list_listing_reports failed with code ${error.code}`);

  const { total, cases } = storedCasesSchema.parse(data);
  const withPhotos = await Promise.all(
    cases.map(async ({ photo_uris, ...item }) => {
      // An old listing can name a photo outside the seller's folder, and that is not theirs to show.
      const paths = photo_uris.filter((path) => path.startsWith(`${item.seller_id}/`));
      const urls = paths.length ? await signGarmentImagePaths(supabase, item.seller_id, paths) : null;
      return { ...item, photo_urls: paths.map((path) => urls?.get(path) ?? null) };
    })
  );
  return { total, cases: withPhotos };
}

export class ReportDecisionError extends Error {}

/** Returns the outcome that stands, which is the earlier one when somebody had already decided. */
export async function decideReport(reportId: string, outcome: ReportOutcome, adminId: string): Promise<ReportOutcome> {
  const { data, error } = await createServiceClient().rpc("decide_listing_report", {
    p_report_id: reportId,
    p_outcome: outcome,
    p_decided_by: adminId
  });
  if (error?.message === "conflict") {
    throw new ReportDecisionError("This piece has already sold, so it cannot be taken down. Close the report instead.");
  }
  if (error?.message === "not_found") {
    throw new ReportDecisionError("That report is no longer here. Refresh the page to see what is open.");
  }
  if (error) throw new Error(`decide_listing_report failed with code ${error.code}`);
  return reportOutcomeSchema.parse(data);
}
