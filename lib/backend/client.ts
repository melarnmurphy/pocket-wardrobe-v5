import { z } from "zod";
import { idSegment, requestJson, requestNothing } from "./request";
import {
  blockedPersonSchema,
  createdSchema,
  handoverResultSchema,
  identityCheckSchema,
  identitySessionSchema,
  listingDetailSchema,
  myListingsSchema,
  nearbySchema,
  priceGuideSchema,
  readCountSchema,
  suburbSchema,
  threadDetailSchema,
  threadSummarySchema,
  type BlockedPerson,
  type ConfirmHandoverInput,
  type Created,
  type CreateListingInput,
  type HandoverState,
  type IdentityCheck,
  type ListingDetail,
  type MakeOfferInput,
  type MyListings,
  type MyListingsQuery,
  type NearbyQuery,
  type NearbyResult,
  type PriceGuide,
  type PriceGuideQuery,
  type ProposeHandoverInput,
  type StartThreadInput,
  type Suburb,
  type ThreadDetail,
  type ThreadSummary,
  type UpdateListingInput
} from "./schemas";

/**
 * One function for each route in the HTTP contract, called as the signed-in
 * person. Every function throws a BackendError whose message is safe to show.
 */

// Suburbs and listings

/** Saves the suburb with its centre. A suburb outside the list is refused as invalid. */
export function setMySuburb(suburb: string): Promise<Suburb> {
  return requestJson("PUT", "/profile/suburb", suburbSchema, { body: { suburb } });
}

export function searchSuburbs(q = ""): Promise<Suburb[]> {
  return requestJson("GET", "/suburbs", z.array(suburbSchema), { query: { q } });
}

export function searchNearbyListings(query: NearbyQuery = {}): Promise<NearbyResult> {
  return requestJson("GET", "/listings/nearby", nearbySchema, { query });
}

export function createListing(input: CreateListingInput): Promise<Created> {
  return requestJson("POST", "/listings", createdSchema, { body: input });
}

export async function getListing(listingId: string): Promise<ListingDetail> {
  return requestJson("GET", `/listings/${idSegment(listingId)}`, listingDetailSchema);
}

/** Works while the listing is live, and is refused as a conflict once the piece is held. */
export async function updateListing(listingId: string, input: UpdateListingInput): Promise<void> {
  return requestNothing("PATCH", `/listings/${idSegment(listingId)}`, { body: input });
}

/** The signed-in person's own listings in any state. */
export function listMyListings(query: MyListingsQuery = {}): Promise<MyListings> {
  return requestJson("GET", "/listings/mine", myListingsSchema, { query });
}

export async function withdrawListing(listingId: string): Promise<void> {
  return requestNothing("POST", `/listings/${idSegment(listingId)}/withdraw`);
}

export async function reportListing(listingId: string, reason: string): Promise<void> {
  return requestNothing("POST", `/listings/${idSegment(listingId)}/report`, { body: { reason } });
}

/** Only the owner of the garment can ask, because the answer includes what they paid. */
export function getPriceGuide(query: PriceGuideQuery): Promise<PriceGuide> {
  return requestJson("GET", "/price-guide", priceGuideSchema, { query });
}

// Threads and offers

export function listThreads(): Promise<ThreadSummary[]> {
  return requestJson("GET", "/threads", z.array(threadSummarySchema));
}

/**
 * Returns the existing thread when this person has already written about the
 * listing. The message and the offer are sent together, or neither is.
 */
export function startThread(input: StartThreadInput): Promise<Created> {
  return requestJson("POST", "/threads", createdSchema, { body: input });
}

export async function getThread(threadId: string): Promise<ThreadDetail> {
  return requestJson("GET", `/threads/${idSegment(threadId)}`, threadDetailSchema);
}

export async function sendMessage(
  threadId: string,
  body: string,
  idempotencyKey?: string
): Promise<Created> {
  return requestJson("POST", `/threads/${idSegment(threadId)}/messages`, createdSchema, {
    body: { body, idempotency_key: idempotencyKey }
  });
}

export async function makeOffer(threadId: string, input: MakeOfferInput): Promise<Created> {
  return requestJson("POST", `/threads/${idSegment(threadId)}/offers`, createdSchema, {
    body: input
  });
}

export async function markThreadRead(threadId: string): Promise<{ count: number }> {
  return requestJson("POST", `/threads/${idSegment(threadId)}/read`, readCountSchema);
}

/** Either person can end a reservation, for example when the other has gone quiet. */
export async function releaseReservation(threadId: string): Promise<void> {
  return requestNothing("POST", `/threads/${idSegment(threadId)}/release`);
}

export async function acceptOffer(offerId: string): Promise<void> {
  return requestNothing("POST", `/offers/${idSegment(offerId)}/accept`);
}

export async function declineOffer(offerId: string): Promise<void> {
  return requestNothing("POST", `/offers/${idSegment(offerId)}/decline`);
}

export async function withdrawOffer(offerId: string): Promise<void> {
  return requestNothing("POST", `/offers/${idSegment(offerId)}/withdraw`);
}

// Handovers

export async function proposeHandover(
  threadId: string,
  input: ProposeHandoverInput
): Promise<Created> {
  return requestJson("POST", `/threads/${idSegment(threadId)}/handovers`, createdSchema, {
    body: input
  });
}

/**
 * Suggests another time or place in one step, for the plan that the person is
 * looking at. An unanswered proposal is replaced. An agreed plan stands until
 * the other person agrees to the change, and declining leaves it as it was.
 */
export async function rescheduleHandover(
  handoverId: string,
  input: ProposeHandoverInput
): Promise<Created> {
  return requestJson("POST", `/handovers/${idSegment(handoverId)}/reschedule`, createdSchema, {
    body: input
  });
}

export async function agreeHandover(handoverId: string): Promise<void> {
  return requestNothing("POST", `/handovers/${idSegment(handoverId)}/agree`);
}

export async function declineHandover(handoverId: string): Promise<void> {
  return requestNothing("POST", `/handovers/${idSegment(handoverId)}/decline`);
}

export async function cancelHandover(handoverId: string): Promise<void> {
  return requestNothing("POST", `/handovers/${idSegment(handoverId)}/cancel`);
}

export async function reportNoShow(handoverId: string): Promise<void> {
  return requestNothing("POST", `/handovers/${idSegment(handoverId)}/no-show`);
}

/** The state is "completed" once both people have confirmed. */
export async function confirmHandover(
  handoverId: string,
  input: ConfirmHandoverInput = {}
): Promise<{ state: HandoverState }> {
  return requestJson("POST", `/handovers/${idSegment(handoverId)}/confirm`, handoverResultSchema, {
    body: input
  });
}

// Optional ID check

export function getIdentityCheck(): Promise<IdentityCheck> {
  return requestJson("GET", "/identity/check", identityCheckSchema);
}

/**
 * Returns the address of the provider's page, where the person shows their ID.
 * It works once, so redirect to it straight away and never store or log it.
 */
export function startIdentityCheck(consentVersion: string): Promise<{ url: string }> {
  return requestJson("POST", "/identity/checks", identitySessionSchema, {
    body: { consent_version: consentVersion }
  });
}

/** Refused as a conflict while a check is being processed, and after an under 18 result. */
export function removeIdentityCheck(): Promise<void> {
  return requestNothing("DELETE", "/identity/check");
}

// Blocks

export function listBlocks(): Promise<BlockedPerson[]> {
  return requestJson("GET", "/blocks", z.array(blockedPersonSchema));
}

export async function blockUser(userId: string): Promise<void> {
  return requestNothing("PUT", `/blocks/${idSegment(userId)}`);
}

export async function unblockUser(userId: string): Promise<void> {
  return requestNothing("DELETE", `/blocks/${idSegment(userId)}`);
}
