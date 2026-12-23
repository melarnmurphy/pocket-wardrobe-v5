import { describe, expect, it, vi } from "vitest";
import { completeSignIn, decideDestination } from "@/lib/domain/auth/destination";

describe("decideDestination", () => {
  it("honours the requested page, even before onboarding is finished", () => {
    expect(decideDestination({ requested: "/local/1", onboardingCompleted: false, hasGarments: false })).toBe("/local/1");
  });

  it("opens the wardrobe once onboarding is finished", () => {
    expect(decideDestination({ requested: null, onboardingCompleted: true, hasGarments: false })).toBe("/wardrobe");
  });

  it("opens the wardrobe for someone with garments who never pressed the last button", () => {
    expect(decideDestination({ requested: null, onboardingCompleted: false, hasGarments: true })).toBe("/wardrobe");
  });

  it("opens onboarding for someone new", () => {
    expect(decideDestination({ requested: null, onboardingCompleted: false, hasGarments: false })).toBe("/onboarding");
  });
});

type Result = { data: unknown; error: { message: string } | null };

function fakeSupabase(options: { profile?: Result; garments?: Result; seed?: Result }) {
  const upsert = vi.fn(async () => options.seed ?? { data: null, error: null });
  const from = vi.fn((table: string) => {
    if (table === "profiles") {
      return {
        upsert,
        select: () => ({ eq: () => ({ maybeSingle: async () => options.profile ?? { data: null, error: null } }) })
      };
    }
    return {
      select: () => ({
        eq: () => ({ is: () => ({ limit: async () => options.garments ?? { data: [], error: null } }) })
      })
    };
  });
  return { client: { from } as never, from, upsert };
}

describe("completeSignIn", () => {
  const user = { id: "user-1", user_metadata: {} };

  it("does not query anything when a specific page was requested", async () => {
    const { client, from } = fakeSupabase({});
    await expect(completeSignIn(client, user, "/outfits")).resolves.toBe("/outfits");
    expect(from).not.toHaveBeenCalled();
  });

  it("falls through to the usual decision when the requested page is unsafe", async () => {
    const { client } = fakeSupabase({
      profile: { data: { onboarding_completed_at: "2026-01-01T00:00:00Z" }, error: null }
    });
    await expect(completeSignIn(client, user, "//evil.com")).resolves.toBe("/wardrobe");
  });

  it("sends someone new to onboarding", async () => {
    const { client } = fakeSupabase({});
    await expect(completeSignIn(client, user, "/wardrobe")).resolves.toBe("/onboarding");
  });

  it("opens the wardrobe rather than failing sign-in when the lookup fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { client } = fakeSupabase({ profile: { data: null, error: { message: "offline" } } });
    await expect(completeSignIn(client, user, null)).resolves.toBe("/wardrobe");
  });

  it("seeds the sign-up name, ignores an unchecked suburb, and leaves a profile that already exists alone", async () => {
    const { client, upsert } = fakeSupabase({});
    await completeSignIn(client, { id: "user-1", user_metadata: { local_name: "Mia", suburb: "norwood" } }, null);
    expect(upsert).toHaveBeenCalledWith(
      { user_id: "user-1", local_name: "Mia" },
      { onConflict: "user_id", ignoreDuplicates: true }
    );
  });
});
