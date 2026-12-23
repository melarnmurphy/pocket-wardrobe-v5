import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { AuthenticationError } from "@/lib/auth";
import { POST } from "@/app/api/mobile/wardrobe/drafts/accept/route";

const { getRequiredMobileUser, single, rpc } = vi.hoisted(() => ({
  getRequiredMobileUser: vi.fn(),
  single: vi.fn(),
  rpc: vi.fn()
}));

vi.mock("@/lib/auth-mobile", () => ({ getRequiredMobileUser }));

const DRAFT_ID = "22222222-2222-4222-8222-222222222222";
const payload = {
  title: "navy shirt",
  category: "shirt",
  colour: "blue",
  brand: "Draft Brand",
  material: "cotton",
  source_type: "direct_upload",
  retailer: "Draft Shop",
  purchase_price: 149,
  purchase_currency: "AUD",
  crop_path: "user-1/crop.jpg",
  crop_width: 300,
  crop_height: 400,
  metadata: { detector_model: "model-1" }
};

function givenDraft(overrides: Record<string, unknown> = {}, status = "pending") {
  single.mockResolvedValue({
    data: {
      id: DRAFT_ID,
      source_id: "source-1",
      status,
      draft_payload_json: { ...payload, ...overrides },
      garment_sources: {
        storage_path: "user-1/original.jpg",
        source_type: "direct_upload",
        source_metadata_json: { width: 1000, height: 2000 }
      }
    },
    error: null
  });
}

function accept(body: Record<string, unknown> = {}) {
  return POST(
    new NextRequest("https://garderobe.test/api/mobile/wardrobe/drafts/accept", {
      method: "POST",
      body: JSON.stringify({ draft_id: DRAFT_ID, title: "My shirt", category: "shirt", ...body })
    })
  );
}

describe("accepting a draft from the phone app", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    const query = { select: () => query, eq: () => query, single };
    getRequiredMobileUser.mockResolvedValue({ user: { id: "user-1" }, supabase: { from: () => query, rpc } });
    rpc.mockResolvedValue({ data: "garment-1", error: null });
    givenDraft();
  });

  it("saves everything on the draft in one transaction, with the person's corrections", async () => {
    const response = await accept({ brand: "My Brand", notes: "gift" });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ garment_id: "garment-1" });
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(rpc).toHaveBeenCalledWith(
      "accept_garment_draft",
      expect.objectContaining({
        p_user_id: "user-1",
        p_title: "My shirt",
        p_brand: "My Brand",
        p_material: "cotton",
        p_description: "gift",
        p_retailer: "Draft Shop",
        p_purchase_price: 149,
        p_purchase_currency: "AUD",
        p_price_source: "manual",
        p_colour_family: "blue",
        p_image_type: "cropped",
        p_image_path: "user-1/crop.jpg",
        p_image_width: 300,
        p_extraction_metadata: expect.objectContaining({ detector_model: "model-1", source_id: "source-1" })
      })
    );
  });

  it.each([undefined, null, "", "  ", "unknown"])("keeps a price of %o unknown", async (purchase_price) => {
    givenDraft({ purchase_price });
    await accept();

    expect(rpc.mock.calls[0][1]).toMatchObject({ p_purchase_price: null, p_price_source: null });
  });

  it("uses the original photo when the draft has no crop", async () => {
    givenDraft({ crop_path: null });
    await accept();

    expect(rpc.mock.calls[0][1]).toMatchObject({
      p_image_type: "original",
      p_image_path: "user-1/original.jpg",
      p_image_width: 1000
    });
  });

  it("answers 400 for an invalid request", async () => {
    expect((await accept({ title: "" })).status).toBe(400);
  });

  it("answers 401 without a session", async () => {
    getRequiredMobileUser.mockRejectedValue(new AuthenticationError());
    expect((await accept()).status).toBe(401);
  });

  it("answers 404 for a draft that is not there", async () => {
    single.mockResolvedValue({ data: null, error: { message: "no rows" } });
    expect((await accept()).status).toBe(404);
  });

  it("answers 409 for a reviewed draft, including one reviewed at the same moment", async () => {
    givenDraft({}, "confirmed");
    expect((await accept()).status).toBe(409);
    expect(rpc).not.toHaveBeenCalled();

    givenDraft();
    rpc.mockResolvedValue({ data: null, error: { message: "draft not found or already reviewed" } });
    expect((await accept()).status).toBe(409);
  });

  it("answers 500 when the save fails", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "insert failed" } });
    expect((await accept()).status).toBe(500);
  });
});
