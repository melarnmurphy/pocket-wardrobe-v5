// Tests for 20261223094000_email_alerts.sql, against a LOCAL Supabase stack only.
// Run it as supabase/tests/marketplace-hardening.mjs explains. No email is sent.

import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { before, describe, test } from "node:test";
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

async function ok(query) {
  const { data, error } = await query;
  assert.equal(error, null, error?.message);
  return data;
}

async function makeUser(name) {
  const email = `${name}-${randomUUID()}@example.test`;
  const password = randomUUID();
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  assert.ifError(error);
  const client = createClient(API_URL, ANON_KEY, options);
  assert.ifError((await client.auth.signInWithPassword({ email, password })).error);
  await ok(client.from("profiles").insert({ user_id: data.user.id, local_name: name, suburb: "norwood" }));
  return { id: data.user.id, email, client };
}

let seller, buyer;

async function makeThread() {
  const piece = await ok(
    seller.client.from("garments").insert({ user_id: seller.id, title: "Wool coat", category: "outerwear" }).select("id").single()
  );
  const listing = await ok(
    seller.client.from("local_listings").insert({
      piece_id: piece.id, seller_id: seller.id, status: "live", ask_cents: 5000, category: "outerwear",
      title: "Wool coat", suburb: "norwood", lat: -34.9203, lng: 138.6295
    }).select("id").single()
  );
  return ok(buyer.client.rpc("start_thread", { p_listing_id: listing.id, p_message: "Is this still available?" }));
}

const say = (user, thread, body = "Hello") =>
  ok(user.client.rpc("send_thread_message", { p_thread_id: thread, p_body: body }));
const offer = (user, thread, cents) =>
  ok(user.client.rpc("make_offer", { p_thread_id: thread, p_offer_cents: cents, p_body: null }));
const queue = (thread) =>
  ok(admin.from("email_alerts").select("*").eq("thread_id", thread).order("created_at"));
const change = (thread, values) => ok(admin.from("email_alerts").update(values).eq("thread_id", thread).eq("status", "pending"));
const past = (minutes) => new Date(Date.now() - minutes * 60_000).toISOString();
const makeDue = (thread) => change(thread, { due_at: past(1) });
/** Other threads can have alerts ready too, so each test looks only at its own. */
const claim = async (thread) =>
  (await ok(admin.rpc("claim_email_alerts", { p_limit: 100 }))).filter((row) => row.thread_id === thread);
const finish = (id, outcome) => ok(admin.rpc("finish_email_alert", { p_id: id, p_outcome: outcome }));

before(async () => {
  [seller, buyer] = await Promise.all(["seller", "buyer"].map(makeUser));
});

describe("email alerts", () => {
  test("a message tells the other person, and only once it is due", async () => {
    const thread = await makeThread();
    assert.deepEqual(await claim(thread), []);
    await makeDue(thread);
    const [alert, ...rest] = await claim(thread);
    assert.equal(rest.length, 0);
    assert.deepEqual(
      { email: alert.email, event: alert.event, title: alert.piece_title, seller: alert.is_seller },
      { email: seller.email, event: "text", title: "Wool coat", seller: true }
    );
    assert.deepEqual(await claim(thread), [], "a claimed alert is not handed out twice");
    await finish(alert.id, "sent");
    assert.equal((await queue(thread))[0].status, "sent");
  });

  test("a message that was read first sends nothing", async () => {
    const thread = await makeThread();
    await ok(seller.client.rpc("mark_thread_read", { p_thread_id: thread }));
    await makeDue(thread);
    assert.deepEqual(await claim(thread), []);
    assert.equal((await queue(thread))[0].status, "skipped");
  });

  test("more messages stay quiet until the chat is opened, but an offer does not", async () => {
    const thread = await makeThread();
    await makeDue(thread);
    await finish((await claim(thread))[0].id, "sent");

    await say(buyer, thread);
    await makeDue(thread);
    assert.deepEqual(await claim(thread), []);

    await offer(buyer, thread, 4000);
    await makeDue(thread);
    const [alert] = await claim(thread);
    assert.equal(alert.event, "offer");
    assert.equal(alert.offer_cents, 4000);
    await finish(alert.id, "sent");

    await ok(seller.client.rpc("mark_thread_read", { p_thread_id: thread }));
    await say(buyer, thread);
    await makeDue(thread);
    assert.equal((await claim(thread))[0].event, "text");
  });

  test("several at once become one email, about the offer", async () => {
    const thread = await makeThread();
    await offer(buyer, thread, 3000);
    await say(buyer, thread);
    await makeDue(thread);
    assert.deepEqual((await claim(thread)).map((row) => row.event), ["offer"]);
  });

  test("an offer that was withdrawn is not announced", async () => {
    const thread = await makeThread();
    await ok(seller.client.rpc("mark_thread_read", { p_thread_id: thread }));
    const id = await offer(buyer, thread, 3000);
    await ok(buyer.client.rpc("withdraw_offer", { p_message_id: id }));
    await makeDue(thread);
    assert.deepEqual((await claim(thread)).map((row) => row.event), ["offer withdrawn"]);
  });

  test("each handover step reaches the person who did not take it", async () => {
    const thread = await makeThread();
    await ok(seller.client.rpc("mark_thread_read", { p_thread_id: thread }));
    const handover = await ok(buyer.client.rpc("propose_handover", {
      p_thread_id: thread, p_place_name: "Norwood library", p_place_suburb: "norwood", p_place_note: null,
      p_at: new Date(Date.now() + 3_600_000).toISOString()
    }));
    await makeDue(thread);
    assert.deepEqual((await claim(thread)).map((row) => [row.event, row.email]), [["handover proposal", seller.email]]);
    await ok(seller.client.rpc("respond_to_handover", { p_handover_id: handover, p_response: "agree" }));
    await makeDue(thread);
    assert.deepEqual((await claim(thread)).map((row) => [row.event, row.email]), [["handover agreed", buyer.email]]);
  });

  test("an old alert is dropped", async () => {
    const thread = await makeThread();
    await change(thread, { due_at: past(1), created_at: past(25 * 60) });
    assert.deepEqual(await claim(thread), []);
  });

  test("a blocked person cannot cause an email", async () => {
    const thread = await makeThread();
    await ok(seller.client.rpc("block_user", { p_user_id: buyer.id }));
    await makeDue(thread);
    assert.deepEqual(await claim(thread), []);
    await ok(seller.client.rpc("unblock_user", { p_user_id: buyer.id }));
  });

  test("one conversation sends at most ten a day", async () => {
    const thread = await makeThread();
    for (let sent = 0; sent < 10; sent += 1) {
      await offer(buyer, thread, 1000 + sent);
      await makeDue(thread);
      await finish((await claim(thread))[0].id, "sent");
    }
    await offer(buyer, thread, 2000);
    await makeDue(thread);
    assert.deepEqual(await claim(thread), []);
  });

  test("a failed attempt waits, then gives up after five", async () => {
    const thread = await makeThread();
    for (let attempt = 1; attempt <= 5; attempt += 1) {
      await makeDue(thread);
      const [alert] = await claim(thread);
      await finish(alert.id, "retry");
      const [row] = await queue(thread);
      assert.equal(row.attempts, attempt);
      assert.equal(row.status, attempt < 5 ? "pending" : "failed");
      if (attempt < 5) assert.ok(new Date(row.due_at) > new Date());
    }
  });

  test("an attempt that never reported back is tried again", async () => {
    const thread = await makeThread();
    await makeDue(thread);
    const [first] = await claim(thread);
    await ok(admin.from("email_alerts").update({ attempted_at: past(6) }).eq("id", first.id));
    assert.deepEqual((await claim(thread)).map((row) => row.id), [first.id]);
  });

  test("the link in an email turns alerts off, and the person can turn them on again", async () => {
    const thread = await makeThread();
    const [{ id }] = await queue(thread);
    assert.equal(await ok(admin.rpc("turn_off_email_alerts", { p_alert_id: randomUUID() })), false);
    assert.equal(await ok(admin.rpc("turn_off_email_alerts", { p_alert_id: id })), true);
    await makeDue(thread);
    assert.deepEqual(await claim(thread), []);

    await ok(seller.client.from("profiles").upsert({ user_id: seller.id, email_alerts: true }, { onConflict: "user_id" }));
    const profile = await ok(seller.client.from("profiles").select("email_alerts,local_name").single());
    assert.deepEqual(profile, { email_alerts: true, local_name: "seller" });
  });

  test("people cannot read the queue or run any of its functions", async () => {
    const thread = await makeThread();
    const [{ id }] = await queue(thread);
    const attempts = [
      seller.client.from("email_alerts").select("id"),
      seller.client.rpc("claim_email_alerts", { p_limit: 1 }),
      seller.client.rpc("finish_email_alert", { p_id: id, p_outcome: "sent" }),
      seller.client.rpc("turn_off_email_alerts", { p_alert_id: id })
    ];
    for (const { error } of await Promise.all(attempts)) assert.equal(error?.code, "42501");
  });
});
