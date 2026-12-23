// Tests for 20261223092000_identity_checks.sql.
//
// They use the real API of a LOCAL Supabase stack. The file name has no ".test."
// in it so that Vitest skips it, because `npm test` stays hermetic.
//
//   supabase start
//   eval "$(supabase status -o env)"
//   API_URL="$API_URL" ANON_KEY="$ANON_KEY" SERVICE_ROLE_KEY="$SERVICE_ROLE_KEY" \
//     node --test --test-force-exit supabase/tests/identity-checks.mjs

import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { beforeEach, describe, test } from "node:test";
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

async function makeUser() {
  const email = `identity-${randomUUID()}@example.test`;
  const password = randomUUID();
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  assert.ifError(error);
  const client = createClient(API_URL, ANON_KEY, options);
  assert.ifError((await client.auth.signInWithPassword({ email, password })).error);
  return { id: data.user.id, client };
}

async function ok(query) {
  const { data, error } = await query;
  assert.equal(error, null, error?.message);
  return data;
}

async function refuses(query, message) {
  const { error } = await query;
  assert.equal(error?.message, message);
}

async function denied(query) {
  const { error } = await query;
  assert.equal(error?.code, "42501", `expected a privilege error, got ${JSON.stringify(error)}`);
}

const reference = () => `vs_${randomUUID()}`;
const begin = (user, ref, mode = "test", consent = "v1") =>
  user.client.rpc("begin_identity_check", { p_reference: ref, p_mode: mode, p_consent_version: consent });
const outcome = (user, ref, changes = {}) => ({
  p_user_id: user.id, p_reference: ref, p_mode: "test", p_status: "verified", p_failure_reason: null, ...changes
});
const FAILED = { p_status: "failed", p_failure_reason: "under_18" };
const record = (user, ref, changes) => admin.rpc("record_identity_check", outcome(user, ref, changes));
const row = (user) => ok(admin.from("identity_checks").select("*").eq("user_id", user.id).maybeSingle());

let person, other, ref;
beforeEach(async () => {
  [person, other] = await Promise.all([makeUser(), makeUser()]);
  ref = reference();
});

describe("what a person can do", () => {
  test("a check starts as pending and only its owner can read it", async () => {
    await ok(begin(person, ref));
    const [mine] = await ok(person.client.from("identity_checks").select("*"));
    assert.deepEqual(
      [mine.user_id, mine.provider, mine.provider_reference, mine.mode, mine.status, mine.consent_version, mine.decided_at],
      [person.id, "stripe", ref, "test", "pending", "v1", null]
    );
    assert.deepEqual(await ok(other.client.from("identity_checks").select("*").eq("user_id", person.id)), []);
    await denied(anon.from("identity_checks").select("*"));
  });

  test("nobody can write a row or an outcome directly", async () => {
    await ok(begin(person, ref));
    const table = () => person.client.from("identity_checks");
    await denied(table().insert({ user_id: other.id, provider_reference: ref, mode: "test", consent_version: "v1" }));
    await denied(table().update({ status: "verified", decided_at: new Date().toISOString() }).eq("user_id", person.id));
    await denied(table().upsert({ user_id: person.id, provider_reference: ref, mode: "live", consent_version: "v1" }));
    await denied(table().delete().eq("user_id", person.id));
    await denied(person.client.rpc("record_identity_check", outcome(person, ref)));
    await denied(anon.rpc("record_identity_check", outcome(person, ref)));
    await denied(anon.rpc("begin_identity_check", { p_reference: ref, p_mode: "test", p_consent_version: "v1" }));
    assert.equal((await row(person)).status, "pending");
  });

  test("the inputs are checked", async () => {
    for (const bad of [null, "", "has space", "a/b", "x".repeat(256)]) await refuses(begin(person, bad), "invalid");
    for (const bad of [null, "", "other"]) await refuses(begin(person, ref, bad), "invalid");
    for (const bad of [null, "", "x".repeat(41)]) await refuses(begin(person, ref, "test", bad), "invalid");
    assert.equal(await row(person), null);
  });

  test("a borrowed reference does not bring its owner's pass with it", async () => {
    await ok(begin(person, ref));
    await ok(begin(other, ref));
    assert.equal(await ok(record(person, ref)), true);
    assert.equal((await row(other)).status, "pending");
  });

  test("beginning again replaces a pending or failed check and clears the old outcome", async () => {
    await ok(begin(person, ref));
    const second = reference();
    await ok(begin(person, second, "test", "v2"));
    assert.equal((await row(person)).provider_reference, second);
    await ok(record(person, second, FAILED));
    const third = reference();
    await ok(begin(person, third));
    const now = await row(person);
    assert.deepEqual([now.provider_reference, now.status, now.failure_reason, now.decided_at], [third, "pending", null, null]);
  });

  test("a verified check cannot be replaced in its own mode, and can be in the other", async () => {
    await ok(begin(person, ref));
    await ok(record(person, ref));
    await refuses(begin(person, reference()), "conflict");
    await refuses(begin(person, ref), "conflict");
    assert.equal((await row(person)).status, "verified");
    await ok(begin(person, reference(), "live"));
    const now = await row(person);
    assert.deepEqual([now.mode, now.status], ["live", "pending"]);
  });

  test("a repeated begin does not reopen a decided check", async () => {
    await ok(begin(person, ref));
    await ok(record(person, ref, FAILED));
    await ok(begin(person, ref));
    assert.equal((await row(person)).status, "failed");
  });

  test("two requests at once leave one pending row", async () => {
    await Promise.all([ok(begin(person, reference())), ok(begin(person, reference()))]);
    assert.equal((await row(person)).status, "pending");
  });
});

describe("recording an outcome", () => {
  test("the first outcome stands, whatever arrives later", async () => {
    await ok(begin(person, ref));
    assert.equal(await ok(record(person, ref)), true);
    const first = await row(person);
    assert.equal(await ok(record(person, ref)), false);
    assert.equal(await ok(record(person, ref, FAILED)), false);
    assert.deepEqual(await row(person), first);
  });

  test("an old reference, the other mode and a missing person change nothing", async () => {
    await ok(begin(person, ref));
    assert.equal(await ok(record(person, reference())), false);
    assert.equal(await ok(record(person, ref, { p_mode: "live" })), false);
    assert.equal(await ok(record({ id: randomUUID() }, ref)), false);
    assert.equal((await row(person)).status, "pending");
  });

  test("an outcome must be complete", async () => {
    await ok(begin(person, ref));
    for (const bad of [{ p_status: null }, { p_status: "pending" }, { p_status: "failed" }, { p_failure_reason: "other" }]) {
      await refuses(record(person, ref, bad), "invalid");
    }
    const { error } = await record(person, ref, { p_status: "failed", p_failure_reason: "born 1987" });
    assert.equal(error?.code, "23514");
  });

  test("closing an account removes the check", async () => {
    await ok(begin(person, ref));
    assert.ifError((await admin.auth.admin.deleteUser(person.id)).error);
    assert.equal(await row(person), null);
    assert.equal(await ok(record(person, ref)), false);
  });
});

describe("removing a check", () => {
  const remove = (user) => user.client.rpc("remove_identity_check");
  const findings = (user, client = admin) =>
    ok(client.from("under_18_findings").select("mode").eq("user_id", user.id));

  test("works in every state except under 18, and only for the caller", async () => {
    await ok(remove(person));
    await ok(begin(other, reference()));
    const steps = [null, {}, { p_status: "failed", p_failure_reason: "declined" }];
    for (const changes of steps) {
      const next = reference();
      await ok(begin(person, next));
      if (changes) await ok(record(person, next, changes));
      await ok(remove(person));
      assert.equal(await row(person), null);
      assert.equal(await ok(record(person, next)), false);
    }
    assert.equal((await row(other)).status, "pending");
    await denied(anon.rpc("remove_identity_check"));
  });

  test("an under 18 result survives removal, a new check and the other mode", async () => {
    await ok(begin(person, ref));
    await ok(record(person, ref, FAILED));
    await refuses(remove(person), "conflict");
    const second = reference();
    await ok(begin(person, second));
    await refuses(remove(person), "conflict");
    await ok(record(person, second, { p_status: "failed", p_failure_reason: "other" }));
    await refuses(remove(person), "conflict");

    // Switching the row to the other mode lets the row go, and the finding stays.
    const live = reference();
    await ok(begin(person, live, "live"));
    await ok(record(person, live, { p_mode: "live" }));
    await ok(remove(person));
    assert.deepEqual(await findings(person), [{ mode: "test" }]);

    const last = reference();
    await ok(begin(person, last));
    await ok(record(person, last));
    assert.deepEqual(await findings(person), []);
    await ok(remove(person));
  });

  test("removing or replacing a check during processing does not hide an under 18 result", async () => {
    await ok(begin(person, ref));
    await ok(remove(person));
    assert.equal(await ok(record(person, ref, FAILED)), false);
    assert.equal(await row(person), null);
    assert.deepEqual(await findings(person), [{ mode: "test" }]);

    const second = reference();
    await ok(begin(other, ref));
    await ok(begin(other, second));
    for (let delivery = 0; delivery < 2; delivery += 1) {
      assert.equal(await ok(record(other, ref, FAILED)), false);
      assert.deepEqual(await findings(other), [{ mode: "test" }]);
    }
    const now = await row(other);
    assert.deepEqual([now.provider_reference, now.status], [second, "pending"]);
    await refuses(remove(other), "conflict");
  });

  test("only an exact pass clears a finding, and an older failure cannot undo a pass", async () => {
    await ok(begin(person, ref));
    const second = reference();
    await ok(begin(person, second));
    await ok(record(person, ref, FAILED));
    assert.equal(await ok(record(person, ref)), false);
    assert.deepEqual(await findings(person), [{ mode: "test" }]);
    assert.equal(await ok(record(person, second)), true);
    assert.deepEqual(await findings(person), []);
    assert.equal(await ok(record(person, ref, FAILED)), false);
    assert.deepEqual(await findings(person), []);
    assert.equal((await row(person)).status, "verified");
  });

  test("a closed account gains no finding", async () => {
    await ok(begin(person, ref));
    assert.ifError((await admin.auth.admin.deleteUser(person.id)).error);
    assert.equal(await ok(record(person, ref, FAILED)), false);
    assert.deepEqual(await findings(person), []);
  });

  test("a finding is private and cannot be written or cleared by hand", async () => {
    await ok(begin(person, ref));
    await ok(record(person, ref, FAILED));
    assert.deepEqual(await findings(person, person.client), [{ mode: "test" }]);
    assert.deepEqual(await findings(person, other.client), []);
    await denied(anon.from("under_18_findings").select("mode"));
    const table = () => person.client.from("under_18_findings");
    await denied(table().delete().eq("user_id", person.id));
    await denied(table().update({ mode: "live" }).eq("user_id", person.id));
    await denied(table().insert({ user_id: other.id, mode: "test" }));
  });
});

describe("the badge", () => {
  const badge = async (user) => {
    const [seller] = await ok(user.client.rpc("get_public_seller", { p_user_id: person.id }));
    return [seller?.id_check_mode, seller?.id_checked_on];
  };

  test("shows its mode and date once verified, and nothing before", async () => {
    await ok(person.client.from("profiles").insert({ user_id: person.id, local_name: "Alex", suburb: "norwood" }));
    const piece = await ok(
      person.client.from("garments").insert({ user_id: person.id, title: "Coat", category: "outerwear" }).select("id").single()
    );
    await ok(person.client.from("local_listings").insert({
      piece_id: piece.id, seller_id: person.id, status: "live", ask_cents: 5000, category: "outerwear",
      suburb: "norwood", lat: -34.9203, lng: 138.6295
    }));
    assert.deepEqual(await badge(other), [null, null]);
    await ok(begin(person, ref));
    assert.deepEqual(await badge(other), [null, null]);
    await ok(record(person, ref, FAILED));
    assert.deepEqual(await badge(other), [null, null]);
    const again = reference();
    await ok(begin(person, again));
    await ok(record(person, again));
    // 14:00 in UTC is already the next day in Adelaide.
    await ok(admin.from("identity_checks").update({ decided_at: "2026-12-23T14:00:00Z" }).eq("user_id", person.id));
    assert.deepEqual(await badge(other), ["test", "2026-12-24"]);
    const { error } = await anon.rpc("get_public_seller", { p_user_id: person.id });
    assert.equal(error?.code, "42501");
  });

  test("is not shown to somebody with no reason to see the person", async () => {
    await ok(begin(person, ref));
    await ok(record(person, ref));
    assert.deepEqual(await badge(other), [undefined, undefined]);
  });
});
