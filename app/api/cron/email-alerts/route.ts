import { NextRequest, NextResponse } from "next/server";
import { sendDueEmailAlerts } from "@/lib/domain/email-alerts/service";
import { getEmailEnv, getServerEnv } from "@/lib/env";
import { logger } from "@/lib/observability/logger";
import { isAuthorisedCronRequest } from "@/lib/security/cron-auth";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** The database calls this each minute that an alert is ready. See migration 20261223094000. */
export async function POST(request: NextRequest) {
  if (!isAuthorisedCronRequest(request, getServerEnv().CRON_SECRET)) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  // Alerts wait in the queue, which drops them after a day.
  const sender = getEmailEnv();
  if (!sender) return NextResponse.json({ status: "not configured" });

  try {
    return NextResponse.json(await sendDueEmailAlerts(request.nextUrl.origin, sender));
  } catch (error) {
    logger.error("email_alerts_failed", error);
    return NextResponse.json({ error: "Unable to send email alerts." }, { status: 500 });
  }
}
