"use client";

import { useActionState, useEffect } from "react";
import { FormFeedback } from "@/components/form-feedback";
import { Field, PillButton } from "@/components/garderobe";
import { PageSection } from "@/components/garderobe/templates";
import { showAppToast } from "@/lib/ui/app-toast";
import { setUserPasswordAction } from "@/app/admin/entitlements/actions";
import { adminPasswordActionState, type AdminPasswordActionState } from "@/app/admin/entitlements/action-state";

export function PasswordAdminForm() {
  const [state, formAction, isPending] = useActionState<AdminPasswordActionState, FormData>(
    setUserPasswordAction,
    adminPasswordActionState
  );

  useEffect(() => {
    if (state.status === "success" && state.message) {
      showAppToast({ message: state.message, tone: "success" });
    }
  }, [state]);

  return (
    <PageSection title="set someone's password">
      <form action={formAction} className="flex flex-col gap-s20">
        <p className="text-body text-slate">
          Use this only when someone cannot recover their account by email. It takes effect at once, and no email is
          sent.
        </p>
        <Field label="email address" name="user_email" type="email" autoComplete="off" optional />
        <Field label="user ID" name="user_id" autoComplete="off" optional />
        <Field
          label="new password"
          name="password"
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          hint="At least 8 characters."
        />
        <Field
          label="new password again"
          name="confirm_password"
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
        />
        <div>
          <PillButton
            type="submit"
            variant="secondary"
            size="compact"
            fullWidth={false}
            pending={isPending}
            pendingLabel="saving"
          >
            set the password
          </PillButton>
        </div>
        <FormFeedback state={state} className="" />
      </form>
    </PageSection>
  );
}
