"use client";

import { useOptimistic, useTransition } from "react";
import type { WardrobeAction } from "@/components/wardrobe/types";
import { wardrobeActionState } from "@/lib/domain/wardrobe/action-state";
import type { GarmentListItem } from "@/lib/domain/wardrobe/service";
import { showAppToast } from "@/lib/ui/app-toast";

/** Marks a favourite at once, and goes back to what is saved if the save fails. */
export function useFavourite(garment: GarmentListItem, action: WardrobeAction) {
  const saved = (garment.favourite_score ?? 0) > 0;
  const [isFavourite, setIsFavourite] = useOptimistic(saved);
  const [isPending, startTransition] = useTransition();

  const toggle = () => {
    if (isPending) return;
    startTransition(async () => {
      setIsFavourite(!saved);
      const formData = new FormData();
      formData.set("garment_id", garment.id as string);
      const result = await action(wardrobeActionState, formData);
      showAppToast(
        result.status === "success"
          ? { message: saved ? "Removed from favourites." : "Added to favourites.", tone: "success" }
          : { message: result.message || "That was not saved. Try again.", tone: "error" }
      );
    });
  };

  return { isFavourite, toggle };
}
