import { listWishlist } from "@/lib/domain/wishlist/service";
import { AuthenticationError } from "@/lib/auth";
import { AuthRequiredCard } from "@/components/auth-required-card";
import { Chip, FilterBar, PageHeader, PillLink, formatAud } from "@/components/garderobe";
import { ListPage } from "@/components/garderobe/templates";
import { AddWishlistForm } from "./add-wishlist-form";
import { WishlistList } from "./wishlist-list";

type SortKey = "unlocks" | "priceDrop" | "saved";

const SORT_LABELS: Record<SortKey, string> = {
  unlocks: "unlocks most",
  priceDrop: "price drop",
  saved: "recently saved"
};

/** 15a / w3a: the things you want, ranked by how many looks each unlocks. */
export default async function WishlistPage({
  searchParams
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  try {
    const resolved = searchParams ? await searchParams : undefined;
    const sortParam = firstParam(resolved?.sort);
    const sort: SortKey = sortParam === "priceDrop" || sortParam === "saved" ? sortParam : "unlocks";

    const items = await listWishlist();
    const sorted = [...items].sort((a, b) => {
      if (sort === "unlocks") return b.unlockCount - a.unlockCount;
      if (sort === "priceDrop") {
        const aDrop = a.original_price_cents && a.price_cents ? a.original_price_cents - a.price_cents : 0;
        const bDrop = b.original_price_cents && b.price_cents ? b.original_price_cents - b.price_cents : 0;
        return bDrop - aDrop;
      }
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    });

    const pricedItems = items.filter((item) => item.price_cents !== null);
    const totalCents = pricedItems.reduce((total, item) => total + (item.price_cents ?? 0), 0);
    const summary = [
      `${items.length} piece${items.length === 1 ? "" : "s"}`,
      pricedItems.length > 0 ? `${formatAud(totalCents)} all up` : null
    ];

    return (
      <ListPage
        header={
          <PageHeader
            title="wishlist"
            back={{ href: "/wardrobe", label: "wardrobe" }}
            summary={summary.filter(Boolean).join(" · ")}
            actions={
              <span className="md:hidden">
                <PillLink href="#add-a-piece" size="compact" variant="secondary" fullWidth={false}>
                  add a piece
                </PillLink>
              </span>
            }
          />
        }
        filters={
          items.length > 1 ? (
            <FilterBar label="sort your wishlist" result={`showing ${items.length}`}>
              {(Object.keys(SORT_LABELS) as SortKey[]).map((value) => (
                <Chip key={value} href={`/wishlist?sort=${value}`} pressed={sort === value}>
                  {SORT_LABELS[value]}
                </Chip>
              ))}
            </FilterBar>
          ) : undefined
        }
      >
        <div className="grid gap-s46 md:grid-cols-12">
          <div className="min-w-0 md:col-span-7">
            <WishlistList items={sorted} />
          </div>
          <section id="add-a-piece" className="min-w-0 scroll-mt-s20 md:col-span-5">
            <h2 className="pb-s20 text-section text-ink">add a piece</h2>
            <AddWishlistForm />
          </section>
        </div>
      </ListPage>
    );
  } catch (error) {
    if (error instanceof AuthenticationError) {
      return (
        <AuthRequiredCard
          next="/wishlist"
          title="sign in to see your wishlist"
          description="Your wishlist is private to you. Sign in and you will come straight back here."
        />
      );
    }

    throw error;
  }
}

function firstParam(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}
