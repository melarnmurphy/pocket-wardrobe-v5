import { AuthRequiredCard } from "@/components/auth-required-card";
import { PageHeader } from "@/components/garderobe";
import { PaywallGate } from "@/components/garderobe/account/paywall-gate";
import { ListPage } from "@/components/garderobe/templates";
import { LetGoList } from "@/components/wardrobe/let-go-list";
import { AuthenticationError } from "@/lib/auth";
import { getBillingStatus } from "@/lib/domain/billing/service";
import { getUserEntitlements, hasPaidPlan } from "@/lib/domain/entitlements/service";
import { listLetGoGarments } from "@/lib/domain/wardrobe/service";

export default async function LetGoListPage() {
  try {
    const [garments, entitlements] = await Promise.all([listLetGoGarments(), getUserEntitlements()]);
    const count = `${garments.length} ${garments.length === 1 ? "piece" : "pieces"}`;

    return (
      <ListPage
        header={
          <PageHeader
            title="let-go list"
            summary={
              garments.length
                ? `${count} you are thinking of parting with. They stay in your wardrobe until you let them go.`
                : undefined
            }
            back={{ href: "/wardrobe", label: "wardrobe" }}
          />
        }
      >
        <PaywallGate
          unlocked={hasPaidPlan(entitlements)}
          feature="trend_calls"
          teaserLabel="see your let-go list"
          upgradeUrl={getBillingStatus().upgradeUrl}
        >
          <LetGoList garments={garments} />
        </PaywallGate>
      </ListPage>
    );
  } catch (error) {
    if (error instanceof AuthenticationError) {
      return (
        <AuthRequiredCard
          next="/wardrobe/let-go"
          title="sign in to see your let-go list"
          description="Your wardrobe is private to you."
        />
      );
    }
    throw error;
  }
}
