"use server";

import { revalidatePath } from "next/cache";
import * as backend from "@/lib/backend";
import type {
  CreateListingInput,
  MyListing,
  MyListingsQuery,
  NearbyListing,
  NearbyQuery,
  PriceGuide,
  PriceGuideQuery,
  Suburb,
  ThreadSummary,
  UpdateListingInput
} from "@/lib/backend";
import {
  confirmAge,
  declineAge,
  markSafetyBriefSeen,
  updateRadiusKm
} from "@/lib/domain/profile/service";
import {
  attempt,
  type ActionResult,
  type Conversation,
  type ConversationChange,
  type ConversationResult
} from "./action-result";

// Suburbs and distance

export async function searchSuburbsAction(query: string): Promise<ActionResult<{ suburbs: Suburb[] }>> {
  return attempt(
    async () => ({ suburbs: await backend.searchSuburbs(query.trim()) }),
    "We could not look up suburbs just now. Try again."
  );
}

export async function saveSuburbAction(suburb: string): Promise<ActionResult> {
  return attempt(async () => {
    await backend.setMySuburb(suburb);
    revalidatePath("/local/nearby");
    return {};
  }, "We could not save your suburb. Try again.");
}

export async function updateRadiusAction(radiusKm: number): Promise<ActionResult> {
  return attempt(async () => {
    await updateRadiusKm(radiusKm);
    return {};
  }, "We could not save that distance. Try again.");
}

// Listings

/** The next page of a search. The first page comes with the page itself. */
export async function showMoreNearbyAction(
  query: NearbyQuery
): Promise<ActionResult<{ listings: NearbyListing[]; nextOffset: number | null }>> {
  return attempt(async () => {
    const page = await backend.searchNearbyListings(query);
    return { listings: page.listings, nextOffset: page.next_offset };
  }, "We could not load more pieces. Try again.");
}

export async function getPriceGuideAction(query: PriceGuideQuery): Promise<ActionResult<{ guide: PriceGuide }>> {
  return attempt(
    async () => ({ guide: await backend.getPriceGuide(query) }),
    "The price guide could not be reached."
  );
}

export async function createListingAction(input: CreateListingInput): Promise<ActionResult<{ listingId: string }>> {
  return attempt(async () => {
    const { id } = await backend.createListing(input);
    revalidatePath("/local/nearby");
    revalidatePath("/wardrobe", "layout");
    return { listingId: id };
  }, "We could not list this piece. Try again.");
}

export async function updateListingAction(listingId: string, input: UpdateListingInput): Promise<ActionResult> {
  return attempt(async () => {
    await backend.updateListing(listingId, input);
    revalidatePath("/local", "layout");
    return {};
  }, "We could not save those changes. Try again.");
}

/** The next page of the person's own listings. The first page comes with the page itself. */
export async function showMoreMineAction(
  query: MyListingsQuery
): Promise<ActionResult<{ listings: MyListing[]; nextOffset: number | null }>> {
  return attempt(async () => {
    const page = await backend.listMyListings(query);
    return { listings: page.listings, nextOffset: page.next_offset };
  }, "We could not load more of your listings. Try again.");
}

export async function withdrawListingAction(listingId: string): Promise<ActionResult> {
  return attempt(async () => {
    await backend.withdrawListing(listingId);
    revalidatePath("/local/nearby");
    revalidatePath("/wardrobe", "layout");
    return {};
  }, "We could not take that listing down. Try again.");
}

export async function reportListingAction(listingId: string, reason: string): Promise<ActionResult> {
  return attempt(async () => {
    await backend.reportListing(listingId, reason);
    return {};
  }, "We could not send that report. Try again.");
}

// Starting a thread

export async function startThreadAction(
  listingId: string,
  message: string,
  idempotencyKey: string
): Promise<ActionResult<{ threadId: string }>> {
  return attempt(async () => {
    const { id } = await backend.startThread({ listing_id: listingId, message, idempotency_key: idempotencyKey });
    return { threadId: id };
  }, "We could not send that message. Try again.");
}

/** Opens the conversation with the offer in it, or adds the offer to the one that is there. */
export async function startOfferAction(input: {
  listingId: string;
  offerCents: number;
  message: string;
  idempotencyKey: string;
}): Promise<ActionResult<{ threadId: string }>> {
  return attempt(async () => {
    const { id } = await backend.startThread({
      listing_id: input.listingId,
      offer_cents: input.offerCents,
      message: input.message || null,
      idempotency_key: input.idempotencyKey
    });
    return { threadId: id };
  }, "We could not send that offer. Try again.");
}

// Threads

async function loadConversation(threadId: string): Promise<Conversation> {
  const [detail, threads] = await Promise.all([backend.getThread(threadId), backend.listThreads()]);
  return { detail, threads };
}

export async function listThreadsAction(): Promise<ActionResult<{ threads: ThreadSummary[] }>> {
  return attempt(
    async () => ({ threads: await backend.listThreads() }),
    "Your threads could not be reached. Try again."
  );
}

export async function refreshConversationAction(threadId: string): Promise<ActionResult<{ conversation: Conversation }>> {
  return attempt(
    async () => ({ conversation: await loadConversation(threadId) }),
    "This thread could not be updated. Try again."
  );
}

export async function markThreadReadAction(threadId: string): Promise<ActionResult> {
  return attempt(async () => {
    await backend.markThreadRead(threadId);
    return {};
  }, "This thread could not be marked as read.");
}

/** Returns the new message ID when the change made one. */
async function applyChange(threadId: string, change: ConversationChange): Promise<string | null> {
  switch (change.type) {
    case "send":
      return (await backend.sendMessage(threadId, change.body, change.idempotencyKey)).id;
    case "offer":
      await backend.makeOffer(threadId, {
        offer_cents: change.offerCents,
        body: change.note || null,
        idempotency_key: change.idempotencyKey
      });
      return null;
    case "accept-offer":
      await backend.acceptOffer(change.offerId);
      return null;
    case "decline-offer":
      await backend.declineOffer(change.offerId);
      return null;
    case "withdraw-offer":
      await backend.withdrawOffer(change.offerId);
      return null;
    case "propose":
      await backend.proposeHandover(threadId, change.plan);
      return null;
    case "reschedule":
      await backend.rescheduleHandover(change.handoverId, change.plan);
      return null;
    case "agree":
      await backend.agreeHandover(change.handoverId);
      return null;
    case "decline":
      await backend.declineHandover(change.handoverId);
      return null;
    case "cancel":
      await backend.cancelHandover(change.handoverId);
      return null;
    case "no-show":
      await backend.reportNoShow(change.handoverId);
      return null;
    case "confirm":
      await backend.confirmHandover(change.handoverId, {
        payment_method: change.paymentMethod,
        paid_cents: change.paidCents
      });
      return null;
    case "release":
      await backend.releaseReservation(threadId);
      return null;
    case "block":
      await backend.blockUser(change.userId);
      return null;
  }
}

/** Makes one change, then returns the thread as it now stands, all in one round trip. */
export async function changeConversationAction(
  threadId: string,
  change: ConversationChange
): Promise<ConversationResult> {
  const result = await attempt(
    async () => ({ createdId: await applyChange(threadId, change) }),
    "That did not go through. Try again."
  );
  // A refusal often means that the other person acted first, so the thread is read again either way.
  const unreachable = result.status === "error" && result.code === "unavailable";
  const conversation = unreachable ? null : await loadConversation(threadId).catch(() => null);
  return { ...result, conversation };
}

// Safety

export async function unblockUserAction(userId: string): Promise<ActionResult> {
  return attempt(async () => {
    await backend.unblockUser(userId);
    revalidatePath("/local/nearby");
    return {};
  }, "We could not unblock that person. Try again.");
}

export async function markSafetyBriefSeenAction(): Promise<void> {
  await markSafetyBriefSeen();
}

export async function confirmAgeAction(): Promise<void> {
  await confirmAge();
}

export async function declineAgeAction(): Promise<void> {
  await declineAge();
}
