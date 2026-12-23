"use client";

import { useState } from "react";
import type { PendingDraft } from "@/lib/domain/ingestion/service";
import { draftEditFrom, type DraftEdit, type DraftField } from "@/lib/domain/wardrobe/draft-review";

/** Corrections by draft. A draft that arrives later starts from what was read. */
export function useDraftEdits() {
  const [edits, setEdits] = useState<Record<string, DraftEdit>>({});

  return {
    editFor: (draft: PendingDraft) => edits[draft.id] ?? draftEditFrom(draft),
    change: (draft: PendingDraft, field: DraftField, value: string) =>
      setEdits((current) => ({
        ...current,
        [draft.id]: { ...(current[draft.id] ?? draftEditFrom(draft)), [field]: value }
      }))
  };
}
