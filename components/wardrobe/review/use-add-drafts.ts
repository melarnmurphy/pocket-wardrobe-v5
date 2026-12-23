"use client";

import { useRef, useState } from "react";
import { acceptDraftAction, saveImportedOutfitAction } from "@/app/wardrobe/review/actions";
import type { PendingDraft } from "@/lib/domain/ingestion/service";
import { toAcceptedDraft, type DraftEdit } from "@/lib/domain/wardrobe/draft-review";

const NOT_REACHED = "We could not reach Garderobe. Nothing is lost, so check your connection and try again.";

/**
 * Adds every draft to the wardrobe, and saves the look when they came from one outfit
 * photo. Pieces that were already added are remembered, so a second try carries on.
 */
export function useAddDrafts(editFor: (draft: PendingDraft) => DraftEdit) {
  const added = useRef(new Map<string, string | undefined>());
  // Each piece that is added leaves the page's own list, so the whole batch is held here.
  const [batch, setBatch] = useState<PendingDraft[] | null>(null);
  const [status, setStatus] = useState<"idle" | "adding" | "done">("idle");
  const [error, setError] = useState<string | null>(null);

  const addAll = async (drafts: PendingDraft[]) => {
    setBatch(drafts);
    setStatus("adding");
    setError(null);
    const failure = await addEach(drafts).catch(() => NOT_REACHED);
    setError(failure);
    setStatus(failure ? "idle" : "done");
  };

  const addEach = async (drafts: PendingDraft[]): Promise<string | null> => {
    for (const draft of drafts) {
      if (added.current.has(draft.id)) continue;
      const result = await acceptDraftAction(toAcceptedDraft(draft.id, editFor(draft)));
      if (result.status === "error") return result.message;
      added.current.set(draft.id, result.garmentId);
    }

    if (!drafts.some((draft) => draft.payload.source_type === "outfit_decomposition")) return null;
    const garmentIds = drafts
      .map((draft) => added.current.get(draft.id))
      .filter((id): id is string => Boolean(id));
    if (garmentIds.length < 2) return null;
    const look = await saveImportedOutfitAction({
      garmentIds,
      sourceId: drafts[0]?.sourceId,
      title: "Imported outfit look"
    });
    return look.status === "error" ? look.message : null;
  };

  return { batch, status, error, addAll };
}
