import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import { getRequiredUser } from "@/lib/auth";
import { logger } from "@/lib/observability/logger";
import { composeEmail, type EmailAlert } from "./email";

const RESEND_URL = "https://api.resend.com/emails";
const SEND_TIMEOUT_MS = 8_000;
/** The provider allows two requests a second on its smallest plan, so emails go one at a time. */
const BATCH_SIZE = 20;
const TIME_BUDGET_MS = 40_000;
const PAUSE_MS = 500;

export type Outcome = "sent" | "retry" | "failed";
type Sender = { apiKey: string; from: string };

const alertsSchema = z.array(
  z.object({
    id: z.string().uuid(),
    email: z.string(),
    thread_id: z.string().uuid(),
    event: z.string(),
    offer_cents: z.number().nullable(),
    piece_title: z.string(),
    is_seller: z.boolean()
  })
);

async function sendEmail(alert: EmailAlert, origin: string, sender: Sender): Promise<Outcome> {
  const email = composeEmail(alert, origin);
  try {
    const response = await fetch(RESEND_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${sender.apiKey}`,
        "Content-Type": "application/json",
        // A repeated attempt returns the first email instead of sending another.
        "Idempotency-Key": `email-alert/${alert.id}`
      },
      body: JSON.stringify({
        from: sender.from,
        to: [alert.email],
        subject: email.subject,
        text: email.text,
        html: email.html,
        headers: {
          "List-Unsubscribe": `<${email.oneClickUrl}>`,
          "List-Unsubscribe-Post": "List-Unsubscribe=One-Click"
        }
      }),
      signal: AbortSignal.timeout(SEND_TIMEOUT_MS)
    });
    if (response.ok) return "sent";

    // The provider's reply can repeat the address, so only the status is logged.
    logger.error("email_alert_refused", new Error(`The email provider answered ${response.status}.`), {
      alertId: alert.id
    });
    // 400 and 422 mean this email is unusable. A bad key or a busy provider can recover.
    return response.status === 400 || response.status === 422 ? "failed" : "retry";
  } catch (error) {
    logger.error("email_alert_unsent", error, { alertId: alert.id });
    return "retry";
  }
}

/** Sends what is ready. Anything left over when time runs out is claimed again five minutes later. */
export async function sendDueEmailAlerts(origin: string, sender: Sender, pauseMs = PAUSE_MS) {
  const supabase = createServiceClient();
  const startedAt = Date.now();
  const { data, error } = await supabase.rpc("claim_email_alerts", { p_limit: BATCH_SIZE });
  if (error) throw new Error(error.message);

  const counts: Record<Outcome, number> = { sent: 0, retry: 0, failed: 0 };
  for (const [index, alert] of alertsSchema.parse(data ?? []).entries()) {
    if (Date.now() - startedAt > TIME_BUDGET_MS) break;
    if (index > 0) await new Promise((resolve) => setTimeout(resolve, pauseMs));

    const outcome = await sendEmail(alert, origin, sender);
    counts[outcome] += 1;
    const { error: finishError } = await supabase.rpc("finish_email_alert", {
      p_id: alert.id,
      p_outcome: outcome
    });
    if (finishError) logger.error("email_alert_not_recorded", new Error(finishError.message), { alertId: alert.id });
  }
  return counts;
}

/** Turns alerts off for whoever received this alert. Returns false when the link is not one of ours. */
export async function turnOffEmailAlerts(alertId: unknown): Promise<boolean> {
  const id = z.string().uuid().safeParse(alertId);
  if (!id.success) return false;
  const { data, error } = await createServiceClient().rpc("turn_off_email_alerts", { p_alert_id: id.data });
  if (error) throw new Error(error.message);
  return data === true;
}

/** Null when the setting cannot be read, so the account page can leave the switch out. */
export async function getEmailAlertsSetting(): Promise<boolean | null> {
  try {
    const user = await getRequiredUser();
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("profiles")
      .select("email_alerts")
      .eq("user_id", user.id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return (data as { email_alerts: boolean } | null)?.email_alerts ?? true;
  } catch (error) {
    logger.error("email_alerts_setting_unavailable", error);
    return null;
  }
}

export async function setEmailAlerts(enabled: boolean): Promise<void> {
  const user = await getRequiredUser();
  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .upsert({ user_id: user.id, email_alerts: enabled } as never, { onConflict: "user_id" });
  if (error) throw new Error(error.message);
}
