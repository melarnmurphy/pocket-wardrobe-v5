"use client";

import { X } from "lucide-react";
import { useTransition } from "react";
import { showAppToast } from "@/lib/ui/app-toast";
import { removeWishlistItemAction } from "./actions";

export function RemoveWishlistButton({
  entryId,
  itemName,
  onRemoved
}: {
  entryId: string;
  itemName: string;
  onRemoved: (entryId: string) => void;
}) {
  const [isPending, startTransition] = useTransition();

  return (
    <button
      type="button"
      aria-label={`remove ${itemName}`}
      aria-disabled={isPending || undefined}
      onClick={() => {
        if (isPending) return;
        startTransition(async () => {
          const result = await removeWishlistItemAction(entryId);
          if (result.status === "success") onRemoved(entryId);
          else showAppToast({ tone: "error", message: result.message });
        });
      }}
      className="-mr-3 flex size-11 shrink-0 items-center justify-center rounded-full text-ink-meta hover:text-ink aria-disabled:opacity-45"
    >
      <X size={16} strokeWidth={1.5} aria-hidden="true" />
    </button>
  );
}
