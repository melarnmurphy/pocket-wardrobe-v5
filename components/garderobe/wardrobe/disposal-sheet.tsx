"use client";

import { useRouter } from "next/navigation";
import { BottomSheet, SheetAction } from "@/components/garderobe/bottom-sheet";
import { FieldError } from "@/components/garderobe/field";
import type { WardrobeAction } from "@/components/wardrobe/types";
import { useWardrobeAction } from "@/components/wardrobe/use-wardrobe-action";
import { showAppToast } from "@/lib/ui/app-toast";

const DISPOSAL_REASONS = ["sold", "given away", "damaged", "lost"] as const;

type DisposalSheetProps = {
  open: boolean;
  garmentId: string;
  onClose: () => void;
  archiveAction: WardrobeAction;
  /** With `undoAction`, the toast that follows offers a way back. */
  pieceName?: string;
  undoAction?: (garmentId: string) => Promise<void>;
};

/** Records why a piece left, and then moves it to the archived pieces. */
export function DisposalSheet({ open, garmentId, onClose, archiveAction, pieceName, undoAction }: DisposalSheetProps) {
  const router = useRouter();
  const { run, isPending, error } = useWardrobeAction(archiveAction, (result) => {
    if (result.status !== "success") return;
    if (pieceName && undoAction) {
      showAppToast({
        message: `${pieceName} is archived with its wear history.`,
        actionLabel: "undo",
        onAction: () =>
          void undoAction(garmentId)
            .then(() => router.refresh())
            .catch(() =>
              showAppToast({ message: "That was not undone. Restore it from archived pieces.", tone: "error" })
            )
      });
    }
    onClose();
    router.push("/wardrobe");
  });

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="what happened to it?"
      description="It leaves the wardrobe, and its wear history is kept."
    >
      <div aria-busy={isPending} className={isPending ? "pointer-events-none opacity-45" : ""}>
        {DISPOSAL_REASONS.map((reason, index) => (
          <SheetAction
            key={reason}
            last={index === DISPOSAL_REASONS.length - 1}
            onClick={() => run({ garment_id: garmentId, reason })}
          >
            {reason}
          </SheetAction>
        ))}
      </div>
      {error ? <FieldError>{error}</FieldError> : null}
    </BottomSheet>
  );
}
