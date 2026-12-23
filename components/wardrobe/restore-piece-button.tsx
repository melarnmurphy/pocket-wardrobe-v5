"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { PillButton, type PillButtonProps } from "@/components/garderobe/pill-button";
import { showAppToast } from "@/lib/ui/app-toast";

/** Brings an archived piece back into the wardrobe. */
export function RestorePieceButton({
  garmentId,
  name,
  restoreAction,
  ...look
}: {
  garmentId: string;
  name: string;
  restoreAction: (garmentId: string) => Promise<void>;
} & Pick<PillButtonProps, "variant" | "fullWidth">) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const restore = () =>
    startTransition(async () => {
      try {
        await restoreAction(garmentId);
        showAppToast({ message: `${name} is back in your wardrobe.`, tone: "success" });
        // Inside the transition, so the button stays busy until the page has caught up.
        router.refresh();
      } catch {
        showAppToast({ message: `${name} was not restored. Try again.`, tone: "error" });
      }
    });

  return (
    <PillButton
      {...look}
      type="button"
      size="compact"
      pending={isPending}
      pendingLabel="restoring"
      onClick={restore}
      aria-label={isPending ? undefined : `restore ${name}`}
    >
      restore
    </PillButton>
  );
}
