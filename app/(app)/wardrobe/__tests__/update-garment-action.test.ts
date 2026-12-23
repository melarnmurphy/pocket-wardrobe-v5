import { beforeEach, describe, expect, it, vi } from "vitest";
import { wardrobeActionState } from "@/lib/domain/wardrobe/action-state";

const updateGarment = vi.fn();
const getGarmentUsageBlockers = vi.fn();

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/domain/wardrobe/service", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/domain/wardrobe/service")>()),
  updateGarment: (...args: unknown[]) => updateGarment(...args),
  getGarmentUsageBlockers: (...args: unknown[]) => getGarmentUsageBlockers(...args)
}));

const GARMENT = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

function form(fields: Record<string, string>) {
  const formData = new FormData();
  formData.set("garment_id", GARMENT);
  for (const [key, value] of Object.entries(fields)) formData.set(key, value);
  return formData;
}

beforeEach(() => vi.clearAllMocks());

describe("updateGarmentAction", () => {
  it("passes on only the fields the form sent", async () => {
    const { updateGarmentAction } = await import("@/app/wardrobe/actions");
    const result = await updateGarmentAction(
      wardrobeActionState,
      form({ category: "blazer", title: "Black blazer", brand: "" })
    );

    expect(result.status).toBe("success");
    const [, values, options] = updateGarment.mock.calls[0];
    const sent = Object.fromEntries(
      Object.entries(values as Record<string, unknown>).filter(([, value]) => value !== undefined)
    );
    expect(sent).toEqual({
      garment_id: GARMENT,
      category: "blazer",
      title: "Black blazer",
      brand: null,
      seasonality: []
    });
    expect(options).toEqual({ primaryColourFamily: undefined });
  });

  it("clears a price and a colour that the form sent empty", async () => {
    const { updateGarmentAction } = await import("@/app/wardrobe/actions");
    await updateGarmentAction(
      wardrobeActionState,
      form({ category: "blazer", purchase_price: "", primary_colour_family: "" })
    );

    const [, values, options] = updateGarment.mock.calls[0];
    expect(values.purchase_price).toBeNull();
    expect(options).toEqual({ primaryColourFamily: null });
  });
});

describe("deleteGarmentAction", () => {
  it("asks for the listing to be withdrawn when the piece is for sale", async () => {
    getGarmentUsageBlockers.mockResolvedValue({ activeOutfitCount: 0, activeListingId: "listing-1" });
    const { deleteGarmentAction } = await import("@/app/wardrobe/actions");
    const result = await deleteGarmentAction(wardrobeActionState, form({}));

    expect(result.status).toBe("blocked");
    expect(result.message).toMatch(/withdraw the listing/i);
  });
});
