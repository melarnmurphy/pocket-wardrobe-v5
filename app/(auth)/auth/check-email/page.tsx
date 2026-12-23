import type { Metadata } from "next";
import Link from "next/link";
import styles from "@/app/marketing.module.css";
import { authPageHref } from "@/lib/domain/auth/messages";
import { safeNextPath } from "@/lib/domain/auth/next-path";

export const metadata: Metadata = { title: "Check your email · Garderobe" };

export default async function CheckEmailPage({
  searchParams
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const email = typeof params.email === "string" ? params.email : "your inbox";
  const isSignup = params.type === "signup";
  const backHref = authPageHref(isSignup ? "/sign-up" : "/sign-in", { next: safeNextPath(params.next) });

  return (
    <>
      <div className={styles.authTabs}>
        <h1 className={styles.authTabActive}>Check your email</h1>
      </div>
      <div className={styles.authMagic}>
        <p>
          {isSignup
            ? `Your account is created. Open the confirmation email we sent to ${email} to continue.`
            : `We sent a sign-in link to ${email}. Open the link in this browser to continue.`}
        </p>
        <div className={styles.authActionRow}>
          <Link href={backHref as never} className={styles.authForgot}>
            Use a different email
          </Link>
        </div>
      </div>
    </>
  );
}
