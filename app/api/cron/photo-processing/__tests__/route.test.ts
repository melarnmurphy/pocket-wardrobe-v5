import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";

const rpc = vi.hoisted(() => vi.fn());
vi.mock("@/lib/env", () => ({ getServerEnv: () => ({ CRON_SECRET: "cron-secret" }) }));
vi.mock("@/lib/supabase/service", () => ({ createServiceClient: () => ({ rpc }) }));
vi.mock("@/lib/domain/ingestion/service", () => ({}));
vi.mock("@/lib/domain/entitlements/service", () => ({}));

import { POST } from "../route";

const call = (secret: string) =>
  POST(
    new NextRequest("https://garderobe.example/api/cron/photo-processing", {
      method: "POST",
      headers: { "x-cron-secret": secret }
    })
  );

describe("POST /api/cron/photo-processing", () => {
  it("answers the database scheduler, which sends POST", async () => {
    rpc.mockResolvedValue({ data: null, error: null });
    const response = await call("cron-secret");
    expect(response.status).toBe(200);
    expect(rpc).toHaveBeenCalledWith("claim_photo_batch_item");
  });

  it("refuses a caller without the secret", async () => {
    expect((await call("wrong")).status).toBe(401);
  });
});
