import type { WardrobeActionState } from "@/lib/domain/wardrobe/action-state";

export type WardrobeAction = (
  state: WardrobeActionState,
  formData: FormData
) => Promise<WardrobeActionState>;

export type WardrobeCollection = {
  id: string;
  name: string;
  kind: string;
  garmentIds: string[];
};
