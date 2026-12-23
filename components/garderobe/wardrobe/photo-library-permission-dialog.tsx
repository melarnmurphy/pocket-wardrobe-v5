"use client";

import { Dialog } from "@/components/garderobe/dialog";

type PhotoLibraryPermissionDialogProps = {
  open: boolean;
  onAllow: () => void;
  onNotNow: () => void;
};

/** Explains why the photo library is needed, before the device asks. */
export function PhotoLibraryPermissionDialog({ open, onAllow, onNotNow }: PhotoLibraryPermissionDialogProps) {
  return (
    <Dialog
      open={open}
      onClose={onNotNow}
      title="garderobe needs your photos"
      description="Only the photos you choose are uploaded. A piece joins the wardrobe after you have checked it."
      cancelLabel="not now"
      confirmLabel="allow access"
      onConfirm={onAllow}
    />
  );
}
