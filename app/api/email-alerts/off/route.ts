import { NextRequest, NextResponse } from "next/server";
import { turnOffEmailAlerts } from "@/lib/domain/email-alerts/service";
import { logger } from "@/lib/observability/logger";

/**
 * The unsubscribe button that mail apps show, and the form on /email-alerts/off.
 * There is no GET, because mail scanners open links and would switch alerts off.
 */
export async function POST(request: NextRequest) {
  const alertId = request.nextUrl.searchParams.get("alert");
  const page = new URL("/email-alerts/off", request.nextUrl.origin);
  try {
    page.searchParams.set("done", (await turnOffEmailAlerts(alertId)) ? "yes" : "unknown");
  } catch (error) {
    logger.error("email_alerts_off_failed", error);
    if (alertId) page.searchParams.set("alert", alertId);
    page.searchParams.set("done", "error");
  }

  // Mail apps send this field and expect a plain answer, not a page.
  const form = await request.formData().catch(() => null);
  if (form?.get("List-Unsubscribe")) {
    return new NextResponse(null, { status: page.searchParams.get("done") === "error" ? 500 : 200 });
  }
  return NextResponse.redirect(page, 303);
}
