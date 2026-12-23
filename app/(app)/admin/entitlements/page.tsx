import { AuthenticationError } from "@/lib/auth";
import { AuthorizationError, getRequiredAdminUser } from "@/lib/admin";
import { getBillingStatus, getPremiumFeatureSummary } from "@/lib/domain/billing/service";
import { AuthRequiredCard } from "@/components/auth-required-card";
import { PageHeader } from "@/components/garderobe";
import { PageFrame } from "@/components/garderobe/templates";
import { PremiumUpsellCard } from "@/components/premium-upsell-card";
import { NotAnAdmin } from "@/app/admin/not-an-admin";
import { EntitlementAdminForm } from "@/app/admin/entitlements/entitlement-admin-form";
import { PasswordAdminForm } from "@/app/admin/entitlements/password-admin-form";

export default async function AdminEntitlementsPage() {
  try {
    const adminUser = await getRequiredAdminUser();
    const billingStatus = getBillingStatus();
    const premiumFeatures = getPremiumFeatureSummary();

    return (
      <PageFrame width="reading">
        <PageHeader title="plans and access" summary={`Signed in as ${adminUser.email}, who is on the admin list.`} />
        <div className="pt-s32">
          <EntitlementAdminForm />
          <PasswordAdminForm />
          <PremiumUpsellCard
            title="how the plus offer looks to customers"
            description="The upgrade button appears here, and across the app, once billing is connected."
            features={premiumFeatures}
            upgradeUrl={billingStatus.upgradeUrl}
            checkoutEnabled={billingStatus.checkoutEnabled}
          />
        </div>
      </PageFrame>
    );
  } catch (error) {
    if (error instanceof AuthenticationError) {
      return (
        <AuthRequiredCard
          next="/admin/entitlements"
          title="sign in to manage plans"
          description="This page is for the Garderobe team. Sign in and you will come straight back here."
        />
      );
    }

    if (error instanceof AuthorizationError) {
      return <NotAnAdmin />;
    }

    throw error;
  }
}
