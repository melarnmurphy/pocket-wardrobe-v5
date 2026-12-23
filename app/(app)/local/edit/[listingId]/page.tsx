import type { Metadata } from "next";
import { EmptyState, PillLink } from "@/components/garderobe";
import { PageFrame } from "@/components/garderobe/templates";
import { toSafetyRecord } from "@/components/garderobe/local-threads/person";
import { getListing } from "@/lib/backend";
import { BackendError } from "@/lib/backend/errors";
import type { ListingStatus } from "@/lib/backend/schemas";
import { getOrCreateProfile } from "@/lib/domain/profile/service";
import { describeLoadFailure } from "../../load-failure";
import { EditListingForm } from "./edit-listing-form";

export const metadata: Metadata = { title: "Edit your listing · Garderobe" };

/** Why the details cannot change now, for somebody who followed an old link or waited too long. */
function describeClosed(status: ListingStatus): { title: string; description: string } {
  switch (status) {
    case "reserved":
    case "handover arranged":
      return {
        title: "this piece is being held",
        description:
          "Somebody has agreed to buy it as you described it, so its details stay the same for now. If the sale falls through, you can edit it again."
      };
    case "sold":
      return { title: "this piece has sold", description: "The listing stays as it was when you sold it." };
    default:
      return {
        title: "this listing is not up for sale",
        description: "Nobody else can see it. To sell the piece, list it again with the details you want."
      };
  }
}

/** Changes a listing that is still up for sale. */
export default async function EditListingPage({ params }: { params: Promise<{ listingId: string }> }) {
  const { listingId } = await params;

  try {
    const [{ listing, editing }, profile] = await Promise.all([getListing(listingId), getOrCreateProfile()]);
    if (!editing) throw new BackendError("forbidden", "Only the seller can edit this listing.");

    if (listing.status !== "live") {
      return (
        <PageFrame>
          <EmptyState
            as="h1"
            {...describeClosed(listing.status)}
            action={
              <PillLink href={`/local/${listingId}`} fullWidth={false}>
                see the listing
              </PillLink>
            }
          />
        </PageFrame>
      );
    }

    return <EditListingForm listing={listing} editing={editing} safety={toSafetyRecord(profile)} />;
  } catch (error) {
    return describeLoadFailure(error, {
      next: `/local/edit/${listingId}`,
      signedOutTitle: "sign in to edit your listing",
      what: "this listing",
      goneTitle: "that listing is not yours to edit",
      goneDescription: "Only the person selling a piece can change its listing."
    });
  }
}
