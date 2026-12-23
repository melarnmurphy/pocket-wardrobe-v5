"use client";

import { useActionState } from "react";
import { updatePasswordAction } from "@/app/auth/actions";
import styles from "@/app/marketing.module.css";
import { AuthSubmitButton, Field, FormError } from "../../auth-fields";

export function SetPasswordForm({ next }: { next: string }) {
  const [state, action] = useActionState(updatePasswordAction, null);

  return (
    <>
      <div className={styles.authTabs}>
        <h1 className={styles.authTabActive}>Choose a password</h1>
      </div>
      <form action={action} className={styles.authForm}>
        <input type="hidden" name="next" value={next} />
        <Field label="new password" name="password" type="password" autoComplete="new-password" placeholder="••••••••" minLength={8} required />
        <Field label="confirm new password" name="confirm_password" type="password" autoComplete="new-password" placeholder="••••••••" minLength={8} required />
        <FormError message={state?.error} />
        <div className={styles.authActionRow}>
          <AuthSubmitButton className={styles.authPrimary} pendingLabel="Saving…">
            Save password
          </AuthSubmitButton>
        </div>
      </form>
    </>
  );
}
