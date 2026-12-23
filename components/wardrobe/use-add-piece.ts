"use client";

import { useRouter } from "next/navigation";
import type { Route } from "next";
import { useEffect, useRef, useState } from "react";
import type { WardrobeAction } from "@/components/wardrobe/types";
import { toastResult, useWardrobeAction } from "@/components/wardrobe/use-wardrobe-action";
import type { WardrobeActionState } from "@/lib/domain/wardrobe/action-state";
import { showAppToast } from "@/lib/ui/app-toast";

export type AddPieceActions = {
  manual: WardrobeAction;
  photo: WardrobeAction;
  productLink: WardrobeAction;
  receipt: WardrobeAction;
};

const wasSaved = (result: WardrobeActionState) =>
  result.status === "success" || result.status === "partial";

/**
 * The four ways to add a piece. This lives above the panel, because a save closes the
 * panel and then still has somewhere to go.
 */
export function useAddPiece({
  actions,
  isOpen,
  onClose,
  onAdded
}: {
  actions: AddPieceActions;
  isOpen: boolean;
  onClose: () => void;
  onAdded: (garmentId: string) => void;
}) {
  const router = useRouter();
  const startedRedirect = useRef<string | null>(null);
  const [isLinkDead, setIsLinkDead] = useState(false);

  const manual = useWardrobeAction(actions.manual);
  const photo = useWardrobeAction(actions.photo, (result) => {
    if (result.status === "success" && result.message) toastResult(result, "");
  });
  const productLink = useWardrobeAction(actions.productLink, (result) => {
    if (result.errorCode === "dead_url") setIsLinkDead(true);
    if (!wasSaved(result)) return;
    if (result.message) toastResult(result, "");
    if (result.garmentId) onClose();
  });
  const receipt = useWardrobeAction(actions.receipt, (result) => {
    if (result.status !== "success" || !result.message) return;
    const wasLimited = result.message.includes("Extraction was limited");
    showAppToast({ message: result.message, tone: wasLimited ? "info" : "success" });
  });

  // This waits for the state, because the new piece arrives in the wardrobe list with it.
  const added = manual.state;
  useEffect(() => {
    if (!wasSaved(added) || !added.garmentId) return;
    onClose();
    showAppToast({
      message: added.status === "partial" ? added.message || "Added, with something left to finish." : "Added to your wardrobe.",
      tone: added.status === "partial" ? "info" : "success"
    });
    onAdded(added.garmentId);
    // One result is handled once, whatever the callbacks do.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [added]);

  const destination = photo.state.nextPath || productLink.state.nextPath || receipt.state.nextPath;
  useEffect(() => {
    if (!destination || startedRedirect.current === destination) return;

    // The panel closes first, because that updates the address and Next.js abandons a
    // navigation that is still loading when the address changes under it.
    if (isOpen) {
      onClose();
      return;
    }

    startedRedirect.current = destination;
    router.push(destination as Route);
  }, [destination, isOpen, onClose, router]);

  return {
    manual,
    photo,
    productLink,
    receipt,
    isLinkDead,
    dismissDeadLink: () => setIsLinkDead(false)
  };
}

export type AddPiece = ReturnType<typeof useAddPiece>;
