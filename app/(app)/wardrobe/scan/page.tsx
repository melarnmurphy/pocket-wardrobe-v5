import { AuthRequiredCard } from "@/components/auth-required-card";
import { PageHeader } from "@/components/garderobe";
import { PaywallGate } from "@/components/garderobe/account/paywall-gate";
import { PageFrame } from "@/components/garderobe/templates";
import { AuthenticationError } from "@/lib/auth";
import { getBillingStatus } from "@/lib/domain/billing/service";
import { getUserEntitlements, hasPaidPlan } from "@/lib/domain/entitlements/service";
import { ScanForm } from "./scan-form";

/** Checks a piece in a shop against the wardrobe, before it is bought. */
export default async function ScanPage() {
  try {
    const entitlements = await getUserEntitlements();

    return (
      <PageFrame width="reading">
        <PageHeader
          title="is it worth buying?"
          summary="Photograph a piece in the shop. We compare it with your wardrobe, and the photo is not kept."
          back={{ href: "/wardrobe", label: "wardrobe" }}
        />
        <div className="pt-s32">
          <PaywallGate
            unlocked={hasPaidPlan(entitlements)}
            feature="in_store_scan"
            teaserLabel="check a piece in the shop"
            upgradeUrl={getBillingStatus().upgradeUrl}
          >
            <ScanForm />
          </PaywallGate>
        </div>
      </PageFrame>
    );
  } catch (error) {
    if (error instanceof AuthenticationError) {
      return (
        <AuthRequiredCard
          next="/wardrobe/scan"
          title="sign in to check a piece"
          description="We compare the photo with your own wardrobe."
        />
      );
    }
    throw error;
  }
}
