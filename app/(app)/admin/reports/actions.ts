"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { AuthorizationError, getRequiredAdminUser } from "@/lib/admin";
import { AuthenticationError } from "@/lib/auth";
import { reportOutcomeSchema, type ReportOutcome } from "@/lib/domain/listing-reports/schemas";
import { decideReport, ReportDecisionError } from "@/lib/domain/listing-reports/service";
import type { ReportActionResult } from "./action-result";

const FALLBACK = "We could not save that decision. Try again.";

const DONE: Record<ReportOutcome, string> = {
  "taken down": "the listing is taken down",
  "no action": "the report is closed with no action"
};
const ALREADY: Record<ReportOutcome, string> = {
  "taken down": "someone had already taken this listing down",
  "no action": "someone had already closed this report with no action"
};

async function decide(reportId: string, outcome: ReportOutcome): Promise<ReportActionResult> {
  try {
    const admin = await getRequiredAdminUser();
    const standing = await decideReport(z.string().uuid().parse(reportId), reportOutcomeSchema.parse(outcome), admin.id);
    revalidatePath("/admin/reports");
    revalidatePath("/local", "layout");
    return { status: "success", message: standing === outcome ? DONE[standing] : ALREADY[standing] };
  } catch (error) {
    if (error instanceof AuthenticationError) {
      return { status: "error", message: "Your session has expired. Sign in again to continue." };
    }
    if (error instanceof AuthorizationError || error instanceof ReportDecisionError) {
      return { status: "error", message: error.message };
    }
    console.error(error);
    return { status: "error", message: FALLBACK };
  }
}

export async function takeListingDownAction(reportId: string): Promise<ReportActionResult> {
  return decide(reportId, "taken down");
}

export async function closeReportAction(reportId: string): Promise<ReportActionResult> {
  return decide(reportId, "no action");
}
