import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const USER_ID = "22222222-2222-4222-8222-222222222222";
const SIGNAL_IDS = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => `33333333-3333-4333-8333-33333333333${n}`);
const GARMENTS = SIGNAL_IDS.map((id, index) => ({ id, updated_at: "2026-12-01", title: `secret piece ${index}` }));

const { createEmbeddings, clientOptions, rpc, upsert } = vi.hoisted(() => ({
  createEmbeddings: vi.fn(),
  clientOptions: vi.fn(),
  rpc: vi.fn(),
  upsert: vi.fn()
}));

vi.mock("openai", () => ({
  default: class {
    embeddings = { create: createEmbeddings };
    constructor(options: unknown) {
      clientOptions(options);
    }
  }
}));
vi.mock("@/lib/env", () => ({ getServerEnv: () => ({ OPENAI_API_KEY: "sk-test" }) }));
vi.mock("@/lib/auth", () => ({ getRequiredUser: vi.fn() }));
vi.mock("@/lib/domain/wardrobe/service", () => ({ listWardrobeGarments: async () => GARMENTS }));
vi.mock("@/lib/domain/account/service", () => ({ getAccountProfile: async () => ({ preferred_location: null }) }));
vi.mock("../matching", () => ({
  computeUserTrendMatches: () =>
    SIGNAL_IDS.map((trend_signal_id) => ({
      trend_signal_id,
      match_type: "missing_piece",
      score: 0.2,
      reasoning_json: {}
    }))
}));
vi.mock("@/lib/supabase/server", () => {
  const empty = { data: [], error: null };
  const query = {
    select: () => query,
    eq: () => query,
    in: () => query,
    order: () => query,
    limit: () => query,
    maybeSingle: async () => ({ data: null, error: null }),
    then: (resolve: (value: typeof empty) => unknown) => resolve(empty),
    upsert
  };
  return { createClient: async () => ({ from: () => query, rpc }) };
});

const similar = (id: string) => ({ data: [{ id, similarity: 0.8 }], error: null });
const logged = () => JSON.stringify(vi.mocked(console.error).mock.calls);

async function loadMatches() {
  const { getUserTrendMatches } = await import("../service");
  return getUserTrendMatches(USER_ID);
}

describe("matching trends by meaning", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.resetAllMocks();
    vi.useFakeTimers();
    vi.spyOn(console, "error").mockImplementation(() => {});
    upsert.mockResolvedValue({ error: null });
    createEmbeddings.mockResolvedValue({ data: GARMENTS.map((_garment, index) => ({ embedding: [index] })) });
    rpc.mockImplementation(async (_name, { query_embedding }) => similar(SIGNAL_IDS[query_embedding[0]]));
  });

  afterEach(() => vi.useRealTimers());

  it("asks about at most six garments at once, and saves the upgraded matches", async () => {
    let active = 0;
    let most = 0;
    rpc.mockImplementation(async (_name, { query_embedding }) => {
      most = Math.max(most, ++active);
      await Promise.resolve();
      active--;
      return similar(SIGNAL_IDS[query_embedding[0]]);
    });

    const matches = await loadMatches();

    expect(most).toBe(6);
    expect(matches.map((match) => match.trend_signal_id)).toEqual(SIGNAL_IDS);
    expect(matches.every((match) => match.match_type === "exact_match")).toBe(true);
    expect(upsert).toHaveBeenCalledTimes(1);
    expect(clientOptions.mock.calls[0][0]).toMatchObject({ timeout: 8_000, maxRetries: 0 });
  });

  it("keeps the first garment's result when two garments match a trend equally", async () => {
    // The first garment answers last, so the order must come from the wardrobe.
    rpc.mockImplementation(async (_name, { query_embedding: [index] }) => {
      for (let turn = index; turn < 8; turn++) await Promise.resolve();
      return { data: [{ id: SIGNAL_IDS[0], similarity: 0.8 + index / 10_000 }], error: null };
    });

    const [match] = await loadMatches();
    expect(match.reasoning_json).toMatchObject({ similarity: 0.8 });
  });

  it("returns the basic matches unsaved when the key is refused, without logging the key or the wardrobe", async () => {
    createEmbeddings.mockRejectedValue(
      Object.assign(new Error("Incorrect API key provided: sk-test"), { status: 401, code: "invalid_api_key" })
    );

    const matches = await loadMatches();

    expect(matches).toHaveLength(SIGNAL_IDS.length);
    expect(matches.every((match) => match.match_type === "missing_piece")).toBe(true);
    expect(upsert).not.toHaveBeenCalled();
    expect(logged()).toContain("invalid_api_key");
    expect(logged()).not.toMatch(/sk-test|secret piece/);
  });

  it("returns the basic matches when one database match fails", async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { code: "57014", message: "timeout" } });

    expect((await loadMatches()).every((match) => match.match_type === "missing_piece")).toBe(true);
    expect(upsert).not.toHaveBeenCalled();
    expect(logged()).toContain("57014");
  });

  it("waits before it tries a failed service again, then recovers", async () => {
    createEmbeddings.mockRejectedValueOnce(new Error("network"));

    await loadMatches();
    await loadMatches();
    expect(createEmbeddings).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(5 * 60 * 1000);
    const matches = await loadMatches();
    expect(createEmbeddings).toHaveBeenCalledTimes(2);
    expect(matches.every((match) => match.match_type === "exact_match")).toBe(true);
    expect(upsert).toHaveBeenCalledTimes(1);
  });
});
