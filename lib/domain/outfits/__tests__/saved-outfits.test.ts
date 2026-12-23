import { beforeEach, describe, expect, it, vi } from "vitest";

const { rows, signGarmentImagePaths } = vi.hoisted(() => ({
  rows: { data: [] as unknown[] },
  signGarmentImagePaths: vi.fn()
}));
vi.mock("@/lib/domain/wardrobe/signed-urls", () => ({ signGarmentImagePaths }));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));
vi.mock("@/lib/auth", () => ({ getRequiredUser: vi.fn() }));

import { listSavedOutfits } from "@/lib/domain/outfits/service";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const image = (n: number, image_type: string, storage_path: string) => ({
  id: id(n),
  image_type,
  storage_path,
  created_at: "2026-12-01T00:00:00+00:00"
});
const item = (n: number, garment_images: unknown[]) => ({
  id: id(n),
  outfit_id: id(1),
  garment_id: id(n + 100),
  role: "top",
  garment: { id: id(n + 100), title: "shirt", category: "tops", preferred_feature_image_id: null, garment_images }
});

const query = {
  select: () => query,
  eq: () => query,
  order: async () => ({ data: rows.data, error: null })
};
const supabase = { from: () => query } as never;

beforeEach(() => vi.clearAllMocks());

describe("listSavedOutfits", () => {
  it("gives each piece its photo, signing all of them once", async () => {
    signGarmentImagePaths.mockResolvedValue(new Map([["u/a.png", "https://signed/a"]]));
    rows.data = [
      { id: id(1), user_id: id(9), title: "dinner", source_type: "manual", items: [item(2, [image(3, "cutout", "u/a.png")]), item(4, [])] }
    ];

    const [outfit] = await listSavedOutfits({ supabase, userId: id(9) });

    expect(outfit.items.map(({ garment }) => garment.preview_url ?? null)).toEqual(["https://signed/a", null]);
    expect(signGarmentImagePaths).toHaveBeenCalledTimes(1);
    expect(signGarmentImagePaths).toHaveBeenCalledWith(supabase, id(9), ["u/a.png"]);
  });
});
