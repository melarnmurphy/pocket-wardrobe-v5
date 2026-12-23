"use client";

import { useActionState, useEffect } from "react";
import { Field, FieldError, PillButton, Select } from "@/components/garderobe";
import { PageSection } from "@/components/garderobe/templates";
import { showAppToast } from "@/lib/ui/app-toast";
import {
  updateAccountProfileAction,
  type AccountProfileActionState
} from "@/app/account/actions";

const accountProfileActionState: AccountProfileActionState = {
  status: "idle",
  message: null
};

export function AccountProfileForm({
  email,
  displayName,
  preferredLocation,
  region,
  temperatureUnit,
  currencyUnit
}: {
  email: string | null;
  displayName: string | null;
  preferredLocation: string | null;
  region: "AU" | "NZ";
  temperatureUnit: "C" | "F";
  currencyUnit: "AUD" | "NZD";
}) {
  const [state, formAction, isPending] = useActionState<AccountProfileActionState, FormData>(
    updateAccountProfileAction,
    accountProfileActionState
  );

  useEffect(() => {
    if (state.status === "success" && state.message) {
      showAppToast({ tone: "success", message: state.message });
    }
  }, [state]);

  return (
    <PageSection title="you">
      <form action={formAction} className="flex flex-col gap-s20">
        <div className="grid gap-s20 sm:grid-cols-2">
          <Field
            label="name"
            name="display_name"
            autoComplete="name"
            optional
            defaultValue={displayName ?? ""}
            maxLength={80}
          />
          <Field label="email" type="email" value={email ?? ""} readOnly hint="This is how you sign in." />
        </div>
        <Field
          label="city for the weather"
          name="preferred_location"
          optional
          defaultValue={preferredLocation ?? ""}
          placeholder="adelaide"
          hint="Outfit suggestions follow the forecast here."
        />
        <div className="grid gap-s20 sm:grid-cols-3">
          <Select
            label="region"
            name="region"
            defaultValue={region}
            options={[
              { value: "AU", label: "Australia" },
              { value: "NZ", label: "New Zealand" }
            ]}
          />
          <Select
            label="temperature"
            name="temperature_unit"
            defaultValue={temperatureUnit}
            options={[
              { value: "C", label: "Celsius" },
              { value: "F", label: "Fahrenheit" }
            ]}
          />
          <Select
            label="currency"
            name="currency_unit"
            defaultValue={currencyUnit}
            options={[
              { value: "AUD", label: "A$ AUD" },
              { value: "NZD", label: "NZ$ NZD" }
            ]}
          />
        </div>
        {state.status === "error" && state.message ? <FieldError>{state.message}</FieldError> : null}
        <div>
          <PillButton type="submit" size="compact" fullWidth={false} pending={isPending} pendingLabel="saving">
            save your details
          </PillButton>
        </div>
      </form>
    </PageSection>
  );
}
