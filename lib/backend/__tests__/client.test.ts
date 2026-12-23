import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const getSession = vi.fn();
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ auth: { getSession } }) }));
vi.mock("@/lib/observability/logger", () => ({ logger: { error: vi.fn() } }));

import * as backend from "@/lib/backend";

const ID = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";
const fetchMock = vi.fn();

const LISTING = {
  id: ID,
  piece_id: OTHER,
  seller_id: OTHER,
  status: "live",
  ask_cents: 6000,
  currency: "AUD",
  negotiable: true,
  title: "Linen blazer",
  brand: null,
  condition: "good",
  description: "",
  category: "outerwear",
  subcategory: null,
  size: "10",
  suburb: "Norwood",
  wear_count: null,
  photo_urls: ["https://photos.test/a.jpg?token=t"],
  listed_at: null
};

const HANDOVER = {
  id: ID,
  place_name: "Norwood Town Hall",
  place_suburb: "Norwood",
  place_note: null,
  at: "2030-01-01T00:00:00Z",
  proposed_by: OTHER,
  proposed_by_me: false,
  state: "proposed",
  payment_method: null,
  paid_cents: null,
  buyer_confirmed: false,
  seller_confirmed: false,
  confirmed_by_me: false,
  completed_at: null,
  no_show_by: null
};

const THREAD = {
  thread: {
    id: ID,
    state: "open",
    my_role: "seller",
    is_closed: false,
    takes_messages: true,
    can_release: false,
    last_message_at: "2026-12-23T00:00:00Z",
    created_at: "2026-12-23T00:00:00Z"
  },
  listing: {
    id: ID,
    title: "Linen blazer",
    photo_url: null,
    status: "live",
    ask_cents: 6000,
    agreed_price_cents: null,
    sold_for_cents: null
  },
  counterpart: {
    id: OTHER,
    name: "Alex",
    suburb: null,
    completed_handovers: null,
    no_shows: null,
    member_since: null,
    id_checked_on: null,
    id_check_mode: null
  },
  messages: [],
  handover: { ...HANDOVER, state: "agreed" },
  suggested_handover: HANDOVER
};

const GUIDE = {
  basis: "insufficient",
  low_cents: null,
  high_cents: null,
  sample_size: 0,
  ask_position: null,
  reasons: [],
  paid_cents: null,
  wear_count: 0,
  cost_per_wear_cents: null
};

const NEARBY = {
  listings: [{ ...LISTING, distance_km: 2.5 }],
  suburbs: [],
  centre: null,
  radius_km: 10,
  total: 60,
  next_offset: 49
};
const DETAIL = {
  listing: LISTING,
  seller: null,
  my_thread_id: null,
  is_mine: false,
  removed_after_report: false,
  editing: null
};
const MY_DETAIL = {
  ...DETAIL,
  is_mine: true,
  editing: { photos: [{ uri: `${OTHER}/a.jpg`, url: null }], show_wear_count: false }
};
const MINE = {
  listings: [{ ...LISTING, agreed_price_cents: 5000, sold_for_cents: null, removed_after_report: false }],
  total: 3,
  next_offset: 1
};
const NORWOOD = { name: "Norwood", postcode: "5067", lat: -34.9203, lng: 138.6295 };
const PLAN = { place_name: "Hall", place_suburb: "Norwood", at: "2030-01-01T00:00:00Z" };

function reply(status: number, body?: unknown) {
  fetchMock.mockResolvedValueOnce(
    new Response(body === undefined ? null : JSON.stringify(body), { status })
  );
}

function lastRequest() {
  const [url, init] = fetchMock.mock.lastCall as [URL, RequestInit];
  return { path: `${url.pathname}${url.search}`, origin: url.origin, init };
}

beforeEach(() => {
  vi.stubEnv("BACKEND_URL", "http://backend.test");
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
  getSession.mockResolvedValue({ data: { session: { access_token: "user-token" } } });
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("routes", () => {
  type Route = [name: string, call: () => Promise<unknown>, request: string, body: unknown, result: unknown];

  const routes: Route[] = [
    ["searchSuburbs", () => backend.searchSuburbs("nor wood"), "GET /v1/suburbs?q=nor+wood", undefined, []],
    [
      "searchNearbyListings",
      () => backend.searchNearbyListings({ radius_km: 10, sort: "price", size: undefined, suburb: "St Peters", limit: 1, offset: 48 }),
      "GET /v1/listings/nearby?radius_km=10&sort=price&suburb=St+Peters&limit=1&offset=48",
      undefined,
      NEARBY
    ],
    [
      "createListing",
      () => backend.createListing({ garment_id: ID, ask_cents: 6000, condition: "good" }),
      "POST /v1/listings",
      { garment_id: ID, ask_cents: 6000, condition: "good" },
      { id: ID }
    ],
    ["getListing", () => backend.getListing(ID), `GET /v1/listings/${ID}`, undefined, DETAIL],
    ["getListing for the seller", () => backend.getListing(ID), `GET /v1/listings/${ID}`, undefined, MY_DETAIL],
    [
      "listMyListings",
      () => backend.listMyListings({ status: ["live", "handover arranged"], limit: 1 }),
      "GET /v1/listings/mine?status=live&status=handover+arranged&limit=1",
      undefined,
      MINE
    ],
    ["setMySuburb", () => backend.setMySuburb("norwood"), "PUT /v1/profile/suburb", { suburb: "norwood" }, NORWOOD],
    [
      "getPriceGuide",
      () => backend.getPriceGuide({ garment_id: ID, ask_cents: 0 }),
      `GET /v1/price-guide?garment_id=${ID}&ask_cents=0`,
      undefined,
      GUIDE
    ],
    [
      "getIdentityCheck",
      () => backend.getIdentityCheck(),
      "GET /v1/identity/check",
      undefined,
      { available: true, status: "failed", failure_reason: "document_expired", checked_on: null, mode: "test" }
    ],
    [
      "startIdentityCheck",
      () => backend.startIdentityCheck("2026-12-23"),
      "POST /v1/identity/checks",
      { consent_version: "2026-12-23" },
      { url: "https://verify.stripe.test/start/a" }
    ],
    ["listThreads", () => backend.listThreads(), "GET /v1/threads", undefined, []],
    [
      "startThread",
      () => backend.startThread({ listing_id: ID, message: "Hi" }),
      "POST /v1/threads",
      { listing_id: ID, message: "Hi" },
      { id: OTHER }
    ],
    [
      "startThread with an offer",
      () => backend.startThread({ listing_id: ID, offer_cents: 5000, idempotency_key: OTHER }),
      "POST /v1/threads",
      { listing_id: ID, offer_cents: 5000, idempotency_key: OTHER },
      { id: OTHER }
    ],
    ["getThread", () => backend.getThread(ID), `GET /v1/threads/${ID}`, undefined, THREAD],
    [
      "sendMessage",
      () => backend.sendMessage(ID, "Hi"),
      `POST /v1/threads/${ID}/messages`,
      { body: "Hi" },
      { id: OTHER }
    ],
    [
      "sendMessage with a key",
      () => backend.sendMessage(ID, "Hi", OTHER),
      `POST /v1/threads/${ID}/messages`,
      { body: "Hi", idempotency_key: OTHER },
      { id: OTHER }
    ],
    [
      "makeOffer",
      () => backend.makeOffer(ID, { offer_cents: 5000 }),
      `POST /v1/threads/${ID}/offers`,
      { offer_cents: 5000 },
      { id: OTHER }
    ],
    ["markThreadRead", () => backend.markThreadRead(ID), `POST /v1/threads/${ID}/read`, undefined, { count: 2 }],
    [
      "proposeHandover",
      () => backend.proposeHandover(ID, PLAN),
      `POST /v1/threads/${ID}/handovers`,
      PLAN,
      { id: OTHER }
    ],
    [
      "rescheduleHandover",
      () => backend.rescheduleHandover(ID, PLAN),
      `POST /v1/handovers/${ID}/reschedule`,
      PLAN,
      { id: OTHER }
    ],
    [
      "confirmHandover",
      () => backend.confirmHandover(ID, { payment_method: "cash", paid_cents: 5000 }),
      `POST /v1/handovers/${ID}/confirm`,
      { payment_method: "cash", paid_cents: 5000 },
      { state: "completed" }
    ],
    ["listBlocks", () => backend.listBlocks(), "GET /v1/blocks", undefined, []]
  ];

  it.each(routes)("%s sends the contract's request and returns the body", async (_, call, request, body, result) => {
    reply(200, result);
    await expect(call()).resolves.toEqual(result);
    const { path, init } = lastRequest();
    expect(`${init.method} ${path}`).toBe(request);
    expect(init.body === undefined ? undefined : JSON.parse(init.body as string)).toEqual(body);
  });

  it.each([
    ["updateListing", () => backend.updateListing(ID, { ask_cents: 1 }), `PATCH /v1/listings/${ID}`],
    ["withdrawListing", () => backend.withdrawListing(ID), `POST /v1/listings/${ID}/withdraw`],
    ["reportListing", () => backend.reportListing(ID, "fake"), `POST /v1/listings/${ID}/report`],
    [
      "releaseReservation",
      () => backend.releaseReservation(ID),
      `POST /v1/threads/${ID}/release`
    ],
    ["acceptOffer", () => backend.acceptOffer(ID), `POST /v1/offers/${ID}/accept`],
    ["declineOffer", () => backend.declineOffer(ID), `POST /v1/offers/${ID}/decline`],
    ["withdrawOffer", () => backend.withdrawOffer(ID), `POST /v1/offers/${ID}/withdraw`],
    ["agreeHandover", () => backend.agreeHandover(ID), `POST /v1/handovers/${ID}/agree`],
    ["declineHandover", () => backend.declineHandover(ID), `POST /v1/handovers/${ID}/decline`],
    ["cancelHandover", () => backend.cancelHandover(ID), `POST /v1/handovers/${ID}/cancel`],
    ["reportNoShow", () => backend.reportNoShow(ID), `POST /v1/handovers/${ID}/no-show`],
    ["removeIdentityCheck", () => backend.removeIdentityCheck(), "DELETE /v1/identity/check"],
    ["blockUser", () => backend.blockUser(ID), `PUT /v1/blocks/${ID}`],
    ["unblockUser", () => backend.unblockUser(ID), `DELETE /v1/blocks/${ID}`]
  ])("%s accepts an empty reply", async (_, call, request) => {
    reply(204);
    await expect(call()).resolves.toBeUndefined();
    const { path, init } = lastRequest();
    expect(`${init.method} ${path}`).toBe(request);
  });
});

describe("requests", () => {
  it("carries the signed-in person's token to the configured address", async () => {
    reply(200, []);
    await backend.listThreads();
    const { origin, init } = lastRequest();
    const headers = new Headers(init.headers);
    expect(origin).toBe("http://backend.test");
    expect(headers.get("authorization")).toBe("Bearer user-token");
    expect(headers.get("x-request-id")).toMatch(/^[\w-]{8,64}$/);
    expect(init).toMatchObject({ redirect: "error", cache: "no-store" });
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it("does not call the API without a session", async () => {
    getSession.mockResolvedValue({ data: { session: null } });
    await expect(backend.listThreads()).rejects.toMatchObject({ code: "unauthenticated", status: 401 });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("refuses an ID that could change the path", async () => {
    await expect(backend.getListing("../blocks")).rejects.toMatchObject({ code: "not_found" });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("failures", () => {
  it("passes on the API's own code and message", async () => {
    reply(409, { error: { code: "conflict", message: "This piece is being held for someone else." } });
    const error = await backend.makeOffer(ID, { offer_cents: 1 }).catch((caught: unknown) => caught);
    expect(backend.isBackendError(error, "conflict")).toBe(true);
    expect(backend.isBackendError(error, "forbidden")).toBe(false);
    expect(error).toMatchObject({ status: 409, message: "This piece is being held for someone else." });
  });

  it.each(["age_check_required", "age_restricted"] as const)("tells a screen about %s", async (code) => {
    reply(403, { error: { code, message: "Local buying and selling is for adults." } });
    const error = await backend.sendMessage(ID, "Hi").catch((caught: unknown) => caught);
    expect(backend.isBackendError(error, code)).toBe(true);
    expect(backend.isBackendError(error, "forbidden")).toBe(false);
  });

  it.each([
    ["a proxy's page", () => fetchMock.mockResolvedValueOnce(new Response("<h1>nginx</h1>", { status: 502 }))],
    ["a timeout", () => fetchMock.mockRejectedValueOnce(new DOMException("slow", "TimeoutError"))],
    ["an unexpected shape", () => reply(200, [{ id: "secret detail" }])]
  ])("hides the details of %s", async (_, arrange) => {
    arrange();
    await expect(backend.listThreads()).rejects.toMatchObject({
      name: "BackendError",
      code: "unavailable",
      message: "Garderobe could not be reached just now. Please try again shortly."
    });
  });
});

describe("configuration", () => {
  it.each(["http://backend.test/inner", "http://backend.test/inner/"])("keeps the path in %s", async (address) => {
    vi.stubEnv("BACKEND_URL", address);
    reply(200, []);
    await backend.listThreads();
    expect(lastRequest().path).toBe("/inner/v1/threads");
  });

  it("uses the local address only outside production", async () => {
    vi.stubEnv("BACKEND_URL", "");
    reply(200, []);
    await backend.listThreads();
    expect(lastRequest().origin).toBe("http://localhost:8001");

    vi.stubEnv("NODE_ENV", "production");
    await expect(backend.listThreads()).rejects.toThrow("BACKEND_URL");
  });
});
