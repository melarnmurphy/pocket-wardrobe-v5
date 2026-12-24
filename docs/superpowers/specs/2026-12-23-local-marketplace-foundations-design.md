# Local marketplace foundations

Date: 23 December 2026. Branch: `feature/local-marketplace-foundations`.

## Intent

Garderobe helps people in South Australia sell clothes to someone nearby at a fair price, so
that fewer clothes are thrown away. The web app comes first, followed by the phone app.
Melarn chose three things on 23 December 2026:

- All business logic moves to object-oriented Python. This replaces the TypeScript domain
  layer described in `agents.md`.
- Work starts with safety and login (A), then resale (B) and design templates (C).
- Subagents build A, B and C in parallel, and nothing is committed or applied to production.

## Non-goals

- Payment processing, delivery, or listing on another site for the user.
- Changes to the iOS app.
- Any location finer than a suburb.

## Approaches considered

1. **Python for heavy work only.** This is the fastest for users, but leaves rules in two
   languages. Melarn did not choose it.
2. **A Python API that owns every rule (chosen).** Next.js draws screens and holds the login
   session. The cost is one extra network call per action, plus a service to host.
3. **TypeScript only.** Melarn did not choose it.

Moving about 20,000 lines in one change could not be reviewed, so approach 2 lands in waves.
A domain has one owner at a time: when it moves, its TypeScript copy is deleted.

| Wave | Domains |
|---|---|
| 1 (this branch) | marketplace, pricing, suburbs |
| 2 | wardrobe, wear events, lookbook, wishlist, profile |
| 3 | ingestion, vision, receipts, trend jobs |
| 4 | outfits, style rules, weather, billing, notifications |

## Architecture

```
React screens -> Next server component or action -> lib/backend client -> FastAPI (backend/)
                                                                             |
                                          Supabase PostgREST and RPC, as the signed-in user
```

- `backend/src/garderobe/domain/` holds pure classes with no input or output.
- `backend/src/garderobe/services/` holds one class per use-case group.
- `backend/src/garderobe/repositories/` holds protocols and their Supabase implementations.
- `backend/src/garderobe/api/` holds FastAPI routers, which parse, call a service and return.
- The user's access token is forwarded to Supabase, so row level security still applies. The
  service-role key is never used in a user request.
- Changes that must be atomic, or that involve two people, are Postgres functions. Python
  calls them and Postgres enforces them, because a user can call PostgREST directly.
- Login stays in Next.js, because the session lives in browser cookies.

## Database contract

One new migration, `supabase/migrations/20261223090000_marketplace_hardening.sql`. Every
function is `security definer` with `set search_path = ''`, uses `auth.uid()` for the caller,
is revoked from `public` and `anon`, and is granted to `authenticated`. Errors use
`raise exception` with these messages, which Python maps to HTTP: `not_found` (404),
`forbidden` (403), `conflict` (409), `invalid` (422).

| Function | Returns |
|---|---|
| `start_thread(p_listing_id uuid, p_message text, p_offer_cents integer, p_idempotency_key uuid)` | thread `uuid`; reuses an existing thread; an offer arrives with the thread or not at all |
| `send_thread_message(p_thread_id uuid, p_body text, p_idempotency_key uuid)` | message `uuid` |
| `make_offer(p_thread_id uuid, p_offer_cents integer, p_body text, p_idempotency_key uuid)` | message `uuid`; either person may offer, and a new offer withdraws the sender's earlier pending one |
| `respond_to_offer(p_message_id uuid, p_response text)` | `void`; `accept` or `decline`, by the other person only; accepting reserves the listing for that thread |
| `withdraw_offer(p_message_id uuid)` | `void`; sender only, while pending |
| `propose_handover(p_thread_id uuid, p_place_name text, p_place_suburb text, p_place_note text, p_at timestamptz)` | handover `uuid`; refused while the thread has an active handover |
| `reschedule_handover(p_handover_id uuid, p_place_name text, p_place_suburb text, p_place_note text, p_at timestamptz)` | handover `uuid`; replaces an unanswered proposal, or adds one suggestion beside an agreed plan |
| `respond_to_handover(p_handover_id uuid, p_response text)` | `void`; `agree` or `decline`, never by the proposer; agreeing reserves the listing and ends the plan it replaces; declining a suggestion leaves the agreed plan |
| `cancel_handover(p_handover_id uuid)` | `void`; keeps the listing reserved when an offer was accepted, and otherwise releases it; cancelling a suggestion changes nothing else |
| `release_reservation(p_thread_id uuid)` | `void`; either person, while the listing is held for this thread; refused while a handover is agreed; cancels an open proposal and withdraws the accepted offer |
| `report_no_show(p_handover_id uuid)` | `void`; only after the agreed time, and never once either person has confirmed; releases the reservation |
| `confirm_handover(p_handover_id uuid, p_payment_method text, p_paid_cents integer)` | handover state `text`; the second confirmation completes the sale |
| `withdraw_local_listing(p_listing_id uuid)` | `void`; seller only, never when sold; closes every open thread |
| `list_my_listings(p_statuses text[], p_limit integer, p_offset integer)` | one `jsonb` object: `listings` (one page, newest first) and `total`; the caller's own rows, with their agreed and sold prices |
| `mark_thread_read(p_thread_id uuid)` | `integer` count |
| `block_user(p_user_id uuid)`, `unblock_user(p_user_id uuid)` | `void`; blocking applies both ways and closes shared threads |
| `list_my_threads()` | rows: `id, listing_id, listing_title, listing_photo, listing_status, ask_cents, state, counterpart_id, counterpart_name, my_role, last_message_body, last_message_at, unread_count` |
| `get_public_seller(p_user_id uuid)` | row: `user_id, local_name, suburb` (null unless shown), `completed_handovers, no_shows, member_since`; no row for a stranger with nothing on sale, or for a blocked pair |
| `get_listing_private_details(p_listing_ids uuid[])` | rows: `listing_id, agreed_price_cents, sold_for_cents, wear_count_at_listing`; null for each value that the caller may not know |
| `price_comparables(p_category text, p_subcategory text, p_brand text)` | rows: `kind` (`asking` or `sold`), `price_cents, brand, condition, listed_on date`; no seller, listing ID or suburb |
| `nearby_listings(viewer_lat, viewer_lng, radius_km, max_price_cents, sort_key, category_filter, size_filter, suburb_filter, page_limit, page_offset)` | one `jsonb` object: `listings` (one page, at most 200), `total` (all filters), and `suburbs` (`suburb, count`, ignoring the chosen suburb and the page); every sort ends with the ID; never returns coordinates; leaves blocked people out of rows and counts both ways, and nulls a hidden wear count |

`local_listings` gains `title text`, `brand text` and `condition text`, where condition is one
of `new with tags`, `like new`, `good`, `worn`. `title` is null on older listings, so
`list_my_threads` and `nearby_listings` fall back to the subcategory, then the category. The
table also gains `agreed_price_cents integer`.
A sale stores the paid amount, then the agreed price, then the asking price.

An idempotency key is an optional UUID that the sender's app makes for each message. A repeat returns
the first result, even after the conversation has moved on. The same key with different contents, or
for another listing, is a conflict. Keys belong to their sender, so two people can use the same one.

An agreed handover holds the piece until the other person agrees to a change, and the swap is one
transaction. The first confirmation, a no-show or a cancelled plan also ends any suggestion.

Rules the migration also enforces:

- One active listing per garment, and the seller must own the garment.
- Each `photo_uris` entry starts with the seller's own user ID folder.
- `lat`, `lng`, `agreed_price_cents`, `sold_for_cents` and `wear_count_at_listing` are not
  selectable by `anon` or `authenticated`.
- Deleting a garment withdraws its listing and sets `piece_id` to null, so the conversations
  and the sale record remain.
- Direct inserts and updates on threads, offers and handovers are closed. The functions are
  the only way in.
- `profiles_select_via_live_listing` is dropped and replaced by `get_public_seller`.
- Buyers can read a listing's photos from storage while they can see the listing, or while
  they are in a thread about it.
- `wear_events` inserts require that the user owns the garment.
- The functions write `app_notifications` themselves, so Python does not.
- `complete_handover` no longer exists, because the second confirmation completes the sale.

Age is not checked in the database. The Python API checks it, which Melarn decided on
23 December 2026.

## Reports

Migration `20261223093000_listing_report_decisions.sql` lets an administrator decide the reports about a
listing at `/admin/reports`. Reports are stored about listings only.

| Contract | Behaviour |
|---|---|
| table `listing_report_decisions` | `listing_id`, `outcome` (`taken down`, `no action`), `decided_by`, `decided_at`; no API role may read it |
| `listing_reports.decision_id` | null while the report is open; API roles can neither read nor write it |
| `list_listing_reports(p_closed, p_limit, p_offset)` | service role only; one `jsonb` object: `total` and `cases`, with one case for each listing, or for each decision when closed |
| `decide_listing_report(p_report_id, p_outcome, p_decided_by)` | service role only; returns the outcome that stands, so a repeat changes nothing; `conflict` for a sold listing |

- **The check.** Next.js checks the list of administrators before it calls either function, because Python
  holds no service-role key.
- **A removal keeps the status `withdrawn`.** The decision is what marks it, so no status is new. It ends
  chats and handovers as a withdrawal does. It also covers any newer listing of the same garment.
- **No return.** A new listing for that garment is refused with `forbidden` and the detail
  `removed_after_report`. A garment added again from new photos counts as a different one.
- **The seller** gets `removed_after_report` from `list_my_listings` and `get_listing_private_details`.
  Buyers always get false, and nobody learns who sent a report.

## HTTP contract

All paths start with `/v1`, use JSON in snake case, and need `Authorization: Bearer <token>`.
Errors are `{ "error": { "code": string, "message": string } }`, where the message is safe to
show. `GET /health` is open.

| Route | Notes |
|---|---|
| `GET /v1/suburbs?q=` | `[{name, postcode, lat, lng}]` |
| `GET /v1/listings/nearby?radius_km&sort&category&size&max_price_cents&suburb&limit&offset` | `{listings, suburbs: [{name, lat, lng, count}], centre: {suburb, lat, lng} \| null, radius_km, total, next_offset}`; `limit` is 48 by default and 200 at most; `total` covers every filter; `suburbs` ignores `suburb` and the page; `next_offset` is null at the end; each listing carries its cover photo only |
| `POST /v1/listings` | body `garment_id, ask_cents, condition, negotiable, description, size, show_wear_count, photo_uris`; returns `{id}` |
| `GET /v1/listings/mine?status&limit&offset` | `{listings, total, next_offset}`; `status` can repeat; each listing adds `agreed_price_cents`, `sold_for_cents` and `removed_after_report` |
| `PATCH /v1/listings/{id}` | any of `ask_cents, negotiable, title, brand, condition, description, size, show_wear_count, photo_uris`; the seller only, while the listing is live; open offers stay open; returns 204 |
| `PUT /v1/profile/suburb` | body `suburb`; saves it with its centre and returns `{name, postcode, lat, lng}`; an unknown suburb is invalid |
| `GET /v1/listings/{id}` | listing, `seller`, `my_thread_id`, `is_mine`, `removed_after_report`, and `editing: {photos: [{uri, url}], show_wear_count}` for the seller; `piece_id` is null once the piece is deleted |
| `POST /v1/listings/{id}/withdraw` | |
| `POST /v1/listings/{id}/report` | body `reason` |
| `GET /v1/price-guide?garment_id&condition&ask_cents` | see Pricing |
| `GET /v1/threads`, `POST /v1/threads` | body `listing_id, message, offer_cents, idempotency_key`, where the message is optional beside an offer; returns `{id}` |
| `GET /v1/threads/{id}` | thread with `can_release`, listing, counterpart, messages, `handover`, `suggested_handover`; the listing carries `agreed_price_cents` and `sold_for_cents`, which are null unless this thread holds the sale |
| `POST /v1/threads/{id}/messages`, `/offers`, `/read`, `/handovers` | messages and offers take an optional `idempotency_key` |
| `POST /v1/handovers/{id}/reschedule` | the same body as a new handover; returns `{id}` |
| `POST /v1/threads/{id}/release` | ends a reservation; needs no age check |
| `POST /v1/offers/{id}/accept`, `/decline`, `/withdraw` | |
| `POST /v1/handovers/{id}/agree`, `/decline`, `/cancel`, `/no-show`, `/confirm` | confirm body `payment_method, paid_cents` |
| `GET /v1/blocks`, `PUT /v1/blocks/{user_id}`, `DELETE /v1/blocks/{user_id}` | |

Photos are returned as signed URLs, made in one batch per response.

## Pricing

`PriceGuide` is honest or silent. It never invents a range.

- With at least 5 comparable sales, the basis is `sold`. With at least 5 asking prices, the
  basis is `asking`. Otherwise the basis is `insufficient`, and `low` and `high` are null.
- The range is the 25th to 75th percentile, after same-brand comparables are preferred when
  there are at least 5 of them.
- The response is `{basis, low_cents, high_cents, sample_size, ask_position, reasons,
  paid_cents, wear_count, cost_per_wear_cents}`. `ask_position` is `below`, `within`, `above`
  or null.
- What the seller paid is shown to the seller only, never to a buyer.

## Login

- A sign-in causes one navigation, straight to the requested page, the wardrobe, or
  onboarding for someone new.
- The sign-in screen stays still, and only its button label changes.
- There is one loading pattern: a skeleton in the shape of the page, with no stacked spinners.

## Ages

- A person must be 16 to open an account. Sign-up checks the date of birth against today's date in
  Adelaide.
- A person must be 18 to buy or sell. The Python API enforces this, and there is no second check in
  the database (Melarn's decision). Safety actions such as releasing, blocking and reporting never
  need the age check.
- A lawyer should confirm both ages before launch, because an age limit can count as age
  discrimination unless there is a good reason for it.

## Optional ID check

Melarn approved an optional "ID checked" badge on 23 December 2026, in Stripe's test mode first.
Nobody has to verify in order to trade.

- **Privacy rule.** The ID and the selfie go from the person to Stripe, never through Garderobe.
  Garderobe keeps the outcome, the method, the date, the consent version and Stripe's reference. It
  never keeps or logs a name, a date of birth, a document number or an image. Every finished check,
  passed or failed, is redacted at Stripe once its outcome is stored, so a retry starts afresh.
- **No open-source pre-check.** Checking for blur ourselves would mean receiving the ID image, which
  breaks the privacy rule. Stripe's own capture page does this job.
- **Outcome.** A check passes only when Stripe verified the document with a matching selfie, and the
  date of birth on it is 18 or more years ago in Adelaide. A missing date of birth is a failure.
- **Trust boundary.** Stripe calls `POST /api/webhooks/stripe/identity` in Next. Next forwards the raw
  body and signature to `POST /v1/identity/events` in Python, which verifies the signature, reads the
  session from Stripe and returns a decision. Next stores the decision with
  `record_identity_check`, which only the service role may call, because Python holds no service-role
  key. Next then calls `POST /v1/identity/events/redact` with the same signed body. Any failure
  returns an error so that Stripe retries, and every step is safe to repeat.
- **Test and live stay apart.** Each row records its mode, and a badge shows only when that mode
  matches the running service, so a test check can never appear as real. The mode travels with the
  badge, which lets the screen say that it is a test.
- **Removal.** A person can remove their check at any time, so the badge goes at once. A pending
  session is redacted at Stripe, which also cancels it. The exception is a check that has been
  submitted, which the API refuses to remove until the result is in.
- **Under 18.** When a check in the running mode showed that somebody is under 18, trading is refused
  with `age_restricted`, exactly as for a birth date under 18. Safety actions stay open, and so does
  another check. Only a later pass lifts the refusal. Removal, a new attempt and a failure for another
  reason do not. A signed under 18 result is kept even when that check has been removed or replaced,
  because a person can call the database functions directly. The service looks this up for every trade, because a cache on another instance could
  not know about it.

| Contract | Behaviour |
|---|---|
| table `identity_checks` | one row per user: `user_id`, `provider`, `provider_reference`, `mode` (`test`, `live`), `status` (`pending`, `verified`, `failed`), `failure_reason`, `consent_version`, `consented_at`, `decided_at`; the owner may read it and nobody may write it directly |
| `begin_identity_check(p_reference, p_mode, p_consent_version)` | the signed-in user; replaces a pending or failed row, or a verified row of the other mode; refuses with `conflict` when already verified in this mode |
| `record_identity_check(p_user_id, p_reference, p_mode, p_status, p_failure_reason)` | service role only; changes the check only on an exact match, so it ignores a missing user, an unknown reference and a repeat; an under 18 result is kept without a match unless a check in that mode has passed |
| table `under_18_findings` | one row per user and mode when a document showed somebody to be under 18; the owner may read it, and only a later pass in the same mode clears it |
| `remove_identity_check()` | the signed-in user; deletes their row, or does nothing without one; refuses with `conflict` while an under 18 finding stands in the row's mode |
| `get_public_seller` | gains `id_check_mode` and `id_checked_on`, null unless verified |
| `GET /v1/identity/check` | `{available, status: "none" \| "pending" \| "verified" \| "failed", failure_reason, checked_on, mode}` |
| `POST /v1/identity/checks` | body `{consent_version}`; returns `{url}`; needs the 18 or over confirmation; at most 3 a day |
| `DELETE /v1/identity/check` | 204; at most 10 an hour; erases a pending session at Stripe before the row goes; `conflict` while a submitted check is processed |
| people in listing and thread responses | gain `id_checked_on: date \| null` and `id_check_mode: "test" \| "live" \| null` |

`failure_reason` is one of `declined`, `document_expired`, `document_unreadable`,
`document_unsupported`, `selfie_mismatch`, `under_18`, `other`.

## Design

- The Garderobe handoff (Karla, cream, oxblood, hairlines) is used for everything signed in.
- The print-cover style is used for marketing and sign-in only.
- The `pw-*` style is removed page by page.

## Map

MapLibre GL is loaded only on the nearby page, with OpenFreeMap tiles, which need no account.
It plots suburb centroids and counts. The list beside it is the full accessible equivalent.

## Testing

- SQL rules run against a local Supabase with two or more users.
- Python domain and service classes have unit tests using in-memory repositories.
- `backend/tests/integration` runs the API against a local Supabase with real accounts. The
  default `pytest` run leaves it out.
- TypeScript tests stay hermetic.

## Hosting

Melarn chose Vercel Services on 23 December 2026. The website and the Python API deploy together,
and the API has no public route. Services is in beta, so the Dockerfile stays as the fallback.
`backend/README.md` describes the setup.

## Left to decide before release

Nothing is left from this list. The full set of South Australian suburbs is now in the repository,
and `backend/src/garderobe/data/README.md` records its source.
