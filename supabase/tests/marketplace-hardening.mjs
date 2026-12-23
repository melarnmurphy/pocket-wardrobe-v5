// Tests for 20261223090000_marketplace_hardening.sql,
// 20261223091000_garment_stats_and_duplicates.sql and
// 20261223093000_listing_report_decisions.sql.
//
// They use the real API, storage and realtime services of a LOCAL Supabase
// stack, signed in as four separate users. The file name has no ".test." in it
// so that Vitest skips it, because `npm test` stays hermetic.
//
//   supabase start
//   eval "$(supabase status -o env)"
//   API_URL="$API_URL" ANON_KEY="$ANON_KEY" SERVICE_ROLE_KEY="$SERVICE_ROLE_KEY" \
//     node --test --test-force-exit supabase/tests/marketplace-hardening.mjs
//
// Every run creates its own users, so no reset is needed between runs.

import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, describe, test } from "node:test";
import { createClient } from "@supabase/supabase-js";

const { API_URL, ANON_KEY, SERVICE_ROLE_KEY } = process.env;
if (!API_URL || !ANON_KEY || !SERVICE_ROLE_KEY) {
  throw new Error("Set API_URL, ANON_KEY and SERVICE_ROLE_KEY from `supabase status -o env`.");
}
if (!["127.0.0.1", "localhost"].includes(new URL(API_URL).hostname)) {
  throw new Error("These tests create users and rows, so they run against a local stack only.");
}

const options = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(API_URL, SERVICE_ROLE_KEY, options);
const anon = createClient(API_URL, ANON_KEY, options);
const SUBURB = { suburb: "norwood", lat: -34.9203, lng: 138.6295 };
const RUN = randomUUID().slice(0, 8);
const inOneHour = () => new Date(Date.now() + 3_600_000).toISOString();

let seller, buyer, rival, stranger;

async function makeUser(name) {
  const email = `${name}-${randomUUID()}@example.test`;
  const password = randomUUID();
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  assert.ifError(error);
  const client = createClient(API_URL, ANON_KEY, options);
  const signedIn = await client.auth.signInWithPassword({ email, password });
  assert.ifError(signedIn.error);
  assert.ifError(
    (await client.from("profiles").insert({ user_id: data.user.id, local_name: name, suburb: "norwood" })).error
  );
  return { id: data.user.id, client, name };
}

async function ok(query) {
  const { data, error } = await query;
  assert.equal(error, null, error?.message);
  return data;
}

async function refuses(query, message) {
  const { error } = await query;
  assert.ok(error, `expected "${message}" but the call succeeded`);
  assert.equal(error.message, message);
}

async function denied(query) {
  const { error } = await query;
  assert.equal(error?.code, "42501", `expected a privilege or policy error, got ${JSON.stringify(error)}`);
}

const rpc = (user, name, args) => user.client.rpc(name, args);

async function makeGarment(owner = seller, extra = {}) {
  const row = { user_id: owner.id, title: "Wool coat", category: "outerwear", ...extra };
  return (await ok(owner.client.from("garments").insert(row).select("id").single())).id;
}

function listingRow(owner, pieceId, extra = {}) {
  return {
    piece_id: pieceId,
    seller_id: owner.id,
    status: "live",
    ask_cents: 5000,
    category: "outerwear",
    ...SUBURB,
    ...extra
  };
}

async function makeListing(owner = seller, extra = {}) {
  const pieceId = await makeGarment(owner);
  const id = (await ok(owner.client.from("local_listings").insert(listingRow(owner, pieceId, extra)).select("id").single())).id;
  return { id, pieceId };
}

const listingState = (id) => ok(admin.from("local_listings").select("*").eq("id", id).single());
const threadState = async (id) => (await ok(admin.from("threads").select("state").eq("id", id).single())).state;
const handoverState = (id) => ok(admin.from("handovers").select("*").eq("id", id).single());
const offerStatus = async (id) =>
  (await ok(admin.from("messages").select("offer_status").eq("id", id).single())).offer_status;

const startThread = (user, listingId) =>
  ok(rpc(user, "start_thread", { p_listing_id: listingId, p_message: "Is this still available?" }));
const offer = (user, threadId, cents) =>
  ok(rpc(user, "make_offer", { p_thread_id: threadId, p_offer_cents: cents, p_body: null }));
const respondOffer = (user, id, response) => rpc(user, "respond_to_offer", { p_message_id: id, p_response: response });
const proposeArgs = (threadId, at = inOneHour()) => ({
  p_thread_id: threadId,
  p_place_name: "Norwood library",
  p_place_suburb: "norwood",
  p_place_note: null,
  p_at: at
});
const propose = (user, threadId) => ok(rpc(user, "propose_handover", proposeArgs(threadId)));
const respondHandover = (user, id, response) =>
  rpc(user, "respond_to_handover", { p_handover_id: id, p_response: response });
const confirm = (user, id, cents = null, method = null) =>
  rpc(user, "confirm_handover", { p_handover_id: id, p_payment_method: method, p_paid_cents: cents });

const nearby = (user, args = {}) =>
  ok(rpc(user, "nearby_listings", { viewer_lat: SUBURB.lat, viewer_lng: SUBURB.lng, ...args }));

async function agreedHandover(extra) {
  const listing = await makeListing(seller, extra);
  const thread = await startThread(buyer, listing.id);
  const handover = await propose(buyer, thread);
  await ok(respondHandover(seller, handover, "agree"));
  return { listing, thread, handover };
}

before(async () => {
  [seller, buyer, rival, stranger] = await Promise.all(["seller", "buyer", "rival", "stranger"].map(makeUser));
});

after(async () => {
  // An open socket would keep the process alive after a failure.
  await Promise.all([seller, buyer, rival, stranger].map((user) => user?.client.realtime.disconnect()));
});

// Uses only tables that existed before the migration, so the same test shows
// the hole without it and the fix with it.
describe("the original attack", () => {
  test("a stranger cannot mark another person's listing as sold", async () => {
    const { id, pieceId } = await makeListing();
    const attacker = stranger.client;
    const threadId = randomUUID();
    const handoverId = randomUUID();

    await attacker.from("threads").insert({ id: threadId, listing_id: id, buyer_id: stranger.id, seller_id: stranger.id });
    await attacker.from("handovers").insert({
      id: handoverId, thread_id: threadId, place_name: "x", place_suburb: "x", at: inOneHour(), proposed_by: stranger.id
    });
    await attacker.from("handovers").update({ seller_confirmed: true, buyer_confirmed: true, state: "agreed" }).eq("id", handoverId);
    await attacker.rpc("complete_handover", { p_handover_id: handoverId });

    assert.equal((await listingState(id)).status, "live");
    const garment = await ok(admin.from("garments").select("archived_at").eq("id", pieceId).single());
    assert.equal(garment.archived_at, null);
  });

  test("a real buyer cannot confirm for the seller", async () => {
    const { listing, handover } = await agreedHandover();
    await denied(buyer.client.from("handovers").update({ seller_confirmed: true }).eq("id", handover));
    assert.equal(await ok(confirm(buyer, handover)), "agreed");
    assert.equal(await ok(confirm(buyer, handover)), "agreed");
    assert.equal((await listingState(listing.id)).status, "handover arranged");
  });

  test("complete_handover is gone for users and anonymous callers", async () => {
    for (const client of [stranger.client, anon]) {
      const { error } = await client.rpc("complete_handover", { p_handover_id: randomUUID() });
      assert.equal(error?.code, "PGRST202");
    }
  });
});

describe("privileges", () => {
  test("threads, messages, handovers and blocks refuse direct writes", async () => {
    const { listing, thread, handover } = await agreedHandover();
    const c = buyer.client;
    await denied(c.from("threads").insert({ listing_id: listing.id, buyer_id: buyer.id, seller_id: seller.id }));
    await denied(c.from("threads").update({ state: "completed" }).eq("id", thread));
    await denied(c.from("messages").insert({ thread_id: thread, sender_id: buyer.id, kind: "system", body: "x" }));
    await denied(c.from("messages").update({ offer_status: "accepted" }).eq("thread_id", thread));
    await denied(c.from("handovers").insert({
      thread_id: thread, place_name: "x", place_suburb: "x", at: inOneHour(), proposed_by: buyer.id
    }));
    await denied(c.from("handovers").delete().eq("id", handover));
    await denied(c.from("user_blocks").insert({ blocker_id: buyer.id, blocked_id: seller.id }));
  });

  test("anonymous callers cannot run any function or read listings", async () => {
    const id = randomUUID();
    const calls = {
      start_thread: { p_listing_id: id, p_message: "x" },
      send_thread_message: { p_thread_id: id, p_body: "x" },
      make_offer: { p_thread_id: id, p_offer_cents: 1, p_body: "x" },
      respond_to_offer: { p_message_id: id, p_response: "accept" },
      withdraw_offer: { p_message_id: id },
      propose_handover: proposeArgs(id),
      reschedule_handover: {
        p_handover_id: id, p_place_name: "x", p_place_suburb: "x", p_place_note: null, p_at: inOneHour()
      },
      respond_to_handover: { p_handover_id: id, p_response: "agree" },
      cancel_handover: { p_handover_id: id },
      report_no_show: { p_handover_id: id },
      confirm_handover: { p_handover_id: id, p_payment_method: null, p_paid_cents: null },
      withdraw_local_listing: { p_listing_id: id },
      release_reservation: { p_thread_id: id },
      get_listing_private_details: { p_listing_ids: [id] },
      mark_thread_read: { p_thread_id: id },
      block_user: { p_user_id: id },
      unblock_user: { p_user_id: id },
      list_my_listings: {},
      list_my_threads: {},
      get_public_seller: { p_user_id: id },
      price_comparables: { p_category: "x", p_subcategory: null, p_brand: null },
      nearby_listings: { viewer_lat: 0, viewer_lng: 0 },
      increment_local_listing_views: { listing_id: id }
    };
    for (const [name, args] of Object.entries(calls)) {
      const { error } = await anon.rpc(name, args);
      assert.equal(error?.code, "42501", `${name}: ${JSON.stringify(error)}`);
    }
    await denied(anon.from("local_listings").select("id"));
  });

  test("private helpers are out of reach", async () => {
    const { error } = await buyer.client.schema("private").rpc("viewer_is_blocked", { p_other: seller.id });
    assert.equal(error?.code, "PGRST106");
    assert.equal((await buyer.client.rpc("viewer_is_blocked", { p_other: seller.id })).error?.code, "PGRST202");
  });

  test("coordinates cannot be read, filtered or sorted on, even by the seller", async () => {
    const { id } = await makeListing();
    for (const user of [seller, buyer]) {
      const table = () => user.client.from("local_listings");
      await denied(table().select("lat").eq("id", id));
      await denied(table().select("lng").eq("id", id));
      await denied(table().select("*").eq("id", id));
      await denied(table().select("id").gt("lat", -90));
      await denied(table().select("id").order("lng"));
      assert.equal((await ok(table().select("id,suburb,title,condition").eq("id", id))).length, 1);
    }
  });

  test("prices and a hidden wear count reach only the people entitled to them", async () => {
    const { id } = await makeListing(seller, { show_wear_count: false, wear_count_at_listing: 7 });
    const open = await makeListing(seller, { show_wear_count: true, wear_count_at_listing: 3 });
    for (const user of [seller, buyer]) {
      for (const column of ["agreed_price_cents", "sold_for_cents", "wear_count_at_listing"]) {
        await denied(user.client.from("local_listings").select(column).eq("id", id));
        await denied(user.client.from("local_listings").select("id").gt(column, 0));
      }
    }
    const read = async (user, listingId = id) => {
      const [row] = await ok(rpc(user, "get_listing_private_details", { p_listing_ids: [listingId] }));
      return row && [row.agreed_price_cents, row.sold_for_cents, row.wear_count_at_listing];
    };
    assert.deepEqual([await read(seller), await read(buyer), await read(stranger)], [[null, null, 7], [null, null, null], [null, null, null]]);
    assert.deepEqual(await read(stranger, open.id), [null, null, 3]);

    const thread = await startThread(buyer, id);
    await startThread(rival, id);
    await ok(respondOffer(seller, await offer(buyer, thread, 4000), "accept"));
    assert.deepEqual([await read(seller), await read(buyer), await read(rival)], [[4000, null, 7], [4000, null, null], [null, null, null]]);
    assert.equal(await read(stranger), undefined);

    const handover = await propose(buyer, thread);
    await ok(respondHandover(seller, handover, "agree"));
    await ok(confirm(seller, handover, 3900));
    await ok(confirm(buyer, handover));
    assert.deepEqual([await read(seller), await read(buyer), await read(rival)], [[4000, 3900, 7], [4000, 3900, null], [null, null, null]]);
  });

  test("a live listing no longer exposes the seller's profile row", async () => {
    await makeListing();
    assert.deepEqual(await ok(buyer.client.from("profiles").select("user_id").eq("user_id", seller.id)), []);
    assert.equal((await ok(seller.client.from("profiles").select("user_id").eq("user_id", seller.id))).length, 1);
  });
});

describe("listings", () => {
  test("the seller must own the garment", async () => {
    const pieceId = await makeGarment(seller);
    await refuses(stranger.client.from("local_listings").insert(listingRow(stranger, pieceId)), "forbidden");
    await denied(stranger.client.from("local_listings").insert(listingRow(seller, pieceId)));
  });

  test("a garment has one active listing, and can be listed again after a withdrawal", async () => {
    const { id, pieceId } = await makeListing();
    await refuses(seller.client.from("local_listings").insert(listingRow(seller, pieceId)), "conflict");
    await ok(rpc(seller, "withdraw_local_listing", { p_listing_id: id }));
    await ok(seller.client.from("local_listings").insert(listingRow(seller, pieceId)));
  });

  test("two listings for one garment at the same moment leave one", async () => {
    const pieceId = await makeGarment();
    const results = await Promise.all(
      Array.from({ length: 6 }, () => seller.client.from("local_listings").insert(listingRow(seller, pieceId)))
    );
    assert.equal(results.filter((result) => !result.error).length, 1);
  });

  test("photos must sit in the seller's folder", async () => {
    const pieceId = await makeGarment();
    const bad = [`${buyer.id}/a.jpg`, "https://example.test/a.jpg", `${seller.id}/../${buyer.id}/a.jpg`, `${seller.id}`, `${seller.id}/`];
    for (const path of bad) {
      await refuses(
        seller.client.from("local_listings").insert(listingRow(seller, pieceId, { photo_uris: [path] })),
        "invalid"
      );
    }
    const { id } = await makeListing(seller, { photo_uris: [`${seller.id}/a.jpg`] });
    await refuses(seller.client.from("local_listings").update({ photo_uris: [bad[0]] }).eq("id", id), "invalid");
  });

  test("a seller edits the price but not the sale fields", async () => {
    const { id } = await makeListing();
    await ok(seller.client.from("local_listings").update({ ask_cents: 4500, condition: "good" }).eq("id", id));
    assert.equal((await listingState(id)).ask_cents, 4500);
    for (const change of [{ status: "sold" }, { sold_for_cents: 1 }, { lat: 0 }, { seller_id: buyer.id }, { agreed_price_cents: 1 }]) {
      await denied(seller.client.from("local_listings").update(change).eq("id", id));
    }
    const { error } = await seller.client.from("local_listings").update({ condition: "ancient" }).eq("id", id);
    assert.equal(error?.code, "23514");
    await denied(seller.client.from("local_listings").insert(listingRow(seller, await makeGarment(), { status: "reserved" })));
  });

  test("only a draft can be deleted, and a reserved listing cannot be edited", async () => {
    const { listing } = await agreedHandover();
    await ok(seller.client.from("local_listings").delete().eq("id", listing.id));
    await ok(seller.client.from("local_listings").update({ ask_cents: 1 }).eq("id", listing.id));
    assert.equal((await listingState(listing.id)).ask_cents, 5000);
    const draft = await makeListing(seller, { status: "draft" });
    await ok(seller.client.from("local_listings").delete().eq("id", draft.id));
    assert.deepEqual(await ok(admin.from("local_listings").select("id").eq("id", draft.id)), []);
  });

  test("withdrawing closes threads, offers and handovers, and is refused to others", async () => {
    const { listing, thread, handover } = await agreedHandover();
    const other = await makeListing();
    await ok(seller.client.from("garments").update({ availability: "listed for sale" }).eq("id", listing.pieceId));
    await refuses(rpc(stranger, "withdraw_local_listing", { p_listing_id: other.id }), "forbidden");
    await refuses(rpc(stranger, "withdraw_local_listing", { p_listing_id: listing.id }), "not_found");
    await refuses(rpc(seller, "withdraw_local_listing", { p_listing_id: randomUUID() }), "not_found");

    await ok(rpc(seller, "withdraw_local_listing", { p_listing_id: listing.id }));
    await ok(rpc(seller, "withdraw_local_listing", { p_listing_id: listing.id }));
    const row = await listingState(listing.id);
    assert.deepEqual([row.status, row.reserved_for_thread_id], ["withdrawn", null]);
    assert.equal(await threadState(thread), "declined");
    assert.equal((await handoverState(handover)).state, "cancelled");
    const garment = await ok(admin.from("garments").select("availability").eq("id", listing.pieceId).single());
    assert.equal(garment.availability, "wearable");
    await refuses(rpc(buyer, "send_thread_message", { p_thread_id: thread, p_body: "hi" }), "conflict");
  });

  test("deleting a garment keeps a completed sale and withdraws an active listing", async () => {
    const shop = await makeUser("shop");
    const sell = async () => {
      const listing = await makeListing(shop);
      const thread = await startThread(buyer, listing.id);
      const handover = await propose(buyer, thread);
      await ok(respondHandover(shop, handover, "agree"));
      return { ...listing, thread, handover };
    };
    const sold = await sell();
    await ok(confirm(shop, sold.handover, 4200));
    await ok(confirm(buyer, sold.handover));
    const active = await sell();
    const draft = await makeListing(shop, { status: "draft" });
    await ok(shop.client.from("garments").delete().in("id", [sold.pieceId, active.pieceId, draft.pieceId]));

    assert.deepEqual(await ok(admin.from("garments").select("id").eq("user_id", shop.id)), []);
    const [kept] = await ok(buyer.client.from("local_listings").select("status,piece_id").eq("id", sold.id));
    assert.deepEqual(kept, { status: "sold", piece_id: null });
    const [price] = await ok(rpc(buyer, "get_listing_private_details", { p_listing_ids: [sold.id] }));
    assert.equal(price.sold_for_cents, 4200);
    assert.equal((await ok(buyer.client.from("handovers").select("state").eq("id", sold.handover).single())).state, "completed");

    assert.deepEqual([(await listingState(active.id)).status, await threadState(active.thread)], ["withdrawn", "declined"]);
    assert.equal((await handoverState(active.handover)).state, "cancelled");
    assert.deepEqual(await ok(admin.from("local_listings").select("id").eq("id", draft.id)), []);
  });

  test("an account with an active listing and a thread can still be deleted", async () => {
    const shop = await makeUser("shop");
    const { id } = await makeListing(shop);
    await startThread(buyer, id);
    assert.ifError((await admin.auth.admin.deleteUser(shop.id)).error);
    assert.deepEqual(await ok(admin.from("local_listings").select("id").eq("id", id)), []);
  });

  test("nearby listings return the new columns, and never coordinates or a hidden wear count", async () => {
    const { id } = await makeListing(seller, {
      title: `Coat ${RUN}`, brand: "Acne", condition: "good", show_wear_count: false, wear_count_at_listing: 9
    });
    const { listings } = await nearby(buyer, { radius_km: 5, sort_key: "newest" });
    const row = listings.find((candidate) => candidate.id === id);
    assert.deepEqual(
      [row.title, row.brand, row.condition, row.distance_km, row.wear_count_at_listing],
      [`Coat ${RUN}`, "Acne", "good", 0, null]
    );
    assert.deepEqual(Object.keys(row).filter((key) => /lat|lng/.test(key)), []);
    const far = await nearby(buyer, { viewer_lat: -33.87, viewer_lng: 151.2, radius_km: 30 });
    assert.deepEqual(far, { total: 0, suburbs: [], listings: [] });
  });

  test("nearby pages follow every filter, and the suburb counts ignore the suburb and the page", async () => {
    const size = `XL ${randomUUID()}`;
    const listed_at = "2026-01-01T00:00:00Z";
    const place = { size, listed_at };
    const ids = [];
    for (let index = 0; index < 5; index += 1) ids.push((await makeListing(seller, place)).id);
    const unley = await makeListing(seller, { ...place, suburb: "Unley SA", lat: -34.9497, lng: 138.6062 });
    await makeListing(seller, { ...place, category: "shoes" });
    await makeListing(seller, { ...place, ask_cents: 90000 });
    const filters = { size_filter: ` ${size.toUpperCase()} `, category_filter: "Outerwear", max_price_cents: 5000 };
    const suburbs = [{ suburb: "norwood", count: 5 }, { suburb: "unley", count: 1 }];

    for (const sort_key of ["closest", "newest", "price"]) {
      const seen = [];
      for (let page_offset = 0; page_offset < 8; page_offset += 2) {
        const page = await nearby(buyer, { ...filters, sort_key, page_limit: 2, page_offset });
        assert.deepEqual([page.total, page.suburbs], [6, suburbs]);
        seen.push(...page.listings.map((row) => row.id));
      }
      assert.equal(seen.length, 6);
      assert.deepEqual(new Set(seen), new Set([...ids, unley.id]));
    }

    const chosen = await nearby(buyer, { ...filters, suburb_filter: "Unley" });
    assert.deepEqual([chosen.total, chosen.suburbs, chosen.listings.map((row) => row.id)], [1, suburbs, [unley.id]]);
    // 3.9 km apart, so the smaller circle drops Unley from the counts too.
    const small = await nearby(buyer, { ...filters, radius_km: 3 });
    assert.deepEqual([small.total, small.suburbs], [5, [suburbs[0]]]);
  });

  test("the bounding box never cuts off a listing inside the circle", async () => {
    const size = `XL ${randomUUID()}`;
    const kilometre = 1 / 111.19492664;
    for (const [lat, lng] of [[29.95, 0], [-29.95, 0], [0, 29.95], [0, -29.95]]) {
      await makeListing(seller, {
        size,
        lat: SUBURB.lat + lat * kilometre,
        lng: SUBURB.lng + (lng * kilometre) / Math.cos((SUBURB.lat * Math.PI) / 180)
      });
    }
    assert.equal((await nearby(buyer, { size_filter: size, radius_km: 30 })).total, 4);
    assert.equal((await nearby(buyer, { size_filter: size, radius_km: 29.9 })).total, 0);
  });

  test("a page is never larger than 200, and odd values fall back safely", async () => {
    const size = `XL ${randomUUID()}`;
    const pieces = Array.from({ length: 201 }, () => randomUUID());
    await ok(admin.from("garments").insert(pieces.map((id) => ({ id, user_id: seller.id, category: "outerwear" }))));
    await ok(admin.from("local_listings").insert(pieces.map((id) => listingRow(seller, id, { size }))));
    const cases = [[{ page_limit: 0 }, 1], [{ page_limit: null }, 48], [{ page_limit: 5000 }, 200], [{ page_offset: -5 }, 48], [{ page_offset: null }, 48]];
    for (const [page, expected] of cases) {
      const { listings, total } = await nearby(buyer, { size_filter: size, ...page });
      assert.deepEqual([listings.length, total], [expected, 201]);
    }
    const past = await nearby(buyer, { size_filter: size, page_offset: 300 });
    assert.deepEqual([past.total, past.listings.length], [201, 0]);
  });
});

describe("threads and messages", () => {
  test("start_thread uses the real seller and reuses a thread", async () => {
    const { id } = await makeListing();
    const thread = await startThread(buyer, id);
    assert.equal(await startThread(buyer, id), thread);
    const row = await ok(admin.from("threads").select("buyer_id,seller_id").eq("id", thread).single());
    assert.deepEqual(row, { buyer_id: buyer.id, seller_id: seller.id });
    const count = await ok(admin.from("messages").select("id").eq("thread_id", thread));
    assert.equal(count.length, 2);
  });

  test("start_thread refusals", async () => {
    const { id } = await makeListing();
    const draft = await makeListing(seller, { status: "draft" });
    const start = (user, listingId, message = "hi") => rpc(user, "start_thread", { p_listing_id: listingId, p_message: message });
    await refuses(start(seller, id), "forbidden");
    await refuses(start(buyer, id, "  \n "), "invalid");
    await refuses(start(buyer, id, "x".repeat(2001)), "invalid");
    await refuses(start(buyer, randomUUID()), "not_found");
    await refuses(start(buyer, draft.id), "not_found");
    await ok(rpc(seller, "withdraw_local_listing", { p_listing_id: id }));
    await refuses(start(buyer, id), "conflict");
  });

  test("only the two people can read or write", async () => {
    const { id } = await makeListing();
    const thread = await startThread(buyer, id);
    await ok(rpc(seller, "send_thread_message", { p_thread_id: thread, p_body: " Yes, it is. " }));
    await refuses(rpc(stranger, "send_thread_message", { p_thread_id: thread, p_body: "hi" }), "not_found");
    await refuses(rpc(buyer, "send_thread_message", { p_thread_id: thread, p_body: " " }), "invalid");
    assert.deepEqual(await ok(stranger.client.from("messages").select("id").eq("thread_id", thread)), []);
    const mine = await ok(buyer.client.from("messages").select("body,offer_status").eq("thread_id", thread).order("sent_at"));
    assert.deepEqual(mine[1], { body: "Yes, it is.", offer_status: null });
  });

  test("unread counts, mark_thread_read, list_my_threads and notifications", async () => {
    const { id } = await makeListing(seller, { title: "Linen shirt", photo_uris: [`${seller.id}/s.jpg`] });
    const thread = await startThread(buyer, id);
    const find = async (user) => (await ok(rpc(user, "list_my_threads"))).find((row) => row.id === thread);

    const forSeller = await find(seller);
    assert.deepEqual(
      [forSeller.listing_title, forSeller.listing_photo, forSeller.listing_status, forSeller.ask_cents, forSeller.state,
        forSeller.counterpart_id, forSeller.counterpart_name, forSeller.my_role, forSeller.last_message_body, forSeller.unread_count],
      ["Linen shirt", `${seller.id}/s.jpg`, "live", 5000, "open", buyer.id, "buyer", "seller", "Is this still available?", 1]
    );
    assert.deepEqual([(await find(buyer)).my_role, (await find(buyer)).unread_count], ["buyer", 0]);
    assert.equal(await find(stranger), undefined);

    await refuses(rpc(stranger, "mark_thread_read", { p_thread_id: thread }), "not_found");
    assert.equal(await ok(rpc(seller, "mark_thread_read", { p_thread_id: thread })), 1);
    assert.equal(await ok(rpc(seller, "mark_thread_read", { p_thread_id: thread })), 0);
    assert.equal((await find(seller)).unread_count, 0);

    const notes = await ok(seller.client.from("app_notifications").select("kind").eq("subject_id", thread));
    assert.deepEqual(notes, [{ kind: "message" }]);
  });

  test("realtime delivers a new message to a participant and not to a stranger", { timeout: 90_000 }, async () => {
    const { id } = await makeListing();
    const thread = await startThread(buyer, id);
    const received = { buyer: [], stranger: [] };
    const listen = (user, bucket) =>
      new Promise((resolve, reject) => {
        user.client
          .channel(`thread:${thread}`)
          .on("postgres_changes",
            { event: "INSERT", schema: "public", table: "messages", filter: `thread_id=eq.${thread}` },
            (payload) => bucket.push(payload.new.body))
          .on("system", {}, (message) => {
            if (message.extension === "postgres_changes") message.status === "ok" ? resolve() : reject(new Error(message.message));
          })
          .subscribe();
      });
    await Promise.all([listen(buyer, received.buyer), listen(stranger, received.stranger)]);

    // Realtime can take about 20 seconds to deliver its first change after a
    // database reset, so the message is sent again until one arrives.
    for (let i = 0; i < 45 && !received.buyer.includes("live update"); i += 1) {
      await ok(rpc(seller, "send_thread_message", { p_thread_id: thread, p_body: "live update" }));
      await new Promise((r) => setTimeout(r, 1000));
    }
    assert.ok(received.buyer.includes("live update"));
    assert.deepEqual(received.stranger, []);
  });
});

describe("offers", () => {
  test("a new offer withdraws the sender's earlier one, and accepting reserves the listing", async () => {
    const { id } = await makeListing();
    const thread = await startThread(buyer, id);
    const first = await offer(buyer, thread, 3000);
    const second = await offer(buyer, thread, 4000);
    const counter = await offer(seller, thread, 4500);
    assert.deepEqual([await offerStatus(first), await offerStatus(second)], ["withdrawn", "pending"]);

    await refuses(respondOffer(seller, first, "accept"), "conflict");
    await refuses(respondOffer(buyer, second, "accept"), "forbidden");
    await refuses(respondOffer(stranger, second, "accept"), "not_found");
    await refuses(respondOffer(seller, second, "maybe"), "invalid");
    await ok(respondOffer(seller, second, "accept"));

    const row = await listingState(id);
    assert.deepEqual([row.status, row.reserved_for_thread_id, row.agreed_price_cents], ["reserved", thread, 4000]);
    assert.deepEqual([await offerStatus(second), await offerStatus(counter)], ["accepted", "withdrawn"]);
    await refuses(respondOffer(seller, second, "decline"), "conflict");
  });

  test("declining and withdrawing", async () => {
    const { id } = await makeListing();
    const thread = await startThread(buyer, id);
    const declined = await offer(buyer, thread, 3000);
    await ok(respondOffer(seller, declined, "decline"));
    await refuses(rpc(buyer, "withdraw_offer", { p_message_id: declined }), "conflict");

    const withdrawn = await offer(buyer, thread, 3500);
    await refuses(rpc(seller, "withdraw_offer", { p_message_id: withdrawn }), "forbidden");
    await refuses(rpc(stranger, "withdraw_offer", { p_message_id: withdrawn }), "not_found");
    await ok(rpc(buyer, "withdraw_offer", { p_message_id: withdrawn }));
    assert.deepEqual([await offerStatus(declined), await offerStatus(withdrawn)], ["declined", "withdrawn"]);
    assert.equal((await listingState(id)).status, "live");
  });

  test("make_offer refusals", async () => {
    const { id } = await makeListing();
    const thread = await startThread(buyer, id);
    const make = (user, cents) => rpc(user, "make_offer", { p_thread_id: thread, p_offer_cents: cents, p_body: null });
    await refuses(make(stranger, 100), "not_found");
    await refuses(make(buyer, -1), "invalid");
    await refuses(make(buyer, null), "invalid");
    const winner = await offer(rival, await startThread(rival, id), 5000);
    await ok(respondOffer(seller, winner, "accept"));
    await refuses(make(buyer, 9000), "conflict");
  });
});

describe("handovers", () => {
  test("propose refusals and one active handover per thread", async () => {
    const { id } = await makeListing();
    const thread = await startThread(buyer, id);
    const call = (user, args) => rpc(user, "propose_handover", args);
    await refuses(call(stranger, proposeArgs(thread)), "not_found");
    await refuses(call(buyer, proposeArgs(thread, new Date(Date.now() - 1000).toISOString())), "invalid");
    await refuses(call(buyer, { ...proposeArgs(thread), p_place_name: " " }), "invalid");
    await propose(buyer, thread);
    await refuses(call(seller, proposeArgs(thread)), "conflict");
  });

  test("the proposer cannot answer, and a decline allows another proposal", async () => {
    const { id } = await makeListing();
    const thread = await startThread(buyer, id);
    const first = await propose(buyer, thread);
    await refuses(respondHandover(buyer, first, "agree"), "forbidden");
    await refuses(respondHandover(stranger, first, "agree"), "not_found");
    await refuses(respondHandover(seller, first, "later"), "invalid");
    await ok(respondHandover(seller, first, "decline"));
    await refuses(respondHandover(seller, first, "agree"), "conflict");
    assert.equal((await listingState(id)).status, "live");

    const second = await propose(seller, thread);
    await ok(respondHandover(buyer, second, "agree"));
    const row = await listingState(id);
    assert.deepEqual([row.status, row.reserved_for_thread_id], ["handover arranged", thread]);
    assert.equal(await threadState(thread), "handover arranged");
  });

  test("a time that has passed cannot be agreed to", async () => {
    const { id } = await makeListing();
    const handover = await propose(buyer, await startThread(buyer, id));
    await ok(admin.from("handovers").update({ at: new Date(Date.now() - 1000).toISOString() }).eq("id", handover));
    await refuses(respondHandover(seller, handover, "agree"), "conflict");
  });

  test("cancelling without an accepted offer puts the listing back on sale", async () => {
    const { listing, thread, handover } = await agreedHandover();
    await refuses(rpc(stranger, "cancel_handover", { p_handover_id: handover }), "not_found");
    await ok(rpc(seller, "cancel_handover", { p_handover_id: handover }));
    const row = await listingState(listing.id);
    assert.deepEqual([row.status, row.reserved_for_thread_id, await threadState(thread)], ["live", null, "open"]);
    await refuses(rpc(seller, "cancel_handover", { p_handover_id: handover }), "conflict");
    await refuses(confirm(buyer, handover), "conflict");
  });

  test("cancelling after an accepted offer keeps the reservation, and a new time still sells at that price", async () => {
    const { id, thread, accepted } = await reservedByOffer();
    const first = await propose(buyer, thread);
    await ok(respondHandover(seller, first, "agree"));
    await ok(rpc(buyer, "cancel_handover", { p_handover_id: first }));
    const row = await listingState(id);
    assert.deepEqual([row.status, row.reserved_for_thread_id, row.agreed_price_cents], ["reserved", thread, 4000]);
    assert.deepEqual([await offerStatus(accepted), await threadState(thread)], ["accepted", "open"]);

    const second = await propose(seller, thread);
    await ok(respondHandover(buyer, second, "agree"));
    await ok(confirm(seller, second));
    await ok(confirm(buyer, second));
    assert.equal((await listingState(id)).sold_for_cents, 4000);
  });

  async function reservedByOffer() {
    const { id, pieceId } = await makeListing();
    const thread = await startThread(buyer, id);
    const accepted = await offer(buyer, thread, 4000);
    await ok(respondOffer(seller, accepted, "accept"));
    return { id, pieceId, thread, accepted };
  }
  const release = (user, thread) => rpc(user, "release_reservation", { p_thread_id: thread });

  for (const who of ["buyer", "seller"]) {
    test(`release_reservation by the ${who} puts the listing back on sale`, async () => {
      const [caller, other] = who === "buyer" ? [buyer, seller] : [seller, buyer];
      const { id, thread, accepted } = await reservedByOffer();
      const proposal = await propose(seller, thread);
      await ok(release(caller, thread));
      const row = await listingState(id);
      assert.deepEqual([row.status, row.reserved_for_thread_id, row.agreed_price_cents], ["live", null, null]);
      assert.deepEqual([await offerStatus(accepted), (await handoverState(proposal)).state], ["withdrawn", "cancelled"]);
      const last = await ok(other.client.from("messages").select("kind,sender_id,body").eq("thread_id", thread)
        .order("sent_at", { ascending: false }).limit(1).single());
      assert.deepEqual(last, { kind: "system", sender_id: caller.id, body: "reservation released" });
      const notes = await ok(other.client.from("app_notifications").select("body").eq("subject_id", thread));
      assert.ok(notes.some((note) => note.body === "reservation released"));
      await refuses(release(caller, thread), "conflict");
      await ok(respondOffer(seller, await offer(rival, await startThread(rival, id), 4500), "accept"));
    });
  }

  test("release_reservation refusals", async () => {
    const { id, thread } = await reservedByOffer();
    await refuses(release(stranger, thread), "not_found");

    const agreed = await agreedHandover();
    await refuses(release(seller, agreed.thread), "conflict");
    await ok(confirm(seller, agreed.handover));
    await ok(confirm(buyer, agreed.handover));
    await refuses(release(seller, agreed.thread), "conflict");

    // A rival whose own thread does not hold the listing cannot release it.
    await ok(release(seller, thread));
    const rivalThread = await startThread(rival, id);
    await ok(respondOffer(seller, await offer(buyer, thread, 4100), "accept"));
    await refuses(release(rival, rivalThread), "conflict");
    assert.equal((await listingState(id)).reserved_for_thread_id, thread);
  });

  test("a no-show is recorded against the other person, only after the time", async () => {
    const { listing, thread, handover } = await agreedHandover();
    const report = (user) => rpc(user, "report_no_show", { p_handover_id: handover });
    await refuses(report(seller), "conflict");
    await ok(admin.from("handovers").update({ at: new Date(Date.now() - 1000).toISOString() }).eq("id", handover));
    await refuses(report(stranger), "not_found");
    await ok(report(seller));
    const row = await handoverState(handover);
    assert.deepEqual([row.state, row.no_show_by], ["missed", buyer.id]);
    assert.deepEqual([(await listingState(listing.id)).status, await threadState(thread)], ["live", "open"]);
    await refuses(report(buyer), "conflict");
  });

  test("a no-show cannot follow a confirmation", async () => {
    const { handover } = await agreedHandover();
    await ok(admin.from("handovers").update({ at: new Date(Date.now() - 1000).toISOString() }).eq("id", handover));
    await ok(confirm(seller, handover));
    await refuses(rpc(buyer, "report_no_show", { p_handover_id: handover }), "conflict");
  });

  test("confirm refusals", async () => {
    const { handover } = await agreedHandover();
    await refuses(confirm(stranger, handover), "not_found");
    await refuses(confirm(buyer, handover, -1), "invalid");
    await refuses(confirm(buyer, handover, 1, "crypto"), "invalid");
    const { id } = await makeListing();
    const proposed = await propose(buyer, await startThread(buyer, id));
    await refuses(confirm(buyer, proposed), "conflict");
  });

  test("the second confirmation completes the sale and closes other threads", async () => {
    const { listing, thread, handover } = await agreedHandoverWithRival();
    assert.equal(await ok(confirm(seller, handover.id, 4200, "cash")), "agreed");
    assert.equal(await ok(confirm(buyer, handover.id)), "completed");
    assert.equal(await ok(confirm(buyer, handover.id)), "completed");

    const row = await listingState(listing.id);
    assert.deepEqual([row.status, row.sold_for_cents], ["sold", 4200]);
    assert.deepEqual([await threadState(thread), await threadState(handover.rivalThread)], ["completed", "declined"]);
    assert.equal(await offerStatus(handover.rivalOffer), "declined");
    const garment = await ok(admin.from("garments").select("archive_reason").eq("id", listing.pieceId).single());
    assert.equal(garment.archive_reason, "sold locally");

    // The losing buyer must not learn who bought it.
    const last = await ok(rival.client.from("messages").select("sender_id,body").eq("thread_id", handover.rivalThread)
      .order("sent_at", { ascending: false }).limit(1).single());
    assert.deepEqual(last, { sender_id: seller.id, body: "This piece has sold." });
    const sold = await ok(seller.client.from("app_notifications").select("kind").eq("subject_id", listing.id));
    assert.deepEqual(sold, [{ kind: "sold" }]);

    await ok(rpc(buyer, "send_thread_message", { p_thread_id: thread, p_body: "Thank you!" }));
    await refuses(rpc(seller, "withdraw_local_listing", { p_listing_id: listing.id }), "conflict");
    await refuses(rpc(stranger, "start_thread", { p_listing_id: listing.id, p_message: "hi" }), "conflict");
  });

  async function agreedHandoverWithRival() {
    const { listing, thread, handover } = await agreedHandover();
    await ok(admin.from("local_listings").update({ status: "live", reserved_for_thread_id: null }).eq("id", listing.id));
    const rivalThread = await startThread(rival, listing.id);
    const rivalOffer = await offer(rival, rivalThread, 100);
    return { listing, thread, handover: { id: handover, rivalThread, rivalOffer } };
  }

  test("the sold price is the paid amount, then the agreed price, then the asking price", async () => {
    const sell = async (offerCents, sellerPaid, buyerPaid) => {
      const { id } = await makeListing();
      const thread = await startThread(buyer, id);
      if (offerCents) await ok(respondOffer(seller, await offer(buyer, thread, offerCents), "accept"));
      const handover = await propose(buyer, thread);
      await ok(respondHandover(seller, handover, "agree"));
      await ok(confirm(seller, handover, sellerPaid));
      await ok(confirm(buyer, handover, buyerPaid));
      return (await listingState(id)).sold_for_cents;
    };
    assert.equal(await sell(null, null, null), 5000);
    assert.equal(await sell(4000, null, null), 4000);
    assert.equal(await sell(4000, 3900, 3900), 3900);
    assert.equal(await sell(4000, null, 3800), 3800);
    assert.equal(await sell(4000, 3900, 100), 4000);
  });
});

describe("rescheduling", () => {
  const change = (user, id, at) =>
    rpc(user, "reschedule_handover", {
      p_handover_id: id,
      p_place_name: "Burnside library",
      p_place_suburb: "burnside",
      p_place_note: null,
      p_at: at ?? new Date(Date.now() + 7_200_000).toISOString()
    });
  const stateOf = async (id) => (await handoverState(id)).state;
  const hold = async (id) => {
    const row = await listingState(id);
    return [row.status, row.reserved_for_thread_id];
  };

  test("an agreed plan and its hold stand until the change is agreed", async () => {
    const { listing, thread, handover } = await agreedHandover();
    const held = ["handover arranged", thread];
    const first = await ok(change(buyer, handover));
    assert.deepEqual([await stateOf(handover), await stateOf(first)], ["agreed", "proposed"]);
    assert.deepEqual(await hold(listing.id), held);
    await refuses(respondHandover(buyer, first, "agree"), "forbidden");

    await ok(respondHandover(seller, first, "decline"));
    assert.deepEqual([await stateOf(handover), await stateOf(first)], ["agreed", "cancelled"]);
    assert.deepEqual([...(await hold(listing.id)), await threadState(thread)], [...held, "handover arranged"]);

    const second = await ok(change(seller, handover));
    await ok(respondHandover(buyer, second, "agree"));
    assert.deepEqual([await stateOf(handover), await stateOf(second)], ["cancelled", "agreed"]);
    assert.deepEqual([...(await hold(listing.id)), await threadState(thread)], [...held, "handover arranged"]);
    await ok(confirm(buyer, second));
    assert.equal(await ok(confirm(seller, second)), "completed");
  });

  test("an unanswered proposal or suggestion is replaced by either person", async () => {
    const { id } = await makeListing();
    const first = await propose(buyer, await startThread(buyer, id));
    const second = await ok(change(seller, first));
    assert.deepEqual([await stateOf(first), await stateOf(second)], ["cancelled", "proposed"]);
    await ok(respondHandover(buyer, second, "agree"));

    const third = await ok(change(buyer, second));
    const fourth = await ok(change(seller, third));
    assert.deepEqual(
      [await stateOf(second), await stateOf(third), await stateOf(fourth)],
      ["agreed", "cancelled", "proposed"]
    );
  });

  test("refusals change nothing", async () => {
    const { handover } = await agreedHandover();
    await refuses(change(stranger, handover), "not_found");
    await refuses(change(rival, randomUUID()), "not_found");
    await refuses(change(buyer, handover, new Date(Date.now() - 1000).toISOString()), "invalid");
    const pending = await ok(change(buyer, handover));
    await refuses(change(seller, handover), "conflict");
    // A bad time must not take the pending suggestion with it.
    await refuses(change(seller, pending, new Date(Date.now() - 1000).toISOString()), "invalid");
    assert.equal(await stateOf(pending), "proposed");
    await ok(rpc(buyer, "cancel_handover", { p_handover_id: handover }));
    await refuses(change(buyer, handover), "conflict");
  });

  test("taking back a suggestion keeps the plan, and cancelling the plan ends both", async () => {
    const { listing, thread, handover } = await agreedHandover();
    const first = await ok(change(buyer, handover));
    await ok(rpc(buyer, "cancel_handover", { p_handover_id: first }));
    assert.deepEqual(await hold(listing.id), ["handover arranged", thread]);
    assert.equal(await stateOf(handover), "agreed");

    const second = await ok(change(buyer, handover));
    await ok(rpc(seller, "cancel_handover", { p_handover_id: handover }));
    assert.deepEqual([await stateOf(handover), await stateOf(second)], ["cancelled", "cancelled"]);
    assert.deepEqual([...(await hold(listing.id)), await threadState(thread)], ["live", null, "open"]);
    await refuses(respondHandover(seller, second, "agree"), "conflict");
  });

  test("a confirmation or a no-show ends the suggestion", async () => {
    const met = await agreedHandover();
    const late = await ok(change(buyer, met.handover));
    await ok(confirm(seller, met.handover));
    assert.equal(await stateOf(late), "cancelled");
    await refuses(change(buyer, met.handover), "conflict");

    const missed = await agreedHandover();
    const hopeful = await ok(change(buyer, missed.handover));
    const past = new Date(Date.now() - 1000).toISOString();
    await ok(admin.from("handovers").update({ at: past }).eq("id", missed.handover));
    await ok(rpc(seller, "report_no_show", { p_handover_id: missed.handover }));
    assert.equal(await stateOf(hopeful), "cancelled");
    assert.deepEqual(await hold(missed.listing.id), ["live", null]);
  });

  test("two suggestions at once leave one, and agreeing races safely with cancelling", async () => {
    const { listing, thread, handover } = await agreedHandover();
    const both = await Promise.all([change(buyer, handover), change(seller, handover)]);
    assert.deepEqual(both.map(({ error }) => error?.message ?? "ok").sort(), ["conflict", "ok"]);
    const won = both.findIndex(({ error }) => !error);
    const pending = both[won].data;
    const answerer = won === 0 ? seller : buyer;
    await Promise.all([
      respondHandover(answerer, pending, "agree"),
      rpc(seller, "cancel_handover", { p_handover_id: handover })
    ]);
    // Whichever came first, the plan and the hold must tell the same story.
    const agreed = (await stateOf(pending)) === "agreed";
    assert.deepEqual(await hold(listing.id), agreed ? ["handover arranged", thread] : ["live", null]);
  });
});

describe("sending once", () => {
  const open = (user, listingId, args) => rpc(user, "start_thread", { p_listing_id: listingId, p_message: "Hello", ...args });
  const say = (user, thread, body, key) =>
    rpc(user, "send_thread_message", { p_thread_id: thread, p_body: body, p_idempotency_key: key });
  const bid = (user, thread, cents, key) =>
    rpc(user, "make_offer", { p_thread_id: thread, p_offer_cents: cents, p_body: null, p_idempotency_key: key });
  const messagesIn = (thread) =>
    ok(admin.from("messages").select("id,kind,body,offer_cents,offer_status").eq("thread_id", thread).order("sent_at"));

  test("a retry returns the first result without a second message or notification", async () => {
    const { id } = await makeListing();
    const [opening, text, price] = [randomUUID(), randomUUID(), randomUUID()];
    const threads = await Promise.all([1, 2, 3].map(() => ok(open(buyer, id, { p_idempotency_key: opening }))));
    assert.equal(new Set(threads).size, 1);
    const [thread] = threads;
    const sent = await Promise.all([1, 2, 3].map(() => ok(say(buyer, thread, "Is it lined?", text))));
    assert.equal(new Set(sent).size, 1);
    const offers = await Promise.all([1, 2, 3].map(() => ok(bid(buyer, thread, 4000, price))));
    assert.equal(new Set(offers).size, 1);
    assert.equal(await offerStatus(offers[0]), "pending");
    assert.equal((await messagesIn(thread)).length, 3);
    const notes = await ok(seller.client.from("app_notifications").select("id").eq("subject_id", thread));
    assert.equal(notes.length, 3);
  });

  test("a retry still answers after the conversation has moved on", async () => {
    const { id } = await makeListing();
    const [opening, price] = [randomUUID(), randomUUID()];
    const thread = await ok(open(buyer, id, { p_idempotency_key: opening }));
    const first = await ok(bid(buyer, thread, 4000, price));
    await ok(respondOffer(seller, first, "accept"));
    assert.equal(await ok(bid(buyer, thread, 4000, price)), first);
    assert.equal(await offerStatus(first), "accepted");
    await ok(rpc(seller, "withdraw_local_listing", { p_listing_id: id }));
    assert.equal(await ok(open(buyer, id, { p_idempotency_key: opening })), thread);
    assert.equal(await ok(bid(buyer, thread, 4000, price)), first);
    await refuses(bid(buyer, thread, 4000, randomUUID()), "conflict");
  });

  test("a key with other contents is refused, and two people can share one", async () => {
    const { id } = await makeListing();
    const other = await makeListing();
    const key = randomUUID();
    const thread = await ok(open(buyer, id, {}));
    const elsewhere = await ok(open(buyer, other.id, {}));
    const first = await ok(say(buyer, thread, "Hi", key));
    await refuses(say(buyer, thread, "Hi again", key), "conflict");
    await refuses(bid(buyer, thread, 4000, key), "conflict");
    await refuses(say(buyer, elsewhere, "Hi", key), "conflict");
    await refuses(open(buyer, other.id, { p_message: "Hi", p_idempotency_key: key }), "conflict");
    assert.notEqual(await ok(say(seller, thread, "Hi", key)), first);
    await refuses(say(stranger, thread, "Hi", key), "not_found");
  });

  test("a thread opens with an offer, or not at all", async () => {
    const { id } = await makeListing();
    const thread = await ok(open(buyer, id, { p_message: null, p_offer_cents: 4000 }));
    const [only, ...rest] = await messagesIn(thread);
    assert.deepEqual([only.kind, only.body, only.offer_cents, only.offer_status, rest.length], ["offer", "", 4000, "pending", 0]);
    assert.equal(await ok(open(buyer, id, { p_message: "Best I can do", p_offer_cents: 4200 })), thread);
    assert.deepEqual((await messagesIn(thread)).map((row) => row.offer_status), ["withdrawn", "pending"]);

    const waiting = await ok(open(rival, id, {}));
    const [, latest] = await messagesIn(thread);
    await ok(respondOffer(seller, latest.id, "accept"));
    await refuses(open(rival, id, { p_offer_cents: 9000 }), "conflict");
    assert.equal((await messagesIn(waiting)).length, 1);
    await refuses(open(stranger, id, { p_offer_cents: 9000 }), "conflict");
    assert.deepEqual(await ok(admin.from("threads").select("id").eq("listing_id", id).eq("buyer_id", stranger.id)), []);
    await refuses(open(stranger, id, { p_offer_cents: -1 }), "invalid");
    await refuses(open(stranger, id, { p_message: " " }), "invalid");
  });
});

describe("a seller's own listings", () => {
  test("a price change leaves open offers pending", async () => {
    const { id } = await makeListing();
    const pending = await offer(buyer, await startThread(buyer, id), 4000);
    await ok(seller.client.from("local_listings").update({ ask_cents: 7000 }).eq("id", id).eq("status", "live"));
    assert.equal(await offerStatus(pending), "pending");
    await ok(respondOffer(seller, pending, "accept"));
    const row = await listingState(id);
    assert.deepEqual([row.ask_cents, row.agreed_price_cents], [7000, 4000]);
    const held = await ok(seller.client.from("local_listings").update({ ask_cents: 1 }).eq("id", id).select("id"));
    assert.deepEqual(held, []);
  });

  test("list_my_listings pages through the caller's own rows with their prices", async () => {
    const owner = await makeUser("shelf");
    const mine = [];
    for (let n = 0; n < 3; n += 1) mine.push((await makeListing(owner)).id);
    await ok(rpc(owner, "withdraw_local_listing", { p_listing_id: mine[0] }));
    await ok(respondOffer(owner, await offer(buyer, await startThread(buyer, mine[1]), 4000), "accept"));

    const page = (args) => ok(rpc(owner, "list_my_listings", args));
    const all = await page({});
    assert.deepEqual([all.total, all.listings.map((row) => row.id)], [3, [...mine].reverse()]);
    assert.deepEqual(all.listings.map((row) => row.status), ["live", "reserved", "withdrawn"]);
    assert.equal(all.listings[1].agreed_price_cents, 4000);
    assert.deepEqual(Object.keys(all.listings[0]).filter((key) => /lat|lng|position/.test(key)), []);

    const second = await page({ p_limit: 1, p_offset: 1 });
    assert.deepEqual([second.total, second.listings.map((row) => row.id)], [3, [mine[1]]]);
    const chosen = await page({ p_statuses: ["live", "reserved"] });
    assert.deepEqual([chosen.total, chosen.listings.length], [2, 2]);
    assert.deepEqual(await page({ p_offset: 9 }), { total: 3, listings: [] });
    assert.deepEqual(await ok(rpc(stranger, "list_my_listings", {})), { total: 0, listings: [] });
  });
});

describe("two buyers racing", () => {
  test("accepting two offers at once reserves for exactly one", async () => {
    for (let round = 0; round < 10; round += 1) {
      const { id } = await makeListing();
      const threads = await Promise.all([startThread(buyer, id), startThread(rival, id)]);
      const offers = await Promise.all([offer(buyer, threads[0], 4000), offer(rival, threads[1], 4100)]);
      const results = await Promise.all(offers.map((offerId) => respondOffer(seller, offerId, "accept")));
      const won = results.findIndex((result) => !result.error);
      assert.deepEqual(results.map((result) => result.error?.message ?? "ok").sort(), ["conflict", "ok"]);
      const row = await listingState(id);
      assert.deepEqual([row.reserved_for_thread_id, row.agreed_price_cents], [threads[won], [4000, 4100][won]]);
    }
  });

  test("two buyers agreeing at once arrange exactly one handover", async () => {
    for (let round = 0; round < 10; round += 1) {
      const { id } = await makeListing();
      const threads = await Promise.all([startThread(buyer, id), startThread(rival, id)]);
      const handovers = await Promise.all(threads.map((thread) => propose(seller, thread)));
      const results = await Promise.all([
        respondHandover(buyer, handovers[0], "agree"),
        respondHandover(rival, handovers[1], "agree")
      ]);
      assert.deepEqual(results.map((result) => result.error?.message ?? "ok").sort(), ["conflict", "ok"]);
      const won = results.findIndex((result) => !result.error);
      assert.equal((await listingState(id)).reserved_for_thread_id, threads[won]);
    }
  });

  test("both people confirming at once still completes the sale", async () => {
    for (let round = 0; round < 5; round += 1) {
      const { listing, handover } = await agreedHandover();
      const results = await Promise.all([ok(confirm(buyer, handover)), ok(confirm(seller, handover))]);
      assert.deepEqual(results.sort(), ["agreed", "completed"]);
      assert.equal((await listingState(listing.id)).status, "sold");
    }
  });
});

describe("blocking", () => {
  for (const direction of ["buyer blocks seller", "seller blocks buyer"]) {
    test(`${direction}: it applies both ways`, async () => {
      const shop = await makeUser("shop");
      const guest = await makeUser("guest");
      const [blocker, blocked] = direction.startsWith("buyer") ? [guest, shop] : [shop, guest];
      const { id } = await makeListing(shop);
      const [guestSize, shopSize] = [randomUUID(), randomUUID()];
      const mirror = await makeListing(guest, { size: guestSize });
      const spare = await makeListing(shop, { size: shopSize });
      const thread = await startThread(guest, id);
      const handover = await propose(guest, thread);
      await ok(respondHandover(shop, handover, "agree"));

      await ok(rpc(blocker, "block_user", { p_user_id: blocked.id }));
      await ok(rpc(blocker, "block_user", { p_user_id: blocked.id }));

      assert.equal(await threadState(thread), "blocked");
      assert.equal((await handoverState(handover)).state, "cancelled");
      assert.equal((await listingState(id)).status, "live");

      for (const [user, size_filter] of [[guest, shopSize], [shop, guestSize]]) {
        assert.deepEqual(await nearby(user, { size_filter }), { total: 0, suburbs: [], listings: [] });
        assert.equal((await nearby(stranger, { size_filter })).total, 1);
      }
      assert.deepEqual(await ok(guest.client.from("local_listings").select("id").in("id", [id, spare.id])), []);
      assert.deepEqual(await ok(shop.client.from("local_listings").select("id").eq("id", mirror.id)), []);
      assert.deepEqual(await ok(rpc(guest, "get_public_seller", { p_user_id: shop.id })), []);
      assert.deepEqual(await ok(rpc(shop, "get_public_seller", { p_user_id: guest.id })), []);

      await refuses(rpc(guest, "start_thread", { p_listing_id: spare.id, p_message: "hi" }), "not_found");
      await refuses(rpc(shop, "start_thread", { p_listing_id: mirror.id, p_message: "hi" }), "not_found");
      for (const user of [guest, shop]) {
        await refuses(rpc(user, "send_thread_message", { p_thread_id: thread, p_body: "hi" }), "conflict");
      }
      assert.deepEqual(await ok(blocked.client.from("user_blocks").select("id")), []);

      // The blocked person cannot lift it. The blocker can.
      await ok(rpc(blocked, "unblock_user", { p_user_id: blocker.id }));
      await refuses(rpc(guest, "start_thread", { p_listing_id: spare.id, p_message: "hi" }), "not_found");
      await ok(rpc(blocker, "unblock_user", { p_user_id: blocked.id }));
      assert.equal(await startThread(guest, id), thread);
      assert.equal(await threadState(thread), "open");
    });
  }

  test("block_user refusals", async () => {
    await refuses(rpc(buyer, "block_user", { p_user_id: buyer.id }), "invalid");
    await refuses(rpc(buyer, "block_user", { p_user_id: randomUUID() }), "not_found");
  });
});

describe("photos in storage", () => {
  test("a buyer can open listing photos while the listing is visible or in a thread", async () => {
    const shop = await makeUser("shop");
    const path = `${shop.id}/local-listing/${randomUUID()}.jpg`;
    const cutouts = ["draft-crops/source", "pipeline-cutouts"].map((folder) => `${shop.id}/${folder}/${randomUUID()}.png`);
    const hidden = `${shop.id}/${randomUUID()}.jpg`;
    const upload = (bucket, name) => ok(shop.client.storage.from(bucket).upload(name, new Blob(["photo"]), { contentType: "image/jpeg" }));
    await upload("garment-originals", path);
    await upload("garment-originals", hidden);
    for (const cutout of cutouts) await upload("garment-cutouts", cutout);
    const canOpen = async (client, name, bucket = "garment-originals") => {
      const { data } = await client.storage.from(bucket).createSignedUrl(name, 60);
      return Boolean(data?.signedUrl) && (await fetch(data.signedUrl)).ok;
    };

    assert.equal(await canOpen(buyer.client, path), false);
    const { id } = await makeListing(shop, { photo_uris: [path, ...cutouts] });
    assert.equal(await canOpen(buyer.client, path), true);
    for (const cutout of cutouts) {
      assert.equal(await canOpen(buyer.client, cutout, "garment-cutouts"), true);
      assert.equal(await canOpen(anon, cutout, "garment-cutouts"), false);
    }
    assert.equal(await canOpen(buyer.client, hidden), false);
    assert.equal(await canOpen(anon, path), false);

    const thread = await startThread(buyer, id);
    const handover = await propose(buyer, thread);
    await ok(respondHandover(shop, handover, "agree"));
    assert.equal(await canOpen(buyer.client, path), true);
    assert.equal(await canOpen(stranger.client, path), false);

    await ok(rpc(shop, "block_user", { p_user_id: buyer.id }));
    assert.equal(await canOpen(buyer.client, path), false);
    assert.equal(await canOpen(stranger.client, path), true);
    assert.equal(await canOpen(shop.client, path), true);
    assert.ok((await buyer.client.storage.from("garment-originals").remove([path])).data?.length !== 1);
    assert.equal(await canOpen(shop.client, path), true);
  });
});

describe("public seller and price comparables", () => {
  test("get_public_seller shows the chosen facts only", async () => {
    const shop = await makeUser("shop");
    assert.deepEqual(await ok(rpc(buyer, "get_public_seller", { p_user_id: shop.id })), []);
    const { id } = await makeListing(shop);
    const [row] = await ok(rpc(buyer, "get_public_seller", { p_user_id: shop.id }));
    assert.deepEqual(Object.keys(row).sort(), ["completed_handovers", "id_check_mode", "id_checked_on", "local_name", "member_since", "no_shows", "suburb", "user_id"]);
    assert.deepEqual([row.local_name, row.suburb, row.completed_handovers, row.no_shows], ["shop", "norwood", 0, 0]);

    await ok(shop.client.from("profiles").update({ show_suburb: false }).eq("user_id", shop.id));
    const thread = await startThread(buyer, id);
    const handover = await propose(buyer, thread);
    await ok(respondHandover(shop, handover, "agree"));
    await ok(confirm(shop, handover));
    await ok(confirm(buyer, handover));
    const [after] = await ok(rpc(buyer, "get_public_seller", { p_user_id: shop.id }));
    assert.deepEqual([after.suburb, after.completed_handovers], [null, 1]);
  });

  test("price_comparables hides identity, excludes the caller and sorts the brand first", async () => {
    const category = `cat-${randomUUID()}`;
    const plain = await makeListing(seller, { category, brand: "Other", ask_cents: 2000, condition: "good" });
    await makeListing(seller, { category, brand: "Acne", ask_cents: 9000 });
    const thread = await startThread(buyer, plain.id);
    const args = { p_category: category, p_subcategory: null, p_brand: "acne" };
    let rows = await ok(rpc(buyer, "price_comparables", args));
    assert.deepEqual(rows.map((row) => [row.kind, row.price_cents, row.brand]), [["asking", 9000, "Acne"], ["asking", 2000, "Other"]]);
    assert.deepEqual(Object.keys(rows[0]).sort(), ["brand", "condition", "kind", "listed_on", "price_cents"]);
    assert.deepEqual(await ok(rpc(seller, "price_comparables", args)), []);

    const handover = await propose(buyer, thread);
    await ok(respondHandover(seller, handover, "agree"));
    await ok(confirm(seller, handover, 1500));
    await ok(confirm(buyer, handover));
    rows = await ok(rpc(buyer, "price_comparables", args));
    assert.deepEqual(rows.map((row) => [row.kind, row.price_cents]), [["asking", 9000], ["sold", 1500]]);
    assert.deepEqual(await ok(rpc(buyer, "price_comparables", { ...args, p_subcategory: "x" })), []);
  });
});

describe("wear events", () => {
  test("a person can log and move wears only on their own garments", async () => {
    const mine = await makeGarment(buyer);
    const theirs = await makeGarment(seller);
    const event = await ok(buyer.client.from("wear_events").insert({ user_id: buyer.id, garment_id: mine }).select("id").single());
    await denied(buyer.client.from("wear_events").insert({ user_id: buyer.id, garment_id: theirs }));
    await denied(buyer.client.from("wear_events").update({ garment_id: theirs }).eq("id", event.id));
    await ok(buyer.client.from("wear_events").update({ notes: "Dinner" }).eq("id", event.id));
    const counts = await ok(admin.from("garments").select("id,wear_count").in("id", [mine, theirs]));
    assert.deepEqual(new Map(counts.map((row) => [row.id, row.wear_count])), new Map([[mine, 1], [theirs, 0]]));
  });

  test("moving a wear event recalculates both garments", async () => {
    const [from, to] = [await makeGarment(buyer, { purchase_price: 100 }), await makeGarment(buyer, { purchase_price: 90 })];
    const log = (worn_at) =>
      ok(buyer.client.from("wear_events").insert({ user_id: buyer.id, garment_id: from, worn_at }).select("id").single());
    const early = await log("2026-01-01T00:00:00+00:00");
    const late = await log("2026-02-01T00:00:00+00:00");
    const stats = async (id) => {
      const row = await ok(admin.from("garments").select("wear_count,last_worn_at,cost_per_wear").eq("id", id).single());
      return [row.wear_count, row.last_worn_at && row.last_worn_at.slice(0, 10), row.cost_per_wear];
    };
    const move = (id) => ok(buyer.client.from("wear_events").update({ garment_id: to }).eq("id", id));

    await move(late.id);
    assert.deepEqual([await stats(from), await stats(to)], [[1, "2026-01-01", 100], [1, "2026-02-01", 90]]);
    await move(early.id);
    assert.deepEqual([await stats(from), await stats(to)], [[0, null, 100], [2, "2026-02-01", 45]]);
    await ok(buyer.client.from("wear_events").delete().eq("garment_id", to));
    assert.deepEqual(await stats(to), [0, null, 90]);
  });
});

describe("reports", () => {
  const sendReport = (user, listingId, reason = "spam") =>
    ok(user.client.from("listing_reports").insert({ listing_id: listingId, reporter_id: user.id, reason }));
  const newestReport = async (listingId) =>
    (await ok(admin.from("listing_reports").select("id").eq("listing_id", listingId).order("created_at", { ascending: false }).limit(1).single())).id;
  const decide = (reportId, outcome, by = rival) =>
    admin.rpc("decide_listing_report", { p_report_id: reportId, p_outcome: outcome, p_decided_by: by.id });
  const decisions = (listingId) => ok(admin.from("listing_report_decisions").select("*").eq("listing_id", listingId));
  const casesFor = async (listingId, closed = false) =>
    (await ok(admin.rpc("list_listing_reports", { p_closed: closed, p_limit: 100 }))).cases.filter((item) => item.listing_id === listingId);
  const removedFor = async (user, listingId) =>
    (await ok(rpc(user, "get_listing_private_details", { p_listing_ids: [listingId] })))[0]?.removed_after_report;

  test("nobody but the service role can list, decide or read a decision", async () => {
    const { id } = await makeListing();
    await sendReport(buyer, id);
    const report = await newestReport(id);
    for (const client of [seller.client, buyer.client, stranger.client, anon]) {
      await denied(client.rpc("list_listing_reports", {}));
      await denied(client.rpc("decide_listing_report", { p_report_id: report, p_outcome: "taken down", p_decided_by: rival.id }));
      await denied(client.from("listing_report_decisions").select("id"));
    }
    assert.equal((await listingState(id)).status, "live");
    assert.deepEqual(await decisions(id), []);
  });

  test("a report is written only as yourself, and its decision is out of reach", async () => {
    const { id } = await makeListing();
    await sendReport(buyer, id);
    const table = () => buyer.client.from("listing_reports");
    const row = { listing_id: id, reporter_id: buyer.id, reason: "spam" };
    await denied(table().insert({ ...row, reporter_id: rival.id }));
    await denied(table().insert({ ...row, created_at: "2099-01-01T00:00:00Z" }));
    await denied(table().insert({ ...row, decision_id: randomUUID() }));
    await denied(table().select("decision_id"));
    await denied(table().update({ reason: "x" }).eq("listing_id", id));
    assert.equal((await ok(table().select("id,reason").eq("listing_id", id))).length, 1);
    assert.deepEqual(await ok(seller.client.from("listing_reports").select("id").eq("listing_id", id)), []);
  });

  test("a case counts separate people and names the seller", async () => {
    const { id } = await makeListing(seller, { title: `Reported ${RUN}` });
    await sendReport(buyer, id, "spam");
    await sendReport(buyer, id, "spam: again");
    await sendReport(rival, id, "Not theirs");
    const [item] = await casesFor(id);
    assert.deepEqual(
      [item.title, item.seller_name, item.people, item.report_count, item.reports.length, item.removed],
      [`Reported ${RUN}`, "seller", 2, 3, 3, false]
    );
    assert.deepEqual([item.newest_report_id, item.reports[0].reason], [await newestReport(id), "Not theirs"]);
    assert.ok(!JSON.stringify(item).includes(buyer.id));
  });

  test("taking a held listing down ends its chats and handover, and records the decision once", async () => {
    const { listing, thread, handover } = await agreedHandover();
    const waiting = await makeListing();
    const waitingThread = await startThread(rival, waiting.id);
    await ok(seller.client.from("garments").update({ availability: "listed for sale" }).eq("id", listing.pieceId));
    await sendReport(buyer, listing.id);
    const report = await newestReport(listing.id);

    const outcomes = await Promise.all([decide(report, "taken down"), decide(report, "taken down", stranger)]);
    assert.deepEqual(outcomes.map((result) => result.data), ["taken down", "taken down"]);
    assert.equal(await ok(decide(report, "no action")), "taken down");

    const row = await listingState(listing.id);
    assert.deepEqual([row.status, row.reserved_for_thread_id, row.agreed_price_cents], ["withdrawn", null, null]);
    assert.equal(await threadState(thread), "declined");
    assert.equal((await handoverState(handover)).state, "cancelled");
    const garment = await ok(admin.from("garments").select("availability").eq("id", listing.pieceId).single());
    assert.equal(garment.availability, "wearable");
    assert.deepEqual([(await listingState(waiting.id)).status, await threadState(waitingThread)], ["live", "open"]);

    const [decision, ...others] = await decisions(listing.id);
    assert.deepEqual(others, []);
    assert.equal(decision.outcome, "taken down");
    assert.ok([rival.id, stranger.id].includes(decision.decided_by));
    assert.ok(decision.decided_at);
    assert.deepEqual(await casesFor(listing.id), []);
    assert.equal((await casesFor(listing.id, true))[0].outcome, "taken down");

    // The buyer's chat says no more than it does after a withdrawal.
    const messages = await ok(buyer.client.from("messages").select("body").eq("thread_id", thread));
    assert.ok(messages.some((message) => message.body === "This listing has been withdrawn."));
    assert.ok(!messages.some((message) => /report/i.test(message.body)));
  });

  test("a listing that was taken down leaves nearby, cannot be bought and cannot return", async () => {
    const { id, pieceId } = await makeListing(seller, { title: `Gone ${RUN}` });
    const thread = await startThread(rival, id);
    await sendReport(buyer, id);
    await ok(decide(await newestReport(id), "taken down"));

    const { listings } = await nearby(buyer, { sort_key: "newest", page_limit: 200 });
    assert.ok(!listings.some((item) => item.id === id));
    await refuses(rpc(buyer, "start_thread", { p_listing_id: id, p_message: "hi" }), "conflict");
    await refuses(rpc(rival, "make_offer", { p_thread_id: thread, p_offer_cents: 100, p_body: null }), "conflict");

    for (const status of ["live", "draft"]) {
      const { error } = await seller.client.from("local_listings").insert(listingRow(seller, pieceId, { status }));
      assert.deepEqual([error?.message, error?.details], ["forbidden", "removed_after_report"]);
    }
    await denied(seller.client.from("local_listings").update({ status: "live" }).eq("id", id));
    await ok(rpc(seller, "withdraw_local_listing", { p_listing_id: id }));

    assert.deepEqual([await removedFor(seller, id), await removedFor(rival, id)], [true, false]);
    const mine = await ok(rpc(seller, "list_my_listings", { p_statuses: ["withdrawn"], p_limit: 200 }));
    assert.equal(mine.listings.find((item) => item.id === id).removed_after_report, true);
  });

  test("a piece that was withdrawn and listed again goes too", async () => {
    const first = await makeListing();
    await sendReport(buyer, first.id);
    await ok(rpc(seller, "withdraw_local_listing", { p_listing_id: first.id }));
    const again = listingRow(seller, first.pieceId);
    const second = (await ok(seller.client.from("local_listings").insert(again).select("id").single())).id;
    await ok(decide(await newestReport(first.id), "taken down"));
    assert.equal((await listingState(second)).status, "withdrawn");
    assert.deepEqual([await removedFor(seller, first.id), await removedFor(seller, second)], [true, true]);
  });

  test("listing again at the same moment as the removal never leaves one on sale", async () => {
    for (let round = 0; round < 5; round += 1) {
      const { id, pieceId } = await makeListing();
      await sendReport(buyer, id);
      const report = await newestReport(id);
      await ok(rpc(seller, "withdraw_local_listing", { p_listing_id: id }));
      const [decision] = await Promise.all([
        decide(report, "taken down"),
        ...Array.from({ length: 4 }, () => seller.client.from("local_listings").insert(listingRow(seller, pieceId)))
      ]);
      assert.equal(decision.data, "taken down");
      assert.deepEqual(await ok(admin.from("local_listings").select("id").eq("piece_id", pieceId).eq("status", "live")), []);
    }
  });

  test("closing with no action leaves the listing up, and a later report stays open", async () => {
    const { id } = await makeListing();
    await sendReport(buyer, id);
    const seen = await newestReport(id);
    await sendReport(rival, id, "fake or misleading");
    assert.equal(await ok(decide(seen, "no action")), "no action");
    assert.equal(await ok(decide(seen, "taken down")), "no action");
    assert.equal((await listingState(id)).status, "live");
    assert.equal(await removedFor(seller, id), false);
    const [open] = await casesFor(id);
    assert.deepEqual([open.people, open.reports[0].reason], [1, "fake or misleading"]);

    await ok(decide(open.newest_report_id, "taken down"));
    assert.equal((await listingState(id)).status, "withdrawn");
    assert.equal((await casesFor(id, true)).length, 2);
  });

  test("a finished sale stands, and a decision needs real details", async () => {
    const { listing, handover } = await agreedHandover();
    await ok(confirm(seller, handover));
    await ok(confirm(buyer, handover));
    await sendReport(buyer, listing.id);
    const report = await newestReport(listing.id);
    await refuses(decide(report, "taken down"), "conflict");
    assert.equal((await listingState(listing.id)).status, "sold");
    assert.equal(await ok(decide(report, "no action")), "no action");
    await refuses(decide(randomUUID(), "no action"), "not_found");
    await refuses(decide(report, "maybe"), "invalid");
    await refuses(decide(report, "no action", { id: null }), "invalid");
  });
});

describe("duplicate matching", () => {
  test("a deleted garment is not suggested", async () => {
    const embedding = JSON.stringify(Array.from({ length: 768 }, (_, index) => (index === 0 ? 1 : 0)));
    const kept = await makeGarment(rival, { embedding });
    const deleted = await makeGarment(rival, { embedding });
    const match = async () =>
      (await ok(rpc(rival, "match_garments_by_embedding", { query_embedding: embedding, match_user_id: rival.id }))).map((row) => row.id);
    assert.deepEqual((await match()).sort(), [kept, deleted].sort());
    await ok(admin.from("garments").update({ deleted_at: new Date().toISOString() }).eq("id", deleted));
    assert.deepEqual(await match(), [kept]);
  });
});
