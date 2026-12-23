import type { Metadata } from "next";
import { toSafetyRecord } from "@/components/garderobe/local-threads/person";
import { getListing, listThreads } from "@/lib/backend";
import { getOrCreateProfile } from "@/lib/domain/profile/service";
import { describeLoadFailure } from "../load-failure";
import { ListingView } from "./listing-view";

export const metadata: Metadata = { title: "Listing · Garderobe" };

/** One piece for sale nearby. The person selling it sees how to manage it instead. */
export default async function ListingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  try {
    const [detail, profile] = await Promise.all([
      getListing(id),
      // Without the profile the safety questions are asked again, and the listing still opens.
      getOrCreateProfile().catch(() => null)
    ]);
    const openThreads = detail.is_mine
      ? (await listThreads().catch(() => [])).filter(
          (thread) => thread.listing_id === id && ["open", "handover arranged"].includes(thread.state)
        )
      : [];

    return (
      <ListingView
        detail={detail}
        openThreads={openThreads}
        safety={profile ? toSafetyRecord(profile) : { ageConfirmed: false, ageDeclined: false, briefSeen: false }}
      />
    );
  } catch (error) {
    return describeLoadFailure(error, {
      next: `/local/${id}`,
      signedOutTitle: "sign in to see this piece",
      what: "this listing",
      goneTitle: "this listing has gone",
      goneDescription: "It has sold, or the seller has taken it down. There may be something like it close by."
    });
  }
}
