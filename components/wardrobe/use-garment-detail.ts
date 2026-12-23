"use client";

import { useCallback, useEffect, useState } from "react";
import type { LoadResult } from "@/app/wardrobe/actions";
import type { GarmentDetail, GarmentListItem } from "@/lib/domain/wardrobe/service";
import { showAppToast } from "@/lib/ui/app-toast";

export type LoadGarmentDetail = (garmentId: string) => Promise<LoadResult<GarmentDetail | null>>;

/**
 * Loads the parts of a piece that the grid leaves out: its other photos, recent wears,
 * 3D files and import record. The panel is already open while this runs.
 */
export function useGarmentDetail(garment: GarmentListItem, load: LoadGarmentDetail, onMissing: () => void) {
  const [detail, setDetail] = useState<GarmentDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  // Every edit refreshes the wardrobe list, which gives the garment a new identity and reloads this.
  useEffect(() => {
    let isCurrent = true;
    void load(garment.id as string)
      .catch((): LoadResult<null> => ({
        status: "error",
        message: "The rest of this piece did not load. Check your connection, then try again."
      }))
      .then((result) => {
        if (!isCurrent) return;
        if (result.status === "error") {
          setError(result.message);
        } else if (result.data) {
          setError(null);
          setDetail(result.data);
        } else {
          showAppToast({ message: "That piece is no longer in your wardrobe.", tone: "error" });
          onMissing();
        }
      });
    return () => {
      isCurrent = false;
    };
  }, [garment, load, onMissing, attempt]);

  return { detail, error, retry: useCallback(() => setAttempt((current) => current + 1), []) };
}
