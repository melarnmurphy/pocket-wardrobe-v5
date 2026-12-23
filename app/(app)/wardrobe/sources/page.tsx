import { createReceiptDraftAction } from "@/app/wardrobe/actions";
import { AuthRequiredCard } from "@/components/auth-required-card";
import { HairlineListRow, PageHeader, PillLink, Tag } from "@/components/garderobe";
import { PageFrame, PageSection } from "@/components/garderobe/templates";
import { ReceiptForm } from "@/components/wardrobe/receipt-form";
import { formatWearDate } from "@/components/wardrobe/recent-wears";
import { AuthenticationError, getRequiredUser } from "@/lib/auth";
import {
  forwardingAddressFor,
  listReceiptSources,
  sourceTypeLabel,
  type ReceiptSource
} from "@/lib/domain/ingestion/sources";

/**
 * Every way a price reaches the wardrobe. A shop is a name read from a receipt and never a
 * connected account, so this page holds no shop logins.
 */
export default async function SourcesPage() {
  try {
    const user = await getRequiredUser();
    const sources = await listReceiptSources();
    const waiting = sources.reduce((sum, source) => sum + source.pendingDrafts, 0);
    const shops = groupByShop(sources);

    return (
      <PageFrame width="reading">
        <PageHeader
          title="where prices come from"
          summary="A price comes from a receipt, a product link or your own typing. Garderobe never holds a shop login."
          back={{ href: "/wardrobe", label: "wardrobe" }}
          actions={
            waiting ? (
              <PillLink href="/wardrobe/review" size="compact" variant="neutral" fullWidth={false}>
                {waiting === 1 ? "check 1 piece" : `check ${waiting} pieces`}
              </PillLink>
            ) : undefined
          }
        />

        <div className="pt-s32">
          <PageSection title="add a receipt">
            <ReceiptForm action={createReceiptDraftAction} />
          </PageSection>

          <PageSection title="your receipts">
            {sources.length ? (
              shops.map(([shop, receipts]) => (
                <div key={shop} className="pb-s20 last:pb-0">
                  <h3 className="text-statement text-ink">{shop}</h3>
                  {receipts.map((receipt, index) => (
                    <HairlineListRow
                      key={receipt.id}
                      last={index === receipts.length - 1}
                      title={sourceTypeLabel(receipt.sourceType)}
                      meta={formatWearDate(receipt.createdAt)}
                      trailing={<ReceiptStatus receipt={receipt} />}
                    />
                  ))}
                </div>
              ))
            ) : (
              <p className="text-body text-slate">No receipts yet. The first one you add shows here with its shop.</p>
            )}
          </PageSection>

          <PageSection title="forwarded order emails">
            <p className="text-body text-slate">
              This is not open yet. When it is, you can forward an order email to your own address, which will be:
            </p>
            <p className="pt-s8 text-body break-all text-ink">{forwardingAddressFor(user.id)}</p>
          </PageSection>

          <PageSection title="other resale apps">
            <p className="text-body text-slate">
              Depop and Vestiaire have no safe way to connect an account, so sales there are added by hand.
            </p>
          </PageSection>
        </div>
      </PageFrame>
    );
  } catch (error) {
    if (error instanceof AuthenticationError) {
      return (
        <AuthRequiredCard
          next="/wardrobe/sources"
          title="sign in to see your receipts"
          description="Your receipts are private to you."
        />
      );
    }
    throw error;
  }
}

function ReceiptStatus({ receipt }: { receipt: ReceiptSource }) {
  if (receipt.pendingDrafts) return <Tag tone="attention">{receipt.pendingDrafts} to check</Tag>;
  return <Tag>{receipt.totalDrafts ? "read" : "nothing found"}</Tag>;
}

function groupByShop(sources: ReceiptSource[]): Array<[string, ReceiptSource[]]> {
  const shops = new Map<string, ReceiptSource[]>();
  for (const source of sources) {
    const shop = source.retailer ?? "shop not read yet";
    shops.set(shop, [...(shops.get(shop) ?? []), source]);
  }
  return Array.from(shops);
}
