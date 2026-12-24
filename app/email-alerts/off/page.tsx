import type { Metadata } from "next";
import Link from "next/link";
import { MarketingBar, MarketingFooter } from "@/components/marketing-chrome";
import { PillButton } from "@/components/garderobe";
import styles from "@/app/marketing.module.css";

export const metadata: Metadata = {
  title: "Email alerts · Garderobe",
  robots: { index: false },
  // The address holds the id that turns alerts off.
  referrer: "no-referrer"
};

type Search = Promise<Record<string, string | string[] | undefined>>;

/** Outside the (marketing) group, whose pages are static and never see the link's id. */
export default async function EmailAlertsOffPage({ searchParams }: { searchParams: Search }) {
  const { alert, done } = await searchParams;
  const canAsk = typeof alert === "string" && done !== "yes";

  return (
    <main className={styles.page}>
      <MarketingBar />
      <div className={styles.inner}>
        <h1 className={styles.heroTitle}>
          {done === "yes" ? "Email alerts are off." : "Turn off email alerts?"}
        </h1>
        <p className={styles.lede} role={done ? "status" : undefined}>
          {done === "yes"
            ? "We will not email you about messages, offers or handovers. They still appear in Garderobe."
            : done === "error"
              ? "We could not turn alerts off just now. Try again shortly."
              : canAsk
                ? "We will stop emailing you about messages, offers and handovers. They will still appear in Garderobe."
                : "This link does not work any more. You can turn email alerts off in your account settings."}
        </p>
        <div className="flex flex-wrap gap-s12 pb-s64 pt-s32">
          {canAsk ? (
            <form method="post" action={`/api/email-alerts/off?alert=${encodeURIComponent(alert)}`}>
              <PillButton type="submit" fullWidth={false}>
                turn off email alerts
              </PillButton>
            </form>
          ) : (
            <Link href="/account" className="inline-flex min-h-11 items-center" style={{ textDecoration: "underline", textUnderlineOffset: 4 }}>
              Open account settings
            </Link>
          )}
        </div>
      </div>
      <MarketingFooter />
    </main>
  );
}
