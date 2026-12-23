import { beforeEach, describe, expect, it, vi } from "vitest";
import { copyWardrobePhoto, uploadListingPhoto } from "@/app/local/list/[garmentId]/photo-upload";

const upload = vi.hoisted(() => vi.fn(async () => ({ error: null })));
const redrawPhoto = vi.hoisted(() => vi.fn());
vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: { getUser: async () => ({ data: { user: { id: "u1" } }, error: null }) },
    storage: { from: () => ({ upload }) }
  })
}));
vi.mock("@/lib/ui/photo", async (original) => ({ ...(await original<object>()), redrawPhoto }));

const redrawn = new Blob(["redrawn"], { type: "image/jpeg" });

beforeEach(() => {
  vi.clearAllMocks();
  redrawPhoto.mockResolvedValue({ blob: redrawn, width: 1, height: 1 });
});

describe("a listing photo", () => {
  it("is stored as the redrawn copy, which carries no location", async () => {
    await uploadListingPhoto("g1", new Blob(["with location"], { type: "image/jpeg" }));
    expect(upload).toHaveBeenCalledWith(expect.stringMatching(/^u1\/local-listing\/g1\/.+\.jpg$/), redrawn, expect.anything());
  });

  it("is redrawn when it comes from the wardrobe too", async () => {
    vi.stubGlobal("fetch", async () => new Response("with location"));
    await copyWardrobePhoto("g1", "https://photos.test/a.jpg");
    vi.unstubAllGlobals();
    expect(redrawPhoto).toHaveBeenCalledOnce();
    expect(upload).toHaveBeenCalledWith(expect.any(String), redrawn, expect.anything());
  });
});
