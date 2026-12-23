"use client";

import Link from "next/link";
import { startTransition, useActionState } from "react";
import {
  sendPasswordResetAction,
  signInWithMagicLinkAction,
  signInWithPasswordAction,
  signUpWithPasswordAction
} from "@/app/auth/actions";
import { EmailTakenDialog } from "@/components/garderobe/auth/email-taken-dialog";
import { ResetSentDialog } from "@/components/garderobe/auth/reset-sent-dialog";
import { ACCOUNT_AGE_MESSAGE } from "@/lib/domain/auth/age";
import { authPageHref } from "@/lib/domain/auth/messages";
import styles from "@/app/marketing.module.css";
import { AuthSubmitButton, Field, FormError } from "../auth-fields";

type Props = {
  /** A same-site path that has already been checked, or an empty string. */
  next: string;
  view: "signin" | "create" | "reset";
  /** Messages that arrive through the URL, already looked up by code. */
  error?: string;
  notice?: string;
};

export default function SignInForm({ next, view, error, notice }: Props) {
  const isCreate = view === "create";

  return (
    <>
      <nav className={styles.authTabs} aria-label="Account access">
        <Link href={authPageHref("/sign-in", { next }) as never} scroll={false} aria-current={isCreate ? undefined : "page"} className={isCreate ? styles.authTab : styles.authTabActive}>
          Sign in
        </Link>
        <Link href={authPageHref("/sign-up", { next }) as never} scroll={false} aria-current={isCreate ? "page" : undefined} className={isCreate ? styles.authTabActive : styles.authTab}>
          Create account
        </Link>
      </nav>

      {error ? <p className={styles.authMessage} role="alert">{error}</p> : null}
      {notice ? <p className={styles.authMessage} role="status">{notice}</p> : null}

      {isCreate ? <CreateAccount next={next} /> : null}
      {view === "reset" ? <ResetPassword next={next} /> : null}
      {view === "signin" ? <PasswordSignIn next={next} /> : null}
      {!isCreate ? <MagicLink next={next} /> : null}
    </>
  );
}

function PasswordSignIn({ next }: { next: string }) {
  const [state, action] = useActionState(signInWithPasswordAction, null);

  return (
    <>
      <SectionLabel number="01">email and password</SectionLabel>
      <form action={action} className={styles.authForm}>
        <input type="hidden" name="next" value={next} />
        <Field label="email" name="email" type="email" autoComplete="email" placeholder="you@example.com" defaultValue={state?.email} required />
        <Field label="password" name="password" type="password" autoComplete="current-password" placeholder="••••••••" required />
        <FormError message={state?.error} />
        <div className={styles.authActionRow}>
          <AuthSubmitButton className={styles.authPrimary} pendingLabel="Signing in…">
            Sign in
          </AuthSubmitButton>
          <Link href={authPageHref("/sign-in", { mode: "reset", next }) as never} scroll={false} className={styles.authForgot}>
            Forgot your password?
          </Link>
        </div>
      </form>
    </>
  );
}

function ResetPassword({ next }: { next: string }) {
  const [state, action] = useActionState(sendPasswordResetAction, null);

  return (
    <>
      <SectionLabel number="01">reset your password</SectionLabel>
      <form action={action} className={styles.authForm}>
        <input type="hidden" name="next" value={next} />
        <Field label="email" name="email" type="email" autoComplete="email" placeholder="you@example.com" defaultValue={state?.email} required />
        <FormError message={state?.error} />
        {state?.resetSent ? (
          <p className={styles.authMessage} role="status">We sent a password reset link to {state.email}.</p>
        ) : null}
        <div className={styles.authActionRow}>
          <AuthSubmitButton className={styles.authPrimary} pendingLabel="Sending…">
            Email password reset link
          </AuthSubmitButton>
          <Link href={authPageHref("/sign-in", { next }) as never} scroll={false} className={styles.authForgot}>
            Back to sign in
          </Link>
        </div>
      </form>
      {state?.resetSent && state.email ? (
        <ResetSentDialog
          email={state.email}
          next={next}
          resendAction={(formData) => startTransition(() => action(formData))}
        />
      ) : null}
    </>
  );
}

function MagicLink({ next }: { next: string }) {
  const [state, action] = useActionState(signInWithMagicLinkAction, null);

  return (
    <div className={styles.authMagic}>
      <SectionLabel number="02">magic link</SectionLabel>
      <p>Already have an account? Use a magic link if you would rather not sign in with a password.</p>
      <form action={action} className={styles.authMagicForm}>
        <input type="hidden" name="next" value={next} />
        <Field label="email" name="email" type="email" autoComplete="email" placeholder="you@example.com" defaultValue={state?.email} required />
        <FormError message={state?.error} />
        <AuthSubmitButton className={styles.authOutline} pendingLabel="Sending…">
          Send magic link
        </AuthSubmitButton>
      </form>
    </div>
  );
}

function CreateAccount({ next }: { next: string }) {
  const [state, action] = useActionState(signUpWithPasswordAction, null);
  const signInHref = authPageHref("/sign-in", { next });

  return (
    <>
      <SectionLabel number="01">create your account</SectionLabel>
      <form action={action} className={styles.authForm} data-1p-ignore="true">
        <input type="hidden" name="next" value={next} />
        <div className={styles.authTwoUp}>
          <Field label="your name" name="name" autoComplete="off" data-1p-ignore data-op-ignore placeholder="your name" defaultValue={state?.values?.name} required />
          <Field label="date of birth" name="date_of_birth" type="date" autoComplete="off" data-1p-ignore data-op-ignore defaultValue={state?.values?.dateOfBirth} hint={ACCOUNT_AGE_MESSAGE} required />
        </div>
        <Field label="email" name="email" type="email" autoComplete="email" placeholder="you@example.com" defaultValue={state?.email} required />
        <Field label="password" name="password" type="password" autoComplete="new-password" placeholder="••••••••" minLength={8} required />
        <Field label="confirm password" name="confirm_password" type="password" autoComplete="new-password" placeholder="••••••••" minLength={8} required />
        <FormError message={state?.error} />
        {state?.duplicate ? (
          <p className={styles.authMessage} role="alert">
            That email already has a wardrobe. <Link href={signInHref as never}>Sign in instead</Link>.
          </p>
        ) : null}
        <div className={styles.authActionRow}>
          <AuthSubmitButton className={styles.authPrimary} pendingLabel="Creating account…">
            Create account
          </AuthSubmitButton>
          <span className={styles.authTerms}>By creating an account you agree to our <a href="#terms">terms</a>.</span>
        </div>
      </form>
      {state?.duplicate && state.email ? <EmailTakenDialog email={state.email} signInHref={signInHref} /> : null}
    </>
  );
}

function SectionLabel({ number, children }: { number: string; children: React.ReactNode }) {
  return (
    <div className={styles.authSectionLabel}>
      <span>{number}</span>
      <strong>{children}</strong>
    </div>
  );
}
