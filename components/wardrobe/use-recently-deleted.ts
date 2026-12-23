"use client";

import { useState, useTransition } from "react";
import type { LoadResult } from "@/app/wardrobe/actions";
import type { WardrobeAction } from "@/components/wardrobe/types";
import type { GarmentSummary } from "@/lib/domain/wardrobe/service";
import { showAppToast } from "@/lib/ui/app-toast";

/** Loads the restore list when it is asked for. The sheet opens once the list is here. */
export function useRecentlyDeleted(
  load: () => Promise<LoadResult<GarmentSummary[]>>,
  restoreAction: WardrobeAction
) {
  const [pieces, setPieces] = useState<GarmentSummary[] | null>(null);
  const [isLoading, startLoading] = useTransition();

  const open = () =>
    startLoading(async () => {
      const result = await load();
      if (result.status === "success") setPieces(result.data);
      else showAppToast({ message: result.message, tone: "error" });
    });

  const restore: WardrobeAction = async (state, formData) => {
    const result = await restoreAction(state, formData);
    if (result.status === "success") {
      // This is not awaited, because the restored row has to stay long enough to confirm.
      void load().then((latest) => {
        if (latest.status === "success") setPieces((current) => (current ? latest.data : null));
      });
    }
    return result;
  };

  return { pieces, isLoading, open, close: () => setPieces(null), restore };
}
