"use client";

import { useState } from "react";
import { generateOutfitAction, saveOutfitAction } from "@/app/outfits/actions";
import { buildOutfitExplanation } from "@/lib/domain/outfits/explanation";
import {
  buildPlannerGenerateInput,
  parseMustIncludeGarmentIds
} from "@/lib/domain/outfits/planner-generate";
import { buildWeatherPayload, weatherProfileFor } from "@/lib/domain/outfits/planner-weather";
import { buildPlannedOutfitTitle, type WeeklyPlanDay } from "@/lib/domain/outfits/week-plan";
import { showAppToast } from "@/lib/ui/app-toast";

/** What a link from another page asked this look to be built around. */
type LookRequest = { trendSignalId: string | null; garmentIds: string[] };

/** Puts a look together for the open day and saves it. */
export function usePlannedLook({
  activeDay,
  updateDay,
  trendSignalId,
  chosenPieces
}: {
  activeDay: WeeklyPlanDay;
  updateDay: (dayKey: string, updates: Partial<WeeklyPlanDay>) => void;
  trendSignalId?: string | null;
  /** Piece ids from the address, separated by commas. */
  chosenPieces?: string | null;
}) {
  const [request, setRequest] = useState<LookRequest>(() => ({
    trendSignalId: trendSignalId?.trim() || null,
    garmentIds: parseMustIncludeGarmentIds(chosenPieces)
  }));
  const [isPanelOpen, setIsPanelOpen] = useState(
    () => request.garmentIds.length > 0 || request.trendSignalId !== null
  );
  const [pending, setPending] = useState<"generate" | "save" | null>(null);
  const [error, setError] = useState<string | null>(null);

  function openPanel() {
    setError(null);
    setIsPanelOpen(true);
  }

  /** The trend is not shown in the panel, so closing forgets it. The chosen pieces are, so they stay. */
  function closePanel() {
    setIsPanelOpen(false);
    setRequest((current) => ({ ...current, trendSignalId: null }));
  }

  function removePiece(garmentId: string) {
    setError(null);
    setRequest((current) => ({
      ...current,
      garmentIds: current.garmentIds.filter((id) => id !== garmentId)
    }));
  }

  async function generate() {
    const day = activeDay;
    setPending("generate");
    setError(null);

    try {
      const result = await generateOutfitAction(
        buildPlannerGenerateInput({
          pendingTrendSignalId: request.trendSignalId,
          mustIncludeGarmentIds: request.garmentIds,
          occasion: day.occasion,
          dressCode: day.dressCode,
          weather: weatherProfileFor(day)
        })
      );

      if ("error" in result) {
        setError(result.error);
        return;
      }

      updateDay(day.key, { generatedOutfit: result.outfit, savedOutfitId: null });
      closePanel();
      showAppToast({ tone: "success", message: `${day.label}'s look is ready. Save it to keep it.` });
    } catch {
      setError("We couldn't put that look together. Check your connection and try again.");
    } finally {
      setPending(null);
    }
  }

  async function save() {
    const day = activeDay;
    const outfit = day.generatedOutfit;
    if (!outfit) return;

    setPending("save");
    try {
      const result = await saveOutfitAction({
        title: buildPlannedOutfitTitle(day),
        occasion: day.occasion.trim() || null,
        dress_code: day.dressCode === "any" ? null : day.dressCode,
        planned_for: day.dateIso,
        weather_context_json: buildWeatherPayload(day),
        explanation: outfit.explanation,
        explanation_json: buildOutfitExplanation(outfit, { planner_day: day.key }),
        garments: outfit.garments.map((garment) => ({ garment_id: garment.id, role: garment.role }))
      });

      if ("error" in result) {
        showAppToast({ tone: "error", message: result.error });
        return;
      }

      updateDay(day.key, { savedOutfitId: result.id });
      showAppToast({ tone: "success", message: `${day.label}'s look is saved.` });
    } catch {
      showAppToast({
        tone: "error",
        message: "We couldn't save that look. Check your connection and try again."
      });
    } finally {
      setPending(null);
    }
  }

  return { chosenIds: request.garmentIds, removePiece, isPanelOpen, openPanel, closePanel, generate, save, pending, error };
}
