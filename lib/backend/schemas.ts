import { z } from "zod";

/**
 * The bodies in the HTTP contract, which backend/src/garderobe/api/schemas.py
 * defines. This file has no server code, so a client component can import from it.
 */

export const CONDITION_VALUES = ["new with tags", "like new", "good", "worn"] as const;
export const NEARBY_SORT_VALUES = ["closest", "newest", "price"] as const;
export const PAYMENT_METHOD_VALUES = ["cash", "payid", "bank transfer"] as const;
export const IDENTITY_FAILURE_VALUES = [
  "declined",
  "document_expired",
  "document_unreadable",
  "document_unsupported",
  "selfie_mismatch",
  "under_18",
  "other"
] as const;

const uuid = z.string().uuid();
const cents = z.number().int().nonnegative();
const count = z.number().int().nonnegative();

export const conditionSchema = z.enum(CONDITION_VALUES);
export const nearbySortSchema = z.enum(NEARBY_SORT_VALUES);
export const paymentMethodSchema = z.enum(PAYMENT_METHOD_VALUES);
export const listingStatusSchema = z.enum([
  "draft",
  "live",
  "reserved",
  "handover arranged",
  "sold",
  "expired",
  "withdrawn"
]);
export const threadStateSchema = z.enum([
  "open",
  "handover arranged",
  "completed",
  "declined",
  "expired",
  "blocked"
]);
export const handoverStateSchema = z.enum(["proposed", "agreed", "completed", "missed", "cancelled"]);
export const offerStatusSchema = z.enum(["pending", "accepted", "declined", "withdrawn"]);
const roleSchema = z.enum(["buyer", "seller"]);

export const createdSchema = z.object({ id: uuid });
export const readCountSchema = z.object({ count });
export const handoverResultSchema = z.object({ state: handoverStateSchema });

export const suburbSchema = z.object({
  name: z.string(),
  postcode: z.string(),
  lat: z.number(),
  lng: z.number()
});

export const listingSchema = z.object({
  id: uuid,
  /** Null once the seller has deleted the piece, because the listing outlives it. */
  piece_id: uuid.nullable(),
  seller_id: uuid,
  status: listingStatusSchema,
  ask_cents: cents,
  currency: z.string(),
  negotiable: z.boolean(),
  title: z.string(),
  brand: z.string().nullable(),
  condition: conditionSchema.nullable(),
  description: z.string(),
  category: z.string(),
  subcategory: z.string().nullable(),
  size: z.string().nullable(),
  suburb: z.string(),
  /** Null when the seller chose to keep it private. */
  wear_count: count.nullable(),
  /** Every photo on the listing page, and the cover alone in nearby results. */
  photo_urls: z.array(z.string().url()),
  listed_at: z.string().nullable()
});

export const nearbyListingSchema = listingSchema.extend({ distance_km: z.number() });

export const nearbySchema = z.object({
  listings: z.array(nearbyListingSchema),
  /** Every match for the other filters, whatever the chosen suburb or page. */
  suburbs: z.array(z.object({ name: z.string(), lat: z.number(), lng: z.number(), count })),
  /** Null until the person sets a suburb that local selling covers. */
  centre: z.object({ suburb: z.string(), lat: z.number(), lng: z.number() }).nullable(),
  radius_km: z.number().int(),
  /** Every match for all filters, including the suburb. */
  total: count,
  /** The offset of the next page, or null at the end. */
  next_offset: count.nullable()
});

export const myListingSchema = listingSchema.extend({
  /** Null until a price exists. Only the seller ever sees these two in a list. */
  agreed_price_cents: cents.nullable(),
  sold_for_cents: cents.nullable(),
  /** Garderobe took it down, so the piece cannot be listed again. Nothing says who reported it. */
  removed_after_report: z.boolean().default(false)
});

export const myListingsSchema = z.object({
  /** Newest first, with the cover photo only. */
  listings: z.array(myListingSchema),
  /** Every listing in the chosen states, whatever the page. */
  total: count,
  /** The offset of the next page, or null at the end. */
  next_offset: count.nullable()
});

const identityModeSchema = z.enum(["test", "live"]);

export const publicSellerSchema = z.object({
  user_id: uuid,
  local_name: z.string().nullable(),
  suburb: z.string().nullable(),
  completed_handovers: count,
  no_shows: count,
  member_since: z.string().nullable(),
  /** The date of an optional ID check, or null when there is no badge to show. */
  id_checked_on: z.string().nullable(),
  /** The badge must say that it is a test when this is "test". */
  id_check_mode: identityModeSchema.nullable()
});

export const listingDetailSchema = z.object({
  listing: listingSchema,
  seller: publicSellerSchema.nullable(),
  my_thread_id: uuid.nullable(),
  is_mine: z.boolean(),
  /** Only ever true for the seller. */
  removed_after_report: z.boolean().default(false),
  /** What an edit form needs, or null for anybody but the seller. */
  editing: z
    .object({
      /** Send each `uri` back in `photo_uris`. The address is null when it could not be signed. */
      photos: z.array(z.object({ uri: z.string(), url: z.string().url().nullable() })),
      show_wear_count: z.boolean()
    })
    .nullable()
});

export const priceGuideSchema = z.object({
  basis: z.enum(["sold", "asking", "insufficient"]),
  low_cents: cents.nullable(),
  high_cents: cents.nullable(),
  sample_size: count,
  ask_position: z.enum(["below", "within", "above"]).nullable(),
  reasons: z.array(z.string()),
  paid_cents: cents.nullable(),
  wear_count: count,
  cost_per_wear_cents: cents.nullable()
});

export const threadSummarySchema = z.object({
  id: uuid,
  listing_id: uuid,
  listing_title: z.string().nullable(),
  listing_photo_url: z.string().url().nullable(),
  listing_status: listingStatusSchema,
  ask_cents: cents,
  state: threadStateSchema,
  counterpart_id: uuid,
  counterpart_name: z.string().nullable(),
  my_role: roleSchema,
  last_message_body: z.string().nullable(),
  last_message_at: z.string().nullable(),
  unread_count: count
});

export const messageSchema = z.object({
  id: uuid,
  sender_id: uuid,
  is_mine: z.boolean(),
  kind: z.enum(["text", "offer", "handover proposal", "system"]),
  body: z.string(),
  offer_cents: cents.nullable(),
  offer_status: offerStatusSchema.nullable(),
  sent_at: z.string(),
  read_at: z.string().nullable()
});

export const handoverSchema = z.object({
  id: uuid,
  place_name: z.string(),
  place_suburb: z.string(),
  place_note: z.string().nullable(),
  at: z.string(),
  proposed_by: uuid,
  proposed_by_me: z.boolean(),
  state: handoverStateSchema,
  payment_method: paymentMethodSchema.nullable(),
  paid_cents: cents.nullable(),
  buyer_confirmed: z.boolean(),
  seller_confirmed: z.boolean(),
  confirmed_by_me: z.boolean(),
  completed_at: z.string().nullable(),
  no_show_by: uuid.nullable()
});

export const threadDetailSchema = z.object({
  thread: z.object({
    id: uuid,
    state: threadStateSchema,
    my_role: roleSchema,
    /** No more offers or handovers. */
    is_closed: z.boolean(),
    /** Stays true after a finished sale, when is_closed is also true. */
    takes_messages: z.boolean(),
    /** True while the piece is held for this thread and no handover is agreed. */
    can_release: z.boolean(),
    last_message_at: z.string(),
    created_at: z.string()
  }),
  listing: z.object({
    id: uuid,
    title: z.string().nullable(),
    photo_url: z.string().url().nullable(),
    status: listingStatusSchema,
    ask_cents: cents,
    /** Null unless this thread holds the sale, and until a price exists. */
    agreed_price_cents: cents.nullable(),
    sold_for_cents: cents.nullable()
  }),
  counterpart: z.object({
    id: uuid,
    name: z.string().nullable(),
    suburb: z.string().nullable(),
    completed_handovers: count.nullable(),
    no_shows: count.nullable(),
    member_since: z.string().nullable(),
    id_checked_on: z.string().nullable(),
    id_check_mode: identityModeSchema.nullable()
  }),
  messages: z.array(messageSchema),
  /** The agreed plan when there is one, and otherwise the newest handover. */
  handover: handoverSchema.nullable(),
  /** A different time suggested for the agreed plan, which stands until this is agreed. */
  suggested_handover: handoverSchema.nullable()
});

const identityFailureSchema = z.enum(IDENTITY_FAILURE_VALUES);

export const identityCheckSchema = z.object({
  /** False when ID checks are switched off, so a screen should not offer one. */
  available: z.boolean(),
  status: z.enum(["none", "pending", "verified", "failed"]),
  failure_reason: identityFailureSchema.nullable(),
  checked_on: z.string().nullable(),
  mode: identityModeSchema.nullable()
});

export const identitySessionSchema = z.object({ url: z.string().url() });

export const identityEventSchema = z.object({
  /** Null when the message needs no action. */
  decision: z
    .object({
      user_id: uuid,
      reference: z.string().min(1),
      mode: identityModeSchema,
      status: z.enum(["verified", "failed"]),
      failure_reason: identityFailureSchema.nullable()
    })
    .nullable()
});

export const blockedPersonSchema = z.object({
  user_id: uuid,
  local_name: z.string().nullable(),
  blocked_at: z.string()
});

export type Condition = z.infer<typeof conditionSchema>;
export type NearbySort = z.infer<typeof nearbySortSchema>;
export type PaymentMethod = z.infer<typeof paymentMethodSchema>;
export type ListingStatus = z.infer<typeof listingStatusSchema>;
export type ThreadState = z.infer<typeof threadStateSchema>;
export type HandoverState = z.infer<typeof handoverStateSchema>;
export type OfferStatus = z.infer<typeof offerStatusSchema>;
export type Suburb = z.infer<typeof suburbSchema>;
export type Listing = z.infer<typeof listingSchema>;
export type NearbyListing = z.infer<typeof nearbyListingSchema>;
export type MyListing = z.infer<typeof myListingSchema>;
export type MyListings = z.infer<typeof myListingsSchema>;
export type NearbyResult = z.infer<typeof nearbySchema>;
export type PublicSeller = z.infer<typeof publicSellerSchema>;
export type ListingDetail = z.infer<typeof listingDetailSchema>;
export type PriceGuide = z.infer<typeof priceGuideSchema>;
export type ThreadSummary = z.infer<typeof threadSummarySchema>;
export type ThreadMessage = z.infer<typeof messageSchema>;
export type Handover = z.infer<typeof handoverSchema>;
export type ThreadDetail = z.infer<typeof threadDetailSchema>;
export type IdentityFailure = z.infer<typeof identityFailureSchema>;
export type IdentityCheck = z.infer<typeof identityCheckSchema>;
export type IdentityDecision = NonNullable<z.infer<typeof identityEventSchema>["decision"]>;
export type BlockedPerson = z.infer<typeof blockedPersonSchema>;
export type Created = z.infer<typeof createdSchema>;

export type NearbyQuery = {
  radius_km?: number;
  /** "finishes a look" ranks against the viewer's wardrobe, which is still TypeScript. */
  sort?: NearbySort;
  category?: string;
  size?: string;
  max_price_cents?: number;
  suburb?: string;
  /** From 1 to 200, where 48 is the default. */
  limit?: number;
  offset?: number;
};

export type CreateListingInput = {
  garment_id: string;
  ask_cents: number;
  condition: Condition;
  negotiable?: boolean;
  description?: string;
  size?: string | null;
  show_wear_count?: boolean;
  /** Storage paths, not URLs. The piece's own photos are used when this is empty. */
  photo_uris?: string[];
};

/** Only the fields that are present change. Null clears the brand or the size. */
export type UpdateListingInput = {
  ask_cents?: number;
  negotiable?: boolean;
  title?: string;
  brand?: string | null;
  condition?: Condition;
  description?: string;
  size?: string | null;
  show_wear_count?: boolean;
  /** Storage paths in display order, which replace the whole set. At least one is needed. */
  photo_uris?: string[];
};

export type MyListingsQuery = {
  /** Every state when this is left out. */
  status?: ListingStatus[];
  /** From 1 to 200, where 48 is the default. */
  limit?: number;
  offset?: number;
};

/**
 * Make the key once for each thing a person sends, with crypto.randomUUID(), and
 * send the same key again after a lost reply. The first result comes back.
 */
type Retryable = { idempotency_key?: string };

/** With `offer_cents`, the message is optional and becomes the note on the offer. */
export type StartThreadInput = Retryable & { listing_id: string } & (
    | { message: string; offer_cents?: number }
    | { message?: string | null; offer_cents: number }
  );

export type MakeOfferInput = Retryable & { offer_cents: number; body?: string | null };

export type PriceGuideQuery = {
  garment_id: string;
  condition?: Condition;
  ask_cents?: number;
};

export type ProposeHandoverInput = {
  place_name: string;
  place_suburb: string;
  place_note?: string | null;
  /** ISO 8601 with a time zone, such as the result of toISOString(). */
  at: string;
};

export type ConfirmHandoverInput = {
  payment_method?: PaymentMethod | null;
  paid_cents?: number | null;
};
