import { describe, expect, it, vi } from "vitest";
import type { ServiceContext } from "@/lib/domain/service-context";
import { createFakeSupabase } from "@/lib/domain/wardrobe/__tests__/helpers/fake-supabase";

// A batch or mobile request has no cookie session, so reading one fails.
vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => {
    throw new Error("There is no cookie session.");
  })
}));
vi.mock("@/lib/auth", () => ({
  getRequiredUser: vi.fn(async () => {
    throw new Error("There is no cookie session.");
  })
}));

const MATCH = {
  id: "22222222-2222-4222-8222-222222222222",
  title: "Navy blazer",
  category: "blazer",
  similarity: 0.97
};

function setUp() {
  const fake = createFakeSupabase({
    tables: {
      "rpc:match_garments_by_embedding": [MATCH],
      garment_drafts: [{ id: "draft-1", user_id: "user-1", draft_payload_json: { title: "Blazer" } }]
    }
  });
  return { fake, ctx: { supabase: fake.client, userId: "user-1" } as unknown as ServiceContext };
}

describe("findSimilarGarments", () => {
  it("uses the service context when one is supplied", async () => {
    const { fake, ctx } = setUp();
    const { findSimilarGarments } = await import("@/lib/domain/ingestion/duplicates");

    await expect(findSimilarGarments([0.1, 0.2], { ctx })).resolves.toEqual(MATCH);
    expect(fake.rpcCalls[0].args).toMatchObject({ match_user_id: "user-1", match_threshold: 0.92 });
  });
});
