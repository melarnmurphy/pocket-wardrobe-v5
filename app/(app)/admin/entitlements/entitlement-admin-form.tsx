"use client";

import { useActionState, useEffect } from "react";
import { FormFeedback } from "@/components/form-feedback";
import { Field, PillButton, Select } from "@/components/garderobe";
import { PageSection } from "@/components/garderobe/templates";
import { showAppToast } from "@/lib/ui/app-toast";
import { saveEntitlementAction } from "@/app/admin/entitlements/actions";
import { adminEntitlementActionState, type AdminEntitlementActionState } from "@/app/admin/entitlements/action-state";

const PLAN_OPTIONS = ["free", "pro", "premium"].map((plan) => ({ value: plan, label: plan }));

export function EntitlementAdminForm() {
  const [state, formAction, isPending] = useActionState<AdminEntitlementActionState, FormData>(
    saveEntitlementAction,
    adminEntitlementActionState
  );

  useEffect(() => {
    if (state.status === "success" && state.message) {
      showAppToast({ message: state.message, tone: "success" });
    }
  }, [state]);

  return (
    <PageSection title="change someone's plan">
      <form action={formAction} className="flex flex-col gap-s20">
        <p className="text-body text-slate">
          Until billing is connected, this is how a plan is granted or taken away. Give an email address or a user ID.
        </p>
        <Field label="email address" name="user_email" type="email" autoComplete="off" optional />
        <Field label="user ID" name="user_id" autoComplete="off" optional />
        <Select label="plan" name="plan_tier" defaultValue="premium" options={PLAN_OPTIONS} />
        <div>
          <PillButton type="submit" size="compact" fullWidth={false} pending={isPending} pendingLabel="saving">
            save the plan
          </PillButton>
        </div>
        <FormFeedback state={state} className="" />
      </form>
    </PageSection>
  );
}
