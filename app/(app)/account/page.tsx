import { Suspense } from "react";
import { AuthenticationError } from "@/lib/auth";
import { getUserEntitlements, isBillingLapsed } from "@/lib/domain/entitlements/service";
import { getAccountProfile } from "@/lib/domain/account/service";
import { getBillingStatus } from "@/lib/domain/billing/service";
import { getEmailAlertsSetting } from "@/lib/domain/email-alerts/service";
import { getMyPublicProfilePreview, getOrCreateProfile } from "@/lib/domain/profile/service";
import { countWardrobeGarments } from "@/lib/domain/wardrobe/service";
import { AuthRequiredCard } from "@/components/auth-required-card";
import { PageHeader } from "@/components/garderobe";
import { PageFrame, PageSection } from "@/components/garderobe/templates";
import { AccountProfileForm } from "@/app/account/account-profile-form";
import { PlanSection } from "@/app/account/plan-section";
import { AccountDataSection, PublicPreview, YouSection } from "@/app/account/you-section";
import { AgeReconfirmSection } from "@/app/account/age-reconfirm-section";
import { BlockedPeople } from "@/app/account/blocked-people";
import { IdentityCheck } from "@/app/account/identity-check";
import { readIdentityCheckAction } from "@/app/account/identity-actions";
import { EmailAlerts } from "@/app/account/email-alerts";
import { SignOutRow } from "@/app/account/sign-out-row";
import { PaymentFailedRow } from "@/app/account/payment-failed-row";

/** Stripe sends people back to /account?id_check=returned. */
export default async function AccountPage({
  searchParams
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  // It never rejects, and it starts here so that it does not add to the wait.
  const identityCheck = readIdentityCheckAction();
  const isReturning = (await searchParams).id_check === "returned";
  try {
    const [profile, entitlements, garderobeProfile, publicPreview, garmentCount, emailAlerts] =
      await Promise.all([
        getAccountProfile(),
        getUserEntitlements(),
        getOrCreateProfile(),
        getMyPublicProfilePreview(),
        countWardrobeGarments(),
        getEmailAlertsSetting()
      ]);
    const { upgradeUrl, checkoutEnabled } = getBillingStatus();

    return (
      <PageFrame>
        {isBillingLapsed(entitlements) ? (
          <PaymentFailedRow upgradeUrl={upgradeUrl} hasStripeCustomer={Boolean(entitlements.billing_customer_id)} />
        ) : null}
        <PageHeader
          title="account"
          summary={[
            profile.display_name ?? profile.email,
            `${entitlements.plan_tier} plan`,
            garderobeProfile.suburb ?? "no suburb set"
          ]
            .filter(Boolean)
            .join(" · ")}
        />

        <div className="grid gap-x-s64 pt-s32 lg:grid-cols-12">
          <div className="min-w-0 lg:col-span-7">
            <AccountProfileForm
              email={profile.email}
              displayName={profile.display_name}
              preferredLocation={profile.preferred_location}
              region={profile.region}
              temperatureUnit={profile.temperature_unit}
              currencyUnit={profile.currency_unit}
            />
            <AgeReconfirmSection ageDeclined={Boolean(garderobeProfile.age_declined_at)} />
            <YouSection
              profile={garderobeProfile}
              identityCheck={
                <Suspense fallback={null}>
                  <IdentityCheck check={identityCheck} profile={garderobeProfile} isReturning={isReturning} />
                </Suspense>
              }
            />
          </div>

          <div className="min-w-0 lg:col-span-5">
            <PublicPreview preview={publicPreview} />
            {emailAlerts === null ? null : <EmailAlerts enabled={emailAlerts} />}
            <PlanSection entitlements={entitlements} checkoutEnabled={checkoutEnabled} />
            <AccountDataSection garmentCount={garmentCount} />
            {/* This list comes from another service, so a slow answer holds up nothing else. */}
            <Suspense fallback={<PageSection title="blocked">{null}</PageSection>}>
              <BlockedPeople />
            </Suspense>
            <SignOutRow />
          </div>
        </div>
      </PageFrame>
    );
  } catch (error) {
    if (error instanceof AuthenticationError) {
      return (
        <AuthRequiredCard
          next="/account"
          title="sign in to see your account"
          description="Your details and settings are private to you. Sign in and you will come straight back here."
        />
      );
    }
    throw error;
  }
}
