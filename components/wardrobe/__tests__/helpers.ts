import { vi } from "vitest";
import type { WardrobeAction } from "@/components/wardrobe/types";
import type { WardrobeActionState } from "@/lib/domain/wardrobe/action-state";
import { garmentRow } from "@/lib/domain/wardrobe/__tests__/helpers/fake-supabase";
import type { GarmentDetail, GarmentListItem } from "@/lib/domain/wardrobe/service";

export const COAT_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

export const makePiece = (overrides: Record<string, unknown> = {}) =>
  ({
    ...garmentRow({ id: COAT_ID, user_id: "user-1", title: "Camel coat", category: "coat" }),
    availability: "wearable",
    preview_url: "https://example.com/coat.png",
    ...overrides
  }) as unknown as GarmentListItem;

export const makeDetail = (overrides: Record<string, unknown> = {}) =>
  ({
    ...makePiece(),
    images: [],
    recent_wear_events: [],
    three_d_assets: [],
    extraction_metadata_json: {},
    ...overrides
  }) as unknown as GarmentDetail;

/** An action that always answers the same way, and records what it was sent. */
export function answering(result: Partial<WardrobeActionState>) {
  return vi.fn<WardrobeAction>(async () => ({ message: null, status: "success", ...result }) as WardrobeActionState);
}

export const sentTo = (action: ReturnType<typeof answering>, call = 0) => action.mock.calls[call][1] as FormData;
