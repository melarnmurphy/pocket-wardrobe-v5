import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { createFakeSupabase, garmentRow } from "@/lib/domain/wardrobe/__tests__/helpers/fake-supabase";

let fake: ReturnType<typeof createFakeSupabase>;
const createNotification = vi.fn();

vi.mock("@/lib/supabase/service", () => ({ createServiceClient: () => fake.client }));
vi.mock("@/lib/env", () => ({ getServerEnv: () => ({ CRON_SECRET: "secret" }) }));
vi.mock("@/lib/domain/notifications/service", () => ({ createNotification }));

describe("wear reminder", () => {
  beforeEach(() => createNotification.mockReset());

  it("skips deleted and seasonally stored pieces", async () => {
    fake = createFakeSupabase({
      tables: {
        garments: [
          garmentRow({ id: "in-wardrobe", user_id: "user-1" }),
          garmentRow({ id: "deleted", user_id: "user-1", deleted_at: "2026-12-01T00:00:00Z" }),
          garmentRow({ id: "stored", user_id: "user-1", seasonally_stored_at: "2026-12-01T00:00:00Z" })
        ],
        app_notifications: []
      }
    });
    const { POST } = await import("@/app/api/cron/wear-reminder/route");

    await POST(
      new NextRequest("https://garderobe.test/api/cron/wear-reminder", {
        method: "POST",
        headers: { authorization: "Bearer secret" }
      })
    );

    expect(createNotification.mock.calls.map(([input]) => input.subjectId)).toEqual(["in-wardrobe"]);
  });
});
